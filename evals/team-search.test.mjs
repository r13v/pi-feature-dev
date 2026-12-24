import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const forum = fileURLToPath(
  new URL("../skills/team-search/scripts/forum.mjs", import.meta.url),
);

function runForum(args, options = {}) {
  return spawnSync(process.execPath, [forum, ...args], {
    encoding: "utf8",
    ...options,
  });
}

async function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "team-search-"));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the post command in the worker brief runs as written", async () => {
  const skill = readFileSync(
    new URL("../skills/team-search/SKILL.md", import.meta.url), "utf8");
  const command = /^- Post: ([\s\S]*?^ *EOF)$/m.exec(skill)[1];
  await withTempDir((dir) => {
    assert.equal(
      runForum(["init", "--dir", dir, "--goal=max", "--metric=m"]).status, 0);
    const values = {
      "<abs-forum-mjs>": `'${forum}'`, "<abs-forum-dir>": `'${dir}'`,
      "<id>": "a1", "<win|fail|note>": "win", "<number>": "1",
    };
    const script = Object.entries(values).reduce(
      (text, [name, value]) => text.replaceAll(name, value), command);
    const r = spawnSync("sh", ["-c", `${script}\necho after`],
      { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^after$/m);
    const post = runForum(["read", "--dir", dir, "p00001"]).stdout;
    assert.match(post, /<exact change/);
    assert.doesNotMatch(post, /EOF|echo after/);
  });
});

test("init, post, list with NEW markers, read, and best work for goal=max", async () => {
  await withTempDir((dir) => {
    const fdir = join(dir, "team-1");
    let r = runForum(["init", `--dir=${fdir}`, "--goal=max", "--metric=pass_rate"]);
    assert.equal(r.status, 0, r.stderr);

    const bodyFile = join(dir, "notes.md");
    writeFileSync(bodyFile, "diff: drop symmetrization\nscore: 84.29\n");

    r = runForum([
      "post", "--dir", fdir, "--agent", "a1", "--kind", "win",
      "--score", "84.29", "--title", "Drop symmetrization",
      "--content-file", bodyFile,
    ]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), "p00001");

    // Stdin (--content-file -) works for fail posts
    r = runForum(
      [
        "post", "--dir", fdir, "--agent", "a1", "--kind", "fail",
        "--score", "95.0", "--title", "High metric but broke safety check",
        "--content-file", "-",
      ],
      { input: "failed integration check\n" },
    );
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), "p00002");

    // Note with higher score does not hijack best or authorBest
    r = runForum([
      "post", "--dir", fdir, "--agent", "a2", "--kind", "note",
      "--score", "99.0", "--title", "Theoretical upper bound",
      "--content", "not a candidate",
    ]);
    assert.equal(r.status, 0, r.stderr);

    // Agent a2 sees all 3 as NEW; best stays win p00001 (84.29), not fail 95 or note 99
    r = runForum(["list", "--dir", fdir, "--agent", "a2"]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /best=84\.29 by a1 \(p00001\)/);
    assert.match(r.stdout, /p00001 NEW \[win\] a1 \(score=84\.29, best=84\.29\)/);
    assert.match(r.stdout, /p00002 NEW \[fail\] a1 \(score=95, best=84\.29\)/);

    // Second scan by a2 has no NEW markers
    r = runForum(["list", "--dir", fdir, "--agent", "a2"]);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /NEW/);

    // Read full post
    r = runForum(["read", "--dir", fdir, "p00001"]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /title: Drop symmetrization/);
    assert.match(r.stdout, /diff: drop symmetrization/);

    // Best summary picks only winning posts
    r = runForum(["best", "--dir", fdir]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Posts: 3 \(win=1, fail=1, note=1\)/);
    assert.match(r.stdout, /Winner: 84\.29 by a1 \(p00001\)/);
  });
});

test("goal=min ranks lower and negative scores higher and handles zero/empty forums", async () => {
  await withTempDir((dir) => {
    const fdir = join(dir, "team-min");
    assert.equal(
      runForum(["init", "--dir", fdir, "--goal", "min", "--metric", "loss"]).status,
      0,
    );

    // Empty / win-less forum reports none
    let best = runForum(["best", "--dir", fdir]);
    assert.equal(best.status, 0, best.stderr);
    assert.match(best.stdout, /Winner: none \(no winning posts\)/);

    assert.equal(
      runForum([
        "post", "--dir", fdir, "--agent", "a1", "--kind", "win",
        "--score", "0", "--title", "Zero loss", "--content", "loss=0",
      ]).status,
      0,
    );
    assert.equal(
      runForum([
        "post", "--dir", fdir, "--agent", "a2", "--kind", "win",
        "--score", "-5.5", "--title", "Negative delta", "--content", "delta=-5.5",
      ]).status,
      0,
    );
    assert.equal(
      runForum([
        "post", "--dir", fdir, "--agent", "a3", "--kind", "fail",
        "--score", "-99", "--title", "Cheated verifier", "--content", "invalid",
      ]).status,
      0,
    );

    best = runForum(["best", "--dir", fdir]);
    assert.equal(best.status, 0, best.stderr);
    assert.match(best.stdout, /Winner: -5\.5 by a2 \(p00002\)/);
    assert.match(best.stdout, /a2: -5\.5[\s\S]*a1: 0/);
  });
});

test("list and best agree on earliest post when two agents tie", async () => {
  await withTempDir((dir) => {
    const fdir = join(dir, "team-tie");
    assert.equal(runForum(["init", "--dir", fdir, "--goal", "max"]).status, 0);
    assert.equal(
      runForum([
        "post", "--dir", fdir, "--agent", "a1", "--kind", "win",
        "--score", "50", "--title", "Initial", "--content", "v1",
      ]).status,
      0,
    );
    assert.equal(
      runForum([
        "post", "--dir", fdir, "--agent", "a2", "--kind", "win",
        "--score", "90", "--title", "First to 90", "--content", "v2",
      ]).status,
      0,
    );
    assert.equal(
      runForum([
        "post", "--dir", fdir, "--agent", "a1", "--kind", "win",
        "--score", "90", "--title", "Second to 90", "--content", "v3",
      ]).status,
      0,
    );

    const list = runForum(["list", "--dir", fdir]);
    const best = runForum(["best", "--dir", fdir]);
    assert.match(list.stdout, /best=90 by a2 \(p00002\)/);
    assert.match(best.stdout, /Winner: 90 by a2 \(p00002\)/);
  });
});

test("concurrent writers and readers keep all posts intact without temp leftovers", async () => {
  await withTempDir(async (dir) => {
    const fdir = join(dir, "team-c");
    assert.equal(
      runForum(["init", "--dir", fdir, "--goal", "max", "--metric", "score"]).status,
      0,
    );

    const count = 12;
    const spawnCmd = (args) =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, [forum, ...args]);
        let out = "";
        let err = "";
        child.stdout.on("data", (d) => { out += d; });
        child.stderr.on("data", (d) => { err += d; });
        child.on("close", (code) => resolve({ code, out: out.trim(), err }));
      });

    const writers = Array.from({ length: count }, (_, i) =>
      spawnCmd([
        "post", "--dir", fdir, "--agent", `a${i % 4}`,
        "--kind", "win", "--score", String(i + 1),
        "--title", `Concurrent idea ${i}`, "--content", `diff ${i}`,
      ]),
    );
    const readers = Array.from({ length: 6 }, (_, i) =>
      spawnCmd(["list", "--dir", fdir, "--agent", `r${i}`]),
    );

    const results = await Promise.all([...writers, ...readers]);
    for (const res of results) {
      assert.equal(res.code, 0, res.err);
    }

    const ids = new Set(results.slice(0, count).map((r) => r.out));
    assert.equal(ids.size, count);

    const files = readdirSync(join(fdir, "posts"));
    assert.equal(files.length, count);
    assert.ok(files.every((f) => /^p\d{5}\.json$/.test(f)));

    const best = runForum(["best", "--dir", fdir]);
    assert.equal(best.status, 0, best.stderr);
    assert.match(best.stdout, /Posts: 12 \(win=12, fail=0, note=0\)/);
    assert.match(best.stdout, /Winner: 12 by a3/);
  });
});

test("list --limit keeps all NEW posts even beyond the tail window", async () => {
  await withTempDir((dir) => {
    const fdir = join(dir, "team-lim");
    assert.equal(runForum(["init", "--dir", fdir, "--goal", "max"]).status, 0);
    for (let i = 1; i <= 5; i += 1) {
      assert.equal(
        runForum([
          "post", "--dir", fdir, "--agent", "a1", "--kind", "note",
          "--title", `Post ${i}`, "--content", `body ${i}`,
        ]).status,
        0,
      );
    }
    const first = runForum(["list", "--dir", fdir, "--agent", "a2", "--limit", "2"]);
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /p00001 NEW/);
    assert.match(first.stdout, /p00005 NEW/);

    const second = runForum(["list", "--dir", fdir, "--agent", "a2", "--limit", "2"]);
    assert.equal(second.status, 0, second.stderr);
    assert.doesNotMatch(second.stdout, /p00001/);
    assert.match(second.stdout, /p00004/);
    assert.match(second.stdout, /p00005/);
  });
});

test("invalid usage fails fast with non-zero exit codes", async () => {
  await withTempDir((dir) => {
    const missing = join(dir, "uninit");
    assert.equal(runForum(["list", "--dir", missing]).status, 2);

    const fdir = join(dir, "ok");
    assert.equal(runForum(["init", "--dir", fdir, "--goal", "max"]).status, 0);
    assert.equal(runForum(["init", "--dir", fdir, "--goal", "max"]).status, 2);

    const badPosts = [
      ["--agent", "../evil", "--kind", "note", "--title", "x", "--content", "y"],
      ["--agent", "a1", "--title", "missing kind", "--content", "y"],
      ["--agent", "a1", "--kind", "win", "--title", "missing score", "--content", "y"],
      ["--agent", "a1", "--kind", "win", "--score", "", "--title", "blank score", "--content", "y"],
      ["--agent", "a1", "--kind", "win", "--score", "   ", "--title", "ws score", "--content", "y"],
      ["--agent", "a1", "--kind", "win", "--score", "NaN", "--title", "nan score", "--content", "y"],
      ["--agent", "a1", "--kind", "win", "--score", "84%", "--title", "pct score", "--content", "y"],
      ["--agent", "a1", "--kind", "note", "--title", "line1\nline2", "--content", "y"],
      ["--agent", "a1", "--kind", "note", "--title", "empty body", "--content", "   "],
      ["--agent", "a1", "--kind", "note", "--title", "both", "--content", "y", "--content-file", join(dir, "nope")],
    ];
    for (const args of badPosts) {
      assert.equal(
        runForum(["post", "--dir", fdir, ...args]).status,
        2,
        `expected exit 2 for ${args.join(" ")}`,
      );
    }

    assert.equal(runForum(["list", "--dir", fdir, "--agent", ""]).status, 2);
    assert.equal(runForum(["list", "--dir", fdir, "--bogus", "1"]).status, 2);
    assert.equal(runForum(["read", "--dir", fdir, "../meta"]).status, 2);
    assert.equal(runForum(["read", "--dir", fdir, "p99999"]).status, 1);
  });
});

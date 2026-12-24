// Runs the HTML recap script on a small repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync,
  symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = join(import.meta.dirname,
  "../skills/visual-recap/scripts/recap.mjs");
const OLD = "export const a = 1;\n";
const NEW = "export const a = 2;\nexport const tag = \"</script>$&\";\n";

function setup(t) {
  const repo = mkdtempSync(join(tmpdir(), "visual-recap-"));
  t.after(() => rmSync(repo, { recursive: true }));
  const git = (...args) => execFileSync("git", ["-C", repo,
    "-c", "user.name=t", "-c", "user.email=t@example.com", ...args]);
  git("init", "-q", "-b", "main");
  writeFileSync(join(repo, "a.js"), OLD);
  git("add", ".");
  git("commit", "-qm", "init");
  writeFileSync(join(repo, "a.js"), NEW);
  const file = join(repo, ".git", "recap.json");
  const run = (...args) =>
    spawnSync("node", [SCRIPT, ...args], { cwd: repo, encoding: "utf8" });
  const started = run("start", file, "--title", "A <b> & c");
  assert.equal(started.status, 0, started.stderr);
  const write = (children) => {
    const board = JSON.parse(readFileSync(file, "utf8"));
    board.blocks = [{ type: "section", title: "Overview", children }];
    writeFileSync(file, JSON.stringify(board));
  };
  const page = () => {
    const built = run("build", file);
    assert.equal(built.status, 0, built.stderr);
    const html = readFileSync(file.replace(/json$/, "html"), "utf8");
    return JSON.parse(/id="recap-data">(.*?)<\/script>/s.exec(html)[1]);
  };
  const put = (name, text) => {
    mkdirSync(join(repo, name, ".."), { recursive: true });
    writeFileSync(join(repo, name), text);
  };
  const read = () => JSON.parse(readFileSync(file, "utf8"));
  return { repo, git, file, run, write, page, put, read };
}

test("build puts the board and its code into one file", (t) => {
  const { file, run, write } = setup(t);
  write([{ type: "code_peek", source: "head/a.js#L1-L2" }]);
  const built = run("build", file);
  assert.equal(built.status, 0, built.stderr);
  const html = readFileSync(file.replace(/json$/, "html"), "utf8");
  assert.ok(html.includes("<title>A &lt;b> &amp; c</title>"));
  assert.doesNotMatch(html, /<script[^>]+src=|<link/);
  const data = JSON.parse(
    /id="recap-data">(.*?)<\/script>/s.exec(html)[1]);
  assert.deepEqual(data.files["a.js"], { t: "-++",
    s: [...OLD.trimEnd().split("\n"), ...NEW.trimEnd().split("\n")] });
  assert.ok(!html.includes(import.meta.dirname));
  assert.ok(!JSON.stringify(data).includes(tmpdir()));
});

test("build lists each bad reference and writes no file", (t) => {
  const { file, run, write } = setup(t);
  write([{ type: "code_peek", source: "head/a.js#L1-L99" },
    { type: "code_peek", source: "head/none.js#L1" },
    { type: "chart" }]);
  const built = run("build", file);
  assert.equal(built.status, 1);
  assert.match(built.stderr, /3 problem/);
  assert.match(built.stderr, /children\[1\].*none\.js/);
  assert.throws(() => readFileSync(file.replace(/json$/, "html")));
});

test("start keeps the blocks and the target", (t) => {
  const { file, run, write } = setup(t);
  write([{ type: "markdown", markdown: "Kept." }]);
  assert.equal(run("start", file).status, 0);
  const board = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(board.blocks[0].children[0].markdown, "Kept.");
  assert.equal(board.target.kind, "worktree");
  assert.equal(board.title, "A <b> & c");
});

test("any path and any git config give the same diff", (t) => {
  const { repo, git, file, run, write, page, put } = setup(t);
  const names = ["docs/план.md", 'a "b".js', "app/[id]/(shop)/page.js", "x*.js"];
  for (const name of names) put(name, "one\n\nold\n");
  for (const name of ["app/i/(shop)/page.js", "xy.js"]) put(name, "other\n");
  put("run.sh", "echo\n");
  put("empty.txt", "");
  git("add", ".");
  git("commit", "-qm", "files");
  assert.equal(run("start", file, "--base", "HEAD").status, 0);
  for (const name of names) put(name, "one\n\nnew\n");
  chmodSync(join(repo, "run.sh"), 0o755);
  rmSync(join(repo, "empty.txt"));
  git("config", "diff.external", "true");
  git("config", "color.ui", "always");
  git("config", "diff.suppressBlankEmpty", "true");
  write([
    { type: "markdown", markdown: "[a](code:head/app/[id]/(shop)/page.js#L1-L2) "
      + '[b](<code:head/a "b".js#L3>) and `](code:none)`' },
  ]);
  const data = page();
  for (const name of names)
    assert.deepEqual(data.files[name], { t: "  -+", s: ["one", "", "old", "new"] }, name);
  assert.deepEqual(data.files["run.sh"], { t: " ", s: ["echo"] });
  assert.ok(data.files["empty.txt"].error);
  assert.deepEqual(data.covered, ["app/[id]/(shop)/page.js", 'a "b".js']);
});

test("a file that becomes a link shows its lines and no header", (t) => {
  const { repo, write, page } = setup(t);
  write([{ type: "markdown", markdown: "Link." }]);
  rmSync(join(repo, "a.js"));
  symlinkSync("target", join(repo, "a.js"));
  assert.deepEqual(page().files["a.js"], { t: "-+", s: [OLD.trimEnd(), "target"] });
});

test("build rejects each value that the page cannot show", (t) => {
  const { file, run, write, put } = setup(t);
  put("dir/b.js", "b\n");
  const source = "head/a.js#L1";
  const node = { id: "a", label: "A", source };
  const diagram = (more) => ({ type: "diagram", title: "D", nodes: [node], ...more });
  const step = (more) => diagram({ steps: [{ label: "S", caption: "C", ...more }] });
  const calls = (more) => ({ type: "call_stack_diff", title: "C", ...more });
  const bad = [
    [{ type: "markdown" }, /needs markdown/],
    [{ type: "markdown", markdown: 5 }, /markdown must be a string/],
    [{ type: "markdown", markdown: "[a](code:head/a b.js#L1)" }, /not a Markdown link/],
    [{ type: "markdown", markdown: "[a](code:a.js#L1)" }, /Bad reference/],
    [{ type: "requirements" }, /needs items/],
    [{ type: "requirements", items: [null] }, /items must be a list of objects/],
    [diagram({ nodes: [{ ...node, body: "x" }] }), /node 1: body must be a list/],
    [diagram({ nodes: [node, node] }), /duplicate node id/],
    [diagram({ groups: [{ label: "G", nodes: ["z"] }] }), /unknown node "z"/],
    [diagram({ direction: "left" }), /direction must be one of/],
    [step({ code: source }), /step 1: code must be a list/],
    [step({ focus: "a" }), /step 1: focus must be a list/],
    [step({ moves: [{ from: "a", to: "a" }] }), /has no edge/],
    [step({ moves: [{ from: "a" }] }), /step 1 move 1 needs to/],
    [calls({}), /needs frames/],
    [calls({ head: [{ label: 1, source }] }), /head frame 1: label must be a string/],
    [calls({ head: [{ label: "f", source, via: {} }] }), /via needs reason/],
    [calls({ head: [{ label: "f", source, parentKey: "x" }] }), /earlier frame/],
    [{ type: "section", title: "In", children: [diagram()] }, /cannot be inside/],
    [{ type: "code_peek", source: "head/dir" }, /not a file/],
    [{ type: "code_peek", source: "base/dir" }, /not a file/],
    [{ type: "code_peek", source: "head/a.js#L0" }, /out of range/],
    [{ type: "code_peek", source: "head/a.js#L0-L99" }, /out of range/],
    [{ type: "code_peek", source: "head/a.js#L2-L1" }, /out of range/],
  ];
  write(bad.map(([block]) => block));
  const lines = run("build", file).stderr.split("\n- ").slice(1);
  bad.forEach(([, message], i) => {
    const own = lines.filter((l) => l.startsWith(`blocks[0].children[${i}]:`));
    assert.equal(own.length, 1, `child ${i}: ${own}`);
    assert.match(own[0], message);
  });
  assert.ok(!existsSync(file.replace(/json$/, "html")));
});

test("a block keeps its id, and no id is used again", (t) => {
  const { file, run, write, page, read } = setup(t);
  const text = (markdown) => ({ type: "markdown", markdown });
  write([text("One."), text("Two.")]);
  page();
  const [one, two] = read().blocks[0].children;
  assert.deepEqual([one.id, two.id], ["b2", "b3"]);
  const save = (children) => {
    const board = read();
    board.blocks[0].children = children;
    writeFileSync(file, JSON.stringify(board));
  };
  save([text("New."), one]);
  assert.equal(run("start", file).status, 0);
  page();
  assert.deepEqual(read().blocks[0].children.map((b) => b.id), ["b4", "b2"]);
  save([one, one]);
  assert.match(run("build", file).stderr, /id "b2" is used twice/);
});

test("the diff starts where the branch left its base", (t) => {
  const { git, file, run, put, read } = setup(t);
  const rev = (name) => git("rev-parse", name).toString().trim();
  git("commit", "-qam", "parent");
  const fork = rev("HEAD");
  git("switch", "-qc", "child");
  put("child.js", "1\n");
  git("add", ".");
  git("commit", "-qm", "child");
  git("switch", "-q", "main");
  put("later.js", "1\n");
  git("add", ".");
  git("commit", "-qm", "later on the parent");
  git("switch", "-q", "child");
  for (const target of [["--base", "main"], ["--base", "main", "--head", "child"]]) {
    assert.equal(run("start", file, ...target).status, 0);
    assert.equal(read().base, fork, target.join(" "));
    assert.equal(read().target.base, "main");
  }
  // A base relative to HEAD does not move with the next commit.
  for (const base of ["HEAD", "HEAD~1", "@"]) {
    const want = rev(base);
    assert.equal(run("start", file, "--base", base).status, 0);
    put("child.js", `after ${base}\n`);
    git("commit", "-qam", "more");
    assert.equal(run("start", file).status, 0);
    assert.equal(read().base, want, base);
  }
  git("switch", "-q", "--orphan", "other");
  git("commit", "-q", "--allow-empty", "-m", "other");
  assert.match(run("start", file, "--base", "main").stderr, /no common commit/);
  assert.match(run("start", file, "--base", "nope").stderr, /nope/);
});

test("a merge request matches its clone on any port", async (t) => {
  const { repo, git } = setup(t);
  const { parseMr } = await import("../skills/visual-recap/scripts/change.mjs");
  const fake = join(repo, ".git", "bin");
  mkdirSync(fake);
  writeFileSync(join(fake, "glab"), "#!/bin/sh\necho \"host $3\" >&2\nexit 1\n");
  chmodSync(join(fake, "glab"), 0o755);
  const start = (mr) => spawnSync("node",
    [SCRIPT, "start", join(repo, ".git", "mr.json"), "--mr", mr],
    { cwd: repo, encoding: "utf8", env: { ...process.env, PATH: `${fake}:${process.env.PATH}` } });
  const url = (host) => `https://${host}/team/app/-/merge_requests/12`;
  git("remote", "add", "origin", "https://git.example.com:8443/team/app.git");
  assert.match(start(url("git.example.com:8443")).stderr, /host git\.example\.com:8443/);
  assert.equal(parseMr(repo, "!12").host, "git.example.com:8443");
  assert.match(start(url("other.example.com")).stderr, /but origin/);
  git("remote", "set-url", "origin", "ssh://git@git.example.com:2222/team/app.git");
  assert.equal(parseMr(repo, "12").host, "git.example.com");
  assert.match(start(url("git.example.com:8443")).stderr, /host git\.example\.com:8443/);
  git("remote", "set-url", "origin", "git@git.example.com:team/app.git");
  assert.deepEqual(parseMr(repo, "12"), { host: "git.example.com", project: "team/app", iid: 12 });
});

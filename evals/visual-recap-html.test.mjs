// Runs the HTML recap script on a small repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  return { file, run, write };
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

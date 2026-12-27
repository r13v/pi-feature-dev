// Runs the HTML recap script on a small repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync,
  symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { runInNewContext } from "node:vm";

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
    [diagram({ nodes: [{ ...node, about: ["x"] }] }), /node 1: about must be a string/],
    [diagram({ example: "x" }), /example must be an object/],
    [diagram({ example: { note: "x" } }), /example needs input/],
    [diagram({ example: { input: "x", source: "head/none.js#L1" } }), /not a tracked file/],
    [diagram({ groups: [{ label: "G", nodes: ["z"] }] }), /unknown node "z"/],
    [diagram({ direction: "left" }), /direction must be one of/],
    [step({ code: source }), /step 1: code must be a list/],
    [step({ code: [source, ""] }), /Bad reference ""/],
    [step({ focus: "a" }), /step 1: focus must be a list/],
    [step({ moves: [{ from: "a", to: "a" }] }), /has no edge/],
    [step({ moves: [{ from: "a" }] }), /step 1 move 1 needs to/],
    [step({ moves: [{ from: "a", to: "a", payload: 5 }] }), /move 1: payload must be a text/],
    [step({ moves: [{ from: "a", to: "a", payload: " " }] }), /move 1: payload must be a text/],
    [calls({}), /needs frames/],
    [calls({ head: [{ label: 1, source }] }), /head frame 1: label must be a string/],
    [calls({ head: [{ label: "f", source, via: {} }] }), /via needs reason/],
    [calls({ head: [{ label: "f", source, parentKey: "x" }] }), /earlier frame/],
    [{ type: "section", title: "In", children: [diagram()] }, /cannot be inside/],
    [{ type: "code_peek", source: "head/dir" }, /not a tracked file/],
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

test("a head reference means what git means by it", (t) => {
  const { repo, git, file, run, write, page, put } = setup(t);
  put("dir/b.js", "1\n2\n3\n");
  put("moved/c.js", "1\n");
  put("new.js", "1\n");
  put(".git/secret", "secret\n");
  symlinkSync("dir/b.js", join(repo, "link"));
  symlinkSync("dir", join(repo, "linked"));
  symlinkSync(".git/secret", join(repo, "outside"));
  symlinkSync("nowhere", join(repo, "dangling"));
  git("add", ".", ":!new.js");
  git("commit", "-qm", "files");
  rmSync(join(repo, "moved"), { recursive: true });
  put(".git/moved/c.js", "secret\n");
  symlinkSync(".git/moved", join(repo, "moved"));
  const peek = (path) => ({ type: "code_peek", source: `head/${path}` });
  const bad = ["A.js", "Dir/b.js", "linked/b.js", "link#L3", "moved/c.js", "dir", "new.js",
    "dir/../a.js", "../x.js", ".git/secret"];
  write(bad.map(peek));
  const lines = run("build", file).stderr.split("\n- ").slice(1);
  assert.equal(lines.length, bad.length, lines.join("\n"));
  lines.forEach((line, i) => assert.match(line, i === 3 ? /out of range/ : /not a tracked file/));
  write(["dir/b.js#L3", "link#L1", "outside", "dangling#L1"].map(peek));
  const { files } = page();
  assert.deepEqual(files.link.s, ["dir/b.js"]);
  assert.deepEqual(files.outside.s, [".git/secret"]);
  assert.deepEqual(files.dangling.s, ["nowhere"]);
  git("add", "-N", "new.js");
  write([peek("new.js#L1")]);
  assert.deepEqual(page().files["new.js"], { t: "+", s: ["1"] });
});

test("a path that is a file on one side and a folder on the other", (t) => {
  const { repo, git, file, run, write, page, put } = setup(t);
  put("[a]", "old\n");
  put("folder/x", "x\n");
  git("init", "-q", "sub");
  const commit = () => git("-C", "sub", "-c", "user.name=t", "-c", "user.email=t@t",
    "commit", "-q", "--allow-empty", "-m", "sub");
  commit();
  git("add", "--no-warn-embedded-repo", ".");
  git("commit", "-qm", "files");
  assert.equal(run("start", file, "--base", "HEAD").status, 0);
  rmSync(join(repo, "[a]"));
  put("[a]/x", "new\n");
  rmSync(join(repo, "folder"), { recursive: true });
  put("folder", "file\n");
  git("add", "-N", ".");
  commit();
  write([{ type: "markdown", markdown: "Moved." }]);
  const { files } = page();
  assert.deepEqual(files["[a]"], { t: "-", s: ["old"] });
  assert.deepEqual(files["[a]/x"], { t: "+", s: ["new"] });
  assert.deepEqual(files.folder, { t: "+", s: ["file"] });
  assert.equal(files.sub.t, "-+");
});

test("an overview explains one commit, with no change", (t) => {
  const { git, file, run, write, page, read } = setup(t);
  const head = () => git("rev-parse", "HEAD").toString().trim();
  for (const more of [["--base", "HEAD"], ["--mr", "1"]])
    assert.match(run("start", file, "--overview", ...more).stderr, /takes only --head/);
  const started = run("start", file, "--overview");
  assert.equal(started.status, 0, started.stderr);
  assert.match(started.stdout, /not in the overview:\n M a\.js/);
  const source = "head/a.js#L1";
  const nodes = [{ id: "a", label: "A", source }, { id: "b", label: "B", source }];
  const edges = [{ from: "a", to: "b", source }];
  const moves = [{ from: "a", to: "b", payload: { id: 1 } }, { from: "b", to: "a", payload: "ok" }];
  const diagram = { type: "diagram", title: "D", nodes, edges,
    steps: [{ label: "S", caption: "C", moves, code: [source] }] };
  write([diagram]);
  const data = page();
  // The committed text, and not the one on disk.
  assert.deepEqual(data.files["a.js"], { t: " ", s: [OLD.trimEnd()] });
  assert.deepEqual(data.meta.files, [{ path: "a.js", add: 0, del: 0 }]);
  assert.deepEqual(data.board.blocks[0].children[0].steps[0].moves, moves);

  write([{ type: "code_peek", source: "base/a.js#L1" },
    { type: "call_stack_diff", title: "C", base: [{ label: "f", source }] },
    { ...diagram, nodes: [{ ...nodes[0], change: "added", source: "head/a.js#L9" }, nodes[1]] },
    { ...diagram, edges: [{ ...edges[0], change: "removed" }] }]);
  const { stderr } = run("build", file);
  assert.match(stderr, /5 problem/);
  for (const message of [/only head\//, /no old path/, /node a: .*no change/, /out of range/, /edge a->b: .*no change/])
    assert.match(stderr, message);

  // Run again with no target, it follows the new commit.
  const old = head();
  git("commit", "-qam", "next");
  assert.ok(run("start", file).stdout.includes(`diff ${old} ${head()}`));
  assert.deepEqual([read().target.kind, read().base, read().head], ["overview", head(), head()]);
  assert.equal(run("start", file, "--overview", "--head", "HEAD~1").status, 0);
  assert.notEqual(read().head, head());
});

test("a diagram names each part that does not say what it does", (t) => {
  const { file, run, write } = setup(t);
  const source = "head/a.js#L1";
  const diagram = (about) => ({ type: "diagram", title: "D",
    example: { input: "POST /a", source },
    nodes: [{ id: "a", label: "A", source, about }, { id: "p", label: "P", kind: "person" }] });
  write([diagram()]);
  assert.match(run("build", file).stdout, /no "about" on a\./);
  write([diagram("Does it.")]);
  const built = run("build", file);
  assert.equal(built.status, 0, built.stderr);
  assert.doesNotMatch(built.stdout, /warning/);
});

test("the repository has its own name in each layout", async (t) => {
  const { repo, git } = setup(t);
  const { repositoryName } = await import("../skills/visual-recap/scripts/change.mjs");
  const at = (name) => join(repo, ".git", "layouts", name);
  assert.equal(repositoryName(repo), basename(repo));
  git("worktree", "add", "-q", at("any-name"));
  assert.equal(repositoryName(at("any-name")), basename(repo));
  for (const [store, name] of [["app/.bare", "app"], ["shop.git", "shop"]]) {
    git("clone", "-q", "--bare", repo, at(store));
    git("-C", at(store), "worktree", "add", "-q", "--detach", at(`${name}-tree`));
    assert.equal(repositoryName(at(`${name}-tree`)), name);
  }
  git("clone", "-q", "--separate-git-dir", at("store"), repo, at("split"));
  assert.equal(repositoryName(at("split")), "split");
});

test("prompts can be absent, and only a list is right", (t) => {
  const { file, run, write, page, read } = setup(t);
  write([{ type: "markdown", markdown: "Text." }]);
  const save = (prompts) => writeFileSync(file, JSON.stringify({ ...read(), prompts }));
  for (const none of [undefined, null, []]) {
    save(none);
    assert.deepEqual(page().prompts, []);
  }
  save(["Do it."]);
  assert.deepEqual(page().prompts, ["Do it."]);
  for (const wrong of ["", 0, false, "Do it.", [1]]) {
    save(wrong);
    assert.match(run("build", file).stderr, /prompts: must be a list/);
  }
});

test("an end line that does not exist is not a reference", () => {
  const source = readFileSync(join(import.meta.dirname,
    "../skills/visual-recap/assets/state.js"), "utf8");
  const spanOf = runInNewContext(`(${/^function spanOf[^]*?^}/m.exec(source)[0]})`);
  const row = (o, n) => ({ o, n });
  const anchor = (side, start, end) => ({ side, start, end });
  const rows = [row(1, null), row(null, 1), row(2, 2), row(3, null)];
  assert.equal(spanOf(rows, anchor("head", 1, 99))[1], -1);
  assert.equal(spanOf(rows.slice(1), anchor("base", 2, 99))[1], -1);
  assert.deepEqual([...spanOf(rows, anchor("head", 1, 2))], [1, 3]);
  assert.deepEqual([...spanOf(rows, anchor("base", 1, 1))], [0, 1]);
});

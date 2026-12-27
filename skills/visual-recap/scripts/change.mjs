// A code change in a git repo, or its code at one commit, and the blocks that explain it: resolves the target
// (worktree, commits, GitLab MR, overview),
// verifies code references ("anchors") against it, and cuts the diffs the UI shows.
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { createContext, runInContext } from "node:vm";

/** Runs git so that its output does not depend on the user's config. */
export const git = (repo, args) =>
  execFileSync("git", ["-C", repo, "-c", "core.quotePath=false", "-c", "diff.suppressBlankEmpty=false", ...args],
    { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] });

/** The name of the repository. The folder of a linked worktree can have any name, so there it comes from the shared git folder. */
export function repositoryName(repo) {
  const [own, shared] = git(repo, ["rev-parse", "--git-dir", "--git-common-dir"]).trim().split("\n").map((p) => path.resolve(repo, p));
  if (own === shared) return path.basename(repo);
  const name = path.basename(shared); // "app/.git" and "app/.bare", or "app.git"
  return name.startsWith(".") ? path.basename(path.dirname(shared)) : name.replace(/\.git$/, "");
}

function sha(repo, rev) {
  try {
    return git(repo, ["rev-parse", "--verify", `${rev}^{commit}`]).trim();
  } catch {
    throw new Error(`No commit "${rev}" in ${repo}.`);
  }
}

function mergeBase(repo, base, head) {
  sha(repo, base); // an unknown revision has its own error
  try {
    return git(repo, ["merge-base", base, head]).trim();
  } catch {
    throw new Error(`${base} and ${head} have no common commit here. In a shallow clone, fetch the history first.`);
  }
}

/** Merge base with the default branch; the head itself (empty diff) when there is none. */
function defaultBase(repo, head) {
  for (const b of ["origin/HEAD", "origin/main", "origin/master", "main", "master"])
    try {
      return mergeBase(repo, b, head);
    } catch {}
  return head;
}

// ---- GitLab merge requests, through glab (its sign-in, any GitLab host)
function originOf(repo) {
  let url;
  try {
    url = git(repo, ["remote", "get-url", "origin"]).trim();
  } catch {
    throw new Error(`${repo} has no origin remote: a merge request needs the GitLab project as origin.`);
  }
  const m = /^(?:([a-z+]+):\/\/)?(?:[^@/]+@)?([^/:]+)(:\d+)?[:/](.+?)(?:\.git)?\/?$/.exec(url);
  if (!m) throw new Error(`Cannot read host/project from origin ${url}.`);
  // The port of an SSH address is not the port of the web address.
  return { host: /^https?$/.test(m[1]) ? m[2] + (m[3] ?? "") : m[2], project: m[4] };
}

export function parseMr(repo, ref) {
  const url = /^https?:\/\/([^/]+)\/(.+?)\/-\/merge_requests\/(\d+)/.exec(String(ref));
  if (url) return { host: url[1], project: url[2], iid: +url[3] };
  const n = /^!?(\d+)$/.exec(String(ref));
  if (n) return { ...originOf(repo), iid: +n[1] };
  throw new Error(`mergeRequest must be an MR URL or number, got "${ref}".`);
}

/** Makes the commit available locally, fetching the ref that holds it. */
function have(repo, commit, ref) {
  try {
    return sha(repo, commit);
  } catch {}
  git(repo, ["fetch", "--quiet", "origin", ref]);
  return sha(repo, commit);
}

function resolveMr(repo, ref) {
  const mr = parseMr(repo, ref);
  const origin = originOf(repo);
  const name = (host) => host.replace(/:\d+$/, "").toLowerCase();
  if (name(mr.host) !== name(origin.host) || mr.project.toLowerCase() !== origin.project.toLowerCase())
    throw new Error(`MR is in ${mr.host}/${mr.project}, but origin of ${repo} is ${origin.host}/${origin.project}.`);
  let j;
  try {
    j = JSON.parse(execFileSync("glab", ["api", "--hostname", mr.host, `projects/${encodeURIComponent(mr.project)}/merge_requests/${mr.iid}`],
      // From home, not the repo: version-manager shims (mise, asdf) may refuse to run in an untrusted repo.
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: homedir() }));
  } catch (e) {
    throw new Error(`glab api failed for ${mr.host} !${mr.iid}: ${(e.stderr || e.message).trim()} (check \`glab auth status\`).`);
  }
  const { base_sha, head_sha, start_sha } = j.diff_refs ?? {};
  if (!head_sha) throw new Error(`MR !${mr.iid} has no diff yet (GitLab is still preparing it). Retry.`);
  return {
    target: { kind: "mergeRequest", mergeRequest: j.web_url, iid: mr.iid, title: j.title, state: j.state, author: j.author?.name, sourceBranch: j.source_branch, targetBranch: j.target_branch, startSha: start_sha },
    // GitLab's own diff_refs: base is the merge base, as the MR's Changes tab shows.
    base: have(repo, base_sha, j.target_branch),
    head: have(repo, head_sha, `refs/merge-requests/${mr.iid}/head`),
  };
}

/**
 * What a board explains, as {target, base, head}:
 * - {kind:"commits", base?, head?}   fixed commits (head default HEAD)
 * - {kind:"worktree", base?}         the checkout as it is, uncommitted work included
 * - {kind:"mergeRequest", mergeRequest: URL | number}   a GitLab MR, pinned at its diff_refs
 * - {kind:"overview", head?}         the code at one commit (default HEAD), with no change: base is the head
 * The diff starts where the head left `base`, so later commits on a parent branch stay out of it.
 */
export function resolveTarget(repo, target = { kind: "worktree" }) {
  if (target.kind === "mergeRequest") return resolveMr(repo, target.mergeRequest);
  const head = sha(repo, target.head ?? "HEAD");
  if (target.kind === "overview") return { target, head, base: head };
  // A base relative to HEAD is pinned: on the next run, HEAD is another commit.
  const from = /^(HEAD|@)(?![\w/-])/.test(target.base ?? "") ? sha(repo, target.base) : target.base;
  return { target: { ...target, base: from }, head, base: from ? mergeBase(repo, from, head) : defaultBase(repo, head) };
}

/** A path as git arguments that match this path only: no pattern, and no files below it. */
const only = (p) => [`:(literal)${p}`, `:(exclude,glob)${p.replace(/[*?[\]\\]/g, "\\$&")}/**`];
const worktree = (b) => b.target.kind === "worktree";
/** git diff of the board's change: base..head, or base..working tree. As text, in git's own format. */
const diff = (b, args, paths = []) =>
  git(b.repositoryPath, ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--submodule=short", ...args,
    b.base, ...(worktree(b) ? [] : [b.head]), "--", ...paths]);
export function changedFiles(b) {
  const stat = diff(b, ["--stat"]).trim();
  const untracked = worktree(b) ? git(b.repositoryPath, ["ls-files", "-z", "--others", "--exclude-standard"]).split("\0").filter(Boolean).join("\n") : "";
  return untracked ? `${stat}\nUntracked, not in the diff (git add -N <file> to include):\n${untracked}` : stat;
}

// ---- anchors: "head/src/a.ts#L10-L20" | "base/..."
const ANCHOR = /^(head|base)\/(.+?)(?:#L(\d+)(?:-L(\d+))?)?$/;

export function parseAnchor(anchor) {
  const m = ANCHOR.exec(anchor);
  if (!m) throw new Error(`Bad reference "${anchor}": use head/<path>#L<a>-L<b>.`);
  const [, side, p, a, b] = m;
  return { side, path: p, start: a ? +a : undefined, end: b ? +b : a ? +a : undefined };
}

/**
 * The text of a file on one side of the change, as git sees it: a tracked path in its exact spelling, and for a
 * symbolic link its target path. So a reference cannot lead outside the repository.
 */
function readSide(board, side, p) {
  if (side === "base" || !worktree(board)) return git(board.repositoryPath, ["cat-file", "blob", `${board[side]}:${p}`]);
  if (git(board.repositoryPath, ["ls-files", "-z", "--", ...only(p)]).split("\0")[0] !== p) throw new Error("not tracked");
  const root = realpathSync(board.repositoryPath), file = path.join(root, p), dir = path.dirname(file);
  if (realpathSync(dir) !== dir) throw new Error("behind a symbolic link");
  return lstatSync(file).isSymbolicLink() ? readlinkSync(file, "utf8") : readFileSync(file, "utf8");
}
const linesOf = (text) => (text ? text.replace(/\n$/, "").split("\n") : []);

/** Throws when the anchor's file or lines do not exist. */
function verifyAnchor(board, anchor) {
  const at = parseAnchor(anchor);
  let count;
  try {
    count = linesOf(readSide(board, at.side, at.path)).length;
  } catch {
    throw new Error(`Reference "${anchor}": ${at.path} is not a ${at.side === "head" && worktree(board) ? "tracked file in the working tree" : `file at ${at.side}`}.`);
  }
  if (at.start !== undefined && (at.start < 1 || at.end > count || at.end < at.start))
    throw new Error(`Reference "${anchor}": lines out of range (file has ${count}).`);
}

// ---- blocks
// The page's own Markdown parser, so a link that passes here is a link there.
const page = createContext({});
runInContext(readFileSync(new URL("../assets/vendor/marked.js", import.meta.url), "utf8"), page);
/** The `code:` links of a text, and the ones that Markdown does not read as links. */
function codeLinks(text) {
  const anchors = [], broken = [];
  page.marked.walkTokens(page.marked.lexer(text), (t) => {
    if (t.type === "link" && t.href.startsWith("code:")) anchors.push(t.href.slice(5));
    if (t.type === "text" && !t.tokens && t.text.includes("](code:")) broken.push(t.text);
  });
  return { anchors, broken };
}

/** Every anchor a block carries, for verification. */
export function anchorsOf(block) {
  switch (block.type) {
    case "markdown": return codeLinks(block.markdown).anchors;
    case "code_peek": return [block.source];
    case "diagram": return [...(block.example?.source ? [block.example.source] : []), ...[...block.nodes, ...(block.edges ?? [])].map((x) => x.source).filter(Boolean), ...(block.steps ?? []).flatMap((s) => s.code ?? [])];
    case "call_stack_diff": return [...(block.base ?? []), ...(block.head ?? [])].map((f) => f.source);
    case "requirements": return block.items.map((i) => i.source);
  }
}

// The fields that the page reads. "!" is required, and not empty; "texts" is a list of strings, "list" of objects.
const FIELDS = {
  section: { title: "text!", children: "list!" },
  markdown: { markdown: "text!" },
  code_peek: { source: "text!", caption: "text" },
  diagram: { title: "text!", example: "object", direction: ["right", "down"], groups: "list", nodes: "list!", edges: "list", steps: "list" },
  example: { input: "text!", note: "text", source: "text" },
  node: { id: "text!", label: "text!", about: "text", tag: "text", kind: ["person", "service", "component", "database", "queue", "external"], body: "texts", source: "text", change: ["added", "modified", "removed"] },
  group: { label: "text!", tag: "text", color: ["sky", "teal", "green", "amber", "coral", "rose", "violet", "neutral"], nodes: "texts!" },
  edge: { from: "text!", to: "text!", label: "text", dashed: "flag", source: "text", change: ["added", "modified", "removed"] },
  step: { label: "text!", caption: "text!", moves: "list", focus: "texts", code: "texts" },
  move: { from: "text!", to: "text!", label: "text", failed: "flag", payload: "data" },
  call_stack_diff: { title: "text!", base: "list", head: "list" },
  frame: { key: "text", parentKey: "text", label: "text!", source: "text!", via: "object", boundary: "text" },
  via: { kind: ["call", "queue", "callback", "rpc"], reason: "text!" },
  requirements: { title: "text", items: "list!" },
  item: { quote: "text!", label: "text!", source: "text!" },
};
const BLOCKS = ["section", "markdown", "code_peek", "diagram", "call_stack_diff", "requirements"];
const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const IS = {
  text: [(v) => typeof v === "string", "a string"],
  flag: [(v) => typeof v === "boolean", "true or false"],
  object: [isObject, "an object"],
  data: [(v) => (typeof v === "string" ? v.trim() !== "" : typeof v === "object"), "a text, an object, or a list"],
  texts: [(v) => Array.isArray(v) && v.every((x) => typeof x === "string"), "a list of strings"],
  list: [(v) => Array.isArray(v) && v.every(isObject), "a list of objects"],
};
/** What is wrong with the fields of one object. */
function badFields(kind, value, name) {
  return Object.entries(FIELDS[kind]).flatMap(([field, type]) => {
    const v = value[field], required = type.at(-1) === "!";
    if (v == null || (required && v.length === 0)) return required ? [`${name} needs ${field}.`] : [];
    const [ok, what] = Array.isArray(type) ? [(x) => type.includes(x), `one of ${type.join(", ")}`] : IS[type.replace("!", "")];
    return ok(v) ? [] : [`${name}: ${field} must be ${what}.`];
  });
}

/** What is wrong with a block, apart from its code references. */
function badShape(b) {
  if (!BLOCKS.includes(b?.type)) return [`Unknown block type "${b?.type}". Types: ${BLOCKS.join(", ")}.`];
  const bad = badFields(b.type, b, b.type);
  const each = (kind, list, name = kind) => (list ?? []).forEach((x, i) => bad.push(...badFields(kind, x, `${name} ${i + 1}`)));
  // Look inside only when the outside holds.
  if (bad.length) return bad;
  if (b.type === "markdown") codeLinks(b.markdown).broken.forEach((t) => bad.push(`not a Markdown link: "${t}". When the path has a space, write [label](<code:...>).`));
  if (b.type === "requirements") each("item", b.items);
  if (b.type === "call_stack_diff") {
    if (!b.base?.length && !b.head?.length) bad.push("call_stack_diff needs frames in base or head.");
    for (const side of ["base", "head"]) {
      each("frame", b[side], `${side} frame`);
      const keys = new Set();
      (b[side] ?? []).forEach((f, i) => {
        if (isObject(f.via)) bad.push(...badFields("via", f.via, `${side} frame ${i + 1} via`));
        if (f.parentKey && !keys.has(f.parentKey)) bad.push(`${side} frame ${i + 1}: parentKey "${f.parentKey}" must be the key of an earlier frame.`);
        if (f.key) keys.add(f.key);
      });
    }
  }
  if (b.type === "diagram") {
    if (b.example) bad.push(...badFields("example", b.example, "example"));
    each("node", b.nodes); each("group", b.groups); each("edge", b.edges); each("step", b.steps);
    (b.steps ?? []).forEach((s, i) => Array.isArray(s.moves) && each("move", s.moves.filter(isObject), `step ${i + 1} move`));
    if (!bad.length) bad.push(...badGraph(b));
  }
  return bad;
}

/** Ids in a diagram that do not fit together. */
function badGraph({ nodes, groups = [], edges = [], steps = [] }) {
  const bad = [], ids = new Set(), grouped = new Set(), joined = new Set();
  if (nodes.length > 40) bad.push("diagram: at most 40 nodes; split it.");
  if (steps?.length > 30) bad.push("diagram: at most 30 steps.");
  for (const n of nodes) { if (ids.has(n.id)) bad.push(`diagram: duplicate node id "${n.id}".`); ids.add(n.id); }
  for (const g of groups ?? []) for (const n of g.nodes) {
    if (!ids.has(n)) bad.push(`group ${g.label}: unknown node "${n}".`);
    if (grouped.has(n)) bad.push(`node "${n}" is in a group twice.`);
    grouped.add(n);
  }
  for (const e of edges ?? []) {
    if (!ids.has(e.from) || !ids.has(e.to)) bad.push(`edge ${e.from}->${e.to}: unknown node.`);
    joined.add(JSON.stringify([e.from, e.to])).add(JSON.stringify([e.to, e.from]));
  }
  (steps ?? []).forEach((s, i) => {
    for (const m of s.moves ?? []) if (!joined.has(JSON.stringify([m.from, m.to]))) bad.push(`step ${i + 1}: move ${m.from}->${m.to} has no edge between them.`);
    for (const f of s.focus ?? []) if (!ids.has(f)) bad.push(`step ${i + 1}: focus on unknown node "${f}".`);
  });
  return bad;
}

/** What an overview cannot hold: it explains the code at one commit, so nothing has an old side. */
function badOverview(b) {
  const bad = anchorsOf(b).filter((a) => a.startsWith("base/")).map((a) => `Reference "${a}": an overview has only head/.`);
  if (b.type === "call_stack_diff" && b.base?.length) bad.push("an overview has no old path: put the frames in head.");
  if (b.type === "diagram") for (const x of [...b.nodes, ...(b.edges ?? [])]) if (x.change) bad.push(`${x.id ? `node ${x.id}` : `edge ${x.from}->${x.to}`}: an overview has no change.`);
  return bad;
}

/** Everything wrong with a block, so a writer can fix it all in one pass. */
function blockProblems(board, block) {
  const bad = badShape(block);
  if (bad.length || block.type === "section") return bad;
  if (board.target.kind === "overview") bad.push(...badOverview(block));
  return [...bad, ...anchorsOf(block).flatMap((a) => { try { verifyAnchor(board, a); return []; } catch (e) { return [e.message]; } })];
}
/** The same for all pages. A page is a section, and only a page is. */
export function problems(board) {
  const bad = [], ids = new Set();
  const look = (b, where, page) => {
    const found = isObject(b) && (b.type === "section") !== page
      ? [page ? "each top-level block is a page: use a section with a title and children." : "a section is a page, so it cannot be inside another one."]
      : blockProblems(board, b);
    if (b?.id != null && ids.has(b.id)) found.push(`id "${b.id}" is used twice: remove it from the new block.`);
    ids.add(b?.id);
    bad.push(...found.map((f) => `${where}: ${f}`));
    if (page && Array.isArray(b?.children)) b.children.forEach((c, i) => look(c, `${where}.children[${i}]`, false));
  };
  board.blocks.forEach((b, i) => look(b, `blocks[${i}]`, true));
  return bad;
}

/** Diagram parts that link no code, or do not say what they do: worth fixing, not fatal. */
export function warnings(block) {
  if (block.type !== "diagram") return [];
  const own = block.nodes.filter((n) => n.kind !== "person" && n.kind !== "external");
  const nodes = own.filter((n) => !n.source).length, silent = own.filter((n) => !n.about).map((n) => n.id);
  const edges = (block.edges ?? []).filter((e) => !e.source).length;
  const steps = (block.steps ?? []).filter((s) => !s.code?.length).length;
  return [
    ...(nodes + edges + steps ? [`diagram "${block.title}": ${nodes} node(s), ${edges} edge(s), ${steps} step(s) link no code. Link every one you can.`] : []),
    ...(silent.length ? [`diagram "${block.title}": no "about" on ${silent.join(", ")}. Say what each part does.`] : []),
  ];
}

// ---- diff views for the UI
/** Changed files with +/- counts, and who wrote the change. */
export function diffStat(board) {
  const files = diff(board, ["--numstat", "-z"]).split("\0").filter(Boolean).map((record) => {
    const [, a, d, p] = /^(\S+)\t(\S+)\t([^]*)$/.exec(record);
    return { path: p, add: +a || 0, del: +d || 0 }; // "-" for a binary file
  });
  return { files, author: board.target.author ?? git(board.repositoryPath, ["log", "-1", "--no-show-signature", "--format=%an", board.head]).trim() };
}

/**
 * The whole file as diff rows: {t: " "|"+"|"-", s: text}. Deleted lines sit where they were.
 * Unchanged text comes back as context only, and a binary change as no rows.
 */
export function fileRows(board, p) {
  const out = diff(board, ["-U1000000"], only(p));
  if (/^Binary files /m.test(out)) return [];
  if (!/^@@ /m.test(out)) // no change to the text: none at all, or the file's mode, or an empty file
    return /^deleted file /m.test(out) ? [] : linesOf(readSide(board, "head", p)).map((s) => ({ t: " ", s }));
  const rows = [];
  let inHunk = false;
  for (const line of out.split("\n")) {
    if (line.startsWith("@@ ")) inHunk = true;
    else if (line.startsWith("diff --git ")) inHunk = false; // a file that became a link comes as two diffs
    else if (inHunk && " +-".includes(line[0] ?? "?")) rows.push({ t: line[0], s: line.slice(1) });
  }
  return rows;
}

// A code change in a git repo, and the blocks that explain it: resolves the target (worktree, commits, GitLab MR),
// verifies code references ("anchors") against it, and cuts the diffs the UI shows.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export const git = (repo, args) =>
  execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] });


const sha = (repo, rev) => git(repo, ["rev-parse", "--verify", `${rev}^{commit}`]).trim();

/** Merge base with the default branch; the head itself (empty diff) when there is none. */
function defaultBase(repo, head) {
  for (const b of ["origin/HEAD", "origin/main", "origin/master", "main", "master"])
    try {
      return git(repo, ["merge-base", b, head]).trim();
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
  const m = /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?([^/:]+)(?::\d+)?[:/](.+?)(?:\.git)?\/?$/.exec(url);
  if (!m) throw new Error(`Cannot read host/project from origin ${url}.`);
  return { host: m[1], project: m[2] };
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
  if (mr.host !== origin.host || mr.project.toLowerCase() !== origin.project.toLowerCase())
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
 */
export function resolveTarget(repo, target = { kind: "worktree" }) {
  switch (target.kind) {
    case "commits": {
      const head = sha(repo, target.head ?? "HEAD");
      return { target: { kind: "commits", base: target.base, head: target.head }, head, base: target.base ? sha(repo, target.base) : defaultBase(repo, head) };
    }
    case "worktree": {
      const head = sha(repo, "HEAD");
      return { target: { kind: "worktree", base: target.base }, head, base: target.base ? sha(repo, target.base) : defaultBase(repo, head) };
    }
    case "mergeRequest":
      return resolveMr(repo, target.mergeRequest);
    default:
      throw new Error(`target.kind must be commits | worktree | mergeRequest, got "${target.kind}".`);
  }
}

const worktree = (b) => b.target.kind === "worktree";
/** git diff arguments for the board's change: base..head, or base..working tree. */
const range = (b) => (worktree(b) ? [b.base] : [b.base, b.head]);
export function changedFiles(b) {
  const stat = git(b.repositoryPath, ["diff", "--stat", ...range(b)]).trim();
  const untracked = worktree(b) ? git(b.repositoryPath, ["ls-files", "--others", "--exclude-standard"]).trim() : "";
  return untracked ? `${stat}\nUntracked, not in the diff (git add -N <file> to include):\n${untracked}` : stat;
}

// ---- anchors: "head/src/a.ts#L10-L20" | "base/..."
const ANCHOR = /^(head|base)\/(.+?)(?:#L(\d+)(?:-L(\d+))?)?$/;

export function parseAnchor(board, anchor) {
  const m = ANCHOR.exec(anchor ?? "");
  if (!m) throw new Error(`Bad anchor "${anchor}": use head/<path>#L<a>-L<b>.`);
  const [, side, p, a, b] = m;
  const rev = side === "head" ? board.head : board.base;
  return { side, rev, path: p, start: a ? +a : undefined, end: b ? +b : a ? +a : undefined };
}

/** File lines at the anchor's revision, and which of them the diff changed. */
export function resolveAnchor(board, anchor) {
  const at = parseAnchor(board, anchor);
  let text;
  try {
    text = at.side === "head" && worktree(board) ? readWorktree(board, at.path) : git(board.repositoryPath, ["show", `${at.rev}:${at.path}`]);
  } catch {
    throw new Error(`Anchor "${anchor}": ${at.path} does not exist at ${at.side}${at.side === "head" && worktree(board) ? " (working tree)" : ""}.`);
  }
  const lines = text.replace(/\n$/, "").split("\n");
  if (at.start && (at.start < 1 || at.end > lines.length || at.end < at.start))
    throw new Error(`Anchor "${anchor}": lines out of range (file has ${lines.length}).`);
  return { ...at, lines, changed: changedLines(board, at) };
}

function readWorktree(board, p) {
  const file = path.resolve(board.repositoryPath, p);
  if (!file.startsWith(board.repositoryPath + path.sep)) throw new Error("outside the repository");
  return readFileSync(file, "utf8");
}

function changedLines(board, at) {
  const diff = git(board.repositoryPath, ["diff", "-U0", ...range(board), "--", at.path]);
  const out = [];
  for (const m of diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    const [s, n] = at.side === "head" ? [+m[3], m[4] ?? 1] : [+m[1], m[2] ?? 1];
    for (let i = 0; i < +n; i++) out.push(s + i);
  }
  return out;
}

// ---- blocks
const TYPES = ["section", "markdown", "code_peek", "diagram", "call_stack_diff", "requirements"];
const COLORS = ["sky", "teal", "green", "amber", "coral", "rose", "violet", "neutral"];
const CHANGES = ["added", "modified", "removed"];
const KINDS = ["person", "service", "component", "database", "queue", "external"];

/** Every anchor a block carries, for verification. */
export function anchorsOf(block) {
  const md = (s) => [...(s ?? "").matchAll(/\]\(code:([^)]+)\)/g)].map((m) => m[1]);
  switch (block.type) {
    case "markdown": return md(block.markdown);
    case "code_peek": return [block.source];
    case "diagram":
      return [
        ...(block.nodes ?? []).map((n) => n.source),
        ...(block.edges ?? []).map((e) => e.source),
        ...(block.steps ?? []).flatMap((s) => s.code ?? []),
        ...md(block.description),
      ].filter(Boolean);
    case "call_stack_diff": return ["base", "head"].flatMap((k) => (block[k] ?? []).flatMap((f) => [f.source, f.callSite].filter(Boolean)));
    case "requirements": return (block.items ?? []).map((i) => i.source);
    default: return [];
  }
}

const must = (ok, msg) => { if (!ok) throw new Error(msg); };

function checkDiagram(b) {
  must(b.title && Array.isArray(b.nodes) && b.nodes.length, "diagram needs title and nodes.");
  must(b.nodes.length <= 40, "diagram: at most 40 nodes; split it.");
  const ids = new Set();
  for (const n of b.nodes) {
    must(n.id && n.label, "diagram node needs id and label.");
    must(!ids.has(n.id), `diagram: duplicate node id "${n.id}".`);
    must(!n.kind || KINDS.includes(n.kind), `node ${n.id}: kind is one of ${KINDS.join("|")}.`);
    must(!n.change || CHANGES.includes(n.change), `node ${n.id}: change is one of ${CHANGES.join("|")}.`);
    ids.add(n.id);
  }
  const grouped = new Set();
  for (const g of b.groups ?? []) {
    must(g.label && Array.isArray(g.nodes), "diagram group needs label and nodes.");
    must(!g.color || COLORS.includes(g.color), `group ${g.label}: color is one of ${COLORS.join("|")}.`);
    for (const n of g.nodes) {
      must(ids.has(n), `group ${g.label}: unknown node "${n}".`);
      must(!grouped.has(n), `node "${n}" is in two groups.`);
      grouped.add(n);
    }
  }
  const edge = new Set();
  for (const e of b.edges ?? []) {
    must(ids.has(e.from) && ids.has(e.to), `edge ${e.from}->${e.to}: unknown node.`);
    must(!e.change || CHANGES.includes(e.change), `edge ${e.from}->${e.to}: change is one of ${CHANGES.join("|")}.`);
    edge.add(`${e.from}>${e.to}`);
  }
  must((b.steps ?? []).length <= 30, "diagram: at most 30 steps.");
  for (const [i, s] of (b.steps ?? []).entries()) {
    must(s.label && s.caption, `step ${i + 1}: needs label (1-2 words) and caption (one sentence).`);
    for (const m of s.moves ?? [])
      must(edge.has(`${m.from}>${m.to}`) || edge.has(`${m.to}>${m.from}`), `step ${i + 1}: move ${m.from}->${m.to} has no edge between them.`);
    for (const f of s.focus ?? []) must(ids.has(f), `step ${i + 1}: focus on unknown node "${f}".`);
  }
}

/** Throws when a block is malformed. */
function checkShape(block) {
  must(TYPES.includes(block?.type), `Unknown block type "${block?.type}". Types: ${TYPES.join(", ")}.`);
  if (block.type === "diagram") checkDiagram(block);
  if (block.type === "code_peek") must(block.source, "code_peek needs source.");
  if (block.type === "requirements")
    for (const it of block.items ?? []) must(it.quote && it.label && it.source, "requirement item needs quote, label, source.");
  if (block.type === "call_stack_diff")
    for (const side of ["base", "head"]) {
      const keys = new Set();
      for (const f of block[side] ?? []) {
        must(f.source && f.label, `call_stack_diff ${side}: frame needs label and source.`);
        must(!f.parentKey || keys.has(f.parentKey), `call_stack_diff ${side}: parentKey "${f.parentKey}" must be an earlier frame.`);
        f.key && keys.add(f.key);
      }
    }
}

export function check(board, block) {
  checkShape(block);
  for (const a of anchorsOf(block)) resolveAnchor(board, a); // throws on unverifiable code refs
  if (block.type === "section") (block.children ?? []).forEach((c) => check(board, c));
}

/** Everything wrong with a block and those in it, so a writer can fix it all in one pass. */
export function problems(board, block, where) {
  const out = [];
  const attempt = (f) => { try { f(); } catch (e) { out.push(`${where}: ${e.message}`); } };
  attempt(() => checkShape(block));
  if (out.length) return out;
  for (const a of anchorsOf(block)) attempt(() => resolveAnchor(board, a));
  if (block.type === "section") (block.children ?? []).forEach((c, i) => out.push(...problems(board, c, `${where}.children[${i}]`)));
  return out;
}

/** Diagram parts that link no code: worth fixing, not fatal. */
export function warnings(block) {
  if (block.type === "section") return (block.children ?? []).flatMap(warnings);
  if (block.type !== "diagram") return [];
  const nodes = block.nodes.filter((n) => !n.source && n.kind !== "person" && n.kind !== "external").length;
  const edges = (block.edges ?? []).filter((e) => !e.source).length;
  const steps = (block.steps ?? []).filter((s) => !s.code?.length).length;
  return nodes + edges + steps ? [`diagram "${block.title}": ${nodes} node(s), ${edges} edge(s), ${steps} step(s) link no code. Link every one you can.`] : [];
}
export function assignIds(board, block) {
  block.id ??= `b${++board.seq}`;
  block.type === "section" && (block.children ??= []).forEach((c) => assignIds(board, c));
  return block;
}

// ---- diff views for the UI
/** Changed files with +/- counts, and who wrote the change. */
export function diffStat(board) {
  const files = git(board.repositoryPath, ["diff", "--numstat", "--no-renames", ...range(board)])
    .trim().split("\n").filter(Boolean)
    .map((l) => {
      const [a, d, p] = l.split("\t");
      return { path: p, add: +a || 0, del: +d || 0, binary: a === "-" };
    });
  const author = board.target.author ?? git(board.repositoryPath, ["log", "-1", "--format=%an", board.head]).trim();
  return { files, add: files.reduce((s, f) => s + f.add, 0), del: files.reduce((s, f) => s + f.del, 0), author };
}

/**
 * The whole file as diff rows: {t: " "|"+"|"-", o: old line, n: new line, s: text}.
 * Deleted lines sit where they were; an unchanged file comes back as context only.
 */
export function fileRows(board, p) {
  const diff = git(board.repositoryPath, ["diff", "--no-renames", "-U1000000", ...range(board), "--", p]);
  if (!diff.trim()) {
    const text = worktree(board) ? readWorktree(board, p) : git(board.repositoryPath, ["show", `${board.head}:${p}`]);
    return text.replace(/\n$/, "").split("\n").map((s, i) => ({ t: " ", o: i + 1, n: i + 1, s }));
  }
  const rows = [];
  let o = 0, n = 0, inHunk = false;
  for (const line of diff.split("\n")) {
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (h) { o = +h[1]; n = +h[2]; inHunk = true; continue; }
    if (!inHunk || line.startsWith("\\")) continue;
    const t = line[0];
    if (t === " ") rows.push({ t, o: o++, n: n++, s: line.slice(1) });
    else if (t === "-") rows.push({ t, o: o++, n: null, s: line.slice(1) });
    else if (t === "+") rows.push({ t, o: null, n: n++, s: line.slice(1) });
  }
  return rows;
}

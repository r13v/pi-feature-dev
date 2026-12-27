#!/usr/bin/env node
// recap.mjs start <recap.json> [--repo dir] [--title text] [--mr url|number | --base rev [--head rev] | --overview [--head rev]]
// recap.mjs build <recap.json> [out.html]
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { anchorsOf, changedFiles, diffStat, fileRows, git,
  parseAnchor, problems, repositoryName, resolveTarget, warnings } from "./change.mjs";

const USAGE = `usage:
  recap.mjs start <recap.json> [--repo dir] [--title text]
                 [--mr url|number | --base rev [--head rev] | --overview [--head rev]]
  recap.mjs build <recap.json> [out.html]`;
const MAX_FILE = 1 << 20;
const asset = (name) => readFileSync(new URL(`../assets/${name}`, import.meta.url), "utf8");
// One scope, in this order.
const SCRIPTS = ["vendor/preact-htm.js", "vendor/dagre.js", "vendor/marked.js", "vendor/highlight.js",
  "state.js", "ui.js", "notes.js", "code.js", "diagram.js", "blocks.js", "app.js"];

/** Pins the change, or the commit, that the board explains. Run again to follow new commits: the blocks stay. */
function start(file, o) {
  const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  const repo = git(path.resolve(o.repo ?? old?.repositoryPath ?? "."), ["rev-parse", "--show-toplevel"]).trim();
  if (o.mr && (o.base || o.head)) throw new Error("--mr sets base and head itself.");
  if (o.overview && (o.mr || o.base)) throw new Error("--overview explains one commit: it takes only --head.");
  const want = o.mr ? { kind: "mergeRequest", mergeRequest: o.mr }
    : o.overview ? { kind: "overview", head: o.head }
    : o.head ? { kind: "commits", base: o.base, head: o.head }
    : o.base || !old ? { kind: "worktree", base: o.base }
    : old.target;
  const { target, base, head } = resolveTarget(repo, want);
  const board = {
    id: old?.id ?? randomUUID().slice(0, 8), title: o.title ?? old?.title ?? target.title ?? "",
    repositoryPath: repo, target, base, head, blocks: old?.blocks ?? [],
  };
  if (old?.prompts) board.prompts = old.prompts;
  if (old?.seq) board.seq = old.seq;
  writeFileSync(file, `${JSON.stringify(board, null, 2)}\n`);
  if (target.kind === "overview") {
    const dirty = git(repo, ["status", "--porcelain"]).trimEnd();
    const since = old?.target.kind === "overview" && old.head !== head ? `\nChanged since the last run: git -C ${repo} diff ${old.head} ${head}` : "";
    console.log(`${file}: overview at ${head}\nRead the code at this commit: git -C ${repo} show ${head}:<path>${since}${dirty && `\n\nUncommitted, not in the overview:\n${dirty}`}`);
    return;
  }
  const range = target.kind === "worktree" ? base : `${base} ${head}`;
  console.log(`${file}: ${target.kind}, base ${base}, head ${head}\nRead the change: git -C ${repo} diff ${range}\n\n${changedFiles(board) || "No changes: the target is wrong."}`);
}

/** A file as its diff rows: `t` has one mark per row, `s` the text of each. */
function contents(board, p) {
  const rows = fileRows(board, p);
  if (!rows.length || rows.some((r) => r.s.includes("\0"))) return { error: "Binary or empty file." };
  if (rows.reduce((n, r) => n + r.s.length, 0) > MAX_FILE) return { error: "This file is over 1 MB and was left out. Open it in the repository." };
  return { t: rows.map((r) => r.t).join(""), s: rows.map((r) => r.s) };
}

const inScript = (s) => s.replace(/<(?=\/script|!--)/gi, "\\x3c");
function page(title, data) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</title>
<style>
${asset("page.css")}</style>
</head>
<body>
<div id="root"></div>
<!--
${asset("THIRD_PARTY_NOTICES.txt").replace(/--/g, "- -")}-->
<script type="application/json" id="recap-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
${SCRIPTS.map((s) => `<script>\n${inScript(asset(s))}</script>`).join("\n")}
</body>
</html>
`;
}

function build(file, out = file.replace(/\.json$/, "") + ".html") {
  const board = JSON.parse(readFileSync(file, "utf8"));
  const bad = [];
  if (typeof board.title !== "string" || !board.title) bad.push("title: missing.");
  if (!Array.isArray(board.blocks) || !board.blocks.length) bad.push("blocks: must be a list with at least one page.");
  if (board.prompts != null && !(Array.isArray(board.prompts) && board.prompts.every((p) => typeof p === "string"))) bad.push("prompts: must be a list of strings.");
  if (Array.isArray(board.blocks)) bad.push(...problems(board));
  if (bad.length) throw new Error(`${file} has ${bad.length} problem(s):\n${bad.map((b) => `- ${b}`).join("\n")}`);

  // Ids stay with their blocks, and none is used again: the reader's comments point at them.
  const blocks = board.blocks.flatMap((page) => [page, ...page.children]);
  board.seq = Math.max(board.seq ?? 0, ...blocks.map((b) => +/^b(\d+)$/.exec(b.id ?? "")?.[1] || 0));
  for (const b of blocks) b.id ??= `b${++board.seq}`;
  writeFileSync(file, `${JSON.stringify(board, null, 2)}\n`);

  const parts = board.blocks.flatMap((page) => page.children);
  const meta = diffStat(board), covered = [...new Set(parts.flatMap(anchorsOf).map((a) => parseAnchor(a).path))];
  // An overview has no changed files: its list is the files that it points at.
  if (board.target.kind === "overview") meta.files = covered.map((p) => ({ path: p, add: 0, del: 0 }));
  const paths = new Set([...meta.files.map((f) => f.path), ...covered]);
  const { prompts, seq, repositoryPath, ...rest } = board;
  const html = page(board.title, {
    // The reader needs the repository's name, not where it is on this machine.
    board: { ...rest, repository: repositoryName(repositoryPath) },
    meta, covered, prompts: prompts ?? [], files: Object.fromEntries([...paths].map((p) => [p, contents(board, p)])),
  });
  writeFileSync(out, html);
  for (const w of parts.flatMap(warnings)) console.log(`warning: ${w}`);
  console.log(`${path.resolve(out)} (${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB, ${paths.size} files of code inside)`);
}

try {
  const { values, positionals: [cmd, file, out] } = parseArgs({
    allowPositionals: true,
    options: { repo: { type: "string" }, title: { type: "string" }, mr: { type: "string" }, base: { type: "string" }, head: { type: "string" }, overview: { type: "boolean" } },
  });
  if (!file || !["start", "build"].includes(cmd)) throw new Error(USAGE);
  cmd === "start" ? start(file, values) : build(file, out);
} catch (e) {
  console.error((e.stderr || e.message).trim());
  process.exit(1);
}

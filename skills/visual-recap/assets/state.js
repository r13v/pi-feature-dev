// The recap's data and the page's state. These are plain scripts that share one scope, in the order recap.mjs lists them.
const { html, render, useState, useEffect, useLayoutEffect, useMemo, useRef, useReducer } = htmPreact;

/** {board, meta, covered: [paths], files: {path: {t, s} | {error}}, prompts}: written by recap.mjs. */
const DATA = JSON.parse(document.getElementById("recap-data").textContent);
const BOARD = DATA.board;
/** The page explains the code at one commit, and not a change. */
const OVERVIEW = BOARD.target.kind === "overview";

/** Null in a viewer that isolates the page, such as a sandboxed frame: reading the property throws there. */
const STORAGE = (() => { try { return localStorage; } catch { return null; } })();
/** A list kept in this browser; without storage, it lasts as long as the page. */
const savedList = (key) => JSON.parse(STORAGE?.getItem(key) ?? "[]");

/** A value that components re-render on. */
function store(value) {
  const subs = new Set();
  return {
    get: () => value,
    set(next) { value = next; [...subs].forEach((f) => f()); },
    use() {
      const [, tick] = useReducer((n) => n + 1, 0);
      useLayoutEffect(() => { subs.add(tick); return () => subs.delete(tick); }, []);
      return value;
    },
  };
}

// ---- where the reader is, in the URL hash: page and zoom are block ids, file is a path, at is an anchor
const NAV_KEYS = ["page", "zoom", "file", "at"];
const readNav = () => { const q = new URLSearchParams(location.hash.slice(1)); return Object.fromEntries(NAV_KEYS.map((k) => [k, q.get(k)])); };
const nav = store(readNav());
addEventListener("popstate", () => nav.set(readNav()));
function go(change) {
  const next = { ...nav.get(), ...change };
  // Not pushState: a page inside a frame's srcdoc may not call it.
  location.hash = new URLSearchParams(NAV_KEYS.filter((k) => next[k]).map((k) => [k, next[k]]));
  nav.set(next);
}
const openCode = (path, at = null) => go({ file: path, at });

// ---- the open part of a diagram, {block, node} or null: it takes the place of the step, so going to a step closes it
const partAt = store(null);
const closePart = (block) => { if (partAt.get()?.block === block) partAt.set(null); };

// ---- the current step of each stepped block, shared by the page and the code walk
const stepAt = store({});
const setStep = (id, i) => { closePart(id); stepAt.set({ ...stepAt.get(), [id]: i }); };
const useStep = (id) => stepAt.use()[id] ?? 0;

// ---- the shown side of a call stack: AFTER, unless there is only a BEFORE
const sideAt = store({});
const setSide = (id, side) => sideAt.set({ ...sideAt.get(), [id]: side });
const useSide = (b) => sideAt.use()[b.id] ?? (b.type === "call_stack_diff" && !b.head?.length ? "base" : "head");

/** Every stepped visual walks through code the same way: [{label, caption, code: [anchors]}]. */
function stepsOf(b, side) {
  if (b.type === "diagram")
    return b.steps?.length ? b.steps.map((s) => ({ label: s.label, caption: s.caption, code: s.code ?? [] }))
      : b.nodes.filter((n) => n.source).map((n) => ({ label: n.label, caption: n.label, code: [n.source] }));
  if (b.type === "call_stack_diff")
    return (b[side] ?? []).map((f) => ({ label: f.label.replace(/\(.*$/, ""), caption: f.via?.reason ? `${f.label} → ${f.via.reason}` : f.label, code: [f.source] }));
  return b.items.map((it) => ({ label: it.label.replace(/\(.*$/, ""), caption: `“${it.quote}”`, code: [it.source] }));
}
/** The block with steps that has this id. A saved comment or an old URL can name one that is gone. */
const stepped = (id) => BOARD.blocks.flatMap((page) => page.children).find((b) => b.id === id && ["diagram", "call_stack_diff", "requirements"].includes(b.type));

// ---- code
function parseAnchor(a) {
  const m = /^(head|base)\/(.+?)(?:#L(\d+)(?:-L(\d+))?)?$/.exec(a);
  return m && { side: m[1], path: m[2], start: m[3] ? +m[3] : null, end: +(m[4] ?? m[3] ?? 0) || null };
}
const memo = (f) => { const seen = new Map(); return (k) => (seen.has(k) || seen.set(k, f(k)), seen.get(k)); };
/** A file's diff rows, [{t: " " | "+" | "-", o: old line, n: new line, s: text}], or an Error. */
const rowsOf = memo((path) => {
  const f = DATA.files[path];
  if (!f || f.error) return new Error(f?.error ?? "Not included in this file.");
  let o = 0, n = 0;
  return f.s.map((s, i) => ({ t: f.t[i], o: f.t[i] === "+" ? null : ++o, n: f.t[i] === "-" ? null : ++n, s }));
});
/** The rows of an anchor, as [from, to]; deletions right after it belong to it. */
function spanOf(rows, a) {
  if (!a.start) return [0, rows.length - 1];
  const key = a.side === "head" ? "n" : "o";
  const from = rows.findIndex((r) => r[key] === a.start);
  let to = rows.findLastIndex((r) => r[key] === a.end);
  while (to >= 0 && rows[to + 1] && rows[to + 1][key] == null) to++;
  return [from, to];
}
/** Whether a reference that a reader typed leads anywhere. The build has checked the others. */
function resolves(anchor) {
  const a = parseAnchor(anchor);
  if (!a || !DATA.files[a.path]) return false;
  const rows = rowsOf(a.path);
  return rows instanceof Error || !a.start || (a.start <= a.end && !spanOf(rows, a).includes(-1));
}
const count = (rows, t) => rows.filter((r) => r.t === t).length;

// ---- review comments, kept in this browser and copied out as Markdown
// {id, body, place}, where place is one of
//   {kind: "line", path, side, line, text}   {kind: "step", block, side, title, step, label, code}
//   {kind: "text", page, title, quote}       {kind: "all"}
const NOTES_KEY = `recap:notes:${BOARD.id}:${BOARD.head}`;
const notes = store(savedList(NOTES_KEY));
function saveNotes(list) {
  STORAGE?.setItem(NOTES_KEY, JSON.stringify(list)); // first: when storage fails, the save must fail
  notes.set(list);
}
const addNote = (place, body) => saveNotes([...notes.get(), { id: `${Date.now()}-${Math.random()}`, body, place }]);
const editNote = (id, body) => saveNotes(notes.get().map((n) => (n.id === id ? { ...n, body } : n)));
const deleteNote = (id) => saveNotes(notes.get().filter((n) => n.id !== id));
const lineText = (path, side, line) => { const rows = rowsOf(path); return rows instanceof Error ? undefined : rows.find((r) => (side === "head" ? r.n : r.o) === line)?.s; };
/** What the comment was left on is no longer the same: the working tree or the recap moved on. */
function outdated(p) {
  if (p.kind === "line") return lineText(p.path, p.side, p.line) !== p.text;
  if (p.kind !== "step") return false;
  const b = stepped(p.block);
  return !b || stepsOf(b, p.side)[p.step - 1]?.label !== p.label;
}

/** Text being written, by box: a closed box or a step change does not lose it. */
const drafts = store({});

const fence = (text) => { const f = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1))); return `${f}\n${text}\n${f}`; };
function codeLink({ side, path, start, end }) {
  const lines = start ? (end && end !== start ? `${start}-${end}` : `${start}`) : "";
  const label = `\`${path}${lines && `:${lines}`}${side === "base" ? " (base)" : ""}\``;
  if (BOARD.target.kind !== "mergeRequest") return label;
  const project = BOARD.target.mergeRequest.split("/-/")[0];
  return `[${label}](${project}/-/blob/${side === "base" ? BOARD.base : BOARD.head}/${path.split("/").map(encodeURIComponent).join("/")}${lines && `#L${lines}`})`;
}
const stepName = (p) => `${p.title}${p.side === "base" ? " (BEFORE)" : ""} → ${p.step}. ${p.label}`;
function placeMarkdown(p) {
  if (p.kind === "line") return `**${codeLink({ side: p.side, path: p.path, start: p.line })}**${p.text?.trim() ? `\n\n${fence(p.text.trim())}` : ""}`;
  if (p.kind === "step") return [`**${stepName(p)}**`, p.code.map((a) => codeLink(parseAnchor(a))).join(", ")].filter(Boolean).join("\n");
  if (p.kind === "text") return `**${p.title}**\n\n${p.quote.split("\n").map((l) => `> ${l}`).join("\n")}`;
  return "";
}
const noteMarkdown = (n) => [placeMarkdown(n.place), n.body].filter(Boolean).join("\n\n");
const REVISION = BOARD.target.kind === "mergeRequest" ? `!${BOARD.target.iid} · ${BOARD.head.slice(0, 7)}`
  : OVERVIEW ? BOARD.head.slice(0, 7)
  : `${BOARD.base.slice(0, 7)}..${BOARD.target.kind === "worktree" ? "worktree" : BOARD.head.slice(0, 7)}`;
const notesMarkdown = (list) => `**${BOARD.title}** (${REVISION})\n\n${list.map((n, i) => {
  const mark = `${i + 1}. `;
  return `---\n\n${mark}${noteMarkdown(n).replace(/\n(?=.)/g, `\n${" ".repeat(mark.length)}`)}`;
}).join("\n\n")}\n`;

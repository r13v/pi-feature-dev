// Diffs: highlighted rows, comments under their lines, unchanged code folded.

const NAMES = { dockerfile: "dockerfile", makefile: "makefile", "cmakelists.txt": "cmake", "nginx.conf": "nginx" };
const EXTENSIONS = { mts: "typescript", cts: "typescript", vue: "xml", svelte: "xml", zsh: "bash", jsonc: "json", json5: "json" };
function languageOf(path) {
  const name = path.split("/").pop().toLowerCase(), ext = name.split(".").pop();
  const lang = NAMES[name] ?? EXTENSIONS[ext] ?? ext;
  return hljs.getLanguage(lang) ? lang : null;
}
/** Splits highlighted HTML into lines; a span open at a line end is closed there and opened again. */
function splitLines(markup) {
  const open = [];
  return markup.split("\n").map((line) => {
    const before = open.join("");
    for (const [tag] of line.matchAll(/<span[^>]*>|<\/span>/g)) tag === "</span>" ? open.pop() : open.push(tag);
    return before + line + "</span>".repeat(open.length);
  });
}
const MAX_HIGHLIGHT = 400_000;
/** Each row's HTML. Both sides are highlighted whole, so a comment or string across lines stays one. */
const markupOf = memo((path) => {
  const rows = rowsOf(path), lang = languageOf(path);
  const side = (skip) => {
    const text = rows.filter((r) => r.t !== skip).map((r) => r.s).join("\n");
    return lang && text.length < MAX_HIGHLIGHT ? splitLines(hljs.highlight(text, { language: lang, ignoreIllegals: true }).value) : null;
  };
  const before = count(rows, "-") ? side("+") : null, after = side("-");
  return rows.map((r) => (r.t === "-" ? before?.[r.o - 1] : after?.[r.n - 1]) ?? escapeHtml(r.s));
});

/** Rows [from, to] of a file. `fold` hides unchanged runs; `mark` is a span to select. */
function Diff({ path, from, to, fold = false, mark = null, comments = true }) {
  const rows = rowsOf(path), markup = markupOf(path);
  const [draft, setDraft] = useState(null);
  const [opened, setOpened] = useState([]); // unfolded runs, by their last row
  const at = (r) => (r.t === "-" ? { side: "base", line: r.o } : { side: "head", line: r.n });
  const same = (p, r) => { const a = at(r); return p.side === a.side && p.line === a.line; };
  const here = comments ? notes.use().filter((n) => n.place.kind === "line" && n.place.path === path && !outdated(n.place)) : [];

  const shown = useMemo(() => {
    const changed = rows.some((r) => r.t !== " ");
    if (!fold || (!changed && !mark)) return null;
    const keep = new Uint8Array(rows.length);
    rows.forEach((r, i) => { if (r.t !== " " || (mark && i >= mark[0] && i <= mark[1])) keep.fill(1, Math.max(0, i - 3), i + 4); });
    return keep;
  }, [path, fold, mark?.[0], mark?.[1]]);

  const out = [];
  for (let i = from; i <= to; i++) {
    const r = rows[i];
    if (shown && !shown[i]) {
      let end = i;
      while (end < to && !shown[end + 1]) end++;
      if (end > i && !opened.includes(end) && !here.some((n) => rows.slice(i, end + 1).some((x) => same(n.place, x)))) {
        const last = end;
        out.push(html`<tr key=${`f${i}`} class="fold"><td colspan="2"><button onClick=${() => setOpened([...opened, last])}>⋯ ${end - i + 1} unchanged lines</button></td></tr>`);
        i = end;
        continue;
      }
    }
    const marked = mark && i >= mark[0] && i <= mark[1];
    out.push(html`<tr key=${i} class="${r.t === "+" ? "add" : r.t === "-" ? "del" : ""} ${marked ? "marked" : ""}">
      <td class="ln">${comments ? html`<button title="Comment on this line" onClick=${() => setDraft(i)}>${r.n ?? r.o}</button>` : r.n ?? r.o}</td>
      <td class="tx" dangerouslySetInnerHTML=${{ __html: markup[i] || " " }} />
    </tr>`);
    const under = here.filter((n) => same(n.place, r));
    if (under.length || draft === i) {
      const { side, line } = at(r);
      out.push(html`<tr key=${`n${i}`} class="notes"><td colspan="2"><div>
        ${under.map((n) => html`<${NoteView} key=${n.id} note=${n} />`)}
        ${draft === i && html`<${Composer} draft=${`${side}/${path}#L${line}`} focus placeholder=${`Comment on line ${line}…`} onSend=${(body) => addNote({ kind: "line", path, side, line, text: r.s }, body)} onDone=${() => setDraft(null)} onCancel=${() => setDraft(null)} />`}
      </div></td></tr>`);
    }
  }
  return html`<div class="diff"><table><tbody>${out}</tbody></table></div>`;
}

/** An anchor's lines, with some context. */
function Excerpt({ anchor, context = 2, caption, comments = true }) {
  const a = parseAnchor(anchor), rows = rowsOf(a.path);
  if (rows instanceof Error) return html`<div class="excerpt"><p class="error">${a.path}: ${rows.message}</p></div>`;
  const [from, to] = spanOf(rows, a), inside = rows.slice(from, to + 1);
  return html`<div class="excerpt">
    <button class="head" onClick=${() => openCode(a.path, anchor)}>
      ${!OVERVIEW && html`<span class="side ${a.side}">${a.side}</span>`}<span class="cut">${a.path}${a.start ? `#L${a.start}-${a.end}` : ""}</span><${Counts} add=${count(inside, "+")} del=${count(inside, "-")} />
    </button>
    ${caption && html`<p class="caption">${caption}</p>`}
    <${Diff} path=${a.path} from=${Math.max(0, from - context)} to=${Math.min(rows.length - 1, to + context)} comments=${comments} />
  </div>`;
}

/** The whole file, scrolled to the anchor. */
function FileView({ path, at }) {
  const root = useRef(), rows = rowsOf(path), a = at && parseAnchor(at);
  useLayoutEffect(() => { root.current?.querySelector("tr.marked")?.scrollIntoView({ block: "center" }); }, [path, at]);
  if (rows instanceof Error) return html`<p class="error pad">${rows.message}</p>`;
  return html`<div ref=${root}><${Diff} key=${path} path=${path} from=${0} to=${rows.length - 1} fold=${!OVERVIEW} mark=${a?.start ? spanOf(rows, a) : null} /></div>`;
}

// ---- code references in prose: hover shows the lines, a click opens the file
const hover = store(null);
let hoverTimer;
const refUnder = (e) => e.target.closest?.("a[data-anchor]");
document.addEventListener("mouseover", (e) => {
  const a = refUnder(e);
  if (e.target.closest?.(".hover")) return clearTimeout(hoverTimer);
  if (!a && !hover.get()) return clearTimeout(hoverTimer);
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => {
    if (!a?.isConnected) return hover.set(null);
    const r = a.getBoundingClientRect();
    hover.set({ anchor: a.dataset.anchor, x: r.left, top: r.top, bottom: r.bottom });
  }, 250);
});
document.addEventListener("click", (e) => {
  const a = refUnder(e);
  if (!a) return;
  e.preventDefault();
  clearTimeout(hoverTimer); hover.set(null);
  openCode(parseAnchor(a.dataset.anchor).path, a.dataset.anchor);
});
function HoverCard() {
  const h = hover.use();
  if (!h) return null;
  const below = h.bottom < innerHeight * 0.6;
  return html`<div class="hover" style=${{ left: Math.min(h.x, innerWidth - 640), ...(below ? { top: h.bottom + 6 } : { bottom: innerHeight - h.top + 6 }) }}>
    <${Excerpt} anchor=${h.anchor} context=${1} comments=${false} />
  </div>`;
}

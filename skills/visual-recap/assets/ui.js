// Small shared parts: icons, Markdown, the comment box, a splitter.

const ICONS = {
  "play": '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  "pause": '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
  "chevron-left": '<path d="m15 18-6-6 6-6"/>',
  "chevron-right": '<path d="m9 18 6-6-6-6"/>',
  "copy": '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  "check": '<path d="M20 6 9 17l-5-5"/>',
  "message-square": '<path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/>',
  "message-square-plus": '<path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/><path d="M12 8v6"/><path d="M9 11h6"/>',
  "file-diff": '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M9 10h6"/><path d="M12 13V7"/><path d="M9 17h6"/>',
  "layout-panel-left": '<rect width="7" height="18" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/>',
  "bot": '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  "arrow-left": '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  "git-branch": '<path d="M15 6a9 9 0 0 0-9 9V3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/>',
  "git-pull-request": '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" x2="6" y1="9" y2="21"/>',
  "x": '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  "maximize-2": '<path d="M15 3h6v6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/><path d="M9 21H3v-6"/>',
  "database": '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
  "list-ordered": '<path d="M11 5h10"/><path d="M11 12h10"/><path d="M11 19h10"/><path d="M4 4h1v5"/><path d="M4 9h2"/><path d="M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02"/>',
  "user": '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
};

const Icon = ({ name, size = 14, class: c }) => html`<svg class="icon ${c ?? ""}" width=${size} height=${size} viewBox="0 0 24 24" dangerouslySetInnerHTML=${{ __html: ICONS[name] }} />`;

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Raw HTML shows as text, and a link goes to the web or to code: the text can quote anything from the repository.
marked.use({
  gfm: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    image: ({ text, href }) => escapeHtml(text || href),
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (href.startsWith("code:")) return resolves(href.slice(5)) ? `<a class="ref" href="#" data-anchor="${escapeHtml(href.slice(5))}">${text}</a>` : text;
      return /^https?:\/\//.test(href) ? `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer">${text}</a>` : text;
    },
  },
});
const Markdown = ({ text, class: c }) => {
  const out = useMemo(() => marked.parse(text), [text]);
  return html`<div class=${c} dangerouslySetInnerHTML=${{ __html: out }} />`;
};

const Counts = ({ add, del }) => html`<span class="counts">${add > 0 && html`<i class="add">+${add}</i>`}${del > 0 && html`<i class="del">−${del}</i>`}</span>`;

/** ⌘/Ctrl+Enter saves, Esc cancels. `draft` names the box, so that it opens with the text it had. */
function Composer({ draft, onSend, onDone, onCancel, initial = "", placeholder, focus = false }) {
  const body = drafts.use()[draft] ?? initial;
  const setBody = (text) => drafts.set({ ...drafts.get(), [draft]: text });
  const [error, setError] = useState(null);
  const box = useRef();
  useEffect(() => { if (focus) box.current.focus({ preventScroll: true }); }, []);
  const send = () => {
    if (!body.trim()) return;
    try { onSend(body.trim()); } catch (e) { return setError(`Not saved: ${e.message}`); }
    setBody(undefined); setError(null); onDone?.();
  };
  const cancel = onCancel && (() => { setBody(undefined); onCancel(); });
  const key = (e) => {
    e.stopPropagation();
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
    if (e.key === "Escape") cancel?.();
  };
  return html`<div class="composer">
    <textarea ref=${box} rows=${body ? 3 : 1} value=${body} placeholder=${placeholder} onInput=${(e) => setBody(e.target.value)} onKeyDown=${key} />
    ${(body || onCancel) && html`<div class="row">
      <button class="primary" disabled=${!body.trim()} onClick=${send}>Comment</button>
      ${onCancel && html`<button class="quiet" onClick=${cancel}>Cancel</button>`}
      <span class="hint">⌘↵</span>
    </div>`}
    ${error && html`<p class="error">${error}</p>`}
  </div>`;
}

/** Not navigator.clipboard: a viewer that shows the page in a frame blocks it. */
function copyText(text) {
  const box = document.createElement("textarea"), before = document.activeElement;
  box.value = text;
  box.style.cssText = "position: fixed; top: 0; opacity: 0";
  document.body.append(box);
  box.select();
  const copied = document.execCommand("copy");
  box.remove();
  before?.focus({ preventScroll: true });
  return copied;
}
/** Copies when clicked, and says whether it did. */
function CopyButton({ text, label = "Copy", class: c }) {
  const [done, setDone] = useState(null);
  useEffect(() => { if (done) { const t = setTimeout(() => setDone(null), 2000); return () => clearTimeout(t); } }, [done]);
  const copy = () => setDone(copyText(text()) ? "Copied" : "Not copied");
  return html`<button class=${c} onClick=${copy}><${Icon} name=${done === "Copied" ? "check" : "copy"} size=${12} /> ${done ?? label}</button>`;
}

/** Drag to resize the panel before it (or after it, with `flip`). Sizes are percent of the parent. */
function Splitter({ size, setSize, min, max, flip, label }) {
  const down = (e) => {
    e.preventDefault();
    const bar = e.currentTarget, box = bar.parentElement.getBoundingClientRect();
    bar.setPointerCapture(e.pointerId);
    bar.onpointermove = (m) => { const p = ((m.clientX - box.left) / box.width) * 100; setSize(Math.max(min, Math.min(max, flip ? 100 - p : p))); };
    bar.onpointerup = () => { bar.onpointermove = null; };
  };
  const key = (e) => { const d = { ArrowLeft: -2, ArrowRight: 2 }[e.key]; if (d) setSize(Math.max(min, Math.min(max, size + (flip ? -d : d)))); };
  return html`<div class="splitter" role="separator" aria-orientation="vertical" aria-label=${label} aria-valuenow=${Math.round(size)} tabindex="0" onPointerDown=${down} onKeyDown=${key} />`;
}

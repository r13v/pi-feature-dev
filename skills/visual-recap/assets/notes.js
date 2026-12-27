// Review comments on the page: under code lines, on steps, on selected text, and on the whole change.

function NoteView({ note, where = false }) {
  const [editing, setEditing] = useState(false);
  const p = note.place;
  const open = () => {
    if (p.kind === "line") openCode(p.path, `${p.side}/${p.path}#L${p.line}`);
    if (p.kind === "step") { setSide(p.block, p.side); setStep(p.block, p.step - 1); go({ zoom: p.block }); }
    if (p.kind === "text") go({ page: p.page, zoom: null });
  };
  return html`<div class="note" data-note>
    ${where && p.kind !== "all" && html`<button class="where" onClick=${open}>
      <span class="cut">${p.kind === "line" ? `${p.path}:${p.line}` : p.kind === "step" ? stepName(p) : `“${p.quote}”`}</span>
      ${outdated(p) && html`<span class="tag" title="Changed since the comment">outdated</span>`}
    </button>`}
    ${editing
      ? html`<${Composer} draft=${note.id} focus initial=${note.body} placeholder="Comment…" onSend=${(body) => editNote(note.id, body)} onDone=${() => setEditing(false)} onCancel=${() => setEditing(false)} />`
      : html`<${Markdown} class="body" text=${note.body} />
        <div class="actions">
          <${CopyButton} text=${() => noteMarkdown(note)} />
          <button onClick=${() => setEditing(true)}>Edit</button>
          <button class="delete" onClick=${() => deleteNote(note.id)}>Delete</button>
        </div>`}
  </div>`;
}

function CopyAll() {
  const list = notes.use();
  return list.length > 0 && html`<${CopyButton} class="primary copy-all" text=${() => notesMarkdown(list)} label=${`Copy ${list.length} comment${list.length > 1 ? "s" : ""}`} />`;
}

function NotesPanel() {
  const list = notes.use();
  return html`<div class="notes-panel">
    <${Composer} draft="all" placeholder=${`Comment on the whole ${OVERVIEW ? "overview" : "change"}…`} onSend=${(body) => addNote({ kind: "all" }, body)} />
    ${!STORAGE && html`<p class="unsaved">This viewer cannot save comments. Copy them before you close the page, or open the file in a browser.</p>`}
    ${list.map((n) => html`<${NoteView} key=${n.id} note=${n} where />`)}
    ${!list.length && html`<p class="dim">Click a line number in the code, select text on a page, or use the comment button of a step. ${STORAGE && "Comments stay in this browser. "}Copy them into a merge request or to your agent.</p>`}
  </div>`;
}

function StepNotes({ block, side, title, steps, i }) {
  const step = steps[i], here = `${block}/${side}/${i}`;
  const [open, setOpen] = useState(null);
  const list = notes.use().filter(({ place: p }) => p.kind === "step" && p.block === block && p.side === side && p.step === i + 1 && p.label === step.label);
  return html`<div class="step-notes">
    ${list.map((n) => html`<${NoteView} key=${n.id} note=${n} />`)}
    ${open === here
      ? html`<${Composer} key=${here} draft=${here} focus placeholder=${`Comment on “${step.label}”…`} onSend=${(body) => addNote({ kind: "step", block, side, title, step: i + 1, label: step.label, code: step.code }, body)} onDone=${() => setOpen(null)} onCancel=${() => setOpen(null)} />`
      : html`<button class="quiet" onClick=${() => setOpen(here)}><${Icon} name="message-square-plus" size=${13} /> Comment on this step</button>`}
  </div>`;
}

/** Select text on the page to comment on it. `root` is positioned, and holds the text. */
function SelectionNote({ root, page, title }) {
  const [at, setAt] = useState(null);
  const [writing, setWriting] = useState(false);
  const box = useRef();
  const close = () => { setAt(null); setWriting(false); };
  const busy = useRef(false);
  busy.current = writing;
  useEffect(() => {
    const up = (e) => {
      if (busy.current || box.current?.contains(e.target)) return;
      // After the click has settled: a plain click clears the selection.
      setTimeout(() => {
        const s = getSelection(), quote = s.toString().trim(), node = s.anchorNode;
        const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
        if (!quote || !root.current?.contains(el) || el.closest("[data-note], textarea, .diff")) return close();
        const r = s.getRangeAt(0).getBoundingClientRect(), o = root.current.getBoundingClientRect();
        setAt({ quote, left: Math.max(0, Math.min(r.left - o.left, o.width - 360)), top: r.bottom - o.top + 6 });
      });
    };
    document.addEventListener("mouseup", up);
    return () => document.removeEventListener("mouseup", up);
  }, []);
  if (!at) return null;
  return html`<div ref=${box} class="selection-note" data-note style=${{ left: at.left, top: at.top }}>
    ${writing
      ? html`<${Composer} draft=${`text/${page}`} focus placeholder="Comment on the selected text…" onSend=${(body) => addNote({ kind: "text", page, title, quote: at.quote }, body)} onDone=${close} onCancel=${close} />`
      : html`<button onClick=${() => setWriting(true)}><${Icon} name="message-square-plus" size=${13} /> Comment</button>`}
  </div>`;
}

// The blocks of a page.

/** Enters the code walk of a block at a step, or moves the step when already there. */
function zoomTo(id, step) { setStep(id, step); if (nav.get().zoom !== id) go({ zoom: id }); }

/** Step bar under a visual: play, previous, next, labelled dots, the caption. */
function Player({ id, steps, i, playing, setPlaying }) {
  const last = steps.length - 1;
  useEffect(() => {
    if (!playing) return;
    if (i >= last) return setPlaying(false);
    const t = setTimeout(() => setStep(id, i + 1), 3200);
    return () => clearTimeout(t);
  }, [playing, i]);
  const to = (n) => setStep(id, Math.max(0, Math.min(last, n)));
  const pos = (k) => (last ? (k / last) * 100 : 0);
  return html`<div class="player">
    <div class="bar">
      <button class="play" aria-label=${playing ? "Pause" : "Play"} onClick=${() => { if (i >= last) to(0); setPlaying(!playing); }}><${Icon} name=${playing ? "pause" : "play"} /></button>
      <button aria-label="Previous step" onClick=${() => to(i - 1)}><${Icon} name="chevron-left" size=${16} /></button>
      <button aria-label="Next step" onClick=${() => to(i + 1)}><${Icon} name="chevron-right" size=${16} /></button>
      <div class="track"><i class="rail" /><i class="rail done" style=${{ width: `${pos(i)}%` }} />
        ${steps.map((s, k) => html`<button key=${k} class="dot ${k === i ? "on" : k < i ? "past" : ""}" style=${{ left: `${pos(k)}%`, maxWidth: k === i ? null : `calc(${100 / Math.max(1, last)}% - 8px)` }} onClick=${() => to(k)}><i /><span>${s.label}</span></button>`)}
      </div>
      <span class="n">${i + 1} / ${steps.length}</span>
    </div>
    <p key=${i} class="step-caption">${steps[i].caption}</p>
  </div>`;
}

const overlaps = (a, b) => a.side === b.side && a.path === b.path && (a.start ?? 1) <= (b.end ?? Infinity) && (b.start ?? 1) <= (a.end ?? Infinity);
/** Where a click on a diagram part goes: the step that walks through its code, or else the file. With no code, its first step. */
function pick(block, { node, edge }) {
  const steps = block.steps ?? [], source = (node ?? edge).source;
  if (source) {
    const k = steps.findIndex((s) => s.code?.some((c) => overlaps(parseAnchor(c), parseAnchor(source))));
    return k >= 0 ? zoomTo(block.id, k) : openCode(parseAnchor(source).path, source);
  }
  const k = steps.findIndex((s) => (node ? s.focus?.includes(node.id) || s.moves?.some((m) => m.from === node.id || m.to === node.id)
    : s.moves?.some((m) => (m.from === edge.from && m.to === edge.to) || (m.from === edge.to && m.to === edge.from))));
  if (k >= 0) zoomTo(block.id, k);
}

/** Stepped visuals share one frame: title, the drawing, the step bar. */
function Visual({ block, zoomed = false }) {
  const side = useSide(block), steps = stepsOf(block, side);
  const i = Math.min(useStep(block.id), Math.max(0, steps.length - 1)), title = block.title ?? "Requirements";
  const [playing, setPlaying] = useState(false);
  const choose = (to) => { setSide(block.id, to); setStep(block.id, 0); };
  // Playback stops when the reader starts to write. (Preact knows this event only in lower case.)
  return html`<div class="visual" onfocusin=${(e) => { if (e.target.matches("textarea")) setPlaying(false); }}>
    <header><h3>${title}</h3>
      ${block.type === "call_stack_diff" && block.base?.length > 0 && block.head?.length > 0 && html`<span class="switch">
        <button class=${side === "head" ? "on" : ""} aria-pressed=${side === "head"} onClick=${() => choose("head")}>AFTER</button><button class=${side === "base" ? "on" : ""} aria-pressed=${side === "base"} onClick=${() => choose("base")}>BEFORE</button></span>`}
      ${!zoomed && steps.length > 0 && html`<button class="walk" onClick=${() => zoomTo(block.id, 0)}><${Icon} name="maximize-2" size=${12} /> Walk through code</button>`}
    </header>
    ${block.type === "diagram" && html`<${Diagram} block=${block} tall=${zoomed} onPick=${(part) => pick(block, part)} />`}
    ${block.type === "call_stack_diff" && html`<${CallStack} id=${block.id} frames=${block[side] ?? []} i=${i} />`}
    ${block.type === "requirements" && html`<${Requirements} block=${block} i=${i} />`}
    ${steps.length > 0 && html`<${Player} id=${block.id} steps=${steps} i=${i} playing=${playing} setPlaying=${setPlaying} /><${StepNotes} block=${block.id} side=${side} title=${title} steps=${steps} i=${i} />`}
  </div>`;
}

/** A tree of calls. Frames in a row that run in one system share a box. */
function CallStack({ id, frames, i }) {
  if (!frames.length) return html`<p class="stack dim">No calls on this side.</p>`;
  const depth = new Map(), runs = [];
  const rows = frames.map((f, k) => { const d = f.parentKey ? depth.get(f.parentKey) + 1 : 0; if (f.key) depth.set(f.key, d); return { f, k, d }; });
  for (const r of rows) { const run = runs.at(-1); run && run[0].f.boundary === r.f.boundary ? run.push(r) : runs.push([r]); }
  const systems = [...new Set(frames.map((f) => f.boundary).filter(Boolean))];
  const row = ({ f, k, d }) => {
    const a = parseAnchor(f.source), all = rowsOf(a.path), [from, to] = all instanceof Error ? [0, -1] : spanOf(all, a);
    const inside = all instanceof Error ? [] : all.slice(from, to + 1), add = count(inside, "+"), del = count(inside, "-");
    return html`<button key=${k} class="frame ${k === i ? "on" : ""} ${add + del ? "changed" : ""}" style=${{ paddingLeft: 10 + d * 18 }} onClick=${() => zoomTo(id, k)}>
      ${d > 0 && html`<span class="dim">${rows[k + 1]?.d !== d ? "└" : "├"}</span>`}<span class="cut">${f.label}</span>${f.via && html`<small class="cut">→ ${f.via.reason}</small>`}<${Counts} add=${add} del=${del} />
    </button>`;
  };
  return html`<div class="stack">${runs.map((run, n) => {
    const name = run[0].f.boundary, c = PALETTE[systems.indexOf(name) % PALETTE.length];
    return name ? html`<div key=${n} class="system" style=${{ borderColor: c, color: c }}><span>${name}</span>${run.map(row)}</div>` : html`<div key=${n}>${run.map(row)}</div>`;
  })}</div>`;
}

/** The user's words, next to the code that holds each. */
const Requirements = ({ block, i }) => html`<div class="requirements">
  ${block.items.map((it, k) => html`<div key=${k} class=${k === i ? "on" : ""}>
    <button onClick=${() => zoomTo(block.id, k)}>“${it.quote}”</button><i /><button class="symbol" onClick=${() => zoomTo(block.id, k)}>${it.label}<small class="cut">${parseAnchor(it.source).path}</small></button>
  </div>`)}
</div>`;

function Block({ block }) {
  if (block.type === "markdown") return html`<${Markdown} class="prose" text=${block.markdown} />`;
  if (block.type === "code_peek") return html`<${Excerpt} anchor=${block.source} caption=${block.caption} />`;
  return html`<${Visual} block=${block} />`;
}

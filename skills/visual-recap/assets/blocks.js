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
/** Where a click on an edge goes: the step that walks through its code, or else the file. With no code, its first step. */
function followEdge(block, edge) {
  const steps = block.steps ?? [], { from, to, source } = edge;
  if (source) {
    const k = steps.findIndex((s) => s.code?.some((c) => overlaps(parseAnchor(c), parseAnchor(source))));
    return k >= 0 ? zoomTo(block.id, k) : openCode(parseAnchor(source).path, source);
  }
  const k = steps.findIndex((s) => s.moves?.some((m) => (m.from === from && m.to === to) || (m.from === to && m.to === from)));
  if (k >= 0) zoomTo(block.id, k);
}

/** The input that a diagram follows. */
const Example = ({ input, note, source }) => html`<div class="example">
  <small>Example</small><b>${input}</b>
  ${note && html`<p>${note}</p>`}
  ${source && html`<button class="cut" onClick=${() => openCode(parseAnchor(source).path, source)}>${parseAnchor(source).path}</button>`}
</div>`;

/** The role of one part of a diagram: what it does, its neighbors, its steps, and its code. */
function Part({ block, node, steps, onPick, onStep, onClose }) {
  const root = useRef(), head = useRef();
  useEffect(() => { root.current.focus({ preventScroll: true }); head.current.scrollIntoView({ block: "nearest" }); }, [node.id]);
  const label = (id) => block.nodes.find((n) => n.id === id).label, edges = block.edges ?? [];
  const links = (title, role, list, other) => list.length > 0 && html`<div class=${role}><small>${title}</small>
    ${list.map((e, k) => html`<button key=${k} onClick=${() => onPick(e[other])}>${label(e[other])}${e.label && html`<i>${e.label}</i>`}</button>`)}</div>`;
  const uses = (s, k) => {
    const { moves = [], focus = [] } = block.steps?.[k] ?? {};
    return focus.includes(node.id) || moves.some((m) => m.from === node.id || m.to === node.id) || (node.source && s.code.some((c) => overlaps(parseAnchor(c), parseAnchor(node.source))));
  };
  const mine = steps.map((s, k) => ({ s, k })).filter(({ s, k }) => uses(s, k));
  return html`<section ref=${root} class="part" tabindex="-1" aria-label=${node.label}>
    <header ref=${head}><b>${node.label}</b>${node.tag && html`<small>${node.tag}</small>`}<button aria-label="Close part" onClick=${onClose}><${Icon} name="x" /></button></header>
    ${node.about && html`<p>${node.about}</p>`}
    <div class="links">
      ${links("Comes from", "from", edges.filter((e) => e.to === node.id), "from")}
      ${links("Goes to", "to", edges.filter((e) => e.from === node.id), "to")}
      ${mine.length > 0 && html`<div><small>Steps</small>${mine.map(({ s, k }) => html`<button key=${k} onClick=${() => onStep(k)}>${k + 1}. ${s.label}</button>`)}</div>`}
    </div>
    ${node.source && html`<${Excerpt} anchor=${node.source} context=${0} />`}
  </section>`;
}

/** The data that travels in a step of a diagram. */
function Payloads({ block, i }) {
  const moves = (block.steps?.[i]?.moves ?? []).filter((m) => m.payload != null), name = (id) => block.nodes.find((n) => n.id === id).label;
  return moves.length > 0 && html`<div class="payloads">${moves.map((m, k) => html`<figure key=${`${i}:${k}`}>
    <figcaption>${name(m.from)} → ${name(m.to)}${m.label && html` · <b>${m.label}</b>`}</figcaption>
    <pre tabindex="0">${typeof m.payload === "string" ? m.payload : JSON.stringify(m.payload, null, 2)}</pre>
  </figure>`)}</div>`;
}

/** Stepped visuals share one frame: title, the drawing, the step bar. */
function Visual({ block, zoomed = false }) {
  const side = useSide(block), steps = stepsOf(block, side);
  const i = Math.min(useStep(block.id), Math.max(0, steps.length - 1)), title = block.title ?? "Requirements";
  const [playing, setPlaying] = useState(false);
  const open = partAt.use(), picked = open?.block === block.id ? open.node : null;
  const root = useRef(), last = useRef(null), part = picked && block.nodes.find((n) => n.id === picked);
  const openPart = (node) => { setPlaying(false); partAt.set({ block: block.id, node }); };
  useEffect(() => {
    // The focus was in the panel that closed: give it back to the card.
    if (!picked && last.current && document.activeElement === document.body) root.current.querySelector(`[data-node="${CSS.escape(last.current)}"]`).focus({ preventScroll: true });
    last.current = picked;
  }, [picked]);
  useEffect(() => () => closePart(block.id), []);
  const choose = (to) => { setSide(block.id, to); setStep(block.id, 0); };
  // Playback stops when the reader starts to write. (Preact knows this event only in lower case.)
  return html`<div ref=${root} class="visual" onfocusin=${(e) => { if (e.target.matches("textarea")) setPlaying(false); }}>
    <header><h3>${title}</h3>
      ${block.type === "call_stack_diff" && block.base?.length > 0 && block.head?.length > 0 && html`<span class="switch">
        <button class=${side === "head" ? "on" : ""} aria-pressed=${side === "head"} onClick=${() => choose("head")}>AFTER</button><button class=${side === "base" ? "on" : ""} aria-pressed=${side === "base"} onClick=${() => choose("base")}>BEFORE</button></span>`}
      ${!zoomed && steps.length > 0 && html`<button class="walk" onClick=${() => zoomTo(block.id, 0)}><${Icon} name="maximize-2" size=${12} /> Walk through code</button>`}
    </header>
    ${block.example && html`<${Example} ...${block.example} />`}
    ${block.type === "diagram" && html`<${Diagram} block=${block} tall=${zoomed} picked=${picked} onPick=${({ node, edge }) => { if (edge) followEdge(block, edge); else if (node.id === picked) closePart(block.id); else openPart(node.id); }} />`}
    ${block.type === "call_stack_diff" && html`<${CallStack} id=${block.id} frames=${block[side] ?? []} i=${i} />`}
    ${block.type === "requirements" && html`<${Requirements} block=${block} i=${i} />`}
    ${part && html`<${Part} block=${block} node=${part} steps=${steps} onPick=${openPart} onStep=${(k) => setStep(block.id, k)} onClose=${() => closePart(block.id)} />`}
    ${!part && steps.length > 0 && html`<${Player} id=${block.id} steps=${steps} i=${i} playing=${playing} setPlaying=${setPlaying} />${block.type === "diagram" && html`<${Payloads} block=${block} i=${i} />`}<${StepNotes} block=${block.id} side=${side} title=${title} steps=${steps} i=${i} />`}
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

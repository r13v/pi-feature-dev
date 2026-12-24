// The diagram: dagre places the nodes, cards are HTML, wires are SVG, and a CSS transform is the camera.

const PALETTE = ["#3cc6b6", "#e0a63b", "#a58bff", "#5ab0ff", "#ee7d5f", "#57c46a", "#e46b9a"];
const COLORS = { sky: "#5ab0ff", teal: "#3cc6b6", green: "#57c46a", amber: "#e0a63b", coral: "#ee7d5f", rose: "#e46b9a", violet: "#a58bff", neutral: "#7d8396" };
const CHANGE = { added: ["+", "var(--add)"], modified: ["~", "var(--amber)"], removed: ["−", "var(--del)"] };
const KIND_ICON = { database: "database", queue: "list-ordered", person: "user" };

// Text is measured with the fonts that the page renders, so cards fit it.
const pen = document.createElement("canvas").getContext("2d");
const fontVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const measure = (text, size, font) => { pen.font = `${size} ${fontVar(font)}`; return pen.measureText(text).width; };
function sizeOf(n) {
  const head = measure(n.label, "600 13px", "--sans") + (n.tag ? measure(n.tag, "10.5px", "--mono") + 14 : 0) + (KIND_ICON[n.kind] ? 20 : 0) + (n.change ? 14 : 0);
  const body = Math.max(0, ...(n.body ?? []).map((l) => measure(l, "11.5px", "--mono")));
  return { width: Math.ceil(Math.min(320, Math.max(140, head, body) + 24)), height: 36 + (n.body?.length ? n.body.length * 18 + 12 : 0) };
}

/** A curve through the points (Catmull-Rom as cubic Béziers). */
function smooth(p) {
  let d = `M${p[0].x},${p[0].y}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c;
    d += ` C${b.x + (c.x - a.x) / 6},${b.y + (c.y - a.y) / 6} ${c.x - (e.x - b.x) / 6},${c.y - (e.y - b.y) / 6} ${c.x},${c.y}`;
  }
  return d;
}

function layout(b, rankdir) {
  const g = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  g.setGraph({ rankdir, nodesep: 40, ranksep: 90, marginx: 16, marginy: 16 });
  b.nodes.forEach((n) => g.setNode(n.id, sizeOf(n)));
  b.groups?.forEach((gr, i) => { g.setNode(`group:${i}`, {}); gr.nodes.forEach((id) => g.setParent(id, `group:${i}`)); });
  b.edges?.forEach((e, i) => g.setEdge(e.from, e.to, { width: e.label ? measure(e.label, "10.5px", "--mono") + 12 : 0, height: e.label ? 16 : 0 }, `e${i}`));
  dagre.layout(g);
  const box = (id) => { const p = g.node(id); return { x: p.x - p.width / 2, y: p.y - p.height / 2, w: p.width, h: p.height }; };
  return {
    w: g.graph().width, h: g.graph().height,
    nodes: new Map(b.nodes.map((n) => [n.id, box(n.id)])),
    groups: (b.groups ?? []).map((_, i) => box(`group:${i}`)),
    // dagre's routes keep parallel edges and their labels apart.
    wires: (b.edges ?? []).map((e, i) => { const w = g.edge(e.from, e.to, `e${i}`); return { d: smooth(w.points), x: w.x ?? w.points[1].x, y: w.y ?? w.points[1].y }; }),
  };
}

const at = (b) => ({ left: b.x, top: b.y, width: b.w, height: b.h });

/** The graph, lit at the block's current step. The code walk (`tall`) moves the camera to each step's nodes. */
function Diagram({ block, onPick, tall = false }) {
  const both = useMemo(() => ({ right: layout(block, "LR"), down: layout(block, "TB") }), [block]);
  const i = useStep(block.id), step = block.steps?.[i];
  const frame = useRef();
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(frame.current);
    return () => ro.disconnect();
  }, []);

  // Whichever direction draws the graph larger here; the author's choice wins a near tie.
  const scale = (l) => Math.min(1, (width || 800) / l.w, (tall ? 640 : 520) / l.h);
  const [mine, other] = block.direction === "down" ? [both.down, both.right] : [both.right, both.down];
  const l = scale(other) > scale(mine) * 1.15 ? other : mine;
  const height = tall ? 520 : Math.round(Math.max(220, l.h * scale(l) * 1.12 + 24));

  const lit = new Set([...(step?.focus ?? []), ...(step?.moves ?? []).flatMap((m) => [m.from, m.to])]);
  // One edge can carry a call and its reply in the same step.
  const moves = (step?.moves ?? []).map((m) => {
    const find = (a, b) => block.edges.findIndex((e) => e.from === a && e.to === b);
    const there = find(m.from, m.to);
    return { ...m, edge: there >= 0 ? there : find(m.to, m.from), back: there < 0 };
  });
  const busy = new Set(moves.map((m) => m.edge));

  // ---- camera: fits the whole graph, or in the code walk the step's nodes, until the reader moves it
  let view = { x: 0, y: 0, w: l.w, h: l.h };
  const boxes = [...lit].map((id) => l.nodes.get(id));
  if (tall && boxes.length) {
    const PAD = 60, x = Math.min(...boxes.map((b) => b.x)) - PAD, y = Math.min(...boxes.map((b) => b.y)) - PAD;
    view = { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) + PAD - x, h: Math.max(...boxes.map((b) => b.y + b.h)) + PAD - y };
  }
  const k = Math.min(1.15, (width / view.w) * 0.96, (height / view.h) * 0.96);
  const fitted = { k, x: width / 2 - (view.x + view.w / 2) * k, y: height / 2 - (view.y + view.h / 2) * k };
  const [moved, setMoved] = useState(null);
  const [dragging, setDragging] = useState(false);
  useEffect(() => setMoved(null), [i, width, l]);
  const cam = moved ?? fitted;
  const zoom = (f) => { const k = Math.max(0.2, Math.min(2.5, cam.k * f)), r = k / cam.k; setMoved({ k, x: width / 2 - (width / 2 - cam.x) * r, y: height / 2 - (height / 2 - cam.y) * r }); };
  const drag = useRef(null);
  const down = (e) => { if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, cam, id: e.pointerId, on: false }; };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on && Math.hypot(dx, dy) < 4) return;
    if (!d.on) { d.on = true; frame.current.setPointerCapture(d.id); setDragging(true); }
    setMoved({ ...d.cam, x: d.cam.x + dx, y: d.cam.y + dy });
  };
  const up = () => { drag.current = null; setDragging(false); };

  const color = (g, k) => COLORS[g.color] ?? PALETTE[k % PALETTE.length];
  return html`<div ref=${frame} class="diagram ${dragging ? "dragging" : ""}" style=${{ height }} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
    ${width > 0 && html`<div class="stage" style=${{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})` }}>
      ${l.groups.map((b, k) => { const g = block.groups[k]; return html`<div key=${`g${k}`} class="group" style=${{ ...at(b), borderColor: color(g, k), color: color(g, k) }}><span>${g.label}${g.tag ? ` · ${g.tag}` : ""}</span></div>`; })}
      <svg width=${l.w} height=${l.h}>
        <defs>${["on", "off"].map((s) => html`<marker id=${`arrow-${s}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrow ${s}" d="M0,1 L9,5 L0,9" /></marker>`)}</defs>
        ${l.wires.map((w, k) => { const e = block.edges[k], on = busy.has(k); return html`<g key=${`e${k}`} class="wire ${on ? "on" : step ? "dim" : ""}" onClick=${() => onPick({ edge: e })}>
          <path class="hit" d=${w.d} />
          <path class="line" d=${w.d} marker-end=${`url(#arrow-${on ? "on" : "off"})`} style=${{ stroke: !on && e.change ? CHANGE[e.change][1] : undefined, strokeDasharray: e.dashed || e.change === "removed" ? "5 4" : undefined }} />
        </g>`; })}
      </svg>
      ${l.wires.map((w, k) => block.edges[k].label && html`<span key=${`l${k}`} class="wire-label ${busy.has(k) ? "on" : step ? "dim" : ""}" style=${{ left: w.x, top: w.y }}>${block.edges[k].label}</span>`)}
      ${block.nodes.map((n) => { const [mark, tint] = CHANGE[n.change] ?? [], on = lit.has(n.id); return html`<button key=${n.id} class="card ${n.kind ?? ""} ${n.change ?? ""} ${on ? "on" : step ? "dim" : ""}" style=${{ ...at(l.nodes.get(n.id)), ...(tint && !on && { borderColor: tint }) }} onClick=${() => onPick({ node: n })}>
        <span class="head">${mark && html`<b style=${{ color: tint }}>${mark}</b>`}${KIND_ICON[n.kind] && html`<${Icon} name=${KIND_ICON[n.kind]} size=${13} />`}<span class="cut">${n.label}</span>${n.tag && html`<small>${n.tag}</small>`}</span>
        ${n.body?.length > 0 && html`<span class="lines">${n.body.join("\n")}</span>`}
      </button>`; })}
      ${moves.map((m, k) => html`<span key=${`${i}:${k}`} class="token ${m.failed ? "failed" : ""} ${m.back ? "back" : ""}" style=${{ offsetPath: `path("${l.wires[m.edge].d}")` }}>${m.label && html`<b>${m.label}</b>`}</span>`)}
    </div>`}
    <div class="zoom"><button aria-label="Zoom in" onClick=${() => zoom(1.25)}>+</button><button aria-label="Zoom out" onClick=${() => zoom(0.8)}>−</button><button aria-label="Fit" onClick=${() => setMoved(null)}><${Icon} name="maximize-2" size=${11} /></button></div>
  </div>`;
}

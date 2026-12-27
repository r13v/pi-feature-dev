// The page: sidebar, top bar, the current page or code walk, and the open file.

const PAGES = BOARD.blocks, TARGET = BOARD.target, MR = TARGET.kind === "mergeRequest";

// ---- changed files as a tree, with a check for each one reviewed
const REVIEWED_KEY = `recap:reviewed:${BOARD.id}:${BOARD.head}`;
const reviewed = store(savedList(REVIEWED_KEY));
const setReviewed = (paths, on) => {
  const next = [...reviewed.get().filter((p) => !paths.includes(p)), ...(on ? paths : [])];
  STORAGE?.setItem(REVIEWED_KEY, JSON.stringify(next));
  reviewed.set(next);
};
/** Paths that the recap points at: the others are flagged, so nothing in the diff goes unseen. */
const COVERED = new Set(DATA.covered);
const TREE = (() => {
  const root = { label: "", dirs: new Map(), files: [] };
  for (const f of DATA.meta.files) {
    const parts = f.path.split("/"), label = parts.pop();
    let at = root;
    for (const p of parts) { if (!at.dirs.has(p)) at.dirs.set(p, { label: p, dirs: new Map(), files: [] }); at = at.dirs.get(p); }
    at.files.push({ ...f, label });
  }
  // A folder with only one folder in it shares its row.
  const fold = (d) => { const kids = [...d.dirs.values()].map(fold); return kids.length === 1 && !d.files.length && d.label ? { ...kids[0], label: `${d.label}/${kids[0].label}` } : { label: d.label, dirs: kids, files: d.files }; };
  return fold(root);
})();
const sum = (files, key) => files.reduce((n, f) => n + f[key], 0);
const filesIn = (d) => [...d.dirs.flatMap(filesIn), ...d.files];

function Folder({ dir }) {
  const done = reviewed.use(), files = filesIn(dir), all = files.every((f) => done.includes(f.path));
  return html`<details open><summary>
    <input type="checkbox" aria-label=${`Reviewed: ${dir.label}`} checked=${all} onClick=${(e) => e.stopPropagation()} onChange=${(e) => setReviewed(files.map((f) => f.path), e.target.checked)} />
    <${Icon} name="chevron-right" class="twist" /><span class="cut">${dir.label}</span><${Counts} add=${sum(files, "add")} del=${sum(files, "del")} />
  </summary><${Entries} dir=${dir} /></details>`;
}
function Entries({ dir }) {
  const done = reviewed.use(), open = nav.use().file;
  return html`${dir.dirs.map((d) => html`<${Folder} key=${d.label} dir=${d} />`)}
    ${dir.files.map((f) => html`<div key=${f.path} class="file ${done.includes(f.path) ? "done" : ""} ${open === f.path ? "on" : ""}">
      <input type="checkbox" aria-label=${`Reviewed: ${f.path}`} checked=${done.includes(f.path)} onChange=${(e) => setReviewed([f.path], e.target.checked)} />
      <button title=${f.path} onClick=${() => openCode(f.path)}><span class="cut">${f.label}</span>${!COVERED.has(f.path) && html`<i class="unseen" title="Not in the recap" />`}<${Counts} add=${f.add} del=${f.del} /></button>
    </div>`)}`;
}
function Files() {
  const left = DATA.meta.files.filter((f) => !reviewed.use().includes(f.path)), total = DATA.meta.files.length;
  return html`<div class="total">${OVERVIEW ? "Reviewed" : "Remaining"} <${Counts} add=${sum(left, "add")} del=${sum(left, "del")} /><span class="n">${total - left.length}/${total}</span></div>
    <div class="tree"><${Entries} dir=${TREE} /></div>`;
}

function Sidebar({ page }) {
  const [tab, setTab] = useState("contents");
  const tabs = [["contents", "layout-panel-left", "Contents", ""], ["files", "file-diff", "Files", DATA.meta.files.length], ["comments", "message-square", "Comments", notes.use().length || ""],
    ...(DATA.prompts.length ? [["prompts", "bot", "Prompts", DATA.prompts.length]] : [])];
  return html`<aside class="sidebar">
    <div class="top"><b class="cut">${BOARD.repository}</b></div>
    <div class="tabs" role="tablist">${tabs.map(([id, icon, label, n]) => html`<button key=${id} role="tab" aria-label=${label} title=${label} aria-selected=${tab === id} onClick=${() => setTab(id)}><${Icon} name=${icon} size=${15} />${n}</button>`)}</div>
    <div class="panel" role="tabpanel">
      ${tab === "contents" && html`${!OVERVIEW && html`<div class="total">Total <${Counts} add=${sum(DATA.meta.files, "add")} del=${sum(DATA.meta.files, "del")} /></div>`}
        <div class="label">contents</div>
        ${PAGES.map((p) => html`<button key=${p.id} class="page-link cut ${p === page ? "on" : ""}" onClick=${() => go({ page: p.id, zoom: null })}>${p.title}</button>`)}`}
      ${tab === "files" && html`<${Files} />`}
      ${tab === "comments" && html`<${NotesPanel} />`}
      ${tab === "prompts" && DATA.prompts.map((p, k) => html`<p key=${k} class="prompt">${p}</p>`)}
    </div>
  </aside>`;
}

const About = () => OVERVIEW ? html`<div class="about">Code at <b>${BOARD.head.slice(0, 7)}</b></div>` : html`<div class="about">
  <span class="avatar">${DATA.meta.author[0]}</span><span>${DATA.meta.author}</span><i>·</i>
  ${MR ? html`<${Icon} name="git-pull-request" size=${13} class="add" /><b>!${TARGET.iid}</b><i>·</i><span>${TARGET.targetBranch} ← <b>${TARGET.sourceBranch}</b></span>`
    : html`<span>${BOARD.base.slice(0, 7)} ← <b>${TARGET.kind === "worktree" ? "working tree" : BOARD.head.slice(0, 7)}</b></span>`}
  <i>·</i><${Counts} add=${sum(DATA.meta.files, "add")} del=${sum(DATA.meta.files, "del")} />
</div>`;

function Page({ page }) {
  const root = useRef(), first = page === PAGES[0];
  return html`<div class="scroll"><article ref=${root}>
    <h1>${first ? BOARD.title : page.title}</h1>
    ${first && html`<${About} />`}
    ${page.children.map((b) => html`<${Block} key=${b.id} block=${b} />`)}
    <${SelectionNote} root=${root} page=${page.id} title=${page.title} />
  </article></div>`;
}

/** Each step's code on the left, the visual on the right. */
function CodeWalk({ block }) {
  const steps = stepsOf(block, useSide(block)), i = Math.min(useStep(block.id), steps.length - 1);
  const [split, setSplit] = useState(45);
  const list = useRef(), started = useRef(false);
  useLayoutEffect(() => {
    list.current.querySelectorAll("section")[i]?.scrollIntoView({ block: "start", behavior: started.current ? "smooth" : "instant" });
    started.current = true;
  }, [i, block.id]);
  useEffect(() => {
    const key = (e) => {
      if (e.target.closest?.("input, textarea")) return;
      const to = { ArrowDown: i + 1, j: i + 1, ArrowUp: i - 1, k: i - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      setStep(block.id, Math.max(0, Math.min(steps.length - 1, to)));
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [i, block.id, steps.length]);
  return html`<div class="walkthrough">
    <div class="steps" ref=${list} style=${{ width: `${split}%` }}>
      <div class="walk-top"><button onClick=${() => go({ zoom: null })}><${Icon} name="arrow-left" /> Page</button><span class="cut">${block.title ?? "Requirements"}</span><span class="hint">↑ ↓ steps · Esc back</span></div>
      ${steps.map((s, k) => html`<section key=${k} class=${k === i ? "on" : ""}>
        <button class="step-head" onClick=${() => setStep(block.id, k)}><i>${k + 1}</i><b>${s.label}</b><span>${s.caption}</span></button>
        ${s.code.length ? s.code.map((a) => html`<${Excerpt} key=${a} anchor=${a} />`) : html`<p class="dim">No code linked to this step.</p>`}
      </section>`)}
    </div>
    <${Splitter} size=${split} setSize=${setSplit} min=${25} max=${70} label="Resize code and visual" />
    <div class="drawing"><${Visual} key=${block.id} block=${block} zoomed /></div>
  </div>`;
}

function App() {
  const { page: pageId, zoom, file, at } = nav.use();
  const [side, setSide] = useState(18);
  const [code, setCode] = useState(36);
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") { const n = nav.get(); if (n.file) go({ file: null, at: null }); else if (partAt.get()) partAt.set(null); else if (n.zoom) go({ zoom: null }); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const page = PAGES.find((p) => p.id === pageId) ?? PAGES[0], block = zoom && stepped(zoom);
  return html`<div class="app">
    <div style=${{ width: `${side}%` }} class="side"><${Sidebar} page=${page} /></div>
    <${Splitter} size=${side} setSize=${setSide} min=${12} max=${32} label="Resize sidebar" />
    <main>
      <header class="top"><${Icon} name=${MR ? "git-pull-request" : "git-branch"} size=${15} class="add" /><span class="cut">${MR ? TARGET.title : BOARD.title}</span>
        ${MR && html`<a href=${TARGET.mergeRequest} target="_blank" rel="noreferrer">!${TARGET.iid}</a>`}<span class="dim">›</span><span class="cut">${block?.title ?? page.title}</span><${CopyAll} /></header>
      ${block ? html`<${CodeWalk} key=${block.id} block=${block} />` : html`<${Page} key=${page.id} page=${page} />`}
    </main>
    ${file && html`<${Splitter} size=${code} setSize=${setCode} min=${20} max=${60} flip label="Resize code" />
      <aside class="code" style=${{ width: `${code}%` }}><header class="top"><span class="cut">${file}</span><button aria-label="Close code" onClick=${() => go({ file: null, at: null })}><${Icon} name="x" size=${16} /></button></header>
        <div class="scroll"><${FileView} path=${file} at=${at} /></div></aside>`}
    <${HoverCard} />
  </div>`;
}
render(html`<${App} />`, document.getElementById("root"));

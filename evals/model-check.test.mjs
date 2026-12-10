import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const skill = new URL("../skills/model-check/", import.meta.url);
const checker = fileURLToPath(new URL("scripts/check.mjs", skill));
const example = new URL("references/example-model.mjs", skill);

function check(model) {
  const out = mkdtempSync(join(tmpdir(), "model-check-"));
  const run = spawnSync(process.execPath, [checker, model, out], {
    encoding: "utf8",
  });
  const chart = readFileSync(join(out, "chart.mmd"), "utf8");
  rmSync(out, { recursive: true, force: true });
  return { ...run, chart };
}

test("the checker gives the shortest path to the lost update", () => {
  const { status, stdout, chart } = check(fileURLToPath(example));
  assert.equal(status, 1, stdout);
  assert.match(stdout, /BREAKS: When both workers are done/);
  assert.match(stdout, /1\. worker 1 reads[\s\S]*2\. worker 2 reads[\s\S]*3\. worker 1 writes 1[\s\S]*4\. worker 2 writes 1 ->/);
  assert.doesNotMatch(stdout, /5\./);
  const bad = chart.match(/state "W1 done, W2 done, count 1" as (s\d+)/)[1];
  assert.match(chart, new RegExp(`class ${bad} breaks`));
  assert.equal(chart.match(/class s\d+ (breaks|mayBreak)/g).length, 1);
});

test("the checker passes the model that adds in one step", () => {
  const dir = mkdtempSync(join(tmpdir(), "model-check-fixed-"));
  const model = join(dir, "fixed.mjs");
  writeFileSync(model, `export * from ${JSON.stringify(example.href)};
export function step(s, e) {
  if (e.type !== "write" || s.worker[e.w] !== "idle") return s;
  const worker = [...s.worker];
  worker[e.w] = "done";
  return { ...s, count: s.count + 1, worker };
}
`);
  const { status, stdout } = check(model);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(status, 0, stdout);
  assert.match(stdout, /Holds: When both workers are done/);
  assert.match(stdout, /Holds: Each state that is not an end state/);
});

test("the checker reports a stuck state", () => {
  const dir = mkdtempSync(join(tmpdir(), "model-check-stuck-"));
  const model = join(dir, "stuck.mjs");
  writeFileSync(model, `export * from ${JSON.stringify(example.href)};
export const done = () => false;
`);
  const { status, stdout } = check(model);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(status, 1, stdout);
  assert.match(stdout, /BREAKS: Each state that is not an end state/);
});

test("the checker reports a loop with no way to an end state", () => {
  const dir = mkdtempSync(join(tmpdir(), "model-check-loop-"));
  const model = join(dir, "loop.mjs");
  writeFileSync(model, `export const initial = { phase: "start" };
export const events = [{ type: "try" }, { type: "fail" }, { type: "finish" }];
export function step(s, e) {
  if (s.phase === "start" && e.type === "try") return { phase: "trying" };
  if (s.phase === "start" && e.type === "finish") return { phase: "end" };
  if (s.phase === "trying" && e.type === "fail") return { phase: "retry" };
  if (s.phase === "retry" && e.type === "try") return { phase: "trying" };
  return s;
}
export const rules = {};
export const label = (s) => s.phase;
export const done = (s) => s.phase === "end";
`);
  const { status, stdout } = check(model);
  rmSync(dir, { recursive: true, force: true });
  assert.equal(status, 1, stdout);
  assert.match(stdout, /Holds: Each state that is not an end state/);
  assert.match(stdout, /BREAKS: An end state can be reached[\s\S]*1\. try -> trying/);
});

test("the checker stops at the state limit", () => {
  const out = mkdtempSync(join(tmpdir(), "model-check-limit-"));
  const run = spawnSync(process.execPath,
    [checker, fileURLToPath(example), out, "--limit", "5"],
    { encoding: "utf8" });
  rmSync(out, { recursive: true, force: true });
  assert.equal(run.status, 2, run.stdout);
  assert.match(run.stderr, /More than 5 states/);
});

test("an error in the model exits with 2, not as a broken rule", () => {
  const dir = mkdtempSync(join(tmpdir(), "model-check-error-"));
  const model = join(dir, "error.mjs");
  writeFileSync(model, `export * from ${JSON.stringify(example.href)};
export const rules = { boom: () => { throw new Error("bad rule"); } };
`);
  const run = spawnSync(process.execPath, [checker, model, dir],
    { encoding: "utf8" });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(run.status, 2, run.stderr);
  assert.match(run.stderr, /bad rule/);
});

// Property: on random small graphs, the report agrees with an oracle that
// does not use breadth-first search. A state is a node number, an event is an
// edge, and an event whose edge does not start at the state leaves it as is.
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomGraph(rand) {
  const n = 1 + Math.floor(rand() * 7);
  const pick = () => Math.floor(rand() * n);
  const edges = Array.from({ length: Math.floor(rand() * 2 * n) },
    () => ({ from: pick(), to: pick() }));
  const some = (p) => [...Array(n).keys()].filter(() => rand() < p);
  return { n, edges, bad: some(0.2), done: some(0.3) };
}

function oracle({ n, edges, bad, done }) {
  const moves = edges.filter((e) => e.from !== e.to);
  const dist = Array(n).fill(Infinity);
  dist[0] = 0;
  for (let i = 0; i < n; i++) {
    for (const e of moves) dist[e.to] = Math.min(dist[e.to], dist[e.from] + 1);
  }
  const reach = [...Array(n).keys()].filter((s) => dist[s] < Infinity);
  const stuck = reach.filter((s) => !done.includes(s) &&
    !moves.some((e) => e.from === s));
  const canEnd = new Set(done);
  for (let i = 0; i < n; i++) {
    for (const e of moves) if (canEnd.has(e.to)) canEnd.add(e.from);
  }
  const problem = (states) => ({
    states,
    shortest: Math.min(...states.map((s) => dist[s])),
  });
  return {
    bad: problem(reach.filter((s) => bad.includes(s))),
    stuck: problem(stuck),
    noEnd: problem(reach.filter((s) => !stuck.includes(s) && !canEnd.has(s))),
  };
}

// The steps under a BREAKS line, or null when the line says Holds.
function reported(stdout, name) {
  const lines = stdout.split("\n");
  const at = lines.findIndex((l) => l.endsWith(`: ${name}`));
  if (lines[at].startsWith("- Holds")) return null;
  const steps = [];
  for (const line of lines.slice(at + 1)) {
    const step = line.match(/^ {2}\d+\. (\d+)>(\d+) -> n(\d+)$/);
    if (!step) break;
    steps.push(step.slice(1).map(Number));
  }
  return steps;
}

function assertPath(graph, steps, { states, shortest }, context) {
  if (shortest === Infinity) {
    assert.equal(steps, null, context);
    return;
  }
  assert.equal(steps?.length, shortest, context);
  let at = 0;
  for (const [from, to, after] of steps) {
    assert.ok(from === at && to === after &&
      graph.edges.some((e) => e.from === from && e.to === to), context);
    at = to;
  }
  assert.ok(states.includes(at), context);
}

test("on random graphs, each report agrees with an oracle", () => {
  const dir = mkdtempSync(join(tmpdir(), "model-check-random-"));
  for (let seed = 1; seed <= 150; seed++) {
    const graph = randomGraph(random(seed));
    const model = join(dir, `g${seed}.mjs`);
    writeFileSync(model, `const g = ${JSON.stringify(graph)};
export const initial = 0;
export const events = g.edges;
export const step = (s, e) => (e.from === s ? e.to : s);
export const rules = { "No bad state": (s) => !g.bad.includes(s) };
export const done = (s) => g.done.includes(s);
export const label = (s) => "n" + s;
export const arrow = (e) => e.from + ">" + e.to;
`);
    const { status, stdout } = check(model);
    const want = oracle(graph);
    const context = `seed ${seed}: ${JSON.stringify(graph)}\n${stdout}`;
    const bad = reported(stdout, "No bad state");
    const stuck = reported(stdout,
      "Each state that is not an end state has a step out");
    const noEnd = reported(stdout,
      "An end state can be reached from each state");
    assertPath(graph, bad, want.bad, context);
    assertPath(graph, stuck, want.stuck, context);
    assertPath(graph, noEnd, want.noEnd, context);
    const broken = [want.bad, want.stuck, want.noEnd]
      .some((p) => p.shortest < Infinity);
    assert.equal(status, broken ? 1 : 0, context);
  }
  rmSync(dir, { recursive: true, force: true });
});

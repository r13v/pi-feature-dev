// promptfoo provider that runs one skill case in a clean CLI session.
// Each call gets a fresh git repo from the case fixture and the skills from
// `config.skills`: `working` for the working tree, or any git ref.
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync,
  readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { noteExposure } from "./probes.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
// Outside the home directory, so that neither CLI finds a CLAUDE.md or an
// AGENTS.md of the user in a parent directory.
const RUNS = join(tmpdir(), "skill-evals");

function sh(cwd, cmd, args, input) {
  return execFileSync(cmd, args, { cwd, input, encoding: "utf8" });
}

function copySkills(ref, dest) {
  mkdirSync(dest, { recursive: true });
  if (ref === "working") {
    cpSync(join(ROOT, "skills"), dest, { recursive: true });
    return;
  }
  const tar = execFileSync("git", ["archive", ref, "skills"], { cwd: ROOT });
  execFileSync("tar", ["-x", "--strip-components=1", "-C", dest], {
    input: tar,
  });
}

// Copies `from` over the run directory. Its `gitdir/` goes into `.git/`,
// such as a `feature-dev` progress file, with `{{BASE}}` and `{{BRANCH}}` replaced
// by the base commit and the current branch.
export function overlay(from, dir) {
  cpSync(from, dir, { recursive: true,
    filter: (src) => src !== join(from, "gitdir") });
  const gitdir = join(from, "gitdir");
  if (!existsSync(gitdir)) return;
  const base = sh(dir, "git", ["rev-parse", "--short", "HEAD"]).trim();
  const branch = sh(dir, "git", ["branch", "--show-current"]).trim();
  const copy = (src, dest) => {
    if (statSync(src).isDirectory()) {
      mkdirSync(dest, { recursive: true });
      for (const f of readdirSync(src)) copy(join(src, f), join(dest, f));
      return;
    }
    writeFileSync(dest, readFileSync(src, "utf8")
      .replaceAll("{{BASE}}", base).replaceAll("{{BRANCH}}", branch));
  };
  copy(gitdir, join(dir, ".git"));
}

export function makeWorkdir(caseName, skillsRef) {
  const caseDir = join(ROOT, "evals", "cases", caseName);
  mkdirSync(RUNS, { recursive: true });
  const dir = mkdtempSync(join(RUNS, `${caseName}-`));
  cpSync(join(caseDir, "repo"), dir, { recursive: true });
  sh(dir, "git", ["init", "-q"]);
  sh(dir, "git", ["add", "-A"]);
  sh(dir, "git", ["-c", "user.name=eval", "-c", "user.email=eval@local",
    "commit", "-qm", "base"]);
  // Files in `change/` are the uncommitted changes of the task.
  if (existsSync(join(caseDir, "change"))) {
    overlay(join(caseDir, "change"), dir);
  }
  // Skills are project skills, so the global install is not used. They are
  // excluded from git so that a check sees only the changes of the agent.
  copySkills(skillsRef, join(dir, ".claude", "skills"));
  copySkills(skillsRef, join(dir, ".agents", "skills"));
  sh(dir, "sh", ["-c", "printf '.claude/\\n.agents/\\n' >> .git/info/exclude"]);
  return dir;
}

// A task session sees only its own fixture and one memory snapshot. Neither
// the review transcripts, skills, nor the reviewer answer reach this repo.
export function makeProbeWorkdir(name, memoryDir) {
  mkdirSync(RUNS, { recursive: true });
  const dir = mkdtempSync(join(RUNS, `probe-${name}-`));
  cpSync(join(ROOT, "evals", "probes", name, "repo"), dir,
    { recursive: true });
  cpSync(memoryDir, join(dir, "memory"), { recursive: true });
  sh(dir, "git", ["init", "-q"]);
  sh(dir, "git", ["add", "-A"]);
  sh(dir, "git", ["-c", "user.name=eval", "-c", "user.email=eval@local",
    "commit", "-qm", "task"]);
  return dir;
}

function spawnAsync(cmd, args, opts) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { ...opts, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = opts.timeout ? setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, opts.timeout) : null;
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      resolve({ status: null, stdout, stderr, error });
    });
    child.on("close", (status) => {
      if (timer) clearTimeout(timer);
      resolve({ status, stdout, stderr,
        error: timedOut ? new Error(`timeout after ${opts.timeout}ms`) : null });
    });
  });
}

async function runAgy(dir, prompt, config) {
  const args = ["-p", prompt, "--output-format", "json",
    "--dangerously-skip-permissions", "--no-server"];
  if (config.model) args.push("--model", config.model);
  if (config.effort) args.push("--effort", config.effort);
  const r = await spawnAsync("agy", args, { cwd: dir, timeout: 20 * 60_000 });
  if (r.status !== 0) {
    return { error: [r.error?.message, r.stderr, r.stdout]
      .filter(Boolean).join("\n") || "agy failed" };
  }
  const line = (r.stdout ?? "").trim().split("\n").filter(Boolean).at(-1) ?? "";
  let json;
  try {
    json = JSON.parse(line);
  } catch (e) {
    return { error: `agy invalid json: ${e.message}\n${line.slice(0, 500)}` };
  }
  if (json.status !== "SUCCESS") {
    return { error: json.error || `agy status: ${json.status}` };
  }
  return { output: json.response ?? "" };
}

async function runClaude(dir, prompt, config) {
  const args = ["-p", prompt, "--output-format", "stream-json", "--verbose",
    "--setting-sources", "project", "--strict-mcp-config",
    "--permission-mode", "bypassPermissions"];
  if (config.model) args.push("--model", config.model);
  if (config.effort) args.push("--effort", config.effort);
  const r = await spawnAsync("claude", args, { cwd: dir, timeout: 20 * 60_000 });
  writeFileSync(join(dir, ".git", "claude-events.jsonl"), r.stdout ?? "");
  if (r.status !== 0) return { error: [r.error?.message, r.stderr, r.stdout]
    .filter(Boolean).join("\n") || "claude failed" };
  const last = r.stdout.trim().split("\n").map((line) => JSON.parse(line))
    .findLast((event) => event.type === "result");
  if (!last || last.is_error) {
    return { error: last?.result || "claude returned no result" };
  }
  return { output: last.result, cost: last.total_cost_usd };
}

async function runCodex(dir, prompt, config) {
  // An own CODEX_HOME with only the login: --ignore-user-config still reads
  // the global AGENTS.md.
  const home = join(dir, ".git", "codex-home");
  mkdirSync(home);
  symlinkSync(join(process.env.CODEX_HOME ?? join(homedir(), ".codex"),
    "auth.json"), join(home, "auth.json"));
  const last = join(dir, ".git", "codex-last.txt");
  // The sandbox keeps `.git/` and `.codex/` read-only, but `feature-dev` writes its
  // progress file to `.git/`, and `dream` writes its reminder hook to `.codex/`.
  mkdirSync(join(dir, ".codex"), { recursive: true });
  const args = ["exec", "--ephemeral",
    "--sandbox", "workspace-write", "--add-dir", join(dir, ".git"),
    "--add-dir", join(dir, ".codex"),
    "--json", "--output-last-message", last, prompt];
  if (config.model) args.splice(1, 0, "--model", config.model);
  if (config.effort) {
    args.splice(1, 0, "-c", `model_reasoning_effort="${config.effort}"`);
  }
  const r = await spawnAsync("codex", args, { cwd: dir,
    env: { ...process.env, CODEX_HOME: home }, timeout: 20 * 60_000 });
  writeFileSync(join(dir, ".git", "codex-events.jsonl"), r.stdout ?? "");
  if (r.status !== 0) return { error: [r.error?.message, r.stderr]
    .filter(Boolean).join("\n") || "codex failed" };
  return { output: sh(dir, "cat", [last]) };
}

export async function runSession(dir, prompt, config) {
  if (config.agent === "agy") return runAgy(dir, prompt, config);
  if (config.agent === "codex") return runCodex(dir, prompt, config);
  if (config.agent === "claude") return runClaude(dir, prompt, config);
  throw new Error(`Unknown eval agent: ${config.agent}`);
}

export default class SkillAgent {
  constructor(options) {
    this.config = { agent: "agy", skills: "working",
      ...options.config };
    this.label = options.label;
  }

  id() {
    return `${this.config.agent}@${this.config.skills}`;
  }

  async callApi(prompt, context) {
    const dir = makeWorkdir(context.vars.case, this.config.skills);
    const run = runSession;
    const probes = (context.vars.probes ?? "").split(",").filter(Boolean)
      .map((name) => ({ name,
      request: readFileSync(join(ROOT, "evals", "probes", name,
        "request.txt"), "utf8"),
      before: { workdir: makeProbeWorkdir(name, join(dir, "memory")) },
    }));
    const result = await run(dir, prompt, this.config);
    if (!result.error) {
      for (const probe of probes) {
        probe.after = { workdir: makeProbeWorkdir(probe.name,
          join(dir, "memory")) };
        for (const phase of ["before", "after"]) {
          Object.assign(probe[phase], await run(probe[phase].workdir,
            probe.request, this.config));
          probe[phase].exposure = noteExposure(probe[phase].workdir);
        }
      }
    }
    const costs = [result.cost, ...probes.flatMap((probe) =>
      [probe.before?.cost, probe.after?.cost])]
      .filter((cost) => typeof cost === "number");
    return { ...result,
      ...(costs.length ? { cost: costs.reduce((sum, cost) => sum + cost, 0) }
        : {}), metadata: { workdir: dir, probes } };
  }
}

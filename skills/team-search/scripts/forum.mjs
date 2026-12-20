#!/usr/bin/env node
// Flat, lock-free shared forum for decentralized parallel agent teams.
// Plain Node >= 18, no external dependencies.
import {
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const VALID_GOALS = new Set(["max", "min"]);
const VALID_KINDS = new Set(["win", "fail", "note"]);
const SAFE_NAME = /^[A-Za-z0-9._-]+$/;
const POST_FILE = /^p(\d{5,})\.json$/;

function fail(message, code = 2) {
  process.stderr.write(`Error: ${message}\n`);
  process.exit(code);
}

function parseFlags(args, allowedFlags) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const key = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    if (!key) fail("empty flag name");
    if (!allowedFlags.has(key)) fail(`unknown flag --${key}`);
    if (Object.hasOwn(flags, key)) fail(`duplicate flag --${key}`);
    if (eq !== -1) {
      flags[key] = arg.slice(eq + 1);
    } else {
      const next = args[i + 1];
      if (next === undefined) fail(`missing value for --${key}`);
      flags[key] = next;
      i += 1;
    }
  }
  return { flags, positionals };
}

function requireDir(flags) {
  if (!flags.dir) fail("missing --dir <path>");
  return flags.dir;
}

function readMeta(dir) {
  try {
    const meta = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8"));
    if (!VALID_GOALS.has(meta.goal)) fail(`invalid goal in ${dir}/meta.json`);
    return meta;
  } catch (err) {
    if (err.code === "ENOENT") {
      fail(`forum not initialized at ${dir}; run 'init' first`);
    }
    fail(`cannot read forum metadata at ${dir}: ${err.message}`);
  }
}

function isBetter(score, current, goal) {
  if (score === null || score === undefined) return false;
  if (current === null || current === undefined) return true;
  return goal === "max" ? score > current : score < current;
}

function loadPosts(dir) {
  const postsDir = join(dir, "posts");
  let entries;
  try {
    entries = readdirSync(postsDir);
  } catch (err) {
    fail(`cannot read posts in ${dir}: ${err.message}`);
  }
  const files = entries
    .map((name) => {
      const m = POST_FILE.exec(name);
      return m ? { name, num: Number(m[1]) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.num - b.num);

  return files.map(({ name }) => {
    try {
      return JSON.parse(readFileSync(join(postsDir, name), "utf8"));
    } catch (err) {
      fail(`cannot parse post ${name}: ${err.message}`);
    }
  });
}

function formatId(num) {
  return `p${String(num).padStart(5, "0")}`;
}

function atomicWriteJson(filePath, data) {
  const tmp = `${filePath}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  renameSync(tmp, filePath);
}

function readSeen(dir, agent) {
  try {
    const data = JSON.parse(
      readFileSync(join(dir, "seen", `${agent}.json`), "utf8"),
    );
    return Number.isInteger(data.lastSeenNum) ? data.lastSeenNum : 0;
  } catch (err) {
    if (err.code === "ENOENT") return 0;
    fail(`cannot read seen state for ${agent}: ${err.message}`);
  }
}

function writeSeen(dir, agent, lastSeenNum) {
  const seenDir = join(dir, "seen");
  mkdirSync(seenDir, { recursive: true });
  atomicWriteJson(join(seenDir, `${agent}.json`), { lastSeenNum });
}

function validateAgent(agent) {
  if (!agent) fail("missing --agent <id>");
  if (!SAFE_NAME.test(agent) || agent === "." || agent === "..") {
    fail(`invalid agent id '${agent}' (use A-Z, a-z, 0-9, ., _, -)`);
  }
  return agent;
}

function cmdInit(args) {
  const { flags, positionals } = parseFlags(
    args,
    new Set(["dir", "goal", "metric"]),
  );
  if (positionals.length > 0) fail(`unexpected argument: ${positionals[0]}`);
  const dir = requireDir(flags);
  const goal = flags.goal;
  if (!VALID_GOALS.has(goal)) fail("missing or invalid --goal (use max or min)");
  const metric = (flags.metric ?? "score").trim();
  if (!metric) fail("--metric must not be empty");

  mkdirSync(join(dir, "posts"), { recursive: true });
  mkdirSync(join(dir, "seen"), { recursive: true });
  const metaPath = join(dir, "meta.json");
  const meta = {
    goal,
    metric,
    createdAt: new Date().toISOString(),
  };
  try {
    writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
    });
  } catch (err) {
    if (err.code === "EEXIST") fail(`forum already initialized at ${dir}`);
    fail(`cannot initialize forum at ${dir}: ${err.message}`);
  }
  process.stdout.write(`Initialized forum at ${dir} (${metric}, goal=${goal})\n`);
}

function cmdPost(args) {
  const { flags, positionals } = parseFlags(
    args,
    new Set(["dir", "agent", "title", "content", "content-file", "score", "kind"]),
  );
  if (positionals.length > 0) fail(`unexpected argument: ${positionals[0]}`);
  const dir = requireDir(flags);
  const meta = readMeta(dir);
  const agent = validateAgent(flags.agent);

  const title = (flags.title ?? "").trim();
  if (!title) fail("missing --title <one-line finding>");
  if (/[\r\n]/.test(title)) fail("--title must be a single line");

  const hasContent = flags.content !== undefined;
  const hasFile = flags["content-file"] !== undefined;
  if (hasContent === hasFile) {
    fail("provide exactly one of --content or --content-file");
  }
  let content;
  if (hasFile) {
    const file = flags["content-file"];
    try {
      content = file === "-" ? readFileSync(0, "utf8") : readFileSync(file, "utf8");
    } catch (err) {
      fail(`cannot read --content-file '${file}': ${err.message}`);
    }
  } else {
    content = flags.content;
  }
  if (!content.trim()) fail("post content must not be empty");

  const kind = flags.kind;
  if (!VALID_KINDS.has(kind)) fail("missing or invalid --kind (use win, fail, or note)");

  let score = null;
  if (flags.score !== undefined) {
    if (flags.score.trim() === "") fail(`invalid --score '${flags.score}'`);
    const parsed = Number(flags.score);
    if (!Number.isFinite(parsed)) fail(`invalid --score '${flags.score}'`);
    score = parsed;
  }
  if (kind === "win" && score === null) {
    fail("--kind win requires --score <number>");
  }

  const existing = loadPosts(dir);
  let authorBest = null;
  for (const p of existing) {
    if (
      p.agent === agent &&
      p.kind === "win" &&
      isBetter(p.score, authorBest, meta.goal)
    ) {
      authorBest = p.score;
    }
  }
  if (kind === "win" && isBetter(score, authorBest, meta.goal)) {
    authorBest = score;
  }

  const postsDir = join(dir, "posts");
  let nextNum =
    existing.length > 0 ? existing[existing.length - 1].num + 1 : 1;
  const createdAt = new Date().toISOString();
  const tmpPath = join(
    postsDir,
    `.tmp-${process.pid}-${randomBytes(4).toString("hex")}.json`,
  );

  try {
    for (;;) {
      const id = formatId(nextNum);
      const record = {
        id,
        num: nextNum,
        agent,
        kind,
        score,
        authorBest,
        title,
        content,
        createdAt,
      };
      writeFileSync(tmpPath, `${JSON.stringify(record, null, 2)}\n`, "utf8");
      try {
        linkSync(tmpPath, join(postsDir, `${id}.json`));
        process.stdout.write(`${id}\n`);
        return;
      } catch (err) {
        if (err.code === "EEXIST") {
          nextNum += 1;
          continue;
        }
        fail(`cannot publish post ${id}: ${err.message}`);
      }
    }
  } finally {
    try {
      unlinkSync(tmpPath);
    } catch {
      // ignore if already removed
    }
  }
}

function findBest(posts, goal) {
  let best = null;
  for (const p of posts) {
    if (
      p.kind === "win" &&
      p.score !== null &&
      isBetter(p.score, best?.score ?? null, goal)
    ) {
      best = p;
    }
  }
  return best;
}

function cmdList(args) {
  const { flags, positionals } = parseFlags(
    args,
    new Set(["dir", "agent", "limit"]),
  );
  if (positionals.length > 0) fail(`unexpected argument: ${positionals[0]}`);
  const dir = requireDir(flags);
  const meta = readMeta(dir);
  const agent = flags.agent !== undefined ? validateAgent(flags.agent) : null;
  let limit = 100;
  if (flags.limit !== undefined) {
    limit = Number(flags.limit);
    if (!Number.isInteger(limit) || limit < 1) {
      fail(`invalid --limit '${flags.limit}'`);
    }
  }

  const posts = loadPosts(dir);
  const lastSeen = agent ? readSeen(dir, agent) : 0;
  const best = findBest(posts, meta.goal);

  const bestSummary = best
    ? `${best.score} by ${best.agent} (${best.id})`
    : "none yet";
  process.stdout.write(
    `Forum: ${meta.metric} (goal=${meta.goal}) | posts=${posts.length} | best=${bestSummary}\n`,
  );

  if (posts.length === 0) return;

  const tailStart = Math.max(0, posts.length - limit);
  const shown = posts.filter((p, idx) => {
    const isNew = agent !== null && p.num > lastSeen;
    return idx >= tailStart || isNew;
  });

  for (const p of shown) {
    const isNew = agent !== null && p.num > lastSeen;
    const tag = isNew ? "NEW " : "    ";
    const scorePart = p.score === null ? "score=-" : `score=${p.score}`;
    const bestPart =
      p.authorBest === null ? "best=-" : `best=${p.authorBest}`;
    process.stdout.write(
      `${p.id} ${tag}[${p.kind}] ${p.agent} (${scorePart}, ${bestPart}): ${p.title}\n`,
    );
  }

  if (agent) {
    const maxNum = posts[posts.length - 1].num;
    if (maxNum > lastSeen) writeSeen(dir, agent, maxNum);
  }
}

function cmdRead(args) {
  const { flags, positionals } = parseFlags(args, new Set(["dir"]));
  const dir = requireDir(flags);
  readMeta(dir);
  if (positionals.length !== 1) fail("usage: read --dir <path> <post-id>");
  const id = positionals[0];
  if (!/^p\d{5,}$/.test(id)) fail(`invalid post id '${id}'`);

  let post;
  try {
    post = JSON.parse(readFileSync(join(dir, "posts", `${id}.json`), "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") fail(`post '${id}' not found`, 1);
    fail(`cannot read post '${id}': ${err.message}`);
  }

  const scoreStr = post.score === null ? "-" : String(post.score);
  const bestStr = post.authorBest === null ? "-" : String(post.authorBest);
  process.stdout.write(
    `${post.id} [${post.kind}] by ${post.agent} at ${post.createdAt}\n` +
      `score=${scoreStr} author_best=${bestStr}\n` +
      `title: ${post.title}\n\n` +
      `${post.content.trimEnd()}\n`,
  );
}

function cmdBest(args) {
  const { flags, positionals } = parseFlags(args, new Set(["dir"]));
  if (positionals.length > 0) fail(`unexpected argument: ${positionals[0]}`);
  const dir = requireDir(flags);
  const meta = readMeta(dir);
  const posts = loadPosts(dir);

  const counts = { win: 0, fail: 0, note: 0 };
  const byAgent = new Map();
  for (const p of posts) {
    counts[p.kind] = (counts[p.kind] || 0) + 1;
    if (p.kind !== "win" || p.score === null) continue;
    const prev = byAgent.get(p.agent);
    if (!prev || isBetter(p.score, prev.score, meta.goal)) {
      byAgent.set(p.agent, p);
    }
  }

  const ranked = [...byAgent.values()].sort(
    (a, b) =>
      (meta.goal === "max" ? b.score - a.score : a.score - b.score) ||
      a.num - b.num,
  );
  const winner = ranked[0] ?? null;

  process.stdout.write(
    `Metric: ${meta.metric} (goal=${meta.goal})\n` +
      `Posts: ${posts.length} (win=${counts.win}, fail=${counts.fail}, note=${counts.note})\n`,
  );
  if (!winner) {
    process.stdout.write("Winner: none (no winning posts)\n");
    return;
  }
  process.stdout.write(
    `Winner: ${winner.score} by ${winner.agent} (${winner.id}) — ${winner.title}\n`,
  );
  process.stdout.write("Leaderboard:\n");
  for (const p of ranked) {
    process.stdout.write(`  ${p.agent}: ${p.score} (${p.id}) — ${p.title}\n`);
  }
}

const [command, ...rest] = process.argv.slice(2);
switch (command) {
  case "init":
    cmdInit(rest);
    break;
  case "post":
    cmdPost(rest);
    break;
  case "list":
    cmdList(rest);
    break;
  case "read":
    cmdRead(rest);
    break;
  case "best":
    cmdBest(rest);
    break;
  default:
    fail(
      "usage: forum.mjs <init|post|list|read|best> --dir <path> [options]",
    );
}

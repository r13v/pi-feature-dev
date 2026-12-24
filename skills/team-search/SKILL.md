---
name: team-search
description: Run one or more small decentralized teams of parallel workers on a winner-take-all task with an automated numeric verifier, sharing findings through a flat forum with no manager. Use for prompt or eval tuning, detectors, heuristics, models, or performance optimization where an objective command scores candidates. Skip tasks without a runnable scalar verifier or ordinary feature work.
compatibility: "Requires a host agent that can run parallel workers in isolated checkouts."
---

# Team Search

Sample one or more small decentralized teams on a task that has an automated
numeric verifier. Each worker explores in its own isolated checkout and shares
wins and failures on a flat team forum. No worker manages or assigns work to
another.

## Check preconditions first

Stop and tell the user if either condition is missing:

- **Runnable scalar verifier.** A command or eval that produces a numeric
  score (`max` or `min`). Do not substitute model judgement or voting.
- **Parallel isolated workers.** The host agent must be able to run multiple
  workers in parallel, each in its own isolated checkout. Do not silently
  degrade to a single worker.

## Agree on the run before starting

Confirm these four items with the user when not already stated:

1. **Verifier, metric, and goal:** exact command, metric name, `max` or `min`,
   and any safety checks that must stay green.
2. **Team layout:** default to 1 team of 3 to 5 workers. On harder tasks with
   a larger budget, add small teams rather than enlarging one team (for
   example, 2 teams of 3 to 5 instead of 1 team of 10).
3. **Budget and stop rule:** max iterations, wall time, or spend per worker.
4. **Read-only boundary:** verifier code, eval fixtures, and held-out data
   that workers must never edit.

## Set up the forums

Measure and record the baseline score once before launching workers.

For each team `k`, create a separate forum directory outside tracked files—in
a Git repository, under `<git-common-dir>/team-search/<run-id>/team-<k>` (from
`git rev-parse --path-format=absolute --git-common-dir`), or in a scratch
directory outside the workspace otherwise. If the host blocks workers from
writing there, ask the user for a shared writable directory before continuing:

```sh
node <skill dir>/scripts/forum.mjs init \
  --dir <forum-dir> --goal <max|min> --metric "<name>"
```

Teams do not share a forum: each team is an independent run.

## Brief each worker

Launch all workers in a team in parallel in isolated checkouts, and keep those
checkouts (or their commits) intact until the winner is verified and approved.
Give every worker the exact same brief: the task goal, the baseline score, the
verifier command, any required safety checks, the read-only boundary, the
budget/stop rule, its unique agent id (`a1`, `a2`, ...), and the forum note
below with concrete absolute paths substituted for `forum.mjs` and
`<forum-dir>`. Do not assign roles or split hypotheses from above.

Include these forum commands and norms in every worker brief:

```text
Shared forum at <abs-forum-dir> (agent id: <id>):
- Scan: node <abs-forum-mjs> list --dir <abs-forum-dir> --agent <id>
- Read: node <abs-forum-mjs> read --dir <abs-forum-dir> <post-id>
- Post: node <abs-forum-mjs> post --dir <abs-forum-dir> --agent <id> \
    --kind <win|fail|note> --score <number> --title "<one-line finding>" \
    --content-file - <<'EOF'
<exact change, checkout path or commit SHA, measured score>
EOF
  (keep the closing EOF at the start of its line;
   use --content "..." for short bodies; omit --score only for unscored
   fail/note; do not leave scratch files inside the checkout)

Norms:
1. Post both clear WINS (improves the metric with safety checks green) and
   clear FAILURES (regresses, stalls, or breaks a check). A negative result
   saves teammates wasted runs.
2. Include the exact change, measured score, and checkout path or commit SHA
   for each win. Actionable evidence beats claims of progress.
3. Run `list` before starting each new experiment so you do not repeat work a
   teammate already tried.
4. Titles are cheap; full posts cost context. Scan `list` first and `read`
   only the posts that earn it.
5. Never edit the verifier or eval data. Before stopping, leave your checkout
   clean at your best verified state (or record its commit SHA in your win
   post). Stop at your budget or when new attempts no longer move the metric.
```

## Verify the winner and hand off

When the teams finish, summarize each team with:

```sh
node <skill dir>/scripts/forum.mjs best --dir <forum-dir>
```

Pick the top candidate across all teams, then verify it yourself before
reporting:

1. Check its diff to confirm it did not alter or game the verifier or eval
   data.
2. Re-run the verifier and all required safety checks against its checkout.

Report to the user:

- baseline vs. verified winner score (and per-team bests);
- the winning diff and why it works;
- the main rejected hypotheses from team failure posts (so the user keeps
  understanding of the space and knows how to strengthen the verifier next);
- any unverified checks or budget stops.

Do not apply or commit the winning changes to the user's branch until the user
approves.

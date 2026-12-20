---
name: drive
description: Take a non-trivial feature from a raw request to validated, cleaned-up changes in one run. Clarify decisions with grill when needed, implement with feature-dev, run one fresh-context review (diff review and final-check combined), and run deslop only when bloat is flagged or the diff is large. Use for end-to-end feature work or starting from a backlog item; use quick mode to skip grill. Skip mechanical edits, small fixes, and non-implementation work.
---

# Drive

Take one non-trivial implementation request through a lean pipeline:

```text
[grill] → [deepen] → feature-dev → review → [deslop]
```

This skill orchestrates the stages, passes each result forward, and keeps the
approval points of each stage. Drive ends with validated changes in the working
tree. Do not commit, push, open a PR/MR, merge, or deploy unless the user asks;
when asked, run the `land` skill after setting `status: finished`.

Load each stage's skill when it starts. Talk in the user's language.

## Check the request first

Use drive only for non-trivial implementation. For a mechanical edit, small fix,
or non-implementation work, name the shorter path and stop. If started without
the user asking, propose drive and wait.

If the request is a backlog item (file path or ticket key), read it per the
`backlog` skill and re-verify its `where` and evidence against the current code.
A moved line alone does not make an item stale: update `where` and continue. If
the claim is truly stale or already done, offer to drop it and stop. If `worth`
is `no`, state why and ask before continuing. Delete a backlog item file during
feature-dev as part of the task.

## Progress file

Keep pipeline state in `<git-common-dir>/drive/<run-id>.md` (from
`git rev-parse --path-format=absolute --git-common-dir`), using a slug like
`20261022-1530-add-export`. Git ignores this directory. If the host blocks
writing there, ask where to store it before continuing.

Before starting, check for an active file (`status: active`) on the current
branch. If it matches this task, resume from the first stage without a result
(treat a legacy file with both `feature-dev review` and `final-check` done as
`review: done`; ignore legacy `elevate`/`retro`/`deferred ideas` entries).
Otherwise start a new run: fetch `origin` (warn if behind, continue on fetch
failure) and write frontmatter (`status: active`, `mode: full|quick`, `run_id`,
`branch`, `start_commit`, `started`), the original request, and stage entries
(`grill`, `deepen`, `feature-dev`, `review`, `deslop`).

All working-tree changes since `start_commit` (plus untracked non-ignored files)
are changes of this task; note any pre-existing uncommitted edits in one line.
Update each stage entry with its status (`done` or `skipped: <reason>`) and key
result (decisions, acceptance criteria, checks run). Do not start a stage until
earlier stages are `done` or `skipped`. Set `status: finished` when done.

## Choose the stages

- **`grill`:** Run by default. Skip with `skipped: settled specification and
  delegated decisions` when the user delegates decisions and current specs
  settle all material questions—first verify the spec against the code and
  record the delegated authority, spec paths, and `Grill Result` in the progress
  file. Documentation alone never grants authority. In `quick` mode, skip grill,
  but if the request changes a public contract, persisted schema, or security
  boundary without a settled design, warn about costly rework and offer `grill`
  first.
- **`deepen`:** Select after `grill`. Run only when a premise depends on raw
  data, an acceptance criterion lacks a concrete check, or validation depends on
  data outside the repo; skip otherwise (and in `quick` mode).
- **`feature-dev`:** Always runs.
- **`review` (combined diff review + final-check):** Always run ONE fresh-
  context subagent after implementation. Do not spawn a second `final-check`
  subagent. Do not skip in `quick` mode.
- **`deslop`:** Run ONLY when `review` flags bloat/slop, the production diff
  exceeds ~400 lines, or the user asks. Otherwise mark `skipped: no bloat
  flagged`.

Honor explicit user overrides. State selected and skipped stages in one line.

## Run the stages

1. **Grill.** Run the interview and confirm `Grill Result`. If the settled scope
   still spans a large risky schema or contract migration, offer to slice it
   into smaller `drive` runs (safe preparatory seam or thin slice first, rest
   deferred to `backlog`).
2. **Deepen.** Continue without a separate pause unless `deepen` lists blockers.
   If `deepen` names a raw-data check that tests a mechanism's premise, run it
   BEFORE `feature-dev` builds anything; if refuted, stop and report to the
   user. Add remaining targets and external validations to acceptance criteria.
3. **Feature-dev.** Implement the confirmed scope (keep its design approval
   checkpoint unless delegated or already chosen in `Grill Result`). In `quick`
   mode, record expected behavior, non-goals, and acceptance criteria in the
   progress file before editing. When the changed code has a runnable interface
   (CLI, HTTP endpoint, UI, or worker) working in this environment, exercise the
   main path and one key edge case against the real runtime yourself and record
   the observed result in the progress file. Finish only when every acceptance
   criterion has evidence (test, command output, or file:line).
4. **Review (fresh context).** Run ONE read-only subagent with a fresh context
   (do not pass this conversation). Give it the progress file path, acceptance
   criteria, diff commands (`git diff <start_commit>` and untracked files), and
   any repo standards doc (`CODING_STANDARDS.md`, `CONTRIBUTING.md`). Ask it to
   check in one pass:
   - every requirement, acceptance criterion, and deepen target;
   - bugs, edge cases, and stale docs/contracts for renamed or changed behavior;
   - structural slop, duplicates, or test/comment bloat;
   - out-of-scope findings listed separately.

   If the host cannot run subagents, run the review yourself and record `self`
   instead of `subagent` in `review: done (<runner>): <N> findings`. Before
   fixing any finding, open the cited code and confirm it—verify behavior bugs
   with a failing test or direct computation (reviewers can be wrong about the
   expected result). Drop unconfirmed findings. Fix confirmed in-scope issues
   yourself and rerun affected checks, including slow or paid checks whose
   inputs changed.
5. **Deslop (conditional).** If triggered, run `deslop` in apply mode on this
   task's diff only, then rerun affected checks.

Do not defer in-scope problems or topics the user is discussing now—fix them or
ask whether to drop them. List genuinely out-of-scope ideas in the output; call
the `backlog` skill only when the user asks.

## Output

- Stages run and skipped (with reasons).
- Changes, touched files, and key decisions.
- Validation run (with observed runtime checks) and anything unverified.
- Progress file path and any out-of-scope follow-up ideas.
- Ask whether to run `land` to commit/open a PR/MR (unless already specified).

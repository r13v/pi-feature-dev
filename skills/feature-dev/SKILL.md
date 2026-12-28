---
name: feature-dev
description: Take a non-trivial feature from a raw request or backlog item to validated, cleaned-up changes in one run. Settle decisions with grill when needed, design and implement with one writer, run one fresh-context review (diff review and final-check combined), and run deslop only when bloat is flagged or the diff is large. Use `feature-dev quick` to skip grill and deepen. Skip mechanical edits and small fixes.
compatibility: "Portable across coding assistants; subagents and progress tools are optional."
---

# Feature Dev

Take one non-trivial feature request through a lean end-to-end flow:

```text
[grill] → [deepen] → design & implement → review → [deslop]
```

Scale the workflow to the request. The user's explicit scope and authorization
take precedence over defaults: for standalone design-only or verification-only
requests (not a paused end-to-end run), run only those phases without editing
files or creating a progress file; for mechanical edits or small fixes, name
the shorter path and stop. Do not commit, push, open a PR/MR, merge, or deploy
unless the user asks; when asked, run `land` after setting `status: finished`.

Load each stage's skill when it runs. Talk in the user's language.

## Keep the user oriented

**Task brief.** Read the request and the relevant code. Then, before the first
question or edit, send the user a brief in this layout, with labels in the
user's language:

```md
### <Task in a few words>

**Problem:** <what is wrong now, and for whom>

**Task:** <what you will change, as you understand it>

**Result:** <what will be different when the task is done>

**Not sure:** <assumptions that can change the task; omit if none>
```

Write one or two short sentences for each label. Do not wait for confirmation.
If an answer changes the task, send the changed lines.

**Questions.** The user may see only the question dialog. Put the context in
the question text itself, in this order, with a blank line between the parts:

1. What happens now, and why a decision is necessary (1–2 short sentences).
2. What depends on the answer (one sentence).
3. The question, alone on the last line.

Use plain text without Markdown in a dialog, because it may show the markup as
is. Explain each new term or code name in plain words. Keep option labels to a
few words. In each option description, state what the user gets and what it
costs.

## Backlog items

If the request is a backlog item (file path or ticket key), read it per
`backlog` and re-verify its `where` and evidence against the current code. A
moved line alone does not make an item stale: update `where` and continue. If
the claim is truly stale or already done, offer to drop it and stop. If `worth`
is `no`, state why and ask before continuing. Delete a backlog item file during
implementation as part of the task.

## Progress file

For end-to-end runs, keep state in `<git-common-dir>/feature-dev/<run-id>.md`
(from `git rev-parse --path-format=absolute --git-common-dir`), using a slug
like `20261022-1530-add-export`. Git ignores this directory. If the host blocks
writing there, ask where to store it before continuing.

Before starting, check for an active file (`status: active`) on the current
branch. If it matches this task, resume in current stage order (`grill`,
`deepen`, `implement`, `review`, `deslop`) from the first stage without a
result: insert any missing required stage (such as `review` before `deslop`)
and mark removed legacy stages (`elevate`, `final-check`, `retro`, `deferred
ideas`) `skipped: merged/removed` instead of running them. Otherwise start a
new run: fetch `origin` (warn if behind, continue on fetch failure) and write
frontmatter (`status: active`, `mode: full|quick`, `run_id`, `branch`,
`start_commit`, `started`), the original request, and stage entries (`grill`,
`deepen`, `implement`, `review`, `deslop`, initially `pending`).

All working-tree changes since `start_commit` (plus untracked non-ignored
files) are changes of this task; note pre-existing uncommitted edits in one
line. Update each stage entry with its status (`done` or `skipped: <reason>`)
and key result (decisions, acceptance criteria, checks run). Do not start a
stage until earlier stages are `done` or `skipped`. Set `status: finished`
only when all five stages are `done` or `skipped`.

## Choose the stages

- **`grill`:** Run by default when material decisions are unsettled. Skip with
  `skipped: settled specification and delegated decisions` when the user
  delegates decisions and current specs settle all material questions—first
  verify the spec against the code and record the delegated authority, spec
  paths, and `Grill Result` in the progress file. Documentation alone never
  grants authority. In `quick` mode, skip grill, but if the request changes a
  public contract, persisted schema, or security boundary without a settled
  design, warn about costly rework and offer `grill` first.
- **`deepen`:** Select after `grill`. Run only when a premise depends on raw
  data, an acceptance criterion lacks a concrete check, or validation depends
  on data outside the repo; skip otherwise and in `quick` mode.
- **`implement` (design & implement):** Always runs unless stopped earlier.
- **`review` (combined diff review + final-check):** Always run ONE fresh-
  context subagent after implementation. Do not spawn a second `final-check`
  subagent. Do not skip in `quick` mode.
- **`deslop`:** Run ONLY when `review` flags bloat/slop, the production diff
  exceeds ~400 lines, or the user asks. Otherwise mark `skipped: no bloat
  flagged`.

Honor explicit user overrides. State selected and skipped stages in one line.

## 1. Grill and Deepen

- **Grill.** Run the interview and confirm `Grill Result`. If the settled scope
  still spans a large risky schema or contract migration, offer to slice it
  into smaller `feature-dev` runs (safe preparatory seam or thin slice first,
  rest deferred to `backlog`).
- **Deepen.** Continue without a separate pause unless `deepen` lists blockers.
  If `deepen` names a raw-data check that tests a mechanism's premise, run it
  BEFORE building anything; if refuted, stop and report to the user. Add
  remaining targets and external validations to acceptance criteria.

## 2. Design and Implement

**Discovery.** Inspect affected entry points, callers, existing controls and
utilities, and nearby tests. Read `GLOSSARY.md` or `CONTEXT.md` (and any map
file) first so new names, exports, and docs use canonical domain terms and
avoid `_Avoid_` terms. Research discoverable facts before asking; resolve
remaining material unknowns in one concise batch. In `quick` mode, record
expected behavior, non-goals, and acceptance criteria in the progress file
before editing.

**Design.** State files to change and build order before editing.

- When coupling makes the edit risky, plan a preparatory structural step first
  (extract a seam, move code that changes together) before changing behavior.
  For breaking contract or schema migrations, consider staged or parallel
  change (expand, migrate, contract) or landing new code unplugged behind a
  seam.
- For lifecycles, protocols, or concurrent shared state, list states and
  invariants, find the shortest event sequence that could break each invariant
  (use `model-check` when orders are too many to trace by hand), and plan a
  test replaying that sequence against the real code.
- Present 2–3 structurally distinct approaches and recommend one when the
  change alters a public contract, data model/schema/persisted state, spans
  several modules or layers, or introduces a new abstraction, dependency, or
  extension point. Compare touched components, data flow, trade-offs, what
  types or a shared boundary enforce versus caller discipline, and which
  components the next typical extension touches. Wait for the user's choice
  unless already chosen in `Grill Result` or delegated.

**Implementation and validation.** Implement with one writer. Reuse existing
code, controls, and conventions. Finish and verify any preparatory structural
step with existing checks before behavioral edits so structural and behavioral
changes stay separable. Add or update tests and stale docs. For a new critical
guard or regression fix, verify the test fails without the guard/fix, then
restore it and rerun.

- Before changing failure handling on a shared flag or status, identify all its
  distinct causes and verify each outcome.
- When a fix touches a shared contract, schema, or helper across multiple
  providers, drivers, or clients, verify the real path of sibling providers.
- Run relevant project checks. Judge success strictly by exit status (preserve
  failure status across pipes with `pipefail`), never by empty or truncated
  output. For equality checks (hashes, diffs, counts), confirm both sides are
  non-empty before claiming a match. A new lint or type warning in a changed
  file is a failure unless accepted.
- When the changed code has a runnable interface (CLI, HTTP endpoint, UI, or
  worker) working in this environment, exercise the main path and one key edge
  case against the real runtime yourself and record the observed result in the
  progress file. Finish only when every acceptance criterion has evidence.

## 3. Review and Deslop

**Review (fresh context).** Run ONE read-only subagent with a fresh context (do
not pass this conversation). Give it the progress file path, acceptance
criteria, diff commands (`git diff <start_commit>` and untracked files), and
any repo standards or glossary doc (`CODING_STANDARDS.md`, `CONTRIBUTING.md`,
`GLOSSARY.md`, `CONTEXT.md`). Ask it to apply `final-check` in review-only
mode and check in one pass:

- every requirement, acceptance criterion, and deepen target;
- bugs, edge cases, stale checks whose inputs changed, stale docs/contracts
  for renamed or changed behavior, and glossary `_Avoid_` terms;
- structural slop, duplicates, or test/comment bloat;
- out-of-scope findings listed separately.

Record `review: done (subagent): <N> findings` in the progress file. If the
host cannot run subagents, run the review yourself and record `self` instead
of `subagent`. Before fixing any finding, open the cited code and confirm
it—verify behavior bugs with a failing test or direct computation (reviewers
can be wrong about the expected result). Drop unconfirmed findings. Fix
confirmed in-scope issues yourself and rerun affected checks, including slow
or paid checks whose inputs changed.

**Deslop (conditional).** If triggered, run `deslop` in apply mode on this
task's diff only, then rerun affected checks.

Do not defer in-scope problems or topics the user is discussing now—fix them or
ask whether to drop them. List genuinely out-of-scope ideas in the output; call
`backlog` only when the user asks.

## Output

- Stages run and skipped (with reasons).
- Changes, touched files, chosen approach, and key decisions.
- Validation actually run (including observed runtime checks) and anything
  unverified. Never claim a skipped check passed.
- Progress file path (for end-to-end runs) and any out-of-scope follow-ups.
- Ask whether to run `land` to commit/open a PR/MR (unless already specified).

---
name: feature-dev
description: Develop non-trivial features that need repository exploration and design decisions, through implementation, review, and validation. Skip mechanical edits and small fixes.
compatibility: "Portable across coding assistants; delegation and progress tools are optional."
---

# Feature Dev

Deliver the requested feature using the project's existing patterns. Scale the
workflow to the change; phases below are checkpoints, not mandatory separate
turns or reports.

## Scope and decisions

The user's request and existing authorization take precedence over workflow
defaults. Research discoverable facts before asking. State routine assumptions
and proceed; honor delegated choices without asking again. The only default
checkpoint is design approval when a design trigger applies.

## Discovery

Define expected behavior, constraints, non-goals, and completion evidence.
Inspect affected entry points, callers, existing controls/utilities, and nearby
tests. If the repository keeps `GLOSSARY.md` or `CONTEXT.md` (and any map file),
read it first so new names, exports, and docs use canonical domain terms and
avoid `_Avoid_` terms.

Resolve material unknowns affecting design in one concise batch; skip questions
when the request and code already answer them.

## Design

Briefly state the plan before editing: files to change and build order.

When coupling makes the edit risky, plan a preparatory structural step first
(extract a seam, move code that changes together) before changing behavior. For
breaking contract or schema migrations, consider staged or parallel change
(expand, migrate, contract) or landing new code unplugged behind a seam.

For lifecycles, protocols, or concurrent shared state, list states and
invariants, find the shortest event sequence that could break each invariant
(use `model-check` when orders are too many to trace by hand), and plan a test
replaying that sequence against the real code.

Present 2–3 structurally distinct approaches and recommend one when the change:

- alters a public contract (API, CLI, config, file format, or event);
- alters a data model, schema, or persisted state;
- spans several modules or layers;
- introduces a new abstraction, dependency, or extension point.

Compare approaches on touched components, data flow, trade-offs, what types or a
shared boundary enforce versus what relies on caller discipline, and which
components the next typical extension would touch. Wait for the user's choice
unless already chosen or delegated. When no trigger applies, state the approach
and proceed.

## Implementation

Implement with one writer. Reuse existing code, controls, and conventions.

When the design has a preparatory structural step, finish and verify it with
existing checks before starting behavioral edits. Keep structural and behavioral
changes easy to separate.

Add or update tests protecting changed behavior and regression risks, and update
docs that would become stale. For a new critical guard or regression fix, verify
the test fails without the guard/fix, then restore it and rerun. Revise the
approach if evidence invalidates it; ask only when a material decision or new
authority is needed.

## Review and validation

Inspect the actual diff for correctness, security, requirement coverage,
convention fit, and unnecessary complexity.

- Before changing failure handling on a shared flag or status, identify all its
  distinct causes and verify each outcome.
- When a fix touches a shared contract, schema, or helper across multiple
  providers, drivers, or clients, verify the real path of sibling providers too.
- Fix confirmed in-scope defects; report unrelated issues separately without
  expanding scope.

Run relevant project checks. Judge success strictly by exit status (preserve
failure status across pipes with `pipefail`), never by empty or truncated
output. For equality checks (hashes, diffs, counts), confirm both sides are
non-empty before claiming a match. A new lint or type warning in a changed file
is a failure unless accepted. Perform runtime or visual verification when part
of the task.

## Completion

Finish when acceptance criteria are met, required checks pass, and no confirmed
in-scope blocker remains. Summarize changes, touched files, chosen approach and
assumptions, validation actually run, and any blockers or unverified items.
Never claim a skipped check passed.

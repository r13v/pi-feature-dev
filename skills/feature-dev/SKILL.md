---
name: feature-dev
description: Develop non-trivial features that need repository exploration and design decisions, through implementation, review, and validation. Skip mechanical edits and small fixes.
compatibility: "Portable across coding assistants; delegation and progress tools are optional."
---

# Feature Dev

Deliver the requested feature using the project's existing patterns. Scale the
workflow to the change; the phases below are checkpoints, not mandatory separate
turns, reports, or agent passes.

## Scope and decisions

The user's request and existing authorization take precedence over workflow
defaults. A request to implement authorizes implementation and fixes needed to
complete that scope. A request for design or review alone does not.

Ask when a missing decision materially changes product behavior, a public
contract, scope, or an irreversible action. Research discoverable facts first.
State routine implementation assumptions and proceed; honor delegated choices
without asking the user to approve the same decision again. The only default
checkpoint is design approval when a design trigger applies. If the user
requests another approval checkpoint, present a concrete proposal and wait
there.

## Discovery and exploration

Define the expected behavior, constraints, non-goals, and evidence of
completion.
Inspect the affected entry points, exports, immediate callers, shared utilities,
and nearby tests. Follow dependencies far enough to understand the change's
impact; a full repository map or fixed file count is unnecessary.
When the repository keeps `GLOSSARY.md` or `CONTEXT.md` (and a map file, if
present), read the relevant glossary before designing so new names, docs, and
contracts follow the canonical domain language and avoid `_Avoid_` terms.

Use lightweight progress tracking for work spanning several steps. Optional
read-only workers can investigate independent questions when delegation is
available and permitted; ask them for file:line entry points, the execution
flow and data flow, side effects, cross-cutting concerns such as auth, logging,
and caching, risks, and the essential files, then read those files yourself
before designing.
For a large feature, run two or three such passes in parallel, each with a
different focus: similar existing features, the architecture and abstractions of
the affected area, or user-facing and testing patterns. Otherwise work locally.
Keep one writer in a checkout.

## Clarification

Resolve material unknowns using repository evidence and focused questions. Keep
independent work moving while a question is pending. Do not add a question phase
when the request and code already establish the answer.

Before design, check the request and findings for gaps in scope boundaries, edge
cases, error handling, integration points, backward compatibility, and
performance or security needs. Ask about the gaps that change the design, in one
organized batch; assume and state the rest.

## Design

Describe the intended implementation and validation briefly before editing; name
the files to change, the build order for multi-file changes, and a rough
production-code size band—`S` (<50 lines), `M` (50–250), `L` (250–600), or
`XL` (600+), excluding tests, fixtures, and generated files.

When coupling around the edit makes the change hard or risky, plan a
preparatory structural step first—such as extracting a seam, moving code that
changes together into one place, or renaming—before changing behavior. For
large features or risky contract or schema migrations, consider staged
delivery: landing new code unplugged behind a seam, or using parallel change
(expand, migrate, contract) instead of a single switch.

When the change adds or changes a lifecycle, a protocol, or concurrent access
to shared state, list its states and the invariants that must hold, in the
user's words. For each invariant, find the shortest sequence of events that
could break it, such as a retry during a cancel. Plan a test that replays that
sequence step by step against the real code. When the orders of events are
too many to trace by hand, find these sequences with the `model-check` skill.

Present alternatives when the change does any of these:

- changes a public contract: API, CLI, configuration, file format, or event;
- changes a data model, schema, or persisted state;
- spans several modules or layers;
- introduces a new abstraction, dependency, or extension point.

Then give two or three approaches that differ in structure, not in naming. Use
these lenses as prompts, not a quota: minimal change with maximum reuse, clean
boundaries for maintainability, and a pragmatic balance. For each approach, give
the files and components it touches, its data flow, its trade-offs and risks,
and how it would be validated. When invariants or extensibility distinguish the
approaches, explain what types or a shared boundary enforce, what depends on
caller discipline, and which components the next typical extension would
change.
Do not estimate exact future line counts or add abstractions without a concrete
gain; compare approaches with rough production-code size bands instead.

When delegation is available and permitted, and the user has not chosen an
approach, get the approaches from two or three read-only workers in fresh
contexts. Give each worker the request, the constraints, the essential files,
and one lens. Ask one worker for the most direct approach that meets the
constraints with the existing patterns, and another for an approach of a
different structure. Do not show a worker the approaches of the others:
workers that see each other converge on one idea. Read the files that each
approach names, and drop an approach that the code contradicts.

Recommend the approach that best fits this task's scale, urgency,
complexity, and conventions, and explain why. Then wait for the user's choice,
unless the user asked you to proceed without design approval or already chose
an approach.

When none of these triggers applies, state the single approach and proceed.

## Implementation

Implement the authorized scope with one writer. If handing off to an isolated
worker, supply the request, relevant files, decisions, constraints, acceptance
criteria, validation commands, and authority boundaries. Also supply the
options that the user rejected, with the reason: a worker that sees only the
chosen option can bring a rejected one back.

When the design includes a preparatory structural step, complete it before
changing behavior and run existing checks to confirm that behavior did not
change. Keep structural cleanup separate from behavioral edits so each change
is easy to review and revert.

An edit by a script or a search-and-replace can match nothing, or match more
than you intended, and report no error. Before the edit, write down the
files that you intend to change and a count that the edit must keep or
change, such as the tests in a file or the occurrences of a word. After the
edit, compare the list of changed files and the count with your note. Match
whole words, so that a new name does not match inside a longer name, unless
the edit targets part of a word.

Reuse existing code and match project conventions. Add or update tests when they
protect a changed requirement or regression risk. Reuse adequate existing checks
for mechanical or low-impact edits. Update documentation when the feature
changes what a reader needs to know. For a new critical guard or a regression
fix, verify that its test fails without the guard or fix, then restore it and
rerun the test. Do not mutate every condition as a routine quota.

If evidence invalidates the approach, revise it within scope. Ask only when the
revision needs a material user decision or authority not already granted.

## Review and validation

Inspect the actual diff for correctness, security, requirement coverage,
meaningful tests, convention fit, and unnecessary complexity or duplication.
Compare the actual production-code diff (excluding tests, fixtures, and
generated files) and changed files against the planned size band and file list.
If the diff jumps two or more bands, exceeds twice the planned band's upper
bound (for non-trivial diffs), or touches unexpected modules, investigate why:
hidden coupling, expanded scope, or avoidable complexity. Simplify avoidable
complexity within scope; never compress code or drop tests just to fit the
estimate. Use independent review only when its benefit justifies it and the
host permits it; there is no review-worker quota.

Verify findings against the code. Keep only findings caused by the change that
break behavior or a stated project rule, each with file:line, impact, and a fix;
drop speculation and style points no rule covers. Before changing failure
handling based on a shared flag or status, identify its distinct causes and
check the changed behavior against each affected outcome. When a fix changes
a shared contract, schema, or execution path for one provider, driver, or
client, verify the real path of the other providers or clients that share it
before building further. Fix confirmed issues
within the authorized scope. Report unrelated issues separately without
expanding the task or asking permission to fix ordinary defects in the requested
work.

Run the relevant project checks and any required final checks. Determine
success from the check's exit status, not from empty or truncated output.
For an equality check (such as before/after hashes, diffs, or counts), verify
that both sides are non-empty before reporting a match.
When piping output, preserve the check's failure status, such as with
`pipefail`; the last command's success is not the check's success. A new linter
or type warning in a changed file is a failure, unless the user accepts it.
After a failure, fix its in-scope cause and rerun affected checks. Broaden or
repeat validation only for new changes, failures, or an unresolved risk. If
runtime or visual inspection is part of the requested result, perform it
before completion.

## Completion

Continue until the acceptance criteria are met, required checks pass, and no
confirmed in-scope blocker remains. A first implementation or a clean-looking
diff is not completion. If blocked by missing access, a user decision, or an
unrelated baseline failure, state the evidence and what remains unverified.

Summarize what changed, files touched, key decisions with the chosen approach
and its rationale, assumptions made, validation actually performed, material
limitations, and follow-ups. When the production-code diff or touched modules
significantly exceeded the planned size band or file list, state the planned vs.
actual size and the root cause. Do not claim a check passed if
it was skipped.

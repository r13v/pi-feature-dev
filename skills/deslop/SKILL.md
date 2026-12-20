---
name: deslop
description: Audit or apply subtractive cleanup of accumulated test, verification, fallback, and comment bloat. Use for an explicit semantic cleanup request, not routine refactoring.
---

# Deslop

Remove complexity accumulated during coding-agent edit cycles. This is a
semantic cleanup policy, not a formatter, generic refactorer, or redesign tool.

## Priority order

Inspect in this order, and always run the comment check when comments are in
scope:

1. **Test-suite bloat.** Map tests to `owner -> branch -> observable result ->
   failure domain`. Consolidate duplicate, dominated, or implementation-detail
   tests while keeping the strongest independent behavioral root per distinct
   failure domain (success, rejection, error, safety, persistence,
   compatibility). Remove test-only fixtures and helpers serving deleted tests.
   Reduce test surface, not observable production behavior.
2. **Verification theater.** Remove checksums, receipts, manifests, and
   validators whose producer and verifier share the same failure domain.
3. **Defensive and fallback bloat.** Inside trusted code, prefer fail-visible
   behavior: remove broad catches, catch-and-fallback, catch-log-rethrow,
   speculative defaults/legacy merges, and compatibility branches without an
   independent contract or non-test caller. A bug fix replaces wrong behavior;
   it does not keep it behind a fallback.
4. **Comment noise.** Inspect every comment in scope (after code edits). Keep
   only short, accurate comments explaining *why* something exists when code
   cannot show it. Delete restatements, edit-history notes, and commented-out
   code. See [code-smells.md](references/code-smells.md#comment-check).

## Closed justification loops

Follow justification chains outward to an independent evidence root: a current
user requirement, real external caller, public contract, protocol spec, or
security/persistence/numerical boundary.

If production slop (e.g., a speculative fallback, wrapper, or internal checksum)
and its dedicated test exist only to justify each other (**mutual-support
slop**), delete the whole cluster together. Do NOT delete a distinct externally
observable rejection, error, or documented compatibility behavior merely because
a test is its clearest specification.

## Modes, evidence, and confidence

- **Default / `audit`:** read-only report of candidates, evidence, and loops.
- **`apply` (or explicit cleanup request):** edit only within authorized scope.
- **`tests` / `deep` / explicit paths:** scope to tests, full repo (excluding
  generated/vendored/lockfiles), or named paths. Without edit authorization,
  stay read-only. For current-branch scope, use the merge base plus uncommitted
  and untracked changes.

Check `AGENTS.md`/`CLAUDE.md`, callers, tests, specs, and active configs before
editing. Classify each candidate:

- **HIGH:** proven redundant, unreachable, or self-justifying → delete in apply.
- **MEDIUM:** missing caller/history/boundary evidence → do not delete yet.
- **LOW / PRESERVE:** security, auth, concurrency, persistence, protocol,
  supported compatibility, or scientific invariants → keep unless disproven.

Load bundled references only when needed:
[test-smells.md](references/test-smells.md),
[verification-and-trust.md](references/verification-and-trust.md),
[code-smells.md](references/code-smells.md),
[scientific-code.md](references/scientific-code.md),
[evidence-and-reachability.md](references/evidence-and-reachability.md).

## Budget and verification

Target a negative line budget: zero new abstractions, wrappers, or verification
machinery. Delete tests that only protected deleted slop; adapt or add a small
test only if deleting slop leaves a surviving public contract unprotected.

Run the narrowest existing checks after cleanup and compare test collection
before/after (explain skips; never leave a silent drop to zero tests). Do not
commit, push, or switch branches unless asked.

## Final report

Report inspected scope, removed clusters and closed justification loops,
comments inspected/removed, preserved boundaries, before/after test counts and
checks run, and any medium-confidence items left untouched.

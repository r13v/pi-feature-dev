---
name: grill
description: Stress-test an idea or domain model through evidence-backed interview rounds when the user asks to be challenged or grilled. Record agreed terminology and durable decisions. Also use to create or edit the domain glossary (`GLOSSARY.md`) or an ADR.
---

# Grill

Interview the user until both sides share an explicit, evidence-backed
understanding. Model the topic as a decision tree, research discoverable facts,
challenge domain language, and record settled terms and durable decisions.

Keep the interview separate from implementation. Updating `GLOSSARY.md` and
accepted ADRs is part of the session. An interview-only request ends with the
confirmed `Grill Result`; if follow-on work was already requested, continue it
within scope after confirmation.

## Core rules

- **Fact vs. decision:** Discoverable facts (code, docs, configs, live data) are
  your work—never turn them into homework for the user. Put only real decisions
  (viable trade-offs) to the user with a recommendation.
- **No silent assumptions:** Do not silently assume unresolved decisions. When
  the user delegates a choice, state the chosen option and trade-off.
- **Bundled resources:** Resolve relative links (`./GLOSSARY-FORMAT.md`,
  `./ADR-FORMAT.md`) against the directory containing this `SKILL.md`.

## Workflow

### 1. Establish the subject and research first

Restate the outcome, deliverable, and explicit constraints provisionally. Build
a mental decision tree of only the branches that materially affect the result
(scope/non-goals, actors, terms/invariants, failure modes, integrations,
rollout/reversibility).

Before EVERY round, inspect the workspace, code, tests, docs, and repo rules
(`AGENTS.md`, `CODING_STANDARDS.md`, etc.):

- Verify every premise and concrete fact an option relies on (APIs, config
  flags, whether a workflow is actually used, measurable claims on real data).
  Mark unmeasured claims as unmeasured.
- Before recommending a change to an existing contract field or state, search
  the repo for its callers, validation gates, and owning specification.
- Surface conflicts between code, docs, and user statements with evidence; ask
  which model is authoritative.
- When an ambiguous exclusion changes a recommendation, clarify whether it is
  out of scope for this run or for the product.

### 2. Challenge domain language

Look for `GLOSSARY-MAP.md` / `GLOSSARY.md` (or `CONTEXT-MAP.md` / `CONTEXT.md`
if the repo uses those—never create a second glossary). Call out overloaded or
conflicting terms and propose canonical names.

When a domain term or boundary settles and docs are in scope, update
`GLOSSARY.md` inline (following `./GLOSSARY-FORMAT.md`, including
`## Relationships` for cardinalities and hard boundaries). Keep it glossary-only
(no implementation details or requirements).

Offer an ADR (following `./ADR-FORMAT.md`) only when a decision is hard to
reverse, surprising without context, and rejected genuine alternatives.

### 3. Ask one concise frontier round

Include only unresolved decisions whose prerequisites are settled and whose
answers change the outcome. Split the frontier into:

- **Decide (max 3 per round):** real trade-offs or hard-to-reverse choices. For
  each, state the decision, list >=2 concrete options with trade-offs, clearly
  recommend one option (aligned with repo rules and the simplest design that
  meets the outcome), and allow a free-form answer.
- **Defaults:** cheap-to-reverse choices with an obvious winner. List each in
  one line under "I will take these unless you object" instead of asking.

Keep rounds short and in the user's language (avoid walls of text). Stop and
wait for answers, then convert answers into explicit decisions, update the
ledger, and run the next round until no material branch remains.

## Finish with a confirmed Grill Result

Present a candidate summary:

- objective and success criteria
- settled decisions (including accepted defaults) and trade-offs
- canonical domain language and doc updates (`GLOSSARY.md` / ADRs)
- constraints, invariants, and explicit non-goals
- unresolved facts, deferred decisions, and risks

Ask the user to confirm or correct it. Once confirmed, output the final
`Grill Result` (later stages read only this).

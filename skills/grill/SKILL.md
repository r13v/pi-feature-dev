---
name: grill
description: Stress-test an idea or domain model through evidence-backed rounds of proposals when the user asks to be challenged or grilled. Record agreed terminology and durable decisions. Also use to create or edit the domain glossary (`GLOSSARY.md`) or an ADR.
---

# Grill

Interview the user until both sides share an explicit, evidence-backed
understanding. Model the topic as a decision tree, research discoverable facts,
challenge the domain language, and record settled terminology and durable
decisions as they crystallize.

Keep the interview separate from implementation. Capturing agreed terminology
and accepted ADRs is part of the session. An interview-only request ends with
the confirmed result. If the user already requested planning or implementation
afterward, continue that work after the interview resolves its prerequisites; do
not require them to repeat the request.

## Core distinctions

- Treat a **fact** as something discoverable from the environment, artifacts,
  documentation, or code. Find it yourself.
- Treat a **decision** as a choice among viable alternatives. Put it to the user
  as a proposal: the recommendation, with its alternatives.
- Treat a **prerequisite** as a fact or decision that must settle before a
  downstream question can be answered without guessing.
- Treat the **frontier** as every unresolved decision whose prerequisites are
  settled now.

Never turn a discoverable fact into homework for the user. Never silently turn
an unresolved decision into an assumption. When the user delegates a decision,
state the chosen option and trade-off and treat that delegation as sufficient.

## Resolve bundled resources

Before invoking a read for any relative reference in this skill, resolve it
against the directory containing the selected `grill/SKILL.md`. Use that
resolved path for the read. Never use the global skills directory, the current
working directory, or the repository root as the base.

## Workflow

### 1. Establish the subject

Restate the outcome being explored, the requested deliverable, and any explicit
constraints. Mark interpretations as provisional until the user confirms them.

Build a mental decision tree rooted in that outcome. Add only branches that can
materially change the result, such as:

- scope and non-goals
- actors, responsibilities, and boundaries
- domain terms and invariants
- lifecycle, states, and failure behavior
- data ownership and integration points
- usability, security, performance, or operational constraints
- trade-offs, validation, rollout, and reversibility

Tailor the branches to the subject. Do not ask ceremonial questions that cannot
affect a decision.

### 2. Research the facts

Inspect the relevant workspace, code, tests, documentation, prior decisions, and
external sources before questioning the user. Distinguish direct evidence,
reasonable inference, and remaining unknowns.

Use read-only tools or isolated research workers when the host provides them and
current instructions permit them. Start each worker with a fresh context, not
a fork of this conversation, so it checks facts without the interview's
framing. If research runs asynchronously, treat its result as an unsettled
prerequisite: defer only the dependent questions and continue with the rest of
the frontier. If delegation is unavailable, research directly.

Before recommending an option, verify the premises that make it viable,
such as API support or whether people use the workflow step it relies on.
Before every round, not only the first, verify each concrete fact you name
in a question or option (such as limits, costs, config values, or checks)
against the current code and live data in that turn. Before recommending a
change to an existing contract field or state, search the repository for its
callers, validation gates, and owning specification.
When a recommendation depends on a measurable claim, such as "an index is
not needed" or "the table is small", measure it on real data before the
round. If you cannot measure it, mark the claim as not measured in the
option.
If an ambiguous scope boundary would change the recommendation, ask whether
it excludes work from this run or from the product; do not infer one from
the other.

When code, documentation, and the user's statement disagree, surface the
conflict with concrete evidence. Do not average contradictory models. Ask which
model is authoritative and identify the losing model as cleanup or migration
work when relevant.

### 3. Load and challenge the domain language

Merely reading `GLOSSARY.md` to use its vocabulary is not this skill; any task
can do that. This step is for challenging and changing the domain model.

Look for `GLOSSARY-MAP.md` and the relevant `GLOSSARY.md` before inventing
terminology:

- If the repository already uses `CONTEXT.md` or `CONTEXT-MAP.md` for the
  same purpose, use them in place of `GLOSSARY.md` and `GLOSSARY-MAP.md`. Do
  not create a second glossary.
- If `GLOSSARY-MAP.md` exists, use it to locate the applicable bounded context
  and its ADR directory.
- If only a root `GLOSSARY.md` exists, treat the repository as a single context.
- If neither exists, create a root `GLOSSARY.md` after the first domain term is
  resolved by the user or within an explicitly delegated terminology choice.

Call out glossary conflicts immediately. Replace fuzzy or overloaded words with
a proposed canonical term and ask the user to choose. Stress-test relationships
and boundaries with concrete scenarios, especially edge cases that distinguish
similar concepts.

Do not force domain documentation into a conversation-only session or a
workspace where file writes are out of scope. Keep a concise decision and
terminology ledger in the conversation instead.

### 4. Propose one frontier round

Build alignment with proposals, not questions. For each question you would
ask, write the answer that you recommend as a statement. The user reads the
statements and only stops at one they disagree with.

Compute the full current frontier. Exclude:

- questions answerable through research
- questions that wait for a fact that research has not settled yet
- questions whose answers cannot change the outcome

Put 4 to 10 proposals in a round, fewer when the frontier is smaller. Do
not pad a round. Order the proposals by how much of the plan would change
if the user pushed back on them, most first. A proposal may depend on an
earlier proposal of the same round: a pushback on it makes the later ones
unread. Leave later-stage choices for later rounds.

Before you recommend an option, read the rules that the repository gives
for the subject, such as `AGENTS.md` and the documents it names, and the
rules or feedback that the user gave in earlier sessions, when the host keeps
them. If an option breaks such a rule, say so in the option. Recommend the
option that best serves the outcome. Give cost as a trade-off, not as the
reason, unless the user set a budget.

Fit the recommendation to the scope that the outcome needs, in both
directions:

- When a ticket or a specification lists an item in its completion
  criteria, such as "Done when", recommend to include the item. Recommend a
  narrower option only for a reason that you state from the ticket or the
  code.
- Recommend the simplest option that meets the outcome. An added mechanism,
  such as a security layer, a snapshot, a state, or a check, needs evidence
  that its case occurs for the users and the scale of this product. For
  example, an internal tool does not need protection against outside users.

When a decision depends on what only the user knows, such as a business
intent, still propose the most likely answer and name what it depends on.
Never hide an open decision as an unstated assumption: it is a proposal.

Write the round in the language of the user's request. Write it in chat. Do
not use a host question interface or tool, even when one is available: it
limits the number of options and hides the reasons. Start with a short list
of only the facts that the proposals need, one line each, with their
evidence, such as a file path. Define a term of art on first use. Then list
the proposals in this format, and add no other sections or questions:

```md
**1. <proposal title>**: <the recommendation, as one sentence>: <code, if any>
- **1a** <a different choice, as a phrase>: <code, if any>
- **1b** <a different choice, as a phrase>: <code, if any>

**2. <proposal title>**: <the recommendation, as one sentence>
- **2a** <a different choice, as a phrase>
```

Write each statement as one sentence, and put code after a colon at the end,
not inside the sentence. Give each proposal at least one real alternative,
each on its own bullet. Write an alternative as a full replacement of the
statement that reads without it, such as "tags can be edited later", not
"also add X" or a bare noun. Put a reason in the statement only when it is a
fact that the user may not know, such as a repository rule. Keep the full
rationale for when the user asks for it.

End the first round of the session with this table, and omit it in later
rounds:

| Reply | Meaning |
| --- | --- |
| `accept` | Accept all proposals. |
| `accept, but not sure about 4` | Accept 1 to 3, discuss 4; 5 and later are unread. |
| `3b` | Accept 1 and 2, take alternative 3b; 4 and later are unread. |
| `done` | Accept all open proposals and end the grill. |

Then stop and wait for the reply.

### 5. Process the reply and advance the tree

Let the user be terse and assume the intent. Read the reply by position:

- Proposals before the first one that the user pushes back on are accepted.
  A proposal is open until it is accepted; then it is a decision.
- The proposal that the user pushes back on, chooses an alternative for, or
  asks about is settled or discussed as the reply says. When the user asks
  why, give the rationale and the alternatives with their trade-offs.
- Assume the user has not read the proposals after it. You may rewrite them
  and renumber them in the next round.
- A free-form answer counts like a pushback on the proposal it addresses.

After each reply:

1. Start the next message with one line: how you read the reply, and which
   proposals are still open.
2. Convert the reply into explicit decisions without adding unstated
   meaning. For delegated choices, record the recommendation and its
   trade-off; propose again only if new evidence exceeds the delegated scope.
3. Update the terminology and decision ledger.
4. Recompute the tree and propose the next round. Include every proposal
   that is still open.

Continue until no unresolved branch can materially affect the result. Respect
`done` or an explicit request to stop or defer a branch, but record each
branch that was never proposed as an unresolved decision with its impact.

## Record decisions during the grill

When a project term is resolved by the user or within delegated authority,
update the applicable `GLOSSARY.md` if documentation is in scope. Update it
inline as each term resolves; do not batch glossary changes until the end.
Resolve [GLOSSARY-FORMAT.md](./GLOSSARY-FORMAT.md) from the selected
`grill/SKILL.md` directory, then read and follow it before the first update.
Keep `GLOSSARY.md` a glossary only: no implementation details, requirements,
scratch notes, or architectural decisions.

Offer an ADR only when all three conditions hold:

1. The decision is hard or costly to reverse.
2. The choice would be surprising without its context.
3. Genuine alternatives were considered and rejected for specific reasons.

If any condition is missing, do not create an ADR. If all three hold and ADR
recording is not already authorized, propose to record it in the next round,
with the alternative to keep the decision in the session ledger only. Then
resolve [ADR-FORMAT.md](./ADR-FORMAT.md) from the selected `grill/SKILL.md`
directory and read and follow it. Create directories and files lazily.

## Finish with a confirmed session result

The grill is complete when research is settled enough for the decision, the
frontier is empty, and no material branch remains silently assumed.

Present a candidate shared-understanding summary containing:

- objective and success criteria
- settled decisions and their main trade-offs
- canonical domain language
- constraints, invariants, and explicit non-goals
- unresolved facts, deferred decisions, and risks
- documentation created or updated

Propose it as the shared understanding, with the alternative to correct or
reopen a part of it. If the user corrects or reopens anything, add the
affected branches and resume the rounds.

After the user accepts the summary, or replies `done`, show a final
`Grill Result` that records the accepted objective, decisions, canonical
language, constraints, non-goals, unresolved items, and documentation changes.
Include each proposal that the user accepted: later stages read only the
`Grill Result`. End an interview-only request there.
Confirmation settles the shared understanding; it does not grant additional
execution authority. Continue a previously requested follow-on phase only within
its established scope.

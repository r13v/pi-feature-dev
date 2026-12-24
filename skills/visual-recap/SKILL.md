---
name: visual-recap
description: Create an evidence-backed visual explanation of a plan or completed change when relationships, impact, or before/after behavior need a review aid. Shows it inline, or as one self-contained interactive HTML file when the user asks for HTML, a page, a whiteboard, or a walkthrough of a branch, commits, or a merge request.
---

# Visual Recap

Help a reviewer understand a non-trivial change and choose where to inspect
first.

A useful recap answers these questions in less than one minute:

- What outcome changes?
- Which system parts and relationships are affected?
- What path should the reviewer trace?
- Where is the risk or evidence gap?

The recap supplements the plan, source, change set, and normal review. It does
not replace them.

## Choose the Mode

- **Plan**: Show intended work against the current system. Label assumptions,
  open decisions, and unverified paths.
- **Recap**: Show what the current change set does. Rebuild the recap from
  current evidence.

Use the requested mode. If unspecified and both plan and implementation exist,
use Recap. Add a plan-versus-actual view only when the difference matters to the
review.

## Choose the Output

- **Inline**, the default: Markdown with Mermaid, in the conversation.
- **HTML**, when the user asks for a file, a page, or a walkthrough: one
  interactive file that links each visual to its diff. Follow
  `references/html.md`, and also give the inline summary. When the user did
  not ask, but the change moves a request through several parts of the code,
  offer the HTML in one line after the inline recap.

Write each text in the user's language: titles, labels, captions, and prose.
Keep code names, commands, and quotes as they are. The buttons of the HTML
page stay in English.

## Ground the Recap

Use the smallest sufficient set of project evidence:

1. Follow the instructions and context that the **Host Agent** already supplied.
2. Look for project-local `GLOSSARY-MAP.md` and `GLOSSARY.md` files (or
   `CONTEXT-MAP.md` and `CONTEXT.md` when the repository uses them for the
   same purpose). Use the map file for bounded-context locations and
   relationships, and the relevant glossary file for canonical domain terms.
   Link to each file that informed the recap.
3. Use existing architecture documents, diagrams, ownership maps, and decision
   records when they cover the affected area.
4. In Plan mode, inspect the current implementation and the proposed plan or
   requirements. When the plan changes no boundary or contract, say so
   explicitly.
5. In Recap mode, inspect the actual change set, affected source, and validation
   results. Read the full change for any part not authored in this session. Use
   a source-control comparison when available, but do not require one
   version-control system.

A glossary file (`GLOSSARY.md` or `CONTEXT.md`) supplies language, not
architecture or path ownership. Do not create or update context files for this
recap.

Use session memory to find evidence, not to prove a claim. Label facts when the
distinction matters:

- **documented**: defined by canonical project material;
- **observed**: present in the current implementation or change set;
- **planned**: intended but not implemented;
- **inferred**: derived from source boundaries or behavior;
- **unknown**: not verified.

## Tell the Review Story

1. Start with the user or system outcome. Do not start with a file list.
2. Choose affected units at one useful altitude. Use bounded contexts, surfaces,
   services, modules, data stores, or the project's own vocabulary.
3. Show the shortest path that explains the change. Include only affected units
   and the immediate neighbors needed for context.
4. Rank one to three review hotspots. Point to the edge, invariant, contract, or
   evidence gap that needs attention.
5. Attach compact evidence to each important claim.

If no architecture map exists, infer a local map from the source. Label the map
as inferred. Do not present it as a permanent project taxonomy.

Mark the change shape for each affected unit:

- **uses**: Connects or configures existing behavior without changing its
  contract.
- **changes**: Changes behavior, state, shape, or a contract.
- **adds/removes**: Creates or removes a meaningful boundary, capability, data
  shape, or external surface.

Assess risk separately from change shape. Risk tells the reviewer how much
attention the change needs.

| Risk | Use when |
|---|---|
| **Low** | The change is bounded and reversible. It changes no known contract or invariant. Validation is strong. |
| **Medium** | The change alters behavior or an internal contract in a bounded area, or validation has a meaningful gap. |
| **High** | The change affects security, privacy, persisted data, public compatibility, critical invariants, concurrency, or broad cross-system behavior. Also use High when a large blast radius has weak evidence. |

State why the overall risk has that level. A new unit is not automatically high
risk. A small authentication or data edit is not automatically low risk. Name
each invariant that the change touches, at every risk level. A health check or
a login smoke test does not validate a behavior change.

## Choose the Smallest Useful Visual

Match the visual to the review question:

- Use a Mermaid flowchart for relationships and blast radius.
- Use a Mermaid sequence or state diagram for behavior that crosses several
  steps or states.
- Use a table for exact mappings or classifications.
- Use a side-by-side view for before and after.
- Use interaction only when it helps the reviewer trace a path, inspect
  evidence, or compare states.

Skip the diagram when one obvious relationship or a short table explains the
change better.

In a state or flow diagram, label each node with what the reviewer can see or
cares about, such as "Paying" or "Lease held, write pending", not with a
variable, function, or class name. Label each arrow with the event as the user
sees it happen, such as "the payment fails". Aim for about 20 arrows or fewer.
First merge states that act the same, then leave out steps that the review
question does not need, such as a reset that every state has. Keep each state
of a risk path. Under the diagram, name the steps that it leaves out. In a
sequence diagram, label each message with what the change does there.

Use Mermaid as the default portable diagram format. It is an output
representation, not a required tool. Let the current **Host Agent** render it
with its native interface. Use a richer interactive surface only when it saves
review effort. Quote Mermaid node labels that contain spaces or special
characters. Keep `;` out of sequence diagram messages and notes; Mermaid reads
it as a line end.

If the current interface does not render Mermaid, use a compact ASCII-art
diagram as the first fallback. Use a Markdown table and short relationship list
only when ASCII would be harder to scan or cannot express the relationship
clearly.

Do not require or name a product-specific tool. Do not add a dependency,
deployment, or standalone application only to render the recap.

Always provide a concise inline summary. It must preserve the outcome, affected
units, risk, review hotspots, and evidence links.

## Compose the Result

Include:

1. **Headline**: mode, scope, compared versions such as base and head revisions
   when available, outcome, overall risk, and the reason for that risk.
2. **Impact view**: affected units, change shape, and the path between them.
3. **Review first**: one to three ranked hotspots.
4. **Evidence**: links or pointers to relevant context, source, documents,
   comparisons, and checks.
5. **Gaps**: planned, inferred, unknown, or unverified claims that could change
   the conclusion.

Add a change flow, before-and-after view, plan-versus-actual view, or open
decisions only when it reduces review effort.

Keep the overview on one screen when possible and the whole recap well under
about 120 lines. For HTML, these limits apply to the inline summary. Put
supporting detail behind expansion or below the overview.
In a Markdown `<details>` block, leave a blank line after `<summary>` and around
every fenced block so the content renders. Use direct labels. Do not rely on
color alone. In Mermaid, you may style nodes by change shape, but keep the shape
in the label text. Do not include empty sections or the whole system graph.

## Deliver and Update

Present the recap in the current conversation by default. Save it to a plan,
document, change request, or other artifact only when the user asks or the
current workflow defines that destination.

When a recap already exists, revise it instead of adding a conflicting copy.
Preserve unrelated content. When saving Markdown to a persistent destination,
wrap the recap in `<!-- visual-recap:start -->` and
`<!-- visual-recap:end -->` markers and replace only the content between them.

Before delivery, confirm that the recap tells the reviewer what to inspect first
and why. If the visual does not reduce review effort, simplify it.

# Blocks of an HTML recap

The reader is a senior engineer who reviews the change. Each visual links to
the code under it, and a click on it opens the diff.

Write `title`, `label`, `caption`, `reason`, and prose in the user's language.
Keep code names as they are, and `quote` and `prompts` verbatim.

```json
{
  "title": "Refund route for orders",
  "blocks": [
    { "type": "section", "title": "Overview", "children": [
      { "type": "markdown", "markdown": "Support can now refund an order." },
      { "type": "diagram", "title": "One refund", "nodes": [], "steps": [] }
    ] }
  ],
  "prompts": ["Optional: a request of the user, verbatim"]
}
```

`start` writes the other top-level fields.

## Pages

Each top-level block is a `section`: `{title, children: [blocks]}`. A section
is a page, so it cannot hold another section. Use few, short pages, and leave
out a page that adds nothing.

`build` adds an `id` to each block, and a `seq`. Keep an `id` with its block
when you revise the recap: the comments of the reader point at it. Give a new
block none.

- **Overview**, always first: one to three sentences on what the change does
  and why. Then one `diagram` with steps: the parts, the calls between them,
  and one request that crosses them. Below it, one `markdown` block with:
  - the overall risk and its reason;
  - what to review first: one to three ranked places, each with a link to its
    code and the reason;
  - the gaps: what is inferred, unknown, or not verified. Leave it out when
    there are none.
- **One page for each main flow** that the change adds or alters. Use a
  `call_stack_diff` that starts at the entry point, such as a route, a
  command, or a consumer. Add a `code_peek` for the one to three places that
  carry the mechanism or an invariant.
- **Requirements**, only when you have the user's own words from this
  conversation or a ticket: a `requirements` block.
- A change with one flow needs only the Overview.

Put at most three sentences of `markdown` before a visual. When a visual shows
it, delete the prose.

## Code references

A reference is `head/<path>#L<a>-L<b>` for the new code, or `base/<path>#L...`
for the old code. For a working tree, `head/` is the file on disk, so write
references after the code settles.

In `markdown`, link each name of real code:
`[label](code:head/src/file.ts#L10-L24)`. When the path has a space, write
`[label](<code:head/my file.ts#L10-L24>)`.

## `diagram`

`{title, direction?: "right"|"down", groups?, nodes, edges?, steps?}`

- `nodes`: `[{id, label, tag?, kind?, body?, source?, change?}]`, 12 or
  fewer.
  - `label`: a few words. `tag`: a second line, such as "Postgres".
  - `kind`: `person`, `service`, `component`, `database`, `queue`, or
    `external`.
  - `body`: `[lines]`, up to four short lines in the card, such as a function
    or a table row.
  - `source`: the reference where the part is defined.
  - `change`: `added`, `modified`, or `removed`. Leave it out for a part that
    the change only uses.
- `groups`: `[{label, tag?, color?, nodes: [ids]}]`, the nodes of one owner or
  tier. A node is in one group at most. `color`: `sky`, `teal`, `green`,
  `amber`, `coral`, `rose`, `violet`, or `neutral`.
- `edges`: `[{from, to, label?, dashed?, source?, change?}]`.
  - `label`: how the call travels, in one or two words, such as "POST".
  - `dashed`: a call that nobody waits for.
  - `source`: the line that makes the call.
- `steps`: `[{label, caption, moves?, focus?, code?}]`, two to eight steps of
  one request.
  - `label`: one short word for the step bar. `caption`: one sentence.
  - `moves`: `[{from, to, label?, failed?}]`, along an edge. Against the
    direction of the edge, a move is a reply. Set `failed` for a refused or
    failed call.
  - `focus`: `[ids]`, for a step that moves nothing.
  - `code`: `[references]`. The code view follows the steps, so give code to
    each step.

A click on a node or an edge opens the step whose `code` overlaps its
`source`, or else the file at that place.

The layout is automatic. Do not write positions. `direction` is a preference:
the page uses the other direction when the diagram is much larger that way.

## `call_stack_diff`

`{title, base: [frames], head: [frames]}`: the old path and the new path.
Either can be empty; for new code with no old path, leave `base` empty.

A frame is `{key, parentKey?, label, source, via?, boundary?}`:

- `label`: the call as written, such as `canRefund(viewer, id)`.
- `source`: the function that runs, or the line of the call when that function
  is in a library.
- `parentKey`: the `key` of an earlier frame that makes this call.
- `via`: `{kind: "call"|"queue"|"callback"|"rpc", reason}`. `reason` says what
  the call decides, such as "authz check, or 403".
- `boundary`: the system that runs the frame, such as "API". Frames in a row
  with one boundary share a box.

## Other blocks

- `markdown`: `{markdown}`.
- `code_peek`: `{source, caption?}`.
- `requirements`: `{title?, items: [{quote, label, source}]}`. `quote` is the
  user's words, verbatim. `label` is the symbol that holds the requirement,
  and `source` is its reference.

## `prompts`

A list of the user's requests from this conversation that led to the change,
verbatim. The page shows them in their own tab. Add them only when the user
asks for them, and leave out secrets and private data: the file can be shared.

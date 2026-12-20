---
name: final-check
description: Check the current task for missed requirements, defects, or verification gaps when the user invokes final-check.
---

# Final Check

What else have we missed? Compare the requested outcome with the current work
and validation evidence. Inspect only the affected scope and dependencies needed
to resolve a concrete concern; do not start an unrelated repository audit.

When the work renames or removes a public name, such as a function, a
command, a flag, or a domain term, search the whole repository, including
the documentation and the site pages, for the old name.

When the repository keeps `GLOSSARY.md` or `CONTEXT.md`, check new or changed
public names, docs, and user-facing text in the diff against its canonical
terms and `_Avoid_` lists.

Fix confirmed in-scope gaps when implementation is already authorized. If the
request is review-only, report findings without editing. Reuse passing checks;
rerun or broaden them only after changes, failures, or a newly identified risk.
A check whose inputs (such as code, a prompt, a schema, or a config) changed
after it ran is stale and must be rerun, even when it is slow or paid.

Finish when acceptance criteria are supported and no known in-scope blocker
remains. Report material findings, fixes, checks actually run, and unverified
requirements. When the repository already keeps `docs/backlog/` items or the
user asks, give real gaps outside the scope to the `add` mode of the `backlog`
skill. When `feature-dev` runs this check, list those gaps separately for
`feature-dev` instead. If nothing further is needed, say so without inventing
work.

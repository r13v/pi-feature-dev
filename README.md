# pi-feature-dev

Portable agent workflows and writing skills, packaged as Pi skills. Each
`skills/*/SKILL.md` is plain Markdown and works in other agent environments.
No skill needs a specific tool; if the host has an equivalent one, the skill
uses it.

## Skills

| Skill | What it does |
|---|---|
| `feature-dev` | Takes a non-trivial feature from a raw request or backlog item to validated, cleaned-up changes, with progress kept under `.git/`: optional `grill` and `deepen`, design and implementation with one writer, one combined fresh-context `review` (diff review + `final-check`), and conditional `deslop` when bloat is flagged or the diff is large. `feature-dev quick` skips `grill` and `deepen` (warning on high-rework changes). Starts with a short task brief and gives the context inside each question. Commits, pushes, and merges only through `land`, when the user asks. |
| `grill` | Interviews the user round by round to settle decisions. Records terms in `GLOSSARY.md` and decisions as ADRs. |
| `elevate` | Rewrites a task around the outcome it serves, not the artifact it names. |
| `deepen` | Rewrites a task into the version a top professional would do, with the same goal and deliverable. |
| `final-check` | Asks what we missed, and what to check or fix. |
| `deslop` | Audits or removes test, verification, fallback, and comment bloat. |
| `land` | Commits validated changes (splitting structural from behavioral commits), opens a pull or merge request (offering a separate first PR for large structural prep), and gets CI green; merges, checks the deploy, and updates the ticket when asked. |
| `catch-up` | Brings you back into an old task: checks against the live forge and the default branch whether the work is still needed, then drops it (closes its own requests, notifies a teammate, cleans up by recorded handle) or rebases it and gives a 15-second summary with one next step. |
| `dream` | Reviews the agent's memory against past sessions, code, and git. |
| `backlog` | Keeps deferred ideas and debt as tickets or as files under `docs/backlog/`. |
| `ste` | Writes clear technical text: strict ASD-STE100 for English, clarity mode for any language. |
| `model-check` | Checks each reachable state of a small model of a flow and gives the shortest event path that breaks each rule. Plain Node, no Java. |
| `team-search` | Runs one or more small decentralized teams of parallel workers in isolated checkouts on a task with an automated numeric verifier, sharing wins and failures on a flat forum with no manager. Plain Node. |
| `visual-recap` | Makes an evidence-backed visual review aid for a plan or a change, or an overview of how existing code works, in the user's language. Inline by default. On request, also one self-contained interactive HTML file for a working tree, commits, a GitLab merge request, or the code at one commit, with each diagram linked to its diff or code; a plain Node script checks the code references and fills a ready template. |

## Install

```bash
npx skills add https://github.com/r13v/pi-feature-dev
pi install npm:pi-feature-dev          # from npm
pi install ~/Projects/pi-feature-dev   # from a local clone
pi install -l ~/Projects/pi-feature-dev  # for one project
pi -e ~/Projects/pi-feature-dev        # for one run only
```

## Usage

```text
/skill:feature-dev Add usage-based billing to the invoices service.
/skill:feature-dev quick Add a CSV export to the reports page.
/skill:feature-dev docs/backlog/export-ignores-time-zone.md
/skill:deslop audit the current branch for test, verification, and fallback bloat.
/skill:backlog Add: the CSV export ignores the account time zone.
/skill:visual-recap Show what this branch changes, as an HTML page.
/skill:visual-recap How does the checkout work? Make an HTML overview.
/skill:ste Rewrite this error message so another agent can parse it reliably.
```

The package has only skills, no prompt templates.

## Recommended flow

Steps in brackets are optional:

```text
[grill] → [deepen] → design & implement → review → [deslop] → [land]
```

- `grill` settles requirements, trade-offs, and domain terms.
- `deepen` runs only when a premise needs raw-data verification, an acceptance
  criterion lacks a concrete check, or validation depends on data outside the
  repo.
- `review` runs one fresh-context subagent combining diff review and
  `final-check`; `deslop` runs after it only when review flags bloat or the
  production diff exceeds ~400 lines.
- `land` commits and merges the result, only when you ask.

`feature-dev` runs this flow, and runs `land` after it when you ask. Standalone
skills (`elevate`, `backlog`, `visual-recap`, `ste`, `model-check`,
`team-search`, `catch-up`, `dream`) run on demand when invoked directly.

## Credits

- [umputun/cc-thingz](https://github.com/umputun/cc-thingz)
- [anthropics/claude-code feature-dev plugin](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/feature-dev)
- [mattpocock/skills grilling and domain-modeling skills](https://github.com/mattpocock/skills)
- [MrZoyo/deslop-GPT](https://github.com/MrZoyo/deslop-GPT/tree/main/skills/deslop)
- [danyuchn/asd-ste100-skill](https://github.com/danyuchn/asd-ste100-skill)
- [AminBlg/SimpleEnglish](https://github.com/AminBlg/SimpleEnglish/tree/main/skills/simple-english)
- [Felix Rieseberg, How to Be More Ambitious](https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/)
- [kentcdodds/kcd-skills visual-recap](https://github.com/kentcdodds/kcd-skills/tree/main/skills/visual-recap),
  MIT License, Copyright (c) 2026 Kent C. Dodds
- [papapitufo/atlas](https://github.com/papapitufo/atlas), ideas for the overview
  mode of `visual-recap`
- [backnotprop/pstack statechart](https://github.com/backnotprop/pstack/tree/main/skills/statechart),
  MIT License, Copyright (c) 2026 Lauren Tan
- [t3dotgg/tstack catch-up](https://github.com/t3dotgg/tstack/tree/main/skills/catch-up),
  MIT License, Copyright (c) 2026 Theo Browne
- [Wang et al., Test-Time Compute Scales Better with Parallel Agent Teams](https://isthatyou.github.io/posts/agent-teams/) (`arXiv:2611.09798`)

## Development

```bash
npm test   # package shape and 80-character lines in skill files; CI runs it
```

`/skill:upstream-check` compares the skills with their upstream originals
(project-local, in `.agents/skills/`, not published).

Releases: conventional commits on `main` → semantic-release publishes to npm
and creates the tag and release notes.

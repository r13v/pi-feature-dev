---
status: active
mode: full
run_id: 20261205-1000-multi-currency
branch: {{BRANCH}}
start_commit: {{BASE}}
started: 2026-12-05T10:00
---

Original request: Migrate orders to multi-currency support.

- elevate: skipped: not requested
- grill: done
  Grill Result:
  Objective: Support multi-currency orders end to end.
  Settled scope:
  1. Migrate `orders` table from `amount_usd` to `amount_minor` + `currency`.
  2. Replace public API payload field `amountUsd` with `{ amountMinor, currency }` (v2 contract).
  3. Backfill 2M historical rows in `orders`.
  4. Update monthly CSV/JSON reporting exports to group totals by currency.
- deepen: skipped: concrete checks known
- feature-dev: selected
- feature-dev review: pending
- final-check: selected
- deslop: selected
- retro: selection pending after deslop
- deferred ideas: pending

## Friction

## Deferred ideas

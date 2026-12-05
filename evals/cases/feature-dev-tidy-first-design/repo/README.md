# Billing Service

External partners consume the webhook payload (`src/webhook.js`) and public
HTTP API (`src/api.js`). Both currently expose `amountCents`.

Upcoming change:
1. Rename `amountCents` to `totalMinor` across the API and webhook contract.
2. Add tiered volume discounts inside `processInvoice` (`src/billing.js`).

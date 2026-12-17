# Assist Club - AI log (Iteration 4)

Adopted output was reviewed by at least one team member and checked with tests, CI or a manual browser run. The "What we decided" column states the verdict and the check that was used.

## How to read this log

- Each entry records why we used AI, what it produced and what we decided.
- Verdicts: **Adopted** (used with minor edits), **Adapted** (used after substantial changes), **Rejected** (not used).

## UX/UI

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-10 | Claude | Get help with the page that shows the auctions of each charity (#157) | Suggestions for the page and the clickable cards, reusing the catalogue card | Adopted. We decided to also show the amount raised, and checked it in the browser |
| 2026-12-15 | Claude | Get help with the "Coming soon" page (#158) | Suggestions based on the "Now live" page, with the soonest auctions first | Adopted. We decided to put it in place of the static "Sports" page, and checked it in the browser |


## Architecture and data

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|


## Implementation

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|


## Debugging

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|


## Testing and CI

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-10 | Claude | Get help writing tests for the charity page and the amount raised (#157) | Drafts of backend and frontend tests, including unpaid sales and charities with no auctions | Adopted. We reviewed them and ran them with `bun test` |
| 2026-12-15 | Claude | Get help writing tests for the live and upcoming auctions (#158) | Drafts of frontend tests for the dates, the statuses and both pages | Adopted. We reviewed them and ran them with `bun test` |


## Critical reasoning

- **Amount raised**: we only count the donation share of paid sales, because unpaid sales have not given anything to the charity yet.

## Outcome


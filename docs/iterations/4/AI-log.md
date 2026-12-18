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
| 2026-12-17 | Claude | Analyse the reset endpoint | It had no authentication, so anyone could delete bids | Adapted. Only admins can reset a real auction |
| 2026-12-18 | Claude | Fix the CI failures after merging | Removed an outdated dashboard test and fixed the port in `active-bids.test.ts` | Adapted. The first port fix was wrong; the second worked |


## Testing and CI

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-10 | Claude | Get help writing tests for the charity page and the amount raised (#157) | Drafts of backend and frontend tests, including unpaid sales and charities with no auctions | Adopted. We reviewed them and ran them with `bun test` |
| 2026-12-15 | Claude | Get help writing tests for the live and upcoming auctions (#158) | Drafts of frontend tests for the dates, the statuses and both pages | Adopted. We reviewed them and ran them with `bun test` |
| 2026-12-17 | Claude | Test the club and admin journeys (#107) | End-to-end tests for clubs (listing to sale) and admins (verify listings, manage users and charities) | Adopted. Tests pass, CI green |
| 2026-12-17 | Claude | Check role-based access | Tests checking every route for anonymous, buyer, club and admin users | Adopted. Tests pass, CI green |
| 2026-12-17 | Gemini | Check and write missing tests | produced missing tests for back-end (#166) and front-end(#168)  | Adopted after fixing small bugs manually and tests pass. |


## Critical reasoning

- **Amount raised**: we only count the donation share of paid sales, because unpaid sales have not given anything to the charity yet.
- **Security issue found while testing**: the reset endpoint had no authentication, so we restricted it to admins.
- **AI's first fix was wrong**: it only worked after reproducing the CI failure locally.


## Outcome

AI helped us establishing end-to-end and role-based access tests, and found a security issue along the way. We now make sure to reproduce a failure locally before accepting a fix.

 

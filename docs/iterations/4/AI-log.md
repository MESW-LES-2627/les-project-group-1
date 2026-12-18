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
| 2026-12-18 | Deepseek | Review the UI changes from this iteration | A summary comment listing the UI commits since Iteration 3, related to issue #108. | Adopted. Comment posted on #108 |
| Date | Tool | Why we used it | What AI produced | What we decided |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-17 | Claude | Fix the mobile navbar duplicating account actions | Suggestions to hide the top-bar account buttons on mobile and keep them inside the hamburger menu, with matching button styles | Adopted. Checked in the browser on mobile and desktop |


## Architecture and data

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-17 | Claude | Allow a relisted auction to have more than one winner | Drop `@unique` from `Winner.listingId`, add a non-unique index, and scope the dedup check in `tickAuctions` to the current `endedAt` | Adopted. Added `winner-relist.test.ts` with two winners on the same listing; backend tests pass |


## Implementation

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-15 | Deepseek | Order the public catalogue and restrict new listings to approved clubs (#160) | Catalogue query ordering, a club status hook and hiding the "+ New auction" button for unapproved clubs | Adopted. Reviewed and covered by frontend and backend tests |
| 2026-12-16 | Deepseek | Fix auction details staying stale until the page was refreshed | Sync auction details from live updates instead of only the initial payload | Adopted. Verified the fix in the browser and with tests |
| 2026-12-17 | Deepseek | Wire the admin dashboard to real data (#169) | Stats endpoints and queries, React Query hooks, and updated overview and analytics pages with loading and error-with-retry states | Adopted. Covered by admin stats and dashboard tests |


## Debugging

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-17 | Claude | Analyse the reset endpoint | It had no authentication, so anyone could delete bids | Adapted. Only admins can reset a real auction |
| 2026-12-18 | Claude | Fix the CI failures after merging | Removed an outdated dashboard test and fixed the port in `active-bids.test.ts` | Adapted. The first port fix was wrong; the second worked |
| 2026-12-17 | Claude | Find why bidding on a fresh listing hung the request | Diagnosed a deadlock: `submitBid` called `getRoom` inside `withAuctionLock`, which re-acquired the same lock | Adopted. Moved `getRoom` outside the lock; all 356 backend tests pass |



## Testing and CI

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-10 | Claude | Get help writing tests for the charity page and the amount raised (#157) | Drafts of backend and frontend tests, including unpaid sales and charities with no auctions | Adopted. We reviewed them and ran them with `bun test` |
| 2026-12-15 | Claude | Get help writing tests for the live and upcoming auctions (#158) | Drafts of frontend tests for the dates, the statuses and both pages | Adopted. We reviewed them and ran them with `bun test` |
| 2026-12-17 | Claude | Test the club and admin journeys (#107) | End-to-end tests for clubs (listing to sale) and admins (verify listings, manage users and charities) | Adopted. Tests pass, CI green |
| 2026-12-17 | Claude | Check role-based access | Tests checking every route for anonymous, buyer, club and admin users | Adopted. Tests pass, CI green |
| 2026-12-17 | Gemini | Check and write missing tests | produced missing tests for back-end (#166) and front-end(#168)  | Adopted after fixing small bugs manually and tests pass. |
| 2026-12-17 | Deepseek | Test the admin stats endpoints and dashboard (#169) | Backend `admin-stats` tests and frontend dashboard tests for the new real-data views | Adopted. Reviewed and ran them with `bun test` |
| 2026-12-17 | Deepseek | Enforce minimum bid increments strictly | Unit tests for the exact boundary (accepted at `current + increment`, rejected at `- 0.01`), decimal places, and first-bid rules | Adopted. Backend tests pass |
| 2026-12-17 | Deepseek | Cover simultaneous bids and end-time edge cases | Tests for concurrent bids (highest wins, ties produce one winner) and bids at the exact end time | Adopted. Backend tests pass |


## Critical reasoning

- **Amount raised**: we only count the donation share of paid sales, because unpaid sales have not given anything to the charity yet.
- **Security issue found while testing**: the reset endpoint had no authentication, so we restricted it to admins.
- **AI's first fix was wrong**: it only worked after reproducing the CI failure locally.
- **Manual vs automated buyer flow**: we chose a manual E2E test (`docs/buyer-flow.md`) instead of Playwright, because we wouldn't be able to describe exactly what the automated test does — it would be a black box for us. A manual checklist lets us see, step by step, what the buyer flow actually does and where it breaks. The acceptance criteria accept "manual or automated", so the manual script covers the requirement and keeps the flow understandable for the whole team.


## Outcome

AI helped us establishing end-to-end and role-based access tests, and found a security issue along the way. We now make sure to reproduce a failure locally before accepting a fix.

 

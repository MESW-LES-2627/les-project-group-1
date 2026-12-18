# Iteration 4 - Retrospective

## Snapshots

### Start

At the end of iteration 3, this was our project board:

![Snapshot of the dashboard at the end of Iteration 3](../../images/Snapshot_end_iter3.png)

At the start of iteration 4, this was our project board:

![Snapshot of the dashboard at the start of Iteration 4](../../images/Snapshot_begin_iter4.png)

| Status      | Items | Estimate |
| ----------- | ----- | -------- |
| Backlog     | 8     | 34       |
| Ready       |  0    |  0       |
| In progress |  0    |  0       |
| In review   |  0    |  0       |
| Done        |  0    |  0       |

| Issue                                                                   | Story / task                                        | Estimate | Status |
| ----------------------------------------------------------------------- | --------------------------------------------------- | -------- | ------ |
| [#106](https://github.com/MESW-LES-2627/les-project-group-1/issues/106) | End-to-end flow testing (Buyer)                     | 5        |   Backlog     |
| [#107](https://github.com/MESW-LES-2627/les-project-group-1/issues/107) | End-to-end flow testing (Club & Admin)              | 5        |   Backlog     |
| [#108](https://github.com/MESW-LES-2627/les-project-group-1/issues/108) | UI/UX Improvement and Final Polish                  | 3        |   Backlog     |
| [#109](https://github.com/MESW-LES-2627/les-project-group-1/issues/109) | Auction Edge Cases Validation                       | 8        |   Backlog     |
| [#157](https://github.com/MESW-LES-2627/les-project-group-1/issues/157) | View auctions by charity                            | 3        |   Backlog     |
| [#158](https://github.com/MESW-LES-2627/les-project-group-1/issues/158) | Coming soon auctions                                | 3        |   Backlog     |
| [#159](https://github.com/MESW-LES-2627/les-project-group-1/issues/159) | Admin dashboard with real data                      | 5        |   Backlog     |
| [#160](https://github.com/MESW-LES-2627/les-project-group-1/issues/160) | Catalog ordering and unapproved club restrictions   | 2        |   Backlog     |


### End

At the end of iteration 4, this was our project board:

![Snapshot of the dashboard at the end of Iteration 4](../../images/Snapshot_end_iter4.png)

| Status      | Items | Estimate |
| ----------- | ----- | -------- |
| Backlog     | 0     | 0        |
| Ready       | 0     | 0        |
| In progress | 0     | 0        |
| In review   | 0     | 0        |
| Done        | 8     | 34       |


| Issue                                                                   | Story / task                                        | Done by         | Estimate | Status    |
| ----------------------------------------------------------------------- | --------------------------------------------------- | --------------- | -------- | --------- |
| [#106](https://github.com/MESW-LES-2627/les-project-group-1/issues/106) | End-to-end flow testing (Buyer)                     | Ana Carvalhal   | 5        | Done      |
| [#107](https://github.com/MESW-LES-2627/les-project-group-1/issues/107) | End-to-end flow testing (Club & Admin)              | Afonso Caetano  | 5        | Done      |
| [#108](https://github.com/MESW-LES-2627/les-project-group-1/issues/108) | UI/UX Improvement and Final Polish                  | Team            | 3        | Done      |
| [#109](https://github.com/MESW-LES-2627/les-project-group-1/issues/109) | Auction Edge Cases Validation                       | Ana Carvalhal   | 8        | Done      |
| [#157](https://github.com/MESW-LES-2627/les-project-group-1/issues/157) | View auctions by charity                            | Nádia Silva     | 3        | Done      |
| [#158](https://github.com/MESW-LES-2627/les-project-group-1/issues/158) | Coming soon auctions                                | Nádia Silva     | 3        | Done      |
| [#159](https://github.com/MESW-LES-2627/les-project-group-1/issues/159) | Admin dashboard with real data                      | João Mendes     | 5        | Done      |
| [#160](https://github.com/MESW-LES-2627/les-project-group-1/issues/160) | Catalog ordering and unapproved club restrictions   | João Mendes     | 2        | Done      |

## What went well

- We completed all 8 items planned for the iteration (34 points) and ended with an empty backlog, so nothing was carried over to the next iteration.
- We followed the commitments from iteration 3: we reserved capacity for edge case validation ([#109](https://github.com/MESW-LES-2627/les-project-group-1/issues/109)) and end-to-end testing ([#106](https://github.com/MESW-LES-2627/les-project-group-1/issues/106) and [#107](https://github.com/MESW-LES-2627/les-project-group-1/issues/107)), and we split the edge cases into smaller areas.
- Auction edge case validation ([#109](https://github.com/MESW-LES-2627/les-project-group-1/issues/109)) covered simultaneous bids, bids exactly at the end time, zero-bid auctions and strict minimum bid increments. It exposed and fixed a deadlock in `withAuctionLock`, a wrong error message for rejected listings and a case where `tickAuctions` could miss a closing auction.
- We fixed the relisting rule so a relisted auction can have more than one winner, added `winner-relist.test.ts`, and added a migration for the non-unique winner index.
- End-to-end testing closed the buyer, club and admin flows: the manual buyer checklist ([buyer-flow.md](buyer-flow.md)) verified browse → register → bid → win → pay, and automated tests covered the club and admin journeys plus role-based access for every role. Backend 356 tests and frontend 236 tests pass, with CI green.
- The buyer flow verification found and fixed three real UI bugs: duplicated account actions in the mobile navbar, "SIGN UP" showing while logged in, and the leftover `BidderControls` demo bar.
- We delivered the new user-facing views: auctions by charity with the amount raised ([#157](https://github.com/MESW-LES-2627/les-project-group-1/issues/157)), "Coming soon" auctions replacing the static Sports page ([#158](https://github.com/MESW-LES-2627/les-project-group-1/issues/158)), and catalogue ordering with the "+ New auction" button hidden for unapproved clubs ([#160](https://github.com/MESW-LES-2627/les-project-group-1/issues/160)).
- The admin dashboard and analytics page now show real data ([#159](https://github.com/MESW-LES-2627/les-project-group-1/issues/159)) with loading and error-with-retry states, and the auction details page updates live instead of staying stale until refresh.
- We recorded our AI use with verdicts in the AI log, including where we adapted or rejected suggestions (for example, restricting the demo reset endpoint to admins).

## What did not go well and what we learned

| What did not go well | What we learned | What we did or would do differently |
| -------------------- | --------------- | ----------------------------------- |
| CI failed after some PRs were merged near the end of the iteration: a dashboard test conflicted with the new data, `active-bids.test.ts` used a fixed port and the first port fix was still wrong ([PR #174](https://github.com/MESW-LES-2627/les-project-group-1/pull/174)). | Reproducing the failure locally is necessary; accepting an AI-suggested fix without reproducing it can waste a cycle. Tests should not depend on a fixed port or shared state. | Run the full backend and frontend suites before merging and reproduce CI failures locally first. Use ephemeral ports (`listen(0)`) and isolated test data. |
| The reset endpoint had no authentication, so anyone could delete bids; we found it while writing role-access tests. | Authorization must be checked on every route, including endpoints added for demos or tests. | Add role-based access tests as soon as a route is created and include an auth check in the Definition of Done review. |
| The manual buyer flow exposed UI bugs that automated tests had missed (mobile navbar duplication, wrong menu items when logged in, leftover demo controls). | Automated unit tests do not catch everything; a real browser run at mobile and desktop sizes is still needed. | Keep a short manual checklist and run it before UI polish, and add component tests for the bugs we fix. |
| A Prisma schema mistake made `Winner.listingId` unique, which broke relisting because a relisted auction needs more than one winner; the migration folder also had to be renamed. | The schema must be checked against the relisting rule, not only the happy path. | Review migrations together with the edge case that motivates them, and run the migration on a fresh database before merging. |
| A deadlock in `submitBid`/`withAuctionLock` caused 17 test timeouts and was only found when testing concurrent bids late in the iteration. | Calling a locking helper inside a lock can re-acquire the same lock; concurrent paths need explicit tests. | Test concurrent and time-boundary behaviour as part of the story, not only at the end of the iteration. |

## Puzzles

- How can we keep the manual buyer flow repeatable as the UI changes, without turning it into a black-box Playwright test that the team cannot explain? Would a small, well-understood browser test be worth adding next iteration?
- How can we catch security and responsiveness problems before the last iteration, when automated tests alone missed them?
- How can we make time-based and concurrent auction tests reliable in CI without fixed ports, long waits or flaky timeouts?
- What is the right amount of polish to plan for in a final iteration without hiding bugs that only show up when the whole flow is run?

## Final reflection

We finished the MVP with all planned items done and the buyer, club and admin flows verified end to end. The most valuable thing this iteration was not a new feature but the validation work: edge case tests, role-access tests and the manual buyer checklist found real bugs (the bidding deadlock, the unauthenticated reset, mobile navigation and relisting) before delivery. We also learned to treat AI output as a suggestion to verify, not a fix to trust: the deadlock diagnosis was useful, but the first CI port fix was wrong and had to be replaced after reproducing the failure locally.

If we had another iteration, we would start with a small automated browser test for the buyer flow, add authorization checks to the Definition of Done, and merge smaller PRs earlier. For the MVP, the known limitation is that shipping address fields are only checked for presence and length (up to 200 characters); per-country format validation is left out intentionally because Stripe and the carrier validate addresses at payment and delivery time.

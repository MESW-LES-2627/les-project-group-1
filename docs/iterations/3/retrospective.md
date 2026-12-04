# Iteration 3 - Retrospective

## Snapshots

### Start

At the end of iteration 2, this was our project board:

![Snapshot of the dashboard at the end of Iteration 2](../../images/Snapshot_end_iter2.png)

At the start of iteration 3, this was our project board:

![Snapshot of the dashboard at the start of Iteration 3](../../images/Snapshot_begin_iter3.png)

| Status      | Items | Estimate |
| ----------- | ----- | -------- |
| Backlog     | 9     | 37       |
| Ready       | 0     | 0        |
| In progress | 1     | 8        |
| In review   | 0     | 0        |
| Done        | 0     | 0        |


The board contained the 7 issues planned for this iteration plus the 3 stories left over from iteration 2 ([#33](https://github.com/MESW-LES-2627/les-project-group-1/issues/33), [#92](https://github.com/MESW-LES-2627/les-project-group-1/issues/92) and [#93](https://github.com/MESW-LES-2627/les-project-group-1/issues/93)). [#33](https://github.com/MESW-LES-2627/les-project-group-1/issues/33) (Memorabilia Listing) was still in progress.

| Issue                                                                   | Story / task                                 | Estimate | Status      |
| ----------------------------------------------------------------------- | -------------------------------------------- | -------- | ----------- |
| [#33](https://github.com/MESW-LES-2627/les-project-group-1/issues/33)   | Memorabilia Listing                          | 8        | In progress |
| [#92](https://github.com/MESW-LES-2627/les-project-group-1/issues/92)   | Automatically complete auctions              | 5        | Backlog     |
| [#93](https://github.com/MESW-LES-2627/les-project-group-1/issues/93)   | Auction winner                               | 3        | Backlog     |
| [#99](https://github.com/MESW-LES-2627/les-project-group-1/issues/99)   | Complete checkout and payment (Stripe)       | 8        | Backlog     |
| [#100](https://github.com/MESW-LES-2627/les-project-group-1/issues/100) | Store purchase and payment information       | 3        | Backlog     |
| [#102](https://github.com/MESW-LES-2627/les-project-group-1/issues/102) | Enforce 48-hour payment deadline             | 5        | Backlog     |
| [#101](https://github.com/MESW-LES-2627/les-project-group-1/issues/101) | View purchase history                        | 3        | Backlog     |
| [#104](https://github.com/MESW-LES-2627/les-project-group-1/issues/104) | View completed and cancelled sales (Club)    | 3        | Backlog     |
| [#103](https://github.com/MESW-LES-2627/les-project-group-1/issues/103) | Relist unpaid items                          | 5        | Backlog     |
| [#105](https://github.com/MESW-LES-2627/les-project-group-1/issues/105) | Display charitable impact of completed sales | 2        | Backlog     |

### End

At the end of iteration 3, this was our project board:

![Snapshot of the dashboard at the end of Iteration 3](../../images/Snapshot_end_iter3.png)

| Status      | Items | Estimate |
| ----------- | ----- | -------- |
| Backlog     | 0     | 0        |
| Ready       | 0     | 0        |
| In progress | 0     | 0        |
| In review   | 0     | 0        |
| Done        | 10    | 45       |

| Issue                                                                   | Story / task                                 | Estimate | Status |
| ----------------------------------------------------------------------- | -------------------------------------------- | -------- | ------ |
| [#33](https://github.com/MESW-LES-2627/les-project-group-1/issues/33)   | Memorabilia Listing                          | 8        | Done   |
| [#92](https://github.com/MESW-LES-2627/les-project-group-1/issues/92)   | Automatically complete auctions              | 5        | Done   |
| [#93](https://github.com/MESW-LES-2627/les-project-group-1/issues/93)   | Auction winner                               | 3        | Done   |
| [#99](https://github.com/MESW-LES-2627/les-project-group-1/issues/99)   | Complete checkout and payment (Stripe)       | 8        | Done   |
| [#100](https://github.com/MESW-LES-2627/les-project-group-1/issues/100) | Store purchase and payment information       | 3        | Done   |
| [#102](https://github.com/MESW-LES-2627/les-project-group-1/issues/102) | Enforce 48-hour payment deadline             | 5        | Done   |
| [#101](https://github.com/MESW-LES-2627/les-project-group-1/issues/101) | View purchase history                        | 3        | Done   |
| [#104](https://github.com/MESW-LES-2627/les-project-group-1/issues/104) | View completed and cancelled sales (Club)    | 3        | Done   |
| [#103](https://github.com/MESW-LES-2627/les-project-group-1/issues/103) | Relist unpaid items                          | 5        | Done   |
| [#105](https://github.com/MESW-LES-2627/les-project-group-1/issues/105) | Display charitable impact of completed sales | 2        | Done   |

## What went well

- We completed all 10 items on the board (45 points), which means that we finished everything planned for the iteration, including the 3 stories left over from iteration 2.
- We finally moved [Memorabilia Listing (#33)](https://github.com/MESW-LES-2627/les-project-group-1/issues/33) to Done after it had been carried over from iteration to iteration.
- The auction cycle is now closed from start to finish with [Automatically complete auctions (#92)](https://github.com/MESW-LES-2627/les-project-group-1/issues/92) and [Auction winner (#93)](https://github.com/MESW-LES-2627/les-project-group-1/issues/93).
- We delivered the full purchase flow: checkout and payment with Stripe ([#99](https://github.com/MESW-LES-2627/les-project-group-1/issues/99)), storing the purchase and payment information ([#100](https://github.com/MESW-LES-2627/les-project-group-1/issues/100)) with a dedicated order model and migration.
- The 48-hour payment deadline ([#102](https://github.com/MESW-LES-2627/les-project-group-1/issues/102)) and relisting unpaid items ([#103](https://github.com/MESW-LES-2627/les-project-group-1/issues/103)).
- We completed the views for both sides of a sale: the purchase history for buyers ([#101](https://github.com/MESW-LES-2627/les-project-group-1/issues/101)) and the completed and cancelled sales for clubs ([#104](https://github.com/MESW-LES-2627/les-project-group-1/issues/104)), together with the charitable impact of completed sales ([#105](https://github.com/MESW-LES-2627/les-project-group-1/issues/105)). The charitable impact was also shown in the club and admin dashboards.
- We added a dark-mode UI overhaul, fixed the forgot-password link, and made the Stripe test environment safe in CI, so the automated tests no longer leak the test key between files.
- Following what we decided in iteration 2, we gave priority to the leftover stories before taking on the new ones, and we broke the larger stories into smaller tasks that could be reviewed and merged separately.
- Adding estimates to the board gave us a clearer view of the real size of the iteration (45 points) and of how the work was progressing.

## What did not go well

- We started the iteration with 10 items and 45 points on the board, which was a heavy load, especially because 3 of the stories were left over from the previous iteration.
- [Memorabilia Listing (#33)](https://github.com/MESW-LES-2627/les-project-group-1/issues/33) took three iterations to close, which shows that it was underestimated from the start, even after we split it into smaller tasks.
- Most of the new stories depended on the Stripe payment ([#99](https://github.com/MESW-LES-2627/les-project-group-1/issues/99)), so many of them could only be started or tested late in the iteration.
- Stories involving time rules and automatic processes, such as completing auctions and the 48-hour payment deadline, were hard to test, since they depend on time passing and on states that change on their own.
- Some rules were unclear at the beginning, such as what happens to an auction when the winner does not pay and when an item can be relisted, and we had to clarify them while implementing.
- We found some issues on the test pipeline after having merged some PRs and we should have paid more attention to that.

## Puzzles

- How much capacity should we reserve for bug fixing and edge case validation, given that the last two iterations ended with work carried over?
- How can we make time-based behaviour (auction completion, 48-hour payment deadline) testable without waiting for real time to pass?
- How can we reduce the dependency on a single large story such as the Stripe checkout ([#99](https://github.com/MESW-LES-2627/les-project-group-1/issues/99)), so that related stories are not blocked until late in the iteration?

## What we will change in the next iteration

- Reserve part of the capacity for fixing the bugs found during edge case validation and end-to-end testing, instead of planning the iteration as if no problems will appear.
- Run the end-to-end flows (buyer, club and admin) before the final UI/UX polish, so that the polish is done on stable flows and is not repeated.
- Define in advance how to test time-based behaviour (48-hour payment deadline, automatic completion of auctions), for example with configurable durations or scheduled jobs that can be triggered manually.
- Agree on the expected behaviour of unclear edge cases (failed payments, relisting, cancelling sales) before testing them, so that we know what counts as a bug.
- Split the edge cases task ([#109](https://github.com/MESW-LES-2627/les-project-group-1/issues/109)) into smaller tasks by area, so that they can be reviewed and merged separately.
- Check migrations, styles and the Stripe integration in the running app and in CI before merging.
- Perform several bug fixes to deliver the best possible product, with no vulnerabilities or feature-breaking problems.
- Perform several enhancements to the UI and the general feel of the website, in order to deliver a good-looking and seamless experience between devices.
# Assist Club - AI log (Iteration 3)

Adopted output was reviewed by at least one team member and checked with tests, CI or a manual browser run. The "What we decided" column states the verdict and the check that was used.

## How to read this log

- Each entry records why we used AI, what it produced and what we decided.
- Verdicts: **Adopted** (used with minor edits), **Adapted** (used after substantial changes), **Rejected** (not used).

## UX/UI

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-03 | Claude | Let the winner confirm or edit shipping before paying | Checkout page prefilled with the default address, with saved-address picker and editable fields | Adopted. Covered by tests and checked in the browser |
| 2026-12-03 | Claude | Fix the profile counter staying at 0 after paying | Two layout options, since paid items appeared in two sections | Adapted. We chose an "Awaiting payment" section with only unpaid items |
| 2026-12-03 | Claude | Show the charity impact of a completed purchase | Donation amount shown on the order confirmation and in the purchase history, reusing the existing pages | Adopted. Covered by frontend tests and checked in the browser |
| 2026-11-29 | Claude | Show the auction status in the catalogue and on the auction page | Status badges (scheduled, live, ended, cancelled) and a countdown to the opening | Adopted. Checked in the browser and covered by frontend tests |
| 2026-12-3 | Claude | Add dark mode and make the UI more compact by reducing component sizes and spacing. | new styles + components styles | Adopted after test it on desktop and mobile |

## Architecture and data

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-03 | Claude | Store shipping per order and make payment retries safe | Shipping columns on `winners`; retries expire the old Stripe session and never charge twice | Adopted. Covered by backend tests |
| 2026-12-03 | Deepseek | Enforce the 48-hour payment deadline without cancelling the same sale twice | Winner status/deadline helpers, and `expireOverduePayments` using a conditional update inside a transaction that also cancels the listing - late Stripe payments are refused | Adapted. Added tests for expiry, idempotency, paid sales and checkout after the deadline |
| 2026-12-03 | Deepseek | Let clubs relist items whose sale was cancelled for non-payment | A `cancellationReason`, `canRelist` flag, a cancelled-sales filter and a relist endpoint that resets the item to a draft and removes old bids | Adopted. Covered by backend tests and dashboard tests |
| 2026-11-29 | Claude | Close auctions on their own when the end time is reached | A timer that runs every second, loads verified auctions from the DB on restart, and emits auction_end | Adopted. Covered by backend tests, including a restart simulation |
| 2026-12-02 | Claude | Store a full order when a payment succeeds | Order model linked to Winner, with item, buyer, shipping address, Stripe session and payment intent IDs | Adopted. Covered by backend tests |


## Implementation

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-03 | Claude | Build the checkout flow | Won items list, checkout and success pages, checkout endpoints and webhook handling for expired and failed payments | Adopted. Covered by tests |
| 2026-12-03 | Claude | Show the auction winner to admins | Winner shown on the admin dashboard and a button from the club profile to the dashboard | Adopted. Covered by frontend tests and checked in the browser |
| 2026-12-04 | Deepseek | Show a club its completed and cancelled sales | `GET /api/clubs/me/sales` returning paid completed sales with final price/revenue and cancelled sales, with status filtering, pagination and summary; aliases under the orders routes | Adopted. Added backend sales-history tests |
| 2026-12-04 | Deepseek | Add a Sales section to the club dashboard | React Query hook and API client, filterable sales table, revenue/completed/cancelled cards, route and sidebar entry | Adopted. Covered by frontend page, table and routing tests |

## Debugging

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-03 | Claude | Find why no checkout appeared after an auction | A diagnosis: its own test runs had wiped the local database (`auth.test.ts` deletes every table), so the bid was never recorded; an end-to-end run showed checkout worked | Adapted. Logged in again and retested; we now avoid running the full backend suite against the development database |
| 2026-12-03 | Gemini | Fix disconnection between Stripe webhook payload, winner deadline, and order persistence | Diagnosed missing `listingId` and `paymentDeadline` linkage when reconciling Stripe checkout events with database records | Adopted. Verified payment confirmation flow end-to-end |
| 2026-12-03 | Gemini | Fix reset password link and forgot password screen getting blocked by login state | Synced URL query parameters (`useSearchParams`) with React auth states (`authView`, `showLoginForm`) so email reset links open the form reliably | Adopted. Checked manually in the browser |


## Testing and CI

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-03 | Deepseek | Stop the order webhook test failing in CI when Stripe is not configured | Save and restore `env.stripeSecretKey` in the test setup so it uses the fake CI key | Adopted. Backend CI tests pass |
| 2026-12-04 | Deepseek | Cover the new sales history and dark-mode fix | Backend tests for completed/cancelled filtering, pagination, relisting history and club isolation; frontend tests for the Sales page/table and account-type panel | Adopted. Ran targeted tests plus frontend lint/build |
| 2026-12-03 | Claude | Test the new order and auction-completion work | Tests for the webhook creating an order, field persistence, duplicate delivery, and auctions ending on their own | Adopted. Backend 208/208, CI green |

## Critical reasoning

- **Payment failures**: a declined card is handled on Stripe's page; our app handles cancelled, expired and failed checkouts, keeping the order pending so the winner can retry.
- **AI caused data loss**: AI ran the full backend suite against our development database, and `auth.test.ts` wiped it. This cost us debugging time, so we now avoid running the full backend suite locally.
- **Completed vs cancelled sales**: completed means a paid order with a final price; cancelled covers both non-payment cancellations and manual cancellations. Cancelled winner rows are kept after relisting so old sales do not disappear from history.
- **Payment expiry**: cancellation is idempotent because each winner is claimed with a conditional update inside a transaction.
- **CI fix**: the Stripe test key is now restored after the test, avoiding environment leakage between test files. 
- **No tie-break for the winner**: AI suggested a tie-break for equal bids, but our bidding rules only accept strictly higher bids, so a tie can never happen.
- **Winner is independent of Stripe**: the winner is saved before the payment link is created. If Stripe is down, the auction result is still recorded and the payment can be retried.


## Outcome

AI sped up the checkout and payment work for this iteration, from the checkout pages to the handling of cancelled, expired and failed payments.

The problem that cost us the most time was caused by the AI itself: running the full backend suite against our development database wiped it, and we only found out after an end-to-end run showed that checkout worked. Because of this, we no longer run the full backend suite against the development database.

For the next iteration we will keep AI prompts narrow enough to review, and keep checking the results in the running app and in CI before merging.

AI also supported the 48-hour payment flow, relisting and the club sales dashboard. These changes were always covered by backend and frontend tests.

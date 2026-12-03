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

## Architecture and data

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-03 | Claude | Store shipping per order and make payment retries safe | Shipping columns on `winners`; retries expire the old Stripe session and never charge twice | Adopted. Covered by backend tests |

## Implementation

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-03 | Claude | Build the checkout flow | Won items list, checkout and success pages, checkout endpoints and webhook handling for expired and failed payments | Adopted. Covered by tests |

## Debugging

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-03 | Claude | Find why no checkout appeared after an auction | A diagnosis: its own test runs had wiped the local database (`auth.test.ts` deletes every table), so the bid was never recorded; an end-to-end run showed checkout worked | Adapted. Logged in again and retested; we now avoid running the full backend suite against the development database |

## Testing and CI

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| TODO | TODO | TODO | TODO | TODO |

## Critical reasoning

- **Payment failures**: a declined card is handled on Stripe's page; our app handles cancelled, expired and failed checkouts, keeping the order pending so the winner can retry.
- **AI caused data loss**: AI ran the full backend suite against our development database, and `auth.test.ts` wiped it. This cost us debugging time, so we now avoid running the full backend suite locally.

## Outcome

AI sped up the checkout and payment work for this iteration, from the checkout pages to the handling of cancelled, expired and failed payments.

The problem that cost us the most time was caused by the AI itself: running the full backend suite against our development database wiped it, and we only found out after an end-to-end run showed that checkout worked. Because of this, we no longer run the full backend suite against the development database.

For the next iteration we will keep AI prompts narrow enough to review, and keep checking the results in the running app and in CI before merging.
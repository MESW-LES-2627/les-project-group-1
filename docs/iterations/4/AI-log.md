# Assist Club - AI log (Iteration 4)

Adopted output was reviewed by at least one team member and checked with tests, CI or a manual browser run. The "What we decided" column states the verdict and the check that was used.

## How to read this log

- Each entry records why we used AI, what it produced and what we decided.
- Verdicts: **Adopted** (used with minor edits), **Adapted** (used after substantial changes), **Rejected** (not used).

## Testing and CI

| Date | Tool | Why we used it | What AI produced | What we decided |
|---|---|---|---|---|
| 2026-12-17 | Claude | Test the club and admin journeys (#107) | End-to-end tests for clubs (listing to sale) and admins (verify listings, manage users and charities) | Adopted. Tests pass, CI green |
| 2026-12-17 | Claude | Check role-based access | Tests checking every route for anonymous, buyer, club and admin users | Adopted. Tests pass, CI green |
| 2026-12-17 | Gemini | Check and write missing tests | produced missing tests for back-end (#166) and front-end(#168)  | Adopted after fixing small bugs manually and tests pass. |

## Debugging

| 2026-12-17 | Claude | Analyse the reset endpoint | It had no authentication, so anyone could delete bids | Adapted. Only admins can reset a real auction |
| 2026-12-18 | Claude | Fix the CI failures after merging | Removed an outdated dashboard test and fixed the port in `active-bids.test.ts` | Adapted. The first port fix was wrong; the second worked |

## Critical reasoning

- **Security issue found while testing**: the reset endpoint had no authentication, so we restricted it to admins.
- **AI's first fix was wrong**: it only worked after reproducing the CI failure locally.

## Outcome

## Outcome

AI helped us establishing end-to-end and role-based access tests, and found a security issue along the way. We now make sure to reproduce a failure locally before accepting a fix.

    

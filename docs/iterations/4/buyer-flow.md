# Buyer flow — manual verification

## Flow tested
browse (`/live`) → register → bid → win → pay (Stripe test mode, card `4242 4242 4242 4242`)

## Steps verified

| # | Step | Expected | Result |
|---|------|----------|--------|
| 1 | Open `/live` | List of active auctions visible | Pass |
| 2 | Click "SIGN UP" in navbar | Register form opens | Pass |
| 3 | Fill email/username/password/country and submit | "Account created successfully" message | Pass |
| 4 | Navigate back to `/live`, open an auction | Bid input visible | Pass |
| 5 | Enter bid amount ≥ starting price, click "PLACE BID" | Bid accepted, highest bid updates | Pass |
| 6 | Wait for auction end (or reset via API) | "You won" + checkout link appears | Pass |
| 7 | Click checkout link, fill shipping, confirm | Redirects to Stripe Checkout | Pass |
| 8 | Pay with test card `4242 4242 4242 4242` | Order marked as paid | Pass |

## Bugs found and fixed during the flow

| Bug | Symptom | Fix |
|-----|---------|-----|
| Mobile navbar duplicated account actions | "LOGIN" / "LOGOUT" showed both in the top bar and inside the hamburger menu | Hidden top-bar account buttons on mobile; actions only inside the menu |
| Mobile menu showed "SIGN UP" while logged in | Logged-in user saw "SIGN UP" in the hamburger menu | Menu now shows "PROFILE" + "LOGOUT" when logged in |
| `BidderControls` demo bar cluttered the auction page | "You are bidder … change email … Reset" always visible | Removed the component and its props |

## Known limitations (MVP scope)

| Limitation | Why it's acceptable for the MVP |
|------------|--------------------------------|
| Shipping address validation only checks presence and length (≤ 200 chars); no format validation per field | Supporting every country's postal code format is out of scope for the MVP. The field is free text; Stripe / the shipping carrier will reject invalid addresses at payment / delivery time. |


## Responsive check

Tested manually on:

| Breakpoint | Browser | Result |
|------------|---------|--------|
| 375px (mobile) | Safari | Pass |
| 1280px (desktop) | Chrome | Pass |
| 1280px (desktop) | Safari | Pass |

## Stripe test card
`4242 4242 4242 4242` — any future expiry, any CVC.
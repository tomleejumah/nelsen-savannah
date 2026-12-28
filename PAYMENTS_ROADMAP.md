# Payments roadmap (web + Android)

## Today
- `POST /lms/checkout` writes `status='paid', provider='demo'` with no money taken. **Anyone signed in can unlock paid courses. Disable in production now.**
- `purchases`, `entitlements`, 402 paywall and `PLATFORM_CUT_BPS` (10% placeholder) already exist.

## Phase 1: real course payments (web)
- M-Pesa Daraja STK push (cards later). Checkout creates a `pending` purchase.
- Only the verified provider callback sets `paid` and grants the entitlement.
- Amount comes from the server; callback is idempotent; reconcile stuck payments with a status query.

## Phase 2: Android
- Courses are digital goods, so Play Billing is generally required in Kenya. Don't put M-Pesa or a "pay on web" link in the app until a Play program covers Kenya.
- Use Play Billing, verify the purchase token on the server, grant the same entitlement.
- Re-check current policy before building, including Families rules for under-13s.

## Phase 3: revenue split
- `ledger_entries(purchase_id, school_id, account, amount_minor, type)`; accounts: platform, school, mentor.
- net = paid - provider fee - tax; platform = net x cut; school = remainder; mentor share paid from school balance.
- Store the rate used on each sale. Refunds add reversing rows; never edit old rows.

## Phase 4: Premium subscription
- `subscriptions(uid, plan, status, period_end, provider)`.
- Web: M-Pesa renewal prompts (or M-Pesa Ratiba). Android: Play subscriptions.
- `POST` mentor booking checks an active subscription **on the server** (402 otherwise). UI lock on web and `BookMentor` is only a hint.

## Phase 5: dashboards
- School total revenue = sum of its ledger entries (gross, fees, refunds, net).
- Active subscriptions = status active and period_end > now.
- Monthly recurring revenue, payouts due, CSV export.

## Decide first
1. Platform / school / mentor percentages.
2. Premium price and period, and how subscription money is split between schools (e.g. by sessions booked).
3. Who pays for under-18s (parent consent and phone number), refund window.

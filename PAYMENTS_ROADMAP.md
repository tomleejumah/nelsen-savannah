# Payments roadmap (web + Android + API)

This is the single plan for Nelsen Savannah payments.

| Platform | Payment method | Status |
| --- | --- | --- |
| Web | M-Pesa and cards through Paystack or another third-party provider | Implemented with Paystack; needs live setup |
| Android debug | Paystack hosted checkout | Current behavior. Release builds use the same Paystack checkout until Play Billing ships. |
| Android Play Store | Google Play Billing | Planned |
| iOS App Store | Apple In-App Purchase | Planned with the KMP app |
| API | Shared purchases, entitlements, refunds, and ledger | Existing foundation |
| Both | Revenue split, premium subscriptions, dashboards | Planned |

A course bought on either platform unlocks the same course on both, because access belongs to the learner's account.

## Principles
- The API is the source of truth for prices, payment records, entitlements, and revenue.
- Apply significant payment changes to the web app, Android app, and API together.
- Use polished, final wording in the UI. Features that are not ready, such as revenue splits, show "coming soon".
- While building, if payment credentials are not configured, checkout may show the payment screen and proceed to enrollment without charging. Record these internally as purchases where no money was collected.
- Before launching paid courses, require verified payments for every paid course. Set `PAYMENTS_REQUIRE_PROVIDER=1` to block paid checkout when credentials are missing.

## Phase 0: prepare for launch
- Complete Paystack business verification and confirm that M-Pesa and KES payments are enabled for the merchant account. Obtain test and live keys and configure the webhook.
- Create a Google Play payments profile, enable the Google Play Developer API, and create a server service account with access to the app.
- Set course prices in whole Kenyan shillings (KES) for M-Pesa compatibility. The API and web course editor reject fractional KES prices rather than rounding them.
- Decide who can pay for learners under 18, including parent consent, and define the refund window.
- Extend `api/src/services/payments/providers.js` so the API selects the provider by platform: web → Paystack, Android → Google Play. The current setting selects one provider globally.

## Phase 1: web course payments through a third-party provider
Launch web payments with **Paystack**, which handles M-Pesa and card payments without a direct Safaricom Daraja integration. This is already implemented.

1. The API reads the course price from the database, creates a `pending` purchase, and initializes a Paystack checkout.
2. The learner pays with M-Pesa or card on Paystack's hosted checkout page.
3. The API verifies Paystack's signed webhook and checks the transaction with Paystack.
4. The API checks the reference, amount, currency, and mode, then marks the purchase `paid`, grants the entitlement, and enrolls the learner.
5. Duplicate webhooks do not grant access twice. If a callback is missed, returning to the website or the background reconciliation job checks the payment.
6. Administrators request refunds through Paystack. A full refund revokes the access granted by that purchase.

Keep the provider adapter so another third-party provider can replace Paystack later. Consider a direct M-Pesa Daraja integration only after launch, if transaction volume makes the additional integration and maintenance worthwhile.

**Done when:** test and live checks cover successful M-Pesa and card payments, cancellation, duplicate webhooks, wrong amounts, and refunds.

## Phase 2: Android course payments with Google Play Billing
1. Add the current supported Google Play Billing Library to Android and enable pending purchases.
2. Map each paid course to a Google Play one-time product, or to a small set of price-tier products if creating a product for every course becomes impractical. Display the localized price returned by Google Play.
3. The Android app asks the API to create a pending purchase, then launches Google Play's purchase sheet with an obfuscated account identifier.
4. If the purchase is `PENDING`, wait. Grant access only after the API verifies a `PURCHASED` purchase through the Google Play Developer API.
5. The API checks the product, package name, and account, and stores the purchase token under a unique constraint so it cannot be reused by another account.
6. After granting access, the API acknowledges or consumes the purchase within three days; otherwise Google Play automatically refunds it. Use server-side consumption if learners need to repurchase a course after a refund.
7. On app launch and resume, query existing purchases and send any unfinished ones to the API to recover interrupted payments.
8. Process Google Play real-time developer notifications and voided purchases to revoke access after refunds or chargebacks.

Play Store builds use Google Play Billing for digital course purchases and subscriptions. Debug builds use Paystack so development does not depend on a Play account. A website APK that was not installed from Play cannot rely on Play Billing; paid checkout on that APK stays on Paystack, or paid courses are sold only from the store build. The API must enforce the store channel. A Play Store or App Store build must not offer Paystack, direct M-Pesa, or a link to pay on the web.

Courses are digital goods, so Play Billing is generally required in Kenya. Recheck the current Play policy before release, including Families rules for under-13s. Learners can still access courses previously purchased on the web through their account.

**Done when:** license-tester purchases on an internal testing track cover success, cancellation, pending payment, app restart, duplicate tokens, and refunds.

## Phase 3: revenue split
Until this phase is built, web and Android show revenue splits and tutor payouts as coming soon.

- Add `ledger_entries(purchase_id, school_id, account, amount_minor, type)`; accounts: platform, school, mentor.
- net = paid − provider fee − tax; platform = net × cut; school = remainder; mentor share is paid from the school balance.
- Record M-Pesa and Google Play fees separately, since Google Play's fee is usually higher. Reconcile estimated fees against provider settlement reports.
- Store the rate used on each sale. `PLATFORM_CUT_BPS` currently defaults to 10%; confirm this before launch.
- Refunds add reversing rows; never edit old rows.
- Only payments where money was actually collected enter the revenue ledger.
- Start with administrator-approved manual payouts to schools and mentors. Automate payouts after the ledger has been reconciled over several payout periods.

## Phase 4: Premium subscription
- Add `subscriptions(uid, plan, status, period_end, provider)`.
- Web: use Paystack recurring payments where supported. For M-Pesa subscribers, send a reminder before expiry and create a new Paystack checkout for renewal.
- Android: Google Play subscriptions only.
- Give a short grace period for failed renewals, then expire access.
- `POST` mentor booking checks an active subscription **on the server** (402 otherwise). The UI lock on web and in Android `BookMentor` is only a hint.

## Phase 5: dashboards
Basic school revenue and recent payments are already available on web and Android.

- Use graphs to visualize revenue, refunds, and subscriptions over time, with a breakdown by M-Pesa and Google Play.
- School total revenue = sum of its ledger entries (gross, fees, refunds, net).
- Active subscriptions = status active and `period_end` > now.
- Monthly recurring revenue, payouts due, and CSV export.

## Decisions needed
1. Platform / school / mentor percentages, before building the revenue split.
2. Whether Android course prices should match web prices or be higher to cover Google Play fees.
3. Premium price and period, and how subscription money is split between schools (e.g. by sessions booked).
4. Who pays for under-18s (parent consent and phone number), and the refund window.

## Existing implementation
The current code uses Paystack hosted checkout on both web and Android. Google Play Billing has not been implemented yet. Reuse the existing purchases, entitlements, payment audit, refunds, and reconciliation job when adding it.

The API owns course prices, payment records, and access. Card details never pass through the Nelsen Savannah API. Database tables are created automatically at API startup.

When migrating:
- Keep each existing order linked to its original provider so its verification and refunds continue to work.
- Keep debug Android checkout on Paystack, and switch Play Store builds to Google Play Billing before releasing paid courses on Google Play.
- iOS store builds use Apple In-App Purchase. See `android/KMP_MIGRATION_PLAN.md`.
- Keep web checkout on Paystack and enable it with live credentials.

### Existing Paystack configuration
```dotenv
NODE_ENV=production
PAYMENT_PROVIDER=paystack
PAYSTACK_SECRET_KEY=sk_live_...
# Required when using Paystack's timestamped Paystack-Signature header.
PAYSTACK_WEBHOOK_SECRET=whsec_...
WEB_PUBLIC_URL=https://nelsen-savannah.co.ke
```

Paystack webhook: `https://api.nelsen-savannah.co.ke/payments/webhooks/paystack`.

Use separate test and live keys. Production rejects test keys unless `PAYMENTS_ALLOW_TEST_MODE=1`, which is only for staging. Supported currencies can be restricted with `PAYSTACK_CURRENCIES`; new course prices default to KES.

If `PAYSTACK_SECRET_KEY` is not set, checkout on web and Android currently completes without charging and enrolls the learner. These purchases are stored internally with provider `direct`, have receipts, and can be refunded by an administrator to remove access. Adding a key switches new checkouts to Paystack. An invalid key or a Paystack outage does not use this fallback. Free courses continue to work.

### Existing flow and endpoints
1. The client calls `POST /lms/checkout` with `trackId`, `platform`, and optionally `expectedAmountMinor` and `expectedCurrency`.
2. The server stores a pending purchase and returns a hosted checkout URL. Repeated requests reuse a recent matching checkout.
3. The API verifies the signed webhook and checks the transaction with the provider.
4. The API checks the reference, amount, currency, and mode, then marks the purchase paid and grants access.
5. The API enrolls the learner and retries enrollment if it fails. A background job checks unresolved payments every five minutes.

All endpoints below require a Firebase bearer token.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/lms/checkout` | Start or reuse a course checkout |
| GET | `/lms/purchases/me` | List the signed-in user's purchases |
| GET | `/lms/payments/config` | Get the active provider and availability |
| GET | `/lms/payments/:purchaseId` | Read the user's payment |
| POST | `/lms/payments/:purchaseId/verify` | Verify the user's payment |
| POST | `/lms/payments/:purchaseId/refund` | Super admin: request a full refund with `{ "reason": "..." }` |
| GET | `/lms/payments/:purchaseId/audit` | Super admin: read the payment audit trail |

Full refunds revoke the access granted by that purchase. Partial refunds retain access. A second payment for a course the learner already owns is marked `duplicate` so an administrator can refund it.

School finance reports include live payments once Paystack is configured. Before keys are configured, they also show purchases completed without a provider. Paystack test purchases are excluded.

### Tests
```sh
cd api
node --test scripts/test-payments.mjs
```

## References
- [Paystack API documentation](https://paystack.com/docs/api/)
- [Integrate the Google Play Billing Library](https://developer.android.com/google/play/billing/integrate)

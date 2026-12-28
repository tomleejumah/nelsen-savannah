# Course payments

The API owns course prices, payment records, and access. Web and Android use the same checkout endpoint and redirect the learner to a hosted payment page. Card details never pass through the Nelsen Savannah API.

## Configuration

Set these variables on the API server:

```dotenv
NODE_ENV=production
PAYMENT_PROVIDER=paystack
PAYSTACK_SECRET_KEY=sk_live_...
# Required when using Paystack's timestamped Paystack-Signature header.
PAYSTACK_WEBHOOK_SECRET=whsec_...
WEB_PUBLIC_URL=https://nelsen-savannah.co.ke
```

Configure the Paystack dashboard webhook to:

```text
https://api.nelsen-savannah.co.ke/payments/webhooks/paystack
```

Use separate test and live keys and configure the webhook for each mode. Production rejects test keys unless `PAYMENTS_ALLOW_TEST_MODE=1`; use that override only on a staging server.

Ensure the Paystack account supports the currencies used for course prices. New course prices in the school course editor default to KES. The supported list can be restricted with `PAYSTACK_CURRENCIES`.

If `PAYSTACK_SECRET_KEY` is not set, checkout on web and Android completes without charging and enrolls the learner. These purchases are stored internally with provider `direct`, have receipts, and can be refunded by an administrator to remove access. Adding a Paystack key automatically switches new checkouts to Paystack. An invalid key or a Paystack outage does not use this fallback. Set `PAYMENTS_REQUIRE_PROVIDER=1` to block paid checkout when no key is configured. Free courses continue to work.

Database tables are created automatically at API startup.

## Flow

1. The client calls `POST /lms/checkout` with `trackId`, `platform`, and optionally `expectedAmountMinor` and `expectedCurrency`.
2. The server reads the current price, stores a pending purchase, and returns a hosted checkout URL. Repeated requests reuse a recent matching checkout.
3. The provider sends a signed webhook. The API verifies its signature, stores the event, and verifies the transaction with the provider.
4. The server checks the reference, amount, currency, and test/live mode, then atomically marks the purchase paid and grants access.
5. The server enrolls the learner. If enrollment fails, the payment remains recorded and enrollment is retried.
6. Returning to the website or Android app also requests verification. A background job checks unresolved payments every five minutes.

## Endpoints

All endpoints below require a Firebase bearer token.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/lms/checkout` | Start or reuse a course checkout |
| GET | `/lms/purchases/me` | List the signed-in user's purchases |
| GET | `/lms/payments/config` | Get the active provider and availability |
| GET | `/lms/payments/:purchaseId` | Read the user's payment |
| POST | `/lms/payments/:purchaseId/verify` | Verify the user's payment with the provider |
| POST | `/lms/payments/:purchaseId/refund` | Super admin: request a full refund with `{ "reason": "..." }` |
| GET | `/lms/payments/:purchaseId/audit` | Super admin: read the payment audit trail |

Full refunds revoke the access granted by that purchase. Partial refunds initiated from the provider dashboard are recorded and retain access. If two separate checkouts are paid for the same course, the second payment is marked `duplicate` so an administrator can refund it.

## Adding another provider

Implement the adapter contract in `api/src/services/payments/providers.js` and register it with `registerPaymentProvider`. Set `PAYMENT_PROVIDER` to its name. Each order stores its original provider, so existing orders continue to use that provider after the default changes. Keep the original provider's credentials configured until its pending payments and refunds are resolved.

School finance reports include live payments once Paystack is configured. Before keys are configured, they also show purchases completed without a provider. Paystack test purchases are excluded. Revenue splits and tutor payouts are shown as coming soon. Provider settlements, school payouts, bulk seat purchases, and paid mentor bookings are not automated by this course-payment workflow.

## Tests

```sh
cd api
node --test scripts/test-payments.mjs
```

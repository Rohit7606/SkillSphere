# Test checkout and reconciliation

[![Work approval and test order state](assets/checkout.svg)](assets/checkout.svg)

A client accepts a ₹20,000 proposal on a ₹24,000 brief. The order amount is 2,000,000 paise in INR. The budget and the sum of the milestone amounts cannot change that calculation. This is the synthetic example exercised by the [workflow suite](../tests/workflows.test.cjs).

## Evidence required

| Entry point | Decision |
| --- | --- |
| [Create order](../apps/web/app/api/payments/create-order/route.ts) | Authenticate the active client, lock the owned gig and require one accepted proposal. Derive the integer amount, validate the provider response and store the order ID, gig, proposal, milestone ID snapshot, amount and currency. Reuse a matching open order. |
| [Checkout callback](../apps/web/app/api/payments/verify/route.ts) | Recheck the client and accepted bid. Compare the returned order ID with the stored ID. Verify the checkout signature using the stored ID, payment ID and API secret. |
| [Webhook](../apps/web/app/api/payments/razorpay-webhook/route.ts) | No Clerk session is expected. Verify the original request text with the separate webhook secret before parsing. Ignore events other than `payment.captured`. Resolve the order from storage. |
| [Shared confirmation](../apps/web/lib/checkout.ts) | Fetch the payment. Match the payment and order IDs, currency and amount. Require captured status and the capture flag. Set payment ID and capture time together only if unclaimed. A repeated matching payment succeeds. A different payment conflicts. |

The [button](../apps/web/components/payments/fund-escrow-button.tsx) reloads after a successful response with `captured: true`. A successful browser handoff alone leaves the record pending. A late signed webhook can confirm it. The unique order, gig and payment constraints prevent a second local assignment. Neither milestone approval nor dispute resolution transfers funds. Historical payment rows are unverified and separate. There is no escrow account, settlement, refund or payout implementation.

## Isolated provider checks

The local tests require no keys or network payment requests. For a separately authorized sandbox exercise, use **Test mode** in the provider dashboard and a disposable database. Set only the test key ID and corresponding secret on the server. Configure the test webhook secret independently and route captured events to the exact HTTPS path `/api/payments/razorpay-webhook`. Missing order credentials or a non-test key prefix disable checkout. Missing webhook proof prevents processing. Never use live credentials or real customer details.

Compare the provider test record with the stored amount, currency, order and capture. Exercise failure, a delayed event and repeated delivery. Keep payloads, signatures and secrets out of logs. Provider testing remains outstanding.

The remote order request runs while the database lock is held. A slow provider can delay competing writes. If the provider creates an order and the local transaction fails, reconcile the remote receipt against the gig before retrying. The local transaction cannot roll back an external order. No automatic repair job runs.

Reviewed on 23 December 2026 against Razorpay's [Standard Checkout steps](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/), [webhook validation and testing](https://razorpay.com/docs/webhooks/validate-test/) and [payment lookup](https://razorpay.com/docs/api/payments/fetch-with-id/).

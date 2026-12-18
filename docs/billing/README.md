# Billing rollout (Mercado Pago)
Do not merge or publish the application until the target Clauthor database has been inspected and the SQL deployment script has been tested on staging. This branch adds service-role-only RPCs; clients cannot call them. The Supabase CLI and the target project were not available during preparation, so this is an unapplied SQL proposal rather than generated migration history.
1. Back up database and legacy payments-ledger JSON. Reconcile historical approval rows against provider transactions, particularly `mp-sub:<id>` authorization grants; **do not replay** historical payments or modify customer balances automatically.
2. Apply `atomic-billing.deploy.sql` on staging. Confirm RLS and privileges; verify no anon/authenticated EXECUTE or table access. Test two concurrent purchases for one test profile, duplicates, failure rollback, limits/reservations, renewal, cancellation of old subscription, refund displayed without automatically debiting already used credits, and webhook retries. Use sandbox Mercado Pago credentials only.
3. Test checkout price change after creation, card authorization without capture, first successful invoice, failed renewal, duplicate callback/active verification, and annual billing. Use both provider and database to verify.
4. Compare confirmed gross receipts (provider date, BRL amount, approved status) with actual provider reports. Legacy records without verification intentionally excluded; gross receipts are not payout/net revenue. Backfill verified history separately with payment identifiers.
5. After staging tests, apply DB script before publishing the app. Do not enable Stripe; check admin official gateway Mercado Pago and fallback disabled. Stripe compatibility routes are guarded for new checkout and are not validated live.
6. If rollback is required, stop new checkouts temporarily and reconcile pending intents before restoring previous app code.

## Consolidated credit integrity
- Includes the returning-customer flow from the Natal hotfix. It intentionally does not replay historic receipts or guess a user's balance.
- Run `atomic-billing.staging-test.sql` with a fresh, active test account, then test true separate concurrent sessions and provider sandbox. Test SQL is rolled back; it is not production data repair.
- `reconciliation.readonly.sql` lists the customer's profile, credits, usage and payment event history. Inspect pending reservations and ambiguous legacy events manually; do not clear all reserved tokens indiscriminately.
- Verify video failure/refund and transient polling recovery. Only a persisted eligible video job can be automatically refunded. Uncertain provider operations must be reviewed.
- New paid one-off albums do not activate a recurring subscription. Verified independent paid balances remain usable even if an old subscription is canceled, subject to the available credits. No price changes are included.
- Validate all other direct credit writers (including influencer-specific video pathways) before rollout. Full build, browser and live DB validation are pending.

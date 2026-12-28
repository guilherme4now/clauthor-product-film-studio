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


## Draft validation — no production deployment

This validation branch carries PR #16 plus the three subsequent main commits. Do
not merge PR #16 independently of this branch. No production customer profile,
historical payment, or live provider credential was accessed.

Additional controls:
- All Mercado Pago one-off and recurring grants use the captured payment ID
  (`mp:<id>`). The SQL grant and payment ledger share that lock. A missing,
  pending, unconfirmed or refunded receipt cannot change the credit balance.
- Album checkout confirmations share the same exact amount, BRL, ownership,
  album, method, and capture checks. Search results are reverified by ID.
- Old or undated approvals are not automatically recredited. Legacy ambiguous
  subscription authorization grants/one-off references require reconciliation.
- A paid one-off period never replaces an existing recurring subscription.
- A new album video has a durable attempt UUID tied to its debit before the
  provider starts. Only a matching debit can be refunded; uncertain submissions
  and influencer/legacy jobs are not automatically refunded as album jobs.
- User-facing failure messages never assert an unconfirmed credit return.
  Transient submission/download/storage uncertainty needs retry or review.
- SQL is a proposal for Lovable's migration runner to execute in a single
  managed transaction; no explicit BEGIN/COMMIT in the deployment file.

### Mandatory staging setup (Lovable workspace owner/admin)
1. Provision a **separate** Lovable Cloud/Supabase database and test accounts.
   Do not copy production secrets, payment data or real customer profiles.
2. Set **server-side** `BILLING_ENVIRONMENT=staging` and
   `BILLING_STAGING_ORIGIN=https://<unique-test-host>`. Use a host that routes
   to that isolated runtime (never the production site). Configure the Mercado
   Pago test application webhook to that same host. Keep Stripe/other gateways disabled.
3. Set `BILLING_CREDIT_CUTOVER_AT` to the reviewed, timezone-qualified rollout
   timestamp in ISO 8601; do not change it to retrospectively replay payments.
   Missing/invalid/future boundary blocks checkout to prevent accepting a
   payment the application cannot credit. For actual rollout, pause checkouts,
   reconcile pending/historical payments, back up, then set a separate reviewed
   production timestamp before reopening. Never blindly copy the staging value.
4. Apply `atomic-billing.deploy.sql` through Lovable's migration tool to staging;
   verify generated types, real schema/constraints/RLS and existing RPCs (notably
   influencer `start_video_generation` / `fail_video_generation_and_refund`).
5. Use Mercado Pago test buyer/seller accounts/credentials as documented for
   each flow. Assinaturas require test buyer and seller accounts and the seller
   test account's application credentials; an APP_USR prefix is not proof of a
   production merchant. Never use credentials of the real business for staging.
   Docs: https://www.mercadopago.com.br/developers/pt/docs/subscriptions/integration-test/payment-approval
6. Validate real callbacks (Pix, card, first paid invoice, renewal, failure,
   cancellation, stale/duplicate callback, refund), the full app build, browser
   flows and remaining direct credit writers. Reconcile all ambiguous historical
   data read-only first. **No publication before this passes.**

### Local verification
`atomic-billing.local-test.mjs` creates its own disposable PostgreSQL cluster,
listens only on loopback, uses generated credentials and a minimal synthetic
schema. It does not accept a database URL and cannot test production. Reproduce
without changing the application dependency lockfile:
```sh
test_deps="$(mktemp -d)"
npm install --prefix "$test_deps" --no-audit --no-fund --save-exact embedded-postgres@17.12.0-beta.19 pg@8.16.3
BILLING_TEST_MODULES="$test_deps" node docs/billing/atomic-billing.local-test.mjs
```
The `Billing / isolated PostgreSQL` job in `.github/workflows/clauthor-validation.yml`
runs this same harness on pushes to main and manual dispatch, independently of
the application build/tests. It does not use production credentials, apply
migrations to a hosted database, or call the payment provider. CI success is
not a substitute for the mandatory hosted staging checks above.

Run unit tests:
```sh
npm run test -- src/test/payment-integrity.test.ts src/test/billing-confirmation.test.ts src/test/mp-store-catalog.test.ts src/test/natal-credit-sync.test.ts src/test/album-primary-action.test.ts
```
Local result: 30 unit tests and 16 PostgreSQL integration scenarios passed,
including distinct parallel purchases, duplicate callbacks, cross-owner claims,
rollback, stale/refunded receipt rejection, RLS grants, competing reservations,
idempotent settlement/release, and concurrent video debit/refund. These are not
a full app build, test of the actual Lovable database, or real Mercado Pago
sandbox payment. The separate hosted staging environment is still required.

# Clauthor Ads — Mastra / LoomaScale
Status: foundation only, disabled by default. No campaign execution is wired.
Set CLAUTHOR_ADS_ENABLED=true only in a staging environment after confirming the official endpoint and authentication contract with LoomaScale. Never store access tokens in Git, browser storage or prompts.
The server adapter in src/lib/ads/loomascale.server.ts discovers tools using a tenant-specific access token supplied by a future authenticated server integration.
## Agent workflow
1. Authenticated customer connects their own ad account via provider-approved OAuth. Store encrypted credentials server-side, bound to tenant and account.
2. Mastra strategy agent creates a local draft: objective, audience, approved creative, landing page, currency, daily and total budget, duration.
3. Server verifies account ownership and validates exact provider tool schemas. Never expose arbitrary tools/calls to an agent. Use explicit allowlists and typed wrappers.
4. Customer reviews exact draft and approves creation of a paused campaign. Separate explicit approval required for activation or budget changes.
5. Persist approval, immutable draft hash, expiry, actor, tenant, account and idempotency key. Consume approval atomically; reconcile ambiguous provider responses before retrying. Enforce account currency and spend caps server-side.
6. Report real provider status and metrics; never claim publication without confirmation.
## Remaining implementation gates
- Confirm SaaS redistribution terms, OAuth registration, endpoint and pricing with LoomaScale.
- Implement tenant-bound OAuth, credential vault, token refresh/revocation, account ownership and durable approval storage.
- Install and wire Mastra runtime (not present in current package manifest); register typed wrappers only after discovery and schema validation.
- Build isolated Ads UI with connect, draft, approval, paused campaign, activate, pause and reporting.
- Test mocked protocol, cross-tenant denial, duplicate requests, budget limits, provider failures and real sandbox campaigns. Run typecheck/build/tests.
- Keep album routes, checkout, credits and production deployment unchanged.

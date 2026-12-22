# Branch consolidation audit — 2026-12-20

Original main: `cce465f0644c46e5f3cfec46d7d47076db31a233`. Full Git bundle verified: 27 original branches, 68 refs including pull requests, 80,533,553 bytes; retained separately. No branch deletion, no migration, no production payment.

Candidate preserves the current main and merges Antigravity, album billing repair, mobile app foundation, web research (identical tree), admin social links, Reels export and influencer reference safety. Dark dashboard and light album routes retained. Album-only launch gates and Mercado Pago-only checkout retained.

| Original branch | Original SHA | Commits outside candidate | Disposition |
| --- | --- | ---: | --- |
| codex/album-credit-repair-20261220 | `7e2b420854c2f89db6a362085335e3bed9938beb` | 0 | History incorporated; not deleted |
| codex/album-launch-access-20261218 | `cf49a68a89c0055b3b48960bf99084916870cb1a` | 1 | Keep: overlapping or exclusive history needs feature-level review |
| codex/brand-monthly-growth | `5f6dbea4ad036e783035f9963eafe0fe3f806584` | 9 | Keep: overlapping or exclusive history needs feature-level review |
| codex/brand-reference-upload-fixes | `3010d44b2701cf61cdc6b1cf25d27c4b5f9d3460` | 0 | History incorporated; not deleted |
| codex/credit-integrity-consolidated | `05454567ede5566305e97ce177f4d7e0e80ae426` | 0 | History incorporated; not deleted |
| codex/credit-integrity-validation-20261218 | `bf15e365ce26f13a9f5087863713a9edca09ba5e` | 0 | History incorporated; not deleted |
| codex/evergreen-studio-surfaces | `85e2ad423fdca441abdebe40b44b54694e780f9b` | 26 | Keep: overlapping or exclusive history needs feature-level review |
| codex/fix-public-album-routes-20261218 | `9b2e62fb6c9ad0c8ce5fd3f291c06508ff542949` | 1 | Keep: overlapping or exclusive history needs feature-level review |
| codex/guided-album-checkout | `80a733230b179d572083a8c3469b8dd16f22fd03` | 15 | Keep: overlapping or exclusive history needs feature-level review |
| codex/launch-experience-polish | `e62adaef4bd736b516ecdad0dd74644a3d9223f1` | 8 | Keep: overlapping or exclusive history needs feature-level review |
| codex/launch-gallery-performance-20261220 | `9265bd58de2533efb569549896f7ef35eac3467b` | 0 | History incorporated; not deleted |
| codex/launch-independent-consolidated | `c43f37655e7a2cc0c9ac9eb7471a6dc413901b64` | 1 | Keep: overlapping or exclusive history needs feature-level review |
| codex/launch-validation-consolidated-20261218 | `54ef4534ba6a380af6f3119aef61c069c3cdf9ce` | 0 | History incorporated; not deleted |
| codex/mercadopago-finance-sync-20261218 | `3b57762ad5a275c33ae76dac0f4ca5715df06bb3` | 1 | Keep: overlapping or exclusive history needs feature-level review |
| codex/mobile-app-foundation-20261219 | `4c668fe2f476b2e00e96a335b98e20237098c3b9` | 0 | History incorporated; not deleted |
| codex/mobile-ux-antigravity-20261219 | `471bbddbf1cd9bae77828c9809211708608aaa03` | 0 | History incorporated; not deleted |
| codex/natal-credit-sync-hotfix | `1b71a6ddaab790b1d0612d73064bc6286b33f6ff` | 0 | History incorporated; not deleted |
| codex/studio-campaign-pages | `4e348e64c10c36e1fce1efbf1449b26a8d331e6b` | 17 | Keep: overlapping or exclusive history needs feature-level review |
| feature/web-research-agents | `91ef0e40008f16acf9c597e1c4305a784142af2a` | 0 | History incorporated; not deleted |
| fix/admin-social-links | `9244782f30b9331d6bf628dd700cba2666a0d814` | 0 | History incorporated; not deleted |
| fix/brand-art-reference-workflow | `2f354dca9f2bde1a6f251fb81736b6782ff95ba7` | 0 | History incorporated; not deleted |
| fix/brand-live-agents-mobile | `6feb5c9bb4f4bb08fe442799e2053e265746c5a4` | 1 | Keep: overlapping or exclusive history needs feature-level review |
| fix/influencer-ugc-reference-safety | `146dad5175856f6d862458ead09c9e3df3367406` | 0 | History incorporated; not deleted |
| fix/mercado-pago-atomic-billing | `71e5c7e1565f029949956d5b1a43a5b4fd1da4ab` | 1 | Keep: overlapping or exclusive history needs feature-level review |
| fix/natal-usabilidade-brand-jornada | `f973e23589e430e2f488d8eb280c185365c0fb84` | 1 | Keep: overlapping or exclusive history needs feature-level review |
| fix/reels-export-quality | `ce88b645a2b6f54cb24828e6a8b12ff3d5314645` | 0 | History incorporated; not deleted |
| main | `cce465f0644c46e5f3cfec46d7d47076db31a233` | 0 | History incorporated; not deleted |

## Validation before publication

- Locked dependency install passed.
- Standard and Lovable preset production builds passed on the initial consolidated candidate; repeat for the final tree.
- 97 of 99 selected web unit tests initially passed; influencer failure-path tests remain failing after additional retry safety changes. Native credit tests 8/8 passed.
- Full suite not approved: tests attempt external AI requests. Do not run without isolation.
- Real Mercado Pago checkout, album history and sharing/mobile physical-device tests remain unverified. Do not merge into production or delete source branches until validation completes.

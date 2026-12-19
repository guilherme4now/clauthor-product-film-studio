# Clauthor — internal native validation app

React Native + Expo app separated from the Lovable website. This is an **internal verification build**, not a production release. It does not generate images, make payments, alter balances, or upload private photos. No production deployment has been changed.

## Build / run
Use Node 22+ and the checked-in npm lockfile.
```sh
npm ci
npm run check
npm test
npx expo install --check
npm run export:android
npm run export:ios
npx expo start
```
The Expo exports check JavaScript bundles only, not signed native binaries. To build a native internal APK / iOS test build, run `npx eas-cli build --profile preview --platform all` from this directory after Clauthor's Expo project and Apple developer team are linked. iOS internal distribution requires registered test devices. The proposed package identifier `com.clauthor.mobile` must be confirmed under the company's developer accounts before submission. The production profile is configuration only; do not submit this internal prototype.

## Features in this milestone
- Public chat-style entry and existing reference imagery (illustrative only; not an authoritative live publication list). The Pet cover pairs the existing cat and dog references.
- Native system camera + photo picker. No uploads. The selected original can be shared via the native share sheet; cancellation, denial and errors are handled.
- Opt-in, immediate **local test notification**, not remote push or generation-complete delivery.
- Optional existing test-account email/password sign-in with in-memory session. Set dedicated test Supabase URL and publishable key in a local .env using .env.example; do not set production or a service-role key. The code refuses non-publishable keys. Account lookup uses authenticated owner ID and asks RLS to enforce access; never writes balance. Credit availability mirrors the website's token-limit/used/reserved display logic. Null or failed balance is not represented as zero.
- No live checkout, free-preview endpoint, signup, private project upload, persistence, automatic posting or push registration.

## Before making native generation or purchase available
1. Run the installable web app on real Android Chrome and iPhone Safari, in isolated deployed staging. Verify keyboard, camera/gallery, app restore, sign-in after selection, browser payment return, downloads, share, accessibility and slow/offline networks.
2. Build and install native internal builds in Android and iOS. Verify permissions, denial/retry, reference image load/gallery, local notification, sharing, and the read-only balance for an authorized test account. Confirm signing identities and packaging.
3. Create versioned authenticated mobile API endpoints and safe public catalog view using the project's supported Lovable route/auth workflow. Do not call undocumented hashed TanStack server function URLs. Reuse the existing server-side image generation, durable idempotent credit reservations, settlement/refund, owner's reference, project persistence and free preview rules. Do not implement or trust client-side credit authorization.
4. Provision isolated staging billing + database first. Only test payment provider test credentials. Verify approved/Pix and card, pending, wrong amount, wrong account, duplicate callback, concurrency, reserve/release, failed generation, payment reversal, expired session, return and cross-device balance. Do not replay historical production payments. Compare provider receipts to ledger, not merely UI.
5. For remote push: create FCM/APNs credentials in secured build accounts; register tokens to the authenticated owner; send only on the actual backend generation state; implement revocation/logout and privacy-safe notifications.
6. Review current App Store / Google Play billing eligibility. Do not ship an outside-payment call to action in the native client until approved. Maintain Mercado Pago in the website; a native billing integration must follow applicable market rules and use a server-verified idempotent ledger.
7. Complete privacy/data safety, in-app account deletion, accessibility, store screenshots, review/demo account, support/terms/privacy URLs and distribution testing. Only submit a fully functional app after these gates.

References: 
- https://docs.expo.dev/versions/v55.0.0/
- https://docs.expo.dev/build/introduction/
- https://developer.apple.com/app-store/review/guidelines/
- https://support.google.com/googleplay/android-developer/answer/9858738

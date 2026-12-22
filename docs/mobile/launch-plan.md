# Clauthor mobile: first milestone

This branch starts from the album-only launch validation branch, not production.
The first deliverable is an installable web app (PWA), not an Android or iOS store binary.

## Scope

- Manifest opens the public chat in standalone mode, on supported browsers.
- Reuse approved favicon at required PNG sizes (192, 512, 180 for Apple).
- Install control appears when the browser offers a prompt or on iOS/iPadOS.
- Preserve onboarding, published album catalog, login, balances, generation and Mercado Pago as-is.
- No service worker or application-level caching: AI, authentication, images and billing need the network. Never cache private photos, sessions or checkout requests.
- Handle safe-area top and bottom on the public chat.

## Gate before publishing web app

- Run the existing full build, lint, and Vitest suite.
- Verify the manifest and icon URLs return the correct media over HTTPS.
- Install from Chrome on Android and Safari on iPhone. Confirm the installed shortcut opens the public chat and hides the install control.
- Test smaller phones, keyboard, rotation, camera/gallery photo picker, back button, interruption and session persistence.
- On test accounts, select Pet, Baby, Couple and Product albums; upload; sign in; generate the free image; verify purchase, balance, failed-generation refund and second album purchase in isolated test environment only.
- Verify private album access and file sharing. Do not publish if album billing or deployment validation remains incomplete.

## Native apps (next milestone)

Use a separate React Native + Expo app, sharing one Clauthor backend. Do not place privileged secrets, AI or credit-grant logic in the client. Do not depend on undocumented TanStack server function transport as a native API. Design and review explicit authenticated mobile endpoints and public safe catalog contract; retain existing owner checks, server-side generation, atomic accounting and idempotency. No database migration without Lovable's supported workflow.

Build the photo picker, reference gallery, account session, persistent project resume, generation status, downloads and native share sheet; add push notifications only after permission and backend delivery are validated. Do not claim posting to Instagram automatically without a supported account integration.

Market-specific digital goods billing must comply with App Store and Play policies. Mercado Pago remains the web provider; native payment method activation requires review of applicable program/entitlement, receipt verification and refunds. No native payment path will be activated or simulated here. One server-side ledger must reconcile all approved payment providers.

Create Apple and Google developer accounts under Clauthor ownership, obtain production signing/build credentials through approved secure mechanisms, provide privacy labels/data safety, account deletion and demo review access. Test using TestFlight and Play internal testing prior to store review.

References:
- https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- https://developer.apple.com/app-store/review/guidelines/
- https://developer.apple.com/br/support/payment-options-on-the-app-store-in-brazil/
- https://support.google.com/googleplay/android-developer/answer/9858738

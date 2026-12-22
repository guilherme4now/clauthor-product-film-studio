# Studio credit and asset protection
This proposed branch must be tested in the isolated Lovable environment before deployment.
- Install pinned pngjs 7.0.0 and jpeg-js 0.4.4 and regenerate bun.lock with the actual Lovable toolchain. Check Cloudflare bundle compatibility; never deploy if the codecs cannot load. Pure JS, no native dependency.
- Test real PNG/JPEG provider output, portrait/landscape, preview after failed processing, original paid delivery, preview unlock, saved legacy album, duplicate and variation. Unpaid URL/WebP provider responses intentionally fail closed and release the reservation; add a verified compatible decoder or trusted provider ingestion before enabling a provider returning those formats.
- Verify the squad-attachments bucket is private, including generation proof objects; verify anonymous/authenticated direct reads of proof and other tenants' assets are denied. Check server permissions for existing signed URL routes. No bucket policy is modified in this branch.
- Existing paid assets are retained, but legacy records require audit before treating historical payment flags as verified. This branch does not rewrite customer balances or historical metadata.
- Validate trial and admin entitlements and paid purchases, confirm billing_ai_reservations exists and released entries match real balances. The fallback history is not a new credit grant.
- Review Brand logo/post and Influencer preview paths independently; the deterministic raster watermark here covers scene_swap (the album studio) only, not every product.
- A website cannot guarantee prevention of OS screenshots. Only the lower-resolution, watermarked preview is sent to unpaid users; no original unpaid image is persisted for later unlock (existing paid generation flow regenerates the result). Verify quality and conversion in preview.

Legacy subscriptions and administrative balances lacking a verified positive grant may be treated as preview-only; reconcile before enabling this branch for existing users. Do not retroactively debit anyone.

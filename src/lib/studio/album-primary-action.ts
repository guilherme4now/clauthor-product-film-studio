export function albumPrimaryAction(input: {
  hasPhoto: boolean;
  hasPreview: boolean;
  photosRemaining: number | null;
  busy: boolean;
  freePreviewAvailable?: boolean;
}): 'busy' | 'upload' | 'checkout' | 'generate' {
  if (input.busy) return 'busy';
  if (!input.hasPhoto) return 'upload';
  if (input.freePreviewAvailable && !input.hasPreview) return 'generate';
  if (input.photosRemaining === 0) return 'checkout';
  // Unknown balance (or unlimited admin) is not evidence that a payment is needed.
  return 'generate';
}

/**
 * Decides what SeasonalStudioPanel should do right after a Pix/Card album payment is confirmed:
 * - 'generate_current': user is unlocking a watermarked preview or just uploaded a fresh photo for a new album.
 * - 'reset_for_new_album': user already finished a previous paid album (or is viewing saved history / has no fresh photo),
 *   so we MUST preserve past albums and reset cleanly to the segment picker instead of burning new credits on the old photo.
 */
export function decidePostPaymentStudioAction(input: {
  hasFreshUploadedPhoto: boolean;
  hasWatermarkedPreview: boolean;
  hasCompletedPaidResults: boolean;
  isViewingSavedAlbum: boolean;
}): 'generate_current' | 'reset_for_new_album' {
  if (input.hasCompletedPaidResults || input.isViewingSavedAlbum) {
    return 'reset_for_new_album';
  }
  if (input.hasWatermarkedPreview || input.hasFreshUploadedPhoto) {
    return 'generate_current';
  }
  return 'reset_for_new_album';
}

export function decideAlbumCreditPreflight(input: { photosRemaining: number; isAdmin: boolean; freePreviewAvailable?: boolean }, selected: number, hasPreview: boolean): 'generate' | 'checkout' | 'reduce_selection' {
  if (input.isAdmin || (input.freePreviewAvailable && !hasPreview)) return 'generate';
  if (input.photosRemaining <= 0) return 'checkout';
  if (input.photosRemaining < selected) return 'reduce_selection';
  return 'generate';
}

/** An unpaid preview must never fan out to the selected 15 paid scenes. */
export function isFreeAlbumPreviewBatch(input: { photosRemaining: number; isAdmin: boolean; freePreviewAvailable?: boolean }, hasPreview: boolean): boolean {
  return !input.isAdmin && !hasPreview && Boolean(input.freePreviewAvailable) && input.photosRemaining <= 1;
}

/** A plan label alone is not proof of payment (new profiles can default to essential). */
export function canExportCleanAlbumImage(input: { privileged: boolean; temporaryPreviewAllowance: number; subscriptionStatus?: string | null; activeSubscription: boolean; tokensLimit: number }): boolean {
  if (input.privileged) return true;
  if (input.temporaryPreviewAllowance > 0) return false;
  const status = String(input.subscriptionStatus ?? '').toLowerCase();
  return status === 'active' || status === 'paid' || input.activeSubscription || input.tokensLimit >= 100_000;
}

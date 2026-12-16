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
  if (input.hasPreview && (input.photosRemaining === null || input.photosRemaining <= 0)) return 'checkout';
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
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
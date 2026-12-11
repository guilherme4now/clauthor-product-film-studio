export function albumPrimaryAction(input: {
  hasPhoto: boolean;
  hasPreview: boolean;
  photosRemaining: number | null;
  busy: boolean;
}): 'busy' | 'upload' | 'checkout' | 'generate' {
  if (input.busy) return 'busy';
  if (!input.hasPhoto) return 'upload';
  if (input.hasPreview || input.photosRemaining === 0) return 'checkout';
  return 'generate';
}
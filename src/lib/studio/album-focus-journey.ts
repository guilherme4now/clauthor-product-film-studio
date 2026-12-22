export type AlbumFocusStep = 0 | 1 | 2 | 3;
export type AlbumFocusTarget = 'gallery' | 'format' | 'upload' | 'launch' | 'darkroom' | 'results' | null;

/** Progress follows persisted album/photo and actual generation state, not navigation alone. */
export function resolveAlbumFocusStep(input: {
  hasPhoto: boolean;
  photoNeedsReview: boolean;
  generating: boolean;
  resultCount: number;
  target: AlbumFocusTarget;
}): AlbumFocusStep {
  if (input.generating) return 2;
  if (input.resultCount > 0) return 3;
  if (input.photoNeedsReview) return 1;
  if (input.hasPhoto) return 2;
  return input.target === 'upload' || input.target === 'format' ? 1 : 0;
}

/** Export is only safe after the current generation and history writes settle. */
export function albumExportBlock(input: {
  generating: boolean;
  saving: boolean;
  saveFailed: boolean;
  persistedStatus?: string;
}): 'processing' | 'save_failed' | 'saved_processing' | null {
  if (input.generating || input.saving) return 'processing';
  if (input.saveFailed) return 'save_failed';
  if (['creating', 'queued', 'processing'].includes(input.persistedStatus ?? '')) return 'saved_processing';
  return null;
}

/** Only visible, unique scenes may be submitted for generation. */
export function visibleAlbumSelection(ids: readonly string[], visibleIds: readonly string[]): string[] {
  const visible = new Set(visibleIds);
  return [...new Set(ids)].filter((id) => visible.has(id)).slice(0, 15);
}
export function initialAlbumSelection(input: { savedIds: readonly string[]; visibleIds: readonly string[]; defaultIds: readonly string[]; explicitlyCleared: boolean }): string[] {
  if (input.explicitlyCleared) return [];
  const saved = visibleAlbumSelection(input.savedIds, input.visibleIds);
  return saved.length ? saved : visibleAlbumSelection(input.defaultIds, input.visibleIds);
}

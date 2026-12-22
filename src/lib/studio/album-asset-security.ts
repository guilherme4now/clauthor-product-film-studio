/** Only generated image objects, never JSON indexes or other users' objects. */
export function safeAlbumImagePath(userId: string, path: string | undefined): path is string {
  if (!path || !/^[a-zA-Z0-9_-]+$/.test(userId)) return false;
  const prefix = `users/${userId}/studio-albums/`;
  return path.startsWith(prefix) && /^[a-zA-Z0-9_-]{1,80}\/[a-zA-Z0-9_-]{1,80}\.(?:png|jpg|webp)$/.test(path.slice(prefix.length));
}
export function safeAdminScenePath(path: string | undefined): path is string {
  if (!path || !path.startsWith('system/studio-albums/images/')) return false;
  return /^[a-zA-Z0-9_/-]+\.(?:png|jpe?g|webp)$/i.test(path.slice('system/studio-albums/images/'.length)) && !path.includes('//');
}
export function protectedAssetState(input: { existingWatermark?: boolean; newBytes: boolean; generationProof?: { clean: boolean } | null }): boolean {
  if (input.newBytes) return input.generationProof?.clean !== true;
  return input.existingWatermark !== false;
}

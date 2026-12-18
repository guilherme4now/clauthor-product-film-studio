import type { StudioAlbum, StudioAlbumScene } from './albums-catalog';

/** A public Studio link must open the actual published album in the authenticated Studio,
 * even if it isn't offered as a general chat suggestion. Never expose other public albums
 * or hidden/draft content through this exception.
 */
export function mergeStudioHandoffCatalog(chatAlbums: readonly StudioAlbum[], publicAlbums: readonly StudioAlbum[], requestedId?: string | null): StudioAlbum[] {
  if (!requestedId) return [...chatAlbums];
  const target = publicAlbums.find(album => album.isPublished && album.showInEstudio &&
    (album.id === requestedId || album.slug === requestedId));
  if (!target) return [...chatAlbums];
  return [target, ...chatAlbums.filter(album => album.id !== target.id)];
}

export function getHandoffScenes(album: StudioAlbum, requestedId: string | null | undefined, sharedAlbumId: string | null | undefined): StudioAlbumScene[] | null {
  if (!album.isPublished) return null;
  if ((requestedId === album.id || requestedId === album.slug) || sharedAlbumId === album.id) return album.scenes;
  return null;
}

export function matchHandoffSelection(ids: readonly string[], scenes: readonly Pick<StudioAlbumScene,'id'>[]): string[] {
  const valid = new Set(scenes.map(scene => scene.id));
  return [...new Set(ids)].filter(id => valid.has(id)).slice(0, 15);
}

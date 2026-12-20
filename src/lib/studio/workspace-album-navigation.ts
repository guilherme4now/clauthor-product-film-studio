import type { AlbumSubjectType, StudioAlbum } from './albums-catalog';
import { pickScopedStudioAlbum } from './studio-surface';

/** A public album is already visible to visitors. Offer it inside the same workspace too,
 * without exposing unpublished or empty albums. Prefer the chat version of duplicate IDs. */
export function mergeWorkspaceAlbums(chat: readonly StudioAlbum[], publicAlbums: readonly StudioAlbum[]): StudioAlbum[] {
  const result = new Map<string, StudioAlbum>();
  for (const album of [...chat, ...publicAlbums]) {
    if (album.isPublished && album.scenes.length && (album.showInChat || album.showInEstudio) && !result.has(album.id)) result.set(album.id, album);
  }
  return [...result.values()];
}

/** A category request should never silently fall into a different subject. Generic
 * requests may use the available Christmas collection if no general one exists. */
export function pickWorkspaceAlbum(albums: readonly StudioAlbum[], subject: AlbumSubjectType, christmas: boolean): StudioAlbum | undefined {
  return pickScopedStudioAlbum(albums, subject, christmas ? 'christmas' : 'general') ??
    (!christmas ? pickScopedStudioAlbum(albums, subject, 'christmas') : undefined);
}

export function workspaceViewHref(pathname: string, view: string, albumId?: string | null): string {
  const path = pathname === '/' || pathname === '/app' ? pathname : '/space';
  const params = new URLSearchParams({view});
  if (view === 'studio' && albumId) params.set('album', albumId);
  return `${path}?${params.toString()}`;
}

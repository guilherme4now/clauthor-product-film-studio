import { describe, it, expect } from 'vitest';
import { BUILTIN_STUDIO_ALBUMS, filterPublishedAlbums } from '@/lib/studio/albums-catalog';
import { mergeWorkspaceAlbums, pickWorkspaceAlbum, workspaceViewHref } from '@/lib/studio/workspace-album-navigation';

describe('single workspace album navigation', () => {
  it('keeps root and app entry paths, with the selected album in the URL', () => {
    expect(workspaceViewHref('/', 'studio', 'album-pets')).toBe('/?view=studio&album=album-pets');
    expect(workspaceViewHref('/app', 'studio', 'album-natal-bebe')).toBe('/app?view=studio&album=album-natal-bebe');
    expect(workspaceViewHref('/space', 'home', 'album-pets')).toBe('/space?view=home');
  });
  it('merges published public albums with chat without duplicates or drafts', () => {
    const original = filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'chat');
    const publicOnly = {...original[0], id:'public-only', showInChat:false};
    const merged = mergeWorkspaceAlbums(original, [...original, publicOnly, {...publicOnly,id:'draft',isPublished:false}]);
    expect(merged).toHaveLength(original.length+1);
    expect(merged.some(a=>a.id==='public-only')).toBe(true);
    expect(merged.some(a=>a.id==='draft')).toBe(false);
  });
  it('selects the matching pet or baby Christmas album even when a visitor omits Natal', () => {
    expect(pickWorkspaceAlbum(BUILTIN_STUDIO_ALBUMS,'pet',false)?.subjectType).toBe('pet');
    expect(pickWorkspaceAlbum(BUILTIN_STUDIO_ALBUMS,'bebe',false)?.subjectType).toBe('bebe');
    expect(pickWorkspaceAlbum(BUILTIN_STUDIO_ALBUMS,'pet',true)?.subjectType).toBe('pet');
  });
});

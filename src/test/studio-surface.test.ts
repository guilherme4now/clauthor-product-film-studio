import { describe, expect, it } from 'vitest';
import type { StudioAlbum, StudioAlbumScene } from '@/lib/studio/albums-catalog';
import { isChristmasText, pickScopedStudioAlbum, readStudioSurfaceScope, readPublicStudioSurfaceScope, scopeStudioAlbums } from '@/lib/studio/studio-surface';

function scene(id: string, subjectType: StudioAlbumScene['subjectType'], categories: string[] = []): StudioAlbumScene {
  return { id, title: id, alt: id, src: '/' + id + '.jpg', subjectType, categories, swapPrompt: '' };
}
function album(id: string, scenes: StudioAlbumScene[], isPublished = true): StudioAlbum {
  return { id, slug: id, title: id, subtitle: '', theme: 'Estúdio', subjectType: scenes[0].subjectType, coverSrc: scenes[0].src, showInChat: true, showInEstudio: true, isPublished, scenes, updatedAt: '' };
}
const seasonal = scene('pet-dog', 'pet', ['Natal']);
const neutral = scene('pet-lifestyle', 'pet');
const fixture = [album('album-natal', [scene('produto', 'produto')]), album('pet', [seasonal, neutral]), album('draft', [scene('draft-bebe', 'bebe')], false)];

describe('studio collection isolation', () => {
  it('excludes seasonal scenes, corrects cover, and leaves originals intact', () => {
    const general = scopeStudioAlbums(fixture, 'general');
    expect(general.map(a => a.id)).toEqual(['pet']);
    expect(general[0].scenes).toEqual([neutral]);
    expect(general[0].coverSrc).toBe(neutral.src);
    expect(fixture[1].scenes).toEqual([seasonal, neutral]);
  });
  it('retains Christmas collections on their dedicated surface', () => {
    expect(scopeStudioAlbums(fixture, 'christmas').map(a => a.scenes.map(s => s.id))).toEqual([['produto'], ['pet-dog']]);
  });
  it('shows every published collection by default at the public launch entry', () => {
    expect(readPublicStudioSurfaceScope(new URLSearchParams())).toBe('all');
    expect(readPublicStudioSurfaceScope(new URLSearchParams('colecao=geral'))).toBe('general');
    expect(readPublicStudioSurfaceScope(new URLSearchParams('colecao=natal'))).toBe('christmas');
    expect(scopeStudioAlbums(fixture, 'all').map(a => a.scenes.map(s => s.id))).toEqual([['produto'], ['pet-dog', 'pet-lifestyle']]);
  });
  it('never routes a generic product search to Christmas', () => {
    expect(pickScopedStudioAlbum(fixture, 'produto', 'general')).toBeUndefined();
    expect(pickScopedStudioAlbum(fixture, 'produto', 'christmas')?.id).toBe('album-natal');
    expect(pickScopedStudioAlbum(fixture, 'pet', 'general')?.scenes).toEqual([neutral]);
  });
  it('requires an explicit seasonal URL and recognizes localized tags', () => {
    expect(readStudioSurfaceScope(new URLSearchParams())).toBe('general');
    expect(readStudioSurfaceScope(new URLSearchParams('colecao=natal'))).toBe('christmas');
    expect(readStudioSurfaceScope(new URLSearchParams('album=natal'))).toBe('christmas');
    expect(isChristmasText('Ensaio natalino')).toBe(true);
    expect(isChristmasText('Newborn natalidade')).toBe(false);
    expect(isChristmasText('Decoración navideña')).toBe(true);
  });
});

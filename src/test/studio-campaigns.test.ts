import { describe, it, expect } from 'vitest';
import { getStudioCampaign, resolveCampaignAlbum, campaignSceneMatches, selectionMatchesAlbum, STUDIO_CAMPAIGNS } from '@/lib/studio/studio-campaigns';
import type { StudioAlbum, StudioAlbumScene, AlbumSubjectType } from '@/lib/studio/albums-catalog';

const scene = (id: string, subjectType: AlbumSubjectType, petSpecies?: StudioAlbumScene['petSpecies']): StudioAlbumScene => ({
  id, title: id, alt: id, src: '/' + id + '.jpg', swapPrompt: 'test', subjectType, petSpecies, categories: [],
});
const album = (id: string, subjectType: AlbumSubjectType, scenes: StudioAlbumScene[], overrides: Partial<StudioAlbum> = {}): StudioAlbum => ({
  id, slug: id, title: id, subtitle: '', theme: 'Natal', subjectType, scenes, coverSrc: '', isPublished: true, showInEstudio: true, showInChat: true, updatedAt: '', ...overrides,
});
describe('studio campaign routing', () => {
  it('only allows known campaign destinations', () => {
    expect(Object.keys(STUDIO_CAMPAIGNS)).toHaveLength(9);
    expect(getStudioCampaign('other')).toBeUndefined();
    expect(getStudioCampaign('__proto__')).toBeUndefined();
  });
  it('never shows unpublished or ineligible albums', () => {
    const product = getStudioCampaign('produto')!;
    const fixture = album('product', 'produto', [scene('p', 'produto')]);
    expect(resolveCampaignAlbum([{ ...fixture, isPublished: false }], product)).toBeNull();
    expect(resolveCampaignAlbum([{ ...fixture, showInChat: false }], product)).toBeNull();
    expect(resolveCampaignAlbum([{ ...fixture, showInEstudio: false }], product)).toBeNull();
  });
  it('matches species and excludes different subjects in a mixed album', () => {
    const dog = getStudioCampaign('cachorro')!;
    const cat = getStudioCampaign('gato')!;
    const fixture = album('album-pets', 'pet', [scene('dog','pet','dog'), scene('cat','pet','cat'), scene('both','pet','both'), scene('product','produto')]);
    expect(resolveCampaignAlbum([fixture], dog)?.scenes.map(s => s.id)).toEqual(['dog','both']);
    expect(resolveCampaignAlbum([fixture], cat)?.scenes.map(s => s.id)).toEqual(['cat','both']);
    expect(campaignSceneMatches(scene('baby','bebe'),dog)).toBe(false);
  });
  it('selects an actual couple album rather than silently using family references', () => {
    const family = album('family', 'familia', [scene('family','familia')], { title: 'Família' });
    const couple = album('couple', 'familia', [scene('couple','familia')], { title: 'Casal' });
    expect(resolveCampaignAlbum([family,couple],getStudioCampaign('casal')!)?.id).toBe('couple');
    expect(resolveCampaignAlbum([family],getStudioCampaign('casal')!)).toBeNull();
    expect(resolveCampaignAlbum([couple,family],getStudioCampaign('familia')!)?.id).toBe('family');
  });
  it('does not retain references from other categories or albums', () => {
    expect(selectionMatchesAlbum({albumId:'pet',subjectType:'pet'},'family','familia')).toBe(false);
    expect(selectionMatchesAlbum({albumId:'pet',subjectType:'pet'},'other-pet','pet')).toBe(false);
    expect(selectionMatchesAlbum({albumId:'pet',subjectType:'pet'},'pet','pet')).toBe(true);
  });
});

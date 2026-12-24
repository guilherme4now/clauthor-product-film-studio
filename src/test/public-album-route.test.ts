import { describe, it, expect } from 'vitest';
import { getPublicAlbumCampaign, matchesPublicAlbumDraft, publicAlbumOrderHref, selectPublicAlbumRoute } from '../lib/studio/public-album-route';
import { BUILTIN_STUDIO_ALBUMS, type StudioAlbum } from '../lib/studio/albums-catalog';
import { existsSync } from 'node:fs';

const album = (slug: string, subjectType: StudioAlbum['subjectType'], overrides: Partial<StudioAlbum> = {}): StudioAlbum => ({
  id: 'album-' + slug, slug, title: slug, subtitle: '', theme: '', subjectType,
  coverSrc: '', showInEstudio: true, showInChat: true, isPublished: true, updatedAt: '',
  scenes: [{ id: 'scene-' + slug, title: '', alt: '', src: '', swapPrompt: '', categories: [], subjectType }],
  ...overrides,
});
const pets = album('pets', 'pet');
const products = album('natal-produtos', 'produto');
const baby = album('bebe-estudio', 'bebe');
const generalProducts = album('produto-estudio', 'produto');
const family = album('ensaio-familia', 'familia');
const all = [pets, products, generalProducts, baby, family, album('oculto', 'pet', { showInEstudio: false }), album('rascunho', 'pet', { isPublished: false }), album('vazio', 'pet', { scenes: [] })];

describe('public album links', () => {
  it('resolves pet, canonical slug and album id', () => {
    for (const slug of ['pet', 'pets', 'album-pets']) expect(selectPublicAlbumRoute(all, slug)).toEqual([pets]);
  });
  it('shows only published Christmas pet scenes on pets-natal', () => {
    const christmasScene = { ...pets.scenes[0], id: 'pet-natal', categories: ['Natal'], src: '/pet-natal.jpg' };
    const mixed = { ...pets, scenes: [...pets.scenes, christmasScene] };
    const result = selectPublicAlbumRoute([mixed, products, { ...mixed, isPublished: false }], 'pets-natal');
    expect(result).toHaveLength(1);
    expect(result[0].scenes).toEqual([christmasScene]);
    expect(result[0].coverSrc).toBe(christmasScene.src);
    expect(selectPublicAlbumRoute([mixed], 'pets')[0].scenes).toEqual(pets.scenes);
  });
  it('supports category aliases and known seasonal links', () => {
    expect(selectPublicAlbumRoute(all, 'natal')).toEqual([{ ...products, title: 'Produtos no Natal', subtitle: 'Cenários de Natal exclusivos para o seu produto', badge: 'Produtos' }]);
    expect(selectPublicAlbumRoute(all, 'bebê')).toEqual([baby]);
    expect(selectPublicAlbumRoute(all, 'casal')).toEqual([family]);
    expect(selectPublicAlbumRoute(all, 'produto')).toEqual([generalProducts]);
    expect(selectPublicAlbumRoute([products], 'produto')).toEqual([]);
  });
  it('uses the exact custom slug and never exposes drafts, hidden or empty albums', () => {
    expect(selectPublicAlbumRoute(all, 'ensaio-familia')).toEqual([family]);
    for (const slug of ['oculto', 'rascunho', 'vazio', 'inexistente', 'constructor']) expect(selectPublicAlbumRoute(all, slug)).toEqual([]);
  });
  it('falls back to a published subject when a canonical album is absent', () => {
    const custom = album('pet-custom', 'pet');
    expect(selectPublicAlbumRoute([custom], 'pet')).toEqual([custom]);
  });
});

describe('isolated campaign pages using actual built-in images', () => {
  it.each([
    ['pets-natal', 'pet'], ['cachorro-no-natal', 'pet'], ['mulher-no-natal', 'mulher'],
    ['homem-no-natal', 'homem'], ['produto-no-natal', 'produto'], ['bebe-primeiro-natal', 'bebe'],
  ] as const)('%s has 15 or more distinct references of the right subject and all files exist', (slug, subject) => {
    const albums = selectPublicAlbumRoute(BUILTIN_STUDIO_ALBUMS, slug);
    const scenes = albums.flatMap(a => a.scenes);
    expect(albums.some(a => a.scenes.length >= 15)).toBe(true);
    expect(scenes.every(s => s.subjectType === subject)).toBe(true);
    expect(new Set(scenes.map(s => s.src)).size).toBe(scenes.length);
    for (const scene of scenes) expect(existsSync('public' + scene.src), scene.src).toBe(true);
    for (const a of albums) expect(a.scenes.some(s => s.src === a.coverSrc)).toBe(true);
    expect(publicAlbumOrderHref(slug, albums[0].id)).toBe(`/album/${slug}?etapa=album&album=${albums[0].id}&colecao=natal`);
  });

  it('never puts a dog image on the cat page or a cat image on the dog page', () => {
    const dogs = selectPublicAlbumRoute(BUILTIN_STUDIO_ALBUMS, 'cachorro-no-natal').flatMap(a => a.scenes);
    const cats = selectPublicAlbumRoute(BUILTIN_STUDIO_ALBUMS, 'gato-no-natal').flatMap(a => a.scenes);
    expect(dogs.length).toBeGreaterThan(0);
    expect(cats.length).toBeGreaterThan(0);
    expect(dogs.every(s => s.referenceSpecies === 'dog')).toBe(true);
    expect(cats.every(s => s.referenceSpecies === 'cat')).toBe(true);
  });

  it('honors published admin scenes and excludes unrelated uploaded scenes and hidden collections', () => {
    const women = album('custom-mulher', 'mulher', { theme: 'Natal', scenes: [
      { ...pets.scenes[0], subjectType: 'mulher', src: '/women.jpg' },
      { ...pets.scenes[0], subjectType: 'homem', src: '/men.jpg' },
    ], coverSrc: '/men.jpg' });
    const hidden = { ...women, id: 'hidden', showInEstudio: false };
    expect(selectPublicAlbumRoute([women, hidden], 'mulher-no-natal')).toEqual([{ ...women, coverSrc: '/women.jpg', scenes: [women.scenes[0]] }]);
    expect(selectPublicAlbumRoute([women], 'mulher')).toEqual([]);
  });

  it('keeps campaign, selected album and subject through login and rejects stale photos', () => {
    const draft = { albumId: 'album-natal-mulher', typeId: 'mulher', publicAlbumSlug: 'mulher-no-natal' };
    expect(matchesPublicAlbumDraft(draft, 'mulher-no-natal', draft.albumId, 'mulher')).toBe(true);
    expect(matchesPublicAlbumDraft(draft, 'homem-no-natal')).toBe(false);
    expect(matchesPublicAlbumDraft(draft, 'mulher')).toBe(false);
    expect(matchesPublicAlbumDraft(draft, 'mulher-no-natal', 'other')).toBe(false);
    expect(matchesPublicAlbumDraft({ ...draft, typeId: 'homem' }, 'mulher-no-natal')).toBe(false);
    expect(getPublicAlbumCampaign('gato')?.seasonalSlug).toBe('gato-no-natal');
    expect(publicAlbumOrderHref('mulher', 'album-custom')).toBe('/album/mulher?etapa=album&album=album-custom');
  });
});

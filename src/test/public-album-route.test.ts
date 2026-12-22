import { describe, it, expect } from 'vitest';
import { selectPublicAlbumRoute } from '../lib/studio/public-album-route';
import type { StudioAlbum } from '../lib/studio/albums-catalog';

const album = (slug: string, subjectType: StudioAlbum['subjectType'], overrides: Partial<StudioAlbum> = {}): StudioAlbum => ({
  id: 'album-' + slug, slug, title: slug, subtitle: '', theme: '', subjectType,
  coverSrc: '', showInEstudio: true, showInChat: true, isPublished: true, updatedAt: '',
  scenes: [{ id: 'scene', title: '', alt: '', src: '', swapPrompt: '', categories: [], subjectType }],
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
    for (const slug of ['pet', 'pets', 'cachorro', 'album-pets']) expect(selectPublicAlbumRoute(all, slug)).toEqual([pets]);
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
    expect(selectPublicAlbumRoute(all, 'natal')).toEqual([products]);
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

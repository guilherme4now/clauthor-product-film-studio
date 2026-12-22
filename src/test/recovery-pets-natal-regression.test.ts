import { describe, expect, it } from 'vitest';
import { selectPublicAlbumRoute } from '../lib/studio/public-album-route';
import type { StudioAlbum } from '../lib/studio/albums-catalog';

describe('Christmas pet landing recovery regression', () => {
  it('must route /album/pets-natal to a published Christmas pet scene', () => {
    const petAlbum: StudioAlbum = {
      id: 'album-pets',
      slug: 'pets',
      title: 'Pets de Natal',
      subtitle: '',
      theme: 'Natal',
      subjectType: 'pet',
      coverSrc: '/images/pets/pet-rena-neve-gato.jpg',
      showInEstudio: true,
      showInChat: true,
      isPublished: true,
      updatedAt: '',
      scenes: [{
        id: 'pet-natal-1',
        title: 'Rena na Neve',
        alt: 'Pet natalino',
        src: '/images/pets/pet-rena-neve-gato.jpg',
        swapPrompt: 'Preserve pet identity in a Christmas scene',
        subjectType: 'pet',
        categories: ['Natal'],
        petSpecies: 'both',
        referenceSpecies: 'cat',
      }],
    };
    const result = selectPublicAlbumRoute([petAlbum], 'pets-natal');
    expect(result).toHaveLength(1);
    expect(result[0].subjectType).toBe('pet');
    expect(result[0].scenes).toHaveLength(1);
  });
});

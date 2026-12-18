import { describe, expect, it } from 'vitest';
import { balancePetReferences, getAlbumPresentationScenes, petCompatibilityLabel } from '../lib/studio/album-presentation';
import type { StudioAlbum, StudioAlbumScene } from '../lib/studio/albums-catalog';

const scene = (id: string, fields: Partial<StudioAlbumScene> = {}): StudioAlbumScene => ({
  id, title: id, alt: id, src: '/' + id + '.jpg', subjectType: 'pet',
  categories: [], swapPrompt: '', ...fields,
});
const album = (scenes: StudioAlbumScene[], fields: Partial<StudioAlbum> = {}): StudioAlbum => ({
  id: 'pet', slug: 'pet', title: 'Pet', subtitle: '', theme: '', coverSrc: '',
  subjectType: 'pet', showInEstudio: true, showInChat: true, isPublished: true,
  scenes, updatedAt: '', ...fields,
});

describe('album presentation', () => {
  it('puts a known dog and cat first while keeping other uploaded references', () => {
    const generic = scene('uploaded');
    const dog = scene('dog', { referenceSpecies: 'dog', petSpecies: 'both' });
    const cat = scene('cat', { referenceSpecies: 'cat', petSpecies: 'both' });
    expect(balancePetReferences([generic, cat, dog])).toEqual([dog, cat, generic]);
    expect(petCompatibilityLabel(dog)).toBe('Serve tanto para cachorro como para gato');
    expect(petCompatibilityLabel(cat)).toBe('Serve tanto para cachorro como para gato');
    expect(petCompatibilityLabel(scene('dog-only', { petSpecies: 'dog' }))).toBe('Serve para cachorro');
    expect(petCompatibilityLabel(scene('cat-only', { petSpecies: 'cat' }))).toBe('Serve para gato');
    expect(petCompatibilityLabel(scene('product', { subjectType: 'produto' }))).toBeNull();
  });
  it('features uploaded gallery references and alternates existing cats with other pets', () => {
    const dog = scene('076 christmas pet', { storagePath: 'dog' });
    const cat = scene('cat', { referenceSpecies: 'cat' });
    const secondDog = scene('074 christmas pet', { storagePath: 'dog2' });
    const refs = [cat, dog, secondDog];
    expect(getAlbumPresentationScenes([album(refs)])).toEqual([dog, cat, secondDog]);
    expect(refs).toEqual([cat, dog, secondDog]);
  });
  it('does not introduce generic images and keeps uploaded references first in other albums', () => {
    const builtIn = scene('woman', { subjectType: 'mulher' });
    const upload = scene('woman-upload', { subjectType: 'mulher', storagePath: 'uploaded' });
    expect(getAlbumPresentationScenes([album([builtIn, upload], { subjectType: 'mulher' })])).toEqual([upload, builtIn]);
    expect(getAlbumPresentationScenes([])).toEqual([]);
  });
  it('skips unpublished and hidden albums and duplicate references', () => {
    const dog = scene('dog');
    expect(getAlbumPresentationScenes([
      album([scene('draft')], { isPublished: false }),
      album([scene('hidden')], { showInEstudio: false }),
      album([dog, scene('duplicate', { src: dog.src })]),
    ])).toEqual([dog]);
  });
});

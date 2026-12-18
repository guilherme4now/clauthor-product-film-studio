import { describe, expect, it } from 'vitest';
import { getAlbumPresentationScenes } from '../lib/studio/album-presentation';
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

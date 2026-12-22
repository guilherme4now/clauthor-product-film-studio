import type { StudioAlbum, StudioAlbumScene } from './albums-catalog';

export function getPetReferenceSpecies(scene: StudioAlbumScene): 'cat' | 'dog' | undefined {
  if (scene.subjectType !== 'pet') return undefined;
  if (scene.referenceSpecies) return scene.referenceSpecies;
  const label = [scene.id, scene.title, scene.alt, scene.src].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/_/g, ' ');
  if (/\b(cat|cats|gato|gatos|gata|gatas|felino|felinos|kitten|kittens)\b/.test(label)) return 'cat';
  if (/\b(dog|dogs|cachorro|cachorros|cadela|cao|caes|puppy|puppies)\b/.test(label)) return 'dog';
  return undefined;
}

export function petCompatibilityLabel(scene: Pick<StudioAlbumScene, 'subjectType' | 'petSpecies'>, locale = 'pt-BR'): string | null {
  if (scene.subjectType !== 'pet') return null;
  if (locale === 'en') return scene.petSpecies === 'dog' ? 'For dogs' : scene.petSpecies === 'cat' ? 'For cats' : 'Works for dogs and cats';
  if (locale === 'es') return scene.petSpecies === 'dog' ? 'Para perros' : scene.petSpecies === 'cat' ? 'Para gatos' : 'Sirve para perros y gatos';
  return scene.petSpecies === 'dog' ? 'Serve para cachorro' : scene.petSpecies === 'cat' ? 'Serve para gato' : 'Serve tanto para cachorro como para gato';
}

/** Metadata describes the pictured animal, not the supported uploaded pet. */
export function balancePetReferences<T extends StudioAlbumScene>(gallery: readonly T[]): T[] {
  if (!gallery.length || !gallery.every(scene => scene.subjectType === 'pet')) return [...gallery];
  const dogs = gallery.filter(scene => getPetReferenceSpecies(scene) === 'dog');
  const cats = gallery.filter(scene => getPetReferenceSpecies(scene) === 'cat');
  const other = gallery.filter(scene => !getPetReferenceSpecies(scene));
  const balanced: T[] = [];
  // Ensure both known species appear immediately, retaining unlabelled uploads too.
  const groups = dogs.length && cats.length ? [dogs, cats, other] : cats.length ? [other, cats, dogs] : [other, dogs];
  for (let i = 0; i < Math.max(...groups.map(group => group.length)); i++) {
    for (const group of groups) if (group[i]) balanced.push(group[i]);
  }
  return balanced;
}

/** Use existing gallery images, with admin-uploaded scenes first, just like StudioGallery.
 * On Pet-only pages, alternate known cat images with the other existing references.
 * This affects presentation only; never changes the catalog, selection or generation.
 */
export function getAlbumPresentationScenes(albums: readonly StudioAlbum[]): StudioAlbumScene[] {
  const seen = new Set<string>();
  const custom: StudioAlbumScene[] = [];
  const builtIn: StudioAlbumScene[] = [];
  for (const album of albums) {
    if (!album.isPublished || !album.showInEstudio) continue;
    for (const scene of album.scenes) {
      const key = scene.storagePath || scene.src;
      if (!scene.src || !key || seen.has(key)) continue;
      seen.add(key);
      (scene.isBuiltIn === false || scene.storagePath ? custom : builtIn).push(scene);
    }
  }
  return balancePetReferences([...custom, ...builtIn]);
}

/** Cover examples only. A pictured species is not an album option or an uploaded photo. */
export function getPetCoverExamples(album: Pick<StudioAlbum, 'id' | 'scenes'> | undefined): { cat: string; dog: string } {
  const scenes = album?.scenes ?? [];
  return {
    // Keep the approved reindeer-cat cover fixed for the original Pets album.
    cat: !album || album.id === 'album-pets'
      ? '/images/pets/pet-rena-neve-gato.jpg'
      : scenes.find(scene => scene.src && getPetReferenceSpecies(scene) === 'cat')?.src ?? '/images/pets/pet-rena-neve-gato.jpg',
    dog: scenes.find(scene => scene.src && getPetReferenceSpecies(scene) === 'dog')?.src ?? '/images/pets/pet-bengalas-neve-cachorro.jpg',
  };
}

/** Display-only fallback for imported filenames; preserve the catalog label and ID. */
export function albumSceneDisplayTitle(title: string, index: number): string {
  const value = title.trim();
  if (!value || /(?:^|[\s_-])[a-f0-9]{24,}(?:\.[a-z]+)?$/i.test(value)) {
    return `Cenário ${value.match(/^\d+/)?.[0] ?? String(index + 1).padStart(2, '0')}`;
  }
  return value;
}

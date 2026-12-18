import type { StudioAlbum, StudioAlbumScene } from './albums-catalog';

function isCatReference(scene: StudioAlbumScene): boolean {
  if (scene.subjectType !== 'pet') return false;
  if (scene.referenceSpecies) return scene.referenceSpecies === 'cat';
  const label = [scene.id, scene.title, scene.alt, scene.src].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return /\b(cat|cats|gato|gatos|gata|gatas|felino|felinos|kitten|kittens)\b/.test(label);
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
  const gallery = [...custom, ...builtIn];
  if (!gallery.length || !gallery.every(scene => scene.subjectType === 'pet')) return gallery;
  const cats = gallery.filter(isCatReference);
  const others = gallery.filter(scene => !isCatReference(scene));
  const balanced: StudioAlbumScene[] = [];
  for (let i = 0; i < Math.max(cats.length, others.length); i++) {
    if (others[i]) balanced.push(others[i]);
    if (cats[i]) balanced.push(cats[i]);
  }
  return balanced;
}

import type { AlbumSubjectType, StudioAlbum } from './albums-catalog';
import { scopeStudioAlbums } from './studio-surface';

/** Match a public album link without relying on seasonal scope or exposing drafts. */
const aliases: Readonly<Record<string, AlbumSubjectType>> = {
  pet: 'pet', pets: 'pet', cachorro: 'pet', cachorros: 'pet', bebe: 'bebe', homem: 'homem', mulher: 'mulher',
  produto: 'produto', produtos: 'produto', casal: 'familia', familia: 'familia',
};

export function selectPublicAlbumRoute(albums: readonly StudioAlbum[], routeSlug: string): StudioAlbum[] {
  const slug = routeSlug.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const published = albums.filter(album => album.isPublished && album.showInEstudio && album.scenes.length > 0);
  const canonical = ({ pet: 'pets', natal: 'natal-produtos', 'ano-novo': 'ano-novo-reveillon', verao: 'verao-lifestyle' } as Readonly<Record<string, string>>);
  const christmasPets = slug === 'pets-natal';
  const subject = christmasPets ? 'pet' : Object.hasOwn(aliases, slug) ? aliases[slug] : undefined;
  // Generic campaigns are evergreen. An explicit seasonal slug remains available.
  if (subject) {
    const general = scopeStudioAlbums(published, christmasPets ? 'christmas' : 'general').filter(album => album.subjectType === subject);
    return general.flatMap((album) => {
      const scenes = album.scenes.filter(scene => scene.subjectType === subject);
      if (!scenes.length) return [];
      return [{ ...album, subjectType: subject, scenes,
        coverSrc: scenes.some(scene => scene.src === album.coverSrc) ? album.coverSrc : scenes[0].src }];
    });
  }
  const exact = published.filter(album => album.id.toLowerCase() === slug || album.slug.toLowerCase() === slug);
  if (exact.length) return exact;
  return Object.hasOwn(canonical, slug) ? published.filter(album => album.slug === canonical[slug]) : [];
}

import type { AlbumSubjectType, StudioAlbum } from './albums-catalog';

/** Match a public album link without relying on seasonal scope or exposing drafts. */
const aliases: Readonly<Record<string, AlbumSubjectType>> = {
  pet: 'pet', pets: 'pet', bebe: 'bebe', homem: 'homem', mulher: 'mulher',
  produto: 'produto', produtos: 'produto', casal: 'familia', familia: 'familia',
};

export function selectPublicAlbumRoute(albums: readonly StudioAlbum[], routeSlug: string): StudioAlbum[] {
  const slug = routeSlug.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const published = albums.filter(album => album.isPublished && album.showInEstudio && album.scenes.length > 0);
  const canonical = ({ pet: 'pets', natal: 'natal-produtos', 'ano-novo': 'ano-novo-reveillon', verao: 'verao-lifestyle' } as Readonly<Record<string, string>>);
  const exact = published.filter(album => album.id.toLowerCase() === slug || album.slug.toLowerCase() === slug);
  if (exact.length) return exact;
  const mapped = Object.hasOwn(canonical, slug) ? published.filter(album => album.slug === canonical[slug]) : [];
  if (mapped.length) return mapped;
  const subject = Object.hasOwn(aliases, slug) ? aliases[slug] : undefined;
  return subject ? published.filter(album => album.subjectType === subject) : [];
}

/** Enter the chosen album without spending credits or generating from an old draft. */
export function buildPublicAlbumStudioHref(albumId: string, subject: AlbumSubjectType, christmas = false): string {
  const params = new URLSearchParams({ view: 'studio', from: 'album', album: albumId, subject, autogen: '0', entry: 'public' });
  if (christmas) params.set('colecao', 'natal');
  return '/space?' + params.toString();
}

export function canRestorePublicAlbumDraft(requested: string | null | undefined, stored: string | undefined): boolean {
  return Boolean(requested && stored === requested);
}

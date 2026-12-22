import type { StudioAlbum, StudioAlbumScene, AlbumSubjectType } from './albums-catalog';

export type StudioSurfaceScope = 'general' | 'christmas' | 'all';
export const CHRISTMAS_STUDIO_HREF = '/estudio?colecao=natal';
export const STUDIO_MARKETING_IMAGES = [
  { id: 'produto', src: '/brand-references/bottle-thermal-3d.jpg', label: 'Produto · Estúdio', alt: 'Garrafa térmica em composição de estúdio' },
  { id: 'embalagem', src: '/brand-references/packaging-box-3d.jpg', label: 'Embalagem · Marca', alt: 'Caixa premium em composição de estúdio' },
  { id: 'papelaria', src: '/brand-references/business-card-3d.jpg', label: 'Design · Identidade', alt: 'Cartão de visita com acabamento de estúdio' },
  { id: 'lifestyle', src: '/brand-references/mug-3d.jpg', label: 'Lifestyle · Produto', alt: 'Caneca em composição editorial' },
  { id: 'moda', src: '/brand-references/backpack-3d.jpg', label: 'Moda · Comercial', alt: 'Mochila em composição de catálogo' },
  { id: 'varejo', src: '/brand-references/shopping-bag-3d.jpg', label: 'Varejo · Branding', alt: 'Sacola de marca em composição de estúdio' },
] as const;

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
const CHRISTMAS_WORDS = /\b(natal|natalin\w*|christmas|xmas|navidad|naviden\w*|noel|grinch|rena|renas)\b/;
export function isChristmasText(value: string): boolean {
  return CHRISTMAS_WORDS.test(normalize(value));
}
export function isChristmasScene(scene: Pick<StudioAlbumScene, 'id' | 'title' | 'alt' | 'src' | 'categories'>): boolean {
  return isChristmasText([scene.id, scene.title, scene.alt, scene.src, ...scene.categories].join(' '));
}
export function isChristmasAlbum(album: Pick<StudioAlbum, 'id' | 'title' | 'theme' | 'slug'>): boolean {
  return isChristmasText([album.id, album.title, album.theme, album.slug].join(' '));
}

/** Presentation scope only: never alters admin publication or removes stored references. */
export function scopeStudioAlbums(albums: readonly StudioAlbum[], scope: StudioSurfaceScope): StudioAlbum[] {
  const result: StudioAlbum[] = [];
  for (const album of albums) {
    const seasonal = isChristmasAlbum(album);
    const scenes = album.scenes.filter(scene => scope === 'all' || (seasonal || isChristmasScene(scene)) === (scope === 'christmas'));
    if (!album.isPublished || !scenes.length) continue;
    const cover = scenes.some(scene => scene.src === album.coverSrc) ? album.coverSrc : scenes[0].src;
    result.push({ ...album, scenes, coverSrc: cover });
  }
  return result;
}

export function readStudioSurfaceScope(search: URLSearchParams): StudioSurfaceScope {
  return search.get('colecao') === 'natal' || search.get('album') === 'natal' ? 'christmas' : 'general';
}

// Public launch entry shows every published collection. Explicit thematic filters
// and generic chat matching retain their previous isolated behavior.
export function readPublicStudioSurfaceScope(search: URLSearchParams): StudioSurfaceScope {
  if (search.get('colecao') === 'natal' || search.get('album') === 'natal') return 'christmas';
  if (search.get('colecao') === 'geral') return 'general';
  return 'all';
}

/** A generic subject request must not cross into an unrelated seasonal collection. */
export function pickScopedStudioAlbum(albums: readonly StudioAlbum[], subject: AlbumSubjectType, scope: StudioSurfaceScope): StudioAlbum | undefined {
  const candidates = scopeStudioAlbums(albums, scope);
  return candidates.find(album => album.subjectType === subject && album.scenes.some(scene => scene.subjectType === subject))
    ?? candidates.find(album => album.scenes.some(scene => scene.subjectType === subject));
}


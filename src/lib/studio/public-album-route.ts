import { slugifyAlbumTitle, type AlbumSubjectType, type StudioAlbum } from './albums-catalog';
import { isChristmasText, scopeStudioAlbums, type StudioSurfaceScope } from './studio-surface';

const aliases: Readonly<Record<string, AlbumSubjectType>> = {
  pet: 'pet', pets: 'pet', cachorro: 'pet', cachorros: 'pet', gato: 'pet', gatos: 'pet',
  bebe: 'bebe', homem: 'homem', mulher: 'mulher', produto: 'produto', produtos: 'produto',
  casal: 'familia', familia: 'familia',
};
const seasonal: Readonly<Record<string, AlbumSubjectType>> = {
  'pets-natal': 'pet', 'pet-natal': 'pet', 'cachorro-no-natal': 'pet', 'gato-no-natal': 'pet',
  'homem-no-natal': 'homem', 'mulher-no-natal': 'mulher', 'produto-no-natal': 'produto',
  'natal-produtos': 'produto', 'natal': 'produto', 'bebe-primeiro-natal': 'bebe',
  'familia-no-natal': 'familia', 'casal-no-natal': 'familia',
};
const canonical: Readonly<Record<string, string>> = { 'ano-novo': 'ano-novo-reveillon', verao: 'verao-lifestyle' };
const normalize = (slug: string) => slug.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const names: Record<AlbumSubjectType, string> = {
  pet: 'Pets', mulher: 'Mulher', homem: 'Homem', produto: 'Produtos', bebe: 'Bebês', familia: 'Casal & família',
};
const seasonalLinks: Record<AlbumSubjectType, string> = {
  pet: 'pets-natal', mulher: 'mulher-no-natal', homem: 'homem-no-natal', produto: 'produto-no-natal',
  bebe: 'bebe-primeiro-natal', familia: 'familia-no-natal',
};

export function getPublicAlbumCampaign(routeSlug: string) {
  const slug = normalize(routeSlug);
  const subject = Object.hasOwn(seasonal, slug) ? seasonal[slug] : Object.hasOwn(aliases, slug) ? aliases[slug] : undefined;
  if (!subject) return undefined;
  const scope: StudioSurfaceScope = Object.hasOwn(seasonal, slug) ? 'christmas' : 'general';
  const species: 'dog' | 'cat' | undefined = /^(cachorros?|cachorro-no-natal)$/.test(slug) ? 'dog' : /^(gatos?|gato-no-natal)$/.test(slug) ? 'cat' : undefined;
  const label = species === 'dog' ? 'Cachorros' : species === 'cat' ? 'Gatos' : names[subject];
  const title = scope === 'christmas'
    ? subject === 'pet' ? species === 'dog' ? 'O Natal do seu cachorro' : species === 'cat' ? 'O Natal do seu gato' : 'O Natal do seu pet'
      : subject === 'bebe' ? 'Meu primeiro Natal' : subject === 'produto' ? 'Seu produto no Natal' : subject === 'familia' ? 'Natal em família' : `Ensaio de Natal · ${label}`
    : `Ensaio de estúdio · ${label}`;
  return { slug, subject, scope, species, label, title, seasonalSlug: species === 'dog' ? 'cachorro-no-natal' : species === 'cat' ? 'gato-no-natal' : seasonalLinks[subject] };
}

/** Reserved category/campaign paths must never be claimed by a new individual page. */
function isReservedPublicSlug(slug: string): boolean {
  return Boolean(getPublicAlbumCampaign(slug)) || Object.hasOwn(canonical, slug);
}

/** A new page has a unique, stable URL even when its title repeats an existing campaign. */
export function allocatePublicAlbumSlug(title: string, albums: readonly Pick<StudioAlbum, 'id' | 'slug'>[]): string {
  const base = slugifyAlbumTitle(title);
  const occupied = new Set(albums.flatMap(album => [normalize(album.id), normalize(album.slug)]));
  let candidate = base;
  for (let suffix = 2; isReservedPublicSlug(candidate) || occupied.has(candidate); suffix++) {
    const tail = `-${suffix}`;
    candidate = base.slice(0, 60 - tail.length) + tail;
  }
  return candidate;
}

/** Legacy campaign aliases stay reserved; ambiguous individual slugs use the album ID in Admin. */
export function describePublicAlbumPage(album: StudioAlbum, albums: readonly StudioAlbum[]) {
  const slug = normalize(album.slug);
  const individualSlug = slug && !isReservedPublicSlug(slug)
    && !albums.some(other => other.id !== album.id && [normalize(other.id), normalize(other.slug)].includes(slug))
    ? album.slug : album.id;
  const seenIds = new Set<string>();
  const seenMedia = new Set<string>();
  const references = album.scenes.filter(scene => {
    const media = scene.storagePath || scene.src;
    if (scene.subjectType !== album.subjectType || !scene.id.trim() || !media || seenIds.has(scene.id) || seenMedia.has(media)) return false;
    seenIds.add(scene.id);
    seenMedia.add(media);
    return true;
  });
  return {
    path: `/album/${encodeURIComponent(individualSlug)}`,
    references,
    visible: album.isPublished && album.showInEstudio,
  };
}

/** Keep the catalog's original IDs (including for checkout), and scope the actual scenes, not just album labels. */
export function selectPublicAlbumRoute(albums: readonly StudioAlbum[], routeSlug: string): StudioAlbum[] {
  const slug = normalize(routeSlug);
  const published = albums.filter(album => album.isPublished && album.showInEstudio && album.scenes.length > 0);
  const campaign = getPublicAlbumCampaign(slug);
  if (!campaign) {
    // ID links always refer to one specific album (including pre-existing duplicate slugs).
    const byId = published.find(album => normalize(album.id) === slug);
    if (byId) return scopeSceneAlbum(byId, byId.subjectType);
    const exact = published.filter(album => normalize(album.slug) === slug || (Object.hasOwn(canonical, slug) && album.slug === canonical[slug]));
    // Never combine two individual albums behind a single ambiguous URL.
    return exact.length === 1 ? scopeSceneAlbum(exact[0], exact[0].subjectType) : [];
  }
  const scoped = scopeStudioAlbums(published, campaign.scope);
  const matching = scoped.filter(album => album.subjectType === campaign.subject).map(album => album.id === 'album-natal-produtos' && campaign.subject === 'produto' ? { ...album, title: 'Produtos no Natal', subtitle: 'Cenários de Natal exclusivos para o seu produto', badge: 'Produtos' } : album);
  // The legacy Christmas master also receives admin uploads for other segments.
  // Include only its additional, explicitly classified scenes, without duplicating the dedicated albums.
  const extra = campaign.scope === 'christmas' && campaign.subject !== 'produto'
    ? scoped.filter(album => album.subjectType !== campaign.subject && album.id === 'album-natal-produtos' && album.isBuiltIn)
      .map(album => ({ ...album, title: campaign.title, subtitle: 'Cenários adicionais', subjectType: campaign.subject,
        scenes: album.scenes.filter(scene => scene.subjectType === campaign.subject && (scene.isBuiltIn === false || Boolean(scene.storagePath) || campaign.subject === 'familia')) }))
    : [];
  const seen = new Set<string>();
  return [...matching, ...extra].flatMap(album => {
    const result = scopeSceneAlbum(album, campaign.subject, campaign.species).flatMap(item => {
      const scenes = item.scenes.filter(scene => {
        const key = scene.storagePath || scene.src || scene.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return scenes.length ? [{ ...item, scenes, coverSrc: scenes.some(scene => scene.src === item.coverSrc) ? item.coverSrc : scenes[0].src }] : [];
    });
    return result;
  });
}

function scopeSceneAlbum(album: StudioAlbum, subject: AlbumSubjectType, species?: 'dog' | 'cat'): StudioAlbum[] {
  const scenes = album.scenes.filter(scene => scene.subjectType === subject && (!species || scene.referenceSpecies === species));
  if (!scenes.length) return [];
  return [{ ...album, subjectType: subject, scenes, coverSrc: scenes.some(scene => scene.src === album.coverSrc) ? album.coverSrc : scenes[0].src }];
}

export function publicAlbumOrderHref(slug: string, albumId?: string | null): string {
  const query = new URLSearchParams({ etapa: 'album' });
  if (albumId) query.set('album', albumId);
  if (getPublicAlbumCampaign(slug)?.scope === 'christmas' || isChristmasText(slug)) query.set('colecao', 'natal');
  return `/album/${encodeURIComponent(slug)}?${query}`;
}

/** A draft must match both the requested public campaign and the selected album/subject. */
export function matchesPublicAlbumDraft(draft: { albumId?: string | null; typeId?: string | null; publicAlbumSlug?: string } | null | undefined, slug: string, albumId?: string | null, subject?: AlbumSubjectType): boolean {
  if (!draft?.albumId || !draft.typeId) return false;
  const campaign = getPublicAlbumCampaign(slug);
  return (draft.publicAlbumSlug === slug || (!draft.publicAlbumSlug && slug === 'pets-natal' && draft.typeId === 'pet'))
    && (!albumId || draft.albumId === albumId)
    && (!subject || draft.typeId === subject)
    && (!campaign || draft.typeId === campaign.subject);
}

import type { AlbumSubjectType, StudioAlbum, StudioAlbumScene } from './albums-catalog';
import { scopeStudioAlbums, type StudioSurfaceScope } from './studio-surface';
export type CampaignConfig = { label: string; title: string; description: string; uploadHint: string; subject: AlbumSubjectType; preferredAlbumId?: string; species?: 'dog' | 'cat' };

export const STUDIO_CAMPAIGNS = {
  pet: { label: 'Pet', title: 'Seu pet merece um ensaio especial.', description: 'Transforme uma foto do seu gato ou cachorro em um ensaio de estúdio personalizado.', uploadHint: 'Envie uma foto nítida do seu pet, de frente e bem iluminada.', subject: 'pet', preferredAlbumId: 'album-pets' },
  cachorro: { label: 'Cachorro', title: 'Seu cachorro, protagonista de cada foto.', description: 'Crie fotos do seu melhor amigo em cenários preparados para cães.', uploadHint: 'Envie uma foto nítida do seu cachorro, de frente e bem iluminada.', subject: 'pet', preferredAlbumId: 'album-pets', species: 'dog' },
  gato: { label: 'Gato', title: 'Seu gato, a estrela do ensaio.', description: 'Transforme uma foto do seu gato em um ensaio cheio de personalidade.', uploadHint: 'Envie uma foto nítida do seu gato, com os olhos e o rosto visíveis.', subject: 'pet', preferredAlbumId: 'album-pets', species: 'cat' },
  casal: { label: 'Casal', title: 'A história de vocês merece um álbum especial.', description: 'Transforme uma foto do casal em lembranças com cenários de estúdio.', uploadHint: 'Envie uma foto do casal com os dois rostos nítidos e bem iluminados.', subject: 'familia' },
  familia: { label: 'Família', title: 'Uma lembrança de família para guardar para sempre.', description: 'Crie lembranças com uma foto da sua família.', uploadHint: 'Envie uma foto com os rostos da família visíveis e bem iluminados.', subject: 'familia' },
  bebe: { label: 'Bebê', title: 'O seu bebê, em fotos especiais.', description: 'Crie um álbum delicado a partir de uma foto que você já tem no celular.', uploadHint: 'Envie uma foto clara do bebê, com o rosto visível e sem filtros fortes.', subject: 'bebe', preferredAlbumId: 'album-natal-bebe' },
  produto: { label: 'Produto', title: 'Seu produto pronto para brilhar.', description: 'Transforme uma foto do produto em imagens comerciais para divulgar sua marca.', uploadHint: 'Envie uma foto do produto com o rótulo legível e boa iluminação.', subject: 'produto', preferredAlbumId: 'album-natal-produtos' },
  homem: { label: 'Retrato masculino', title: 'Seu ensaio profissional, sem sair de casa.', description: 'Transforme um retrato em fotos de estúdio.', uploadHint: 'Envie uma foto nítida do seu rosto, de frente e com boa iluminação.', subject: 'homem', preferredAlbumId: 'album-natal-homem' },
  mulher: { label: 'Retrato feminino', title: 'Um ensaio do seu jeito.', description: 'Transforme uma foto do celular em retratos com cenário de estúdio.', uploadHint: 'Envie uma foto nítida do seu rosto, de frente e com boa iluminação.', subject: 'mulher', preferredAlbumId: 'album-natal-mulher' },
} satisfies Record<string, CampaignConfig>;
export type StudioCampaignSlug = keyof typeof STUDIO_CAMPAIGNS;
export function getStudioCampaign(slug: string): CampaignConfig | undefined {
  return Object.prototype.hasOwnProperty.call(STUDIO_CAMPAIGNS, slug) ? STUDIO_CAMPAIGNS[slug as StudioCampaignSlug] : undefined;
}
export function campaignSceneMatches(scene: StudioAlbumScene, campaign: CampaignConfig): boolean {
  return Boolean(scene.id && scene.src && scene.subjectType === campaign.subject &&
    (!campaign.species || !scene.petSpecies || scene.petSpecies === 'both' || scene.petSpecies === campaign.species));
}
export function resolveCampaignAlbum(albums: StudioAlbum[], campaign: CampaignConfig, scope: StudioSurfaceScope = 'general'): StudioAlbum | null {
  const candidates = scopeStudioAlbums(albums, scope).filter(a => a.showInEstudio && a.showInChat && (a.subjectType === campaign.subject || scope === 'christmas'))
    .map(a => ({ ...a, scenes: a.scenes.filter(s => campaignSceneMatches(s, campaign)) }))
    .filter(a => a.scenes.length > 0);
  const chosen = campaign.label === 'Casal' ? candidates.find(a => /casal/i.test(a.title))
    : campaign.label === 'Família' ? candidates.find(a => !/casal/i.test(a.title))
    : candidates.find(a => a.id === campaign.preferredAlbumId) ?? candidates[0];
  if (!chosen) return null;
  // Prefer matching example thumbnails; a universal reference remains valid for either species.
  const sorted = campaign.species ? [...chosen.scenes].sort((a,b) => Number(b.referenceSpecies === campaign.species) - Number(a.referenceSpecies === campaign.species)) : chosen.scenes;
  return { ...chosen, subjectType: campaign.subject, scenes: sorted, coverSrc: sorted[0]?.src ?? chosen.coverSrc };
}
export type StudioCampaignSelection = { config: CampaignConfig; album: StudioAlbum; offer: import('../billing/pricing-catalog').SingleAlbumOffer };
export function selectionMatchesAlbum(selection: { albumId: string; subjectType: AlbumSubjectType }, albumId: string, subject: AlbumSubjectType) {
  return selection.albumId === albumId && selection.subjectType === subject;
}

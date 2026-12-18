import type { AlbumSubjectType, StudioAlbum, StudioAlbumScene } from './albums-catalog';
export type CampaignConfig = { label: string; title: string; description: string; uploadHint: string; subject: AlbumSubjectType; preferredAlbumId?: string; species?: 'dog' | 'cat' };

export const STUDIO_CAMPAIGNS = {
  pet: { label: 'Pet', title: 'Seu pet no cenário de Natal mais encantador.', description: 'Transforme uma foto do seu gato ou cachorro em um ensaio natalino personalizado.', uploadHint: 'Envie uma foto nítida do seu pet, de frente e bem iluminada.', subject: 'pet', preferredAlbumId: 'album-pets' },
  cachorro: { label: 'Cachorro', title: 'Um Natal inesquecível para seu cachorro.', description: 'Crie fotos natalinas do seu melhor amigo, com cenários de estúdio preparados para cães.', uploadHint: 'Envie uma foto nítida do seu cachorro, de frente e bem iluminada.', subject: 'pet', preferredAlbumId: 'album-pets', species: 'dog' },
  gato: { label: 'Gato', title: 'Seu gato, a estrela do Natal.', description: 'Transforme uma foto do seu gato em um ensaio de Natal cheio de personalidade.', uploadHint: 'Envie uma foto nítida do seu gato, com os olhos e o rosto visíveis.', subject: 'pet', preferredAlbumId: 'album-pets', species: 'cat' },
  casal: { label: 'Casal', title: 'O Natal de vocês merece um álbum especial.', description: 'Transforme uma foto do casal em lembranças natalinas com cenários de estúdio.', uploadHint: 'Envie uma foto do casal com os dois rostos nítidos e bem iluminados.', subject: 'familia' },
  familia: { label: 'Família', title: 'Um Natal de família para guardar para sempre.', description: 'Crie lembranças natalinas com uma foto da sua família.', uploadHint: 'Envie uma foto com os rostos da família visíveis e bem iluminados.', subject: 'familia' },
  bebe: { label: 'Bebê', title: 'O Natal do seu bebê, em fotos especiais.', description: 'Crie um álbum natalino delicado a partir de uma foto que você já tem no celular.', uploadHint: 'Envie uma foto clara do bebê, com o rosto visível e sem filtros fortes.', subject: 'bebe', preferredAlbumId: 'album-natal-bebe' },
  produto: { label: 'Produto', title: 'Seu produto pronto para brilhar no Natal.', description: 'Transforme uma foto do produto em imagens comerciais com cenários natalinos, para divulgar sua marca.', uploadHint: 'Envie uma foto do produto com o rótulo legível e boa iluminação.', subject: 'produto', preferredAlbumId: 'album-natal-produtos' },
  homem: { label: 'Retrato masculino', title: 'Seu ensaio de Natal, sem sair de casa.', description: 'Transforme um retrato em fotos natalinas de estúdio.', uploadHint: 'Envie uma foto nítida do seu rosto, de frente e com boa iluminação.', subject: 'homem', preferredAlbumId: 'album-natal-homem' },
  mulher: { label: 'Retrato feminino', title: 'Um ensaio de Natal do seu jeito.', description: 'Transforme uma foto do celular em retratos natalinos com cenário de estúdio.', uploadHint: 'Envie uma foto nítida do seu rosto, de frente e com boa iluminação.', subject: 'mulher', preferredAlbumId: 'album-natal-mulher' },
} satisfies Record<string, CampaignConfig>;
export type StudioCampaignSlug = keyof typeof STUDIO_CAMPAIGNS;
export function getStudioCampaign(slug: string): CampaignConfig | undefined {
  return Object.prototype.hasOwnProperty.call(STUDIO_CAMPAIGNS, slug) ? STUDIO_CAMPAIGNS[slug as StudioCampaignSlug] : undefined;
}
export function campaignSceneMatches(scene: StudioAlbumScene, campaign: CampaignConfig): boolean {
  return Boolean(scene.id && scene.src && scene.subjectType === campaign.subject &&
    (!campaign.species || !scene.petSpecies || scene.petSpecies === 'both' || scene.petSpecies === campaign.species));
}
export function resolveCampaignAlbum(albums: StudioAlbum[], campaign: CampaignConfig): StudioAlbum | null {
  const candidates = albums.filter(a => a.isPublished && a.showInEstudio && a.showInChat && a.subjectType === campaign.subject)
    .map(a => ({ ...a, scenes: a.scenes.filter(s => campaignSceneMatches(s, campaign)) }))
    .filter(a => a.scenes.length > 0);
  const chosen = campaign.label === 'Casal' ? candidates.find(a => /casal/i.test(a.title))
    : campaign.label === 'Família' ? candidates.find(a => !/casal/i.test(a.title))
    : candidates.find(a => a.id === campaign.preferredAlbumId) ?? candidates[0];
  if (!chosen) return null;
  // Prefer matching example thumbnails; a universal reference remains valid for either species.
  const sorted = campaign.species ? [...chosen.scenes].sort((a,b) => Number(b.referenceSpecies === campaign.species) - Number(a.referenceSpecies === campaign.species)) : chosen.scenes;
  return { ...chosen, scenes: sorted, coverSrc: sorted[0]?.src ?? chosen.coverSrc };
}
export type StudioCampaignSelection = { config: CampaignConfig; album: StudioAlbum; offer: import('../billing/pricing-catalog').SingleAlbumOffer };
export function selectionMatchesAlbum(selection: { albumId: string; subjectType: AlbumSubjectType }, albumId: string, subject: AlbumSubjectType) {
  return selection.albumId === albumId && selection.subjectType === subject;
}

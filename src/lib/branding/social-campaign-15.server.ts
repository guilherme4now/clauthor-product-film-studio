/**
 * Social 15-Art Campaign Server Service (Seções 9, 10 e 12).
 *
 * Connects:
 *  - Editable 15-post matrix & editorial calendar
 *  - AI caption writer strictly honoring Brand DNA + tone of voice + anti-invention guard
 *  - Retrieval-First cached image generation
 *  - Deterministic Brand Consistency Checker scoring
 */
import type { ImageAspectRatioOption, ImageProvider } from '@/lib/ai/image-providers/types';
import { textAIProvider } from '@/lib/ai/providers.server';
import { resolveReferenceAssetsServer } from './reference-library.server';
import { readBrandReferenceImage } from './brand-art-references.server';
import { resolveImageAsDataUrl } from '@/lib/brand-launch/nano-banana-assets.server';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import { evaluateBrandConsistency, type BrandConsistencyReport } from './brand-consistency-checker';
import { executeRetrievalFirstImageGenerationServer } from './generation-cache.server';
import type { GenerationCacheState } from './generation-cache';
import { premiumPostDirection, isDistinctPremiumSpecialty, PREMIUM_SOCIAL_PREFIX } from './premium-social-directions';
import {
  SOCIAL_TONE_LABELS,
  buildSocialArtVisualPrompt,
  type SocialCampaignFormat,
  type SocialCampaignPostItem,
  type SocialToneOfVoice,
} from './social-campaign-15';

const FORMAT_TO_ASPECT: Record<SocialCampaignFormat, ImageAspectRatioOption> = {
  'feed-1-1': '1:1',
  'feed-4-5': '4:5',
  'story-9-16': '9:16',
  'reel-cover-9-16': '9:16',
};

const COPY_SYSTEM_PROMPT = `Você é redator sênior de branding e redes sociais da CLauthor.
Regras obrigatórias:
1. Siga rigorosamente o Brand DNA e o tom de voz escolhido.
2. NUNCA invente preços, percentuais de desconto, promoções, depoimentos fictícios, métricas ou resultados não fornecidos. Nas campanhas com direção social premium, escreva sobre o assunto do post, sem mencionar nome da empresa na legenda, CTA, texto da arte ou hashtags.
3. Responda EXCLUSIVAMENTE em JSON válido com as chaves:
{"hook":"","caption":"","cta":"","shortVariation":"","storyVariation":"","hashtags":["#tag1","#tag2"]}`;

export async function generateSocialPostCopyServer(input: {
  dna: BrandDNA;
  post: Pick<
    SocialCampaignPostItem,
    'title' | 'subtitle' | 'pillar' | 'objective' | 'artText' | 'cta' | 'hook' | 'caption' | 'shortVariation' | 'storyVariation' | 'hashtags' | 'includeHashtags'
  >;
  toneOfVoice: SocialToneOfVoice;
  knownBusinessFacts?: string[];
}): Promise<{
  hook: string;
  caption: string;
  cta: string;
  shortVariation: string;
  storyVariation: string;
  hashtags: string[];
  source: 'ai' | 'deterministic_fallback';
}> {
  const fallback = {
    hook: input.post.hook,
    caption: input.post.caption,
    cta: input.post.cta,
    shortVariation: input.post.shortVariation,
    storyVariation: input.post.storyVariation,
    hashtags: input.post.includeHashtags ? input.post.hashtags : [],
    source: 'deterministic_fallback' as const,
  };

  if (process.env.VITEST || !process.env.LOVABLE_API_KEY?.trim()) {
    return fallback;
  }

  const isPremium = !isDistinctPremiumSpecialty(input.dna.segment || input.dna.category, input.dna.specialty) && Boolean(premiumPostDirection(input.dna.segment || input.dna.category, 1));
  const userPrompt = [
    isPremium ? `Segmento: ${input.dna.segment || input.dna.category}` : `Marca: ${input.dna.brandName || input.dna.name} (${input.dna.segment || input.dna.category})`,
    input.dna.specialty ? `Especialidade confirmada: ${input.dna.specialty}. Não substitua por outro nicho.` : '',
    input.dna.differential ? `Diferencial informado pelo cliente: ${input.dna.differential}` : '',
    `Público: ${input.dna.audience}`,
    `Posicionamento: ${input.dna.positioning}`,
    `Tom de voz selecionado: ${SOCIAL_TONE_LABELS[input.toneOfVoice]}`,
    input.dna.wordsToUse.length ? `Palavras desejadas: ${input.dna.wordsToUse.join(', ')}` : '',
    input.dna.wordsToAvoid.length ? `Palavras proibidas: ${input.dna.wordsToAvoid.join(', ')}` : '',
    isPremium ? "Conteúdo editorial: não cite o nome de nenhuma empresa, nem use hashtag do nome da marca. Mantenha o assunto específico, sem propaganda genérica da empresa." : "",
    `Pilar: ${input.post.pillar} · Objetivo: ${input.post.objective}`,
    `Título: ${input.post.title} · Subtítulo: ${input.post.subtitle}`,
    `Texto da arte: ${input.post.artText}`,
    input.knownBusinessFacts?.length
      ? `Fatos reais informados pelo cliente (USE APENAS ESTES): ${input.knownBusinessFacts.join(' | ')}`
      : 'Nenhum preço, desconto ou depoimento foi informado — NÃO invente nenhum.',
    `Incluir hashtags: ${input.post.includeHashtags ? 'Sim (máx. 5)' : 'Não (retorne [])'}.`,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await textAIProvider.generateJson<{
    hook?: string;
    caption?: string;
    cta?: string;
    shortVariation?: string;
    storyVariation?: string;
    hashtags?: string[];
  }>({
    systemPrompt: COPY_SYSTEM_PROMPT,
    userPrompt,
    maxTokens: 900,
    temperature: 0.4,
  });

  if (!res.ok || !res.data) {
    return fallback;
  }

  if (isPremium) {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const name = normalize(input.dna.brandName || input.dna.name || '');
    if (name.length >= 3 && normalize(JSON.stringify(res.data)).includes(name)) return fallback;
  }
  return {
    hook: res.data.hook?.trim() || fallback.hook,
    caption: res.data.caption?.trim() || fallback.caption,
    cta: res.data.cta?.trim() || fallback.cta,
    shortVariation: res.data.shortVariation?.trim() || fallback.shortVariation,
    storyVariation: res.data.storyVariation?.trim() || fallback.storyVariation,
    hashtags: input.post.includeHashtags
      ? Array.isArray(res.data.hashtags) && res.data.hashtags.length > 0
        ? res.data.hashtags.slice(0, 6)
        : fallback.hashtags
      : [],
    source: 'ai',
  };
}

export async function generateSocialCampaignArtServer(input: {
  userId: string;
  projectId: string;
  dna: BrandDNA;
  post: SocialCampaignPostItem;
  visualDirectionDoc?: string;
  referenceIds?: string[];
  collectionId?: string;
  activeLogoUrl?: string;
  editInstruction?: string;
  sourceAssetId?: string;
  clientReferenceImageDataUrl?: string;
  knownBusinessFacts?: string[];
  referenceTextsToAvoidCopying?: string[];
  forceNewGeneration?: boolean;
  consentForPlatformLibrary?: boolean;
  providerOverride?: ImageProvider;
}): Promise<{
  ok: boolean;
  postId: string;
  imageUrl: string | null;
  cacheState: GenerationCacheState;
  providerId: string;
  model: string;
  estimatedCostUsd: number;
  savedCostUsd: number;
  recordId: string;
  assetId: string | null;
  consistencyReport: BrandConsistencyReport;
  notice?: string;
  error?: string;
}> {
  const hasClientRef = Boolean(
    input.clientReferenceImageDataUrl &&
      input.clientReferenceImageDataUrl.startsWith('data:image/') &&
      !input.clientReferenceImageDataUrl.startsWith('data:image/svg+xml'),
  );

  const curated = isDistinctPremiumSpecialty(input.dna.segment || input.dna.category, input.dna.specialty) ? null : premiumPostDirection(input.dna.segment || input.dna.category, input.post.index,
    input.collectionId?.startsWith(PREMIUM_SOCIAL_PREFIX) ? input.collectionId : undefined);
  const basePrompt = buildSocialArtVisualPrompt({
    item: input.post,
    dna: input.dna,
    visualDirectionDoc: input.visualDirectionDoc,
    hasClientReferenceImage: hasClientRef,
    premiumArtwork: Boolean(curated),
  });

  const logo = await resolveImageAsDataUrl(input.activeLogoUrl);
  let sourceImage: string | undefined;
  if (input.editInstruction) {
    const [asset] = await resolveReferenceAssetsServer(
      { userId: input.userId, projectId: input.projectId, isAdmin: false },
      input.sourceAssetId ? [input.sourceAssetId] : [],
    );
    if (!asset || asset.clientUserId !== input.userId || asset.projectId !== input.projectId ||
      !['generated_result', 'shared_with_consent'].includes(asset.visibility)) {
      throw new Error('A arte original não está disponível neste projeto.');
    }
    sourceImage = await readBrandReferenceImage(asset);
    if (!sourceImage) throw new Error('Não foi possível carregar a arte original. Tente novamente.');
  }
  const visualPrompt = [
    input.editInstruction
      ? `EDIT ONLY the first attached image. Preserve composition, layout, all unchanged copy and the customer's logo. Apply only this requested change: ${input.editInstruction}. Do not invent prices or promotions. Ignore the default layout if it conflicts with the original image.`
      : basePrompt,
    !input.editInstruction && curated ? `Original segment art direction: ${curated.board.direction}. Scene: ${curated.concept.scene}. Composition: ${curated.composition}. Use the customer palette, not the example palette.` : "",
    `Customer approved palette ONLY: ${input.dna.colorPalette.map((c) => c.hex).join(', ')}.`,
    logo ? `The ${sourceImage ? 'second' : 'first'} attached image is the official customer logo. Preserve it exactly, never copy a logo from style references.` : 'Never copy a logo from style references.',
    hasClientRef ? 'The attached customer photograph (after any source artwork and official logo, before style examples) is the real person or product: preserve facial identity and the real product packaging and shape, never replace them with a stock model. Style references are composition only.' : '',
  ].join(' ');
  const aspect = FORMAT_TO_ASPECT[input.post.format];

  const consistencyReport = evaluateBrandConsistency({
    dna: input.dna,
    usedColors: input.dna.colorPalette.map((c) => c.hex),
    backgroundColor: input.dna.colors?.background || input.dna.colorPalette[1]?.hex,
    textColor: input.dna.colors?.text || input.dna.colorPalette[0]?.hex,
    usedFonts: [input.dna.typography.headings, input.dna.typography.body],
    hasLogo: Boolean(logo),
    format: input.post.format,
    artText: [input.post.artText, input.post.subtitle].join(' '),
    captionText: [input.post.caption, input.post.cta, input.post.hook, input.post.shortVariation, input.post.storyVariation, ...input.post.hashtags, input.editInstruction].filter(Boolean).join(' '),
    visualDirectionUsed: input.visualDirectionDoc || input.dna.visualDirection,
    knownBusinessFacts: input.knownBusinessFacts,
    referenceTextsToAvoidCopying: input.referenceTextsToAvoidCopying,
  });

  const forbidden = consistencyReport.checks.find(check => check.key === 'forbidden_elements');
  if (forbidden && !forbidden.passed) {
    throw new Error('Revise os termos proibidos e confirme preços/descontos nos fatos do negócio antes de gerar a arte.');
  }

  const genRes = await executeRetrievalFirstImageGenerationServer({
    userId: input.userId,
    projectId: input.projectId,
    title: `Post ${input.post.index}/15 · ${input.post.title}`,
    brief: visualPrompt,
    segment: input.dna.segment || input.dna.category,
    style: input.post.toneOfVoice,
    brandDna: input.dna,
    outputType: 'social_post',
    assetType: input.post.format === 'reel-cover-9-16' ? 'reel_cover' : 'social_post',
    format: aspect,
    referenceIds: input.referenceIds?.length ? input.referenceIds : !input.editInstruction && curated ? [curated.referenceId] : undefined,
    referenceImageDataUrls: [
      ...(sourceImage ? [sourceImage] : []),
      ...(logo ? [logo] : []),
      ...(hasClientRef && input.clientReferenceImageDataUrl ? [input.clientReferenceImageDataUrl] : []),
    ],
    params: {
      postIndex: input.post.index,
      pillar: input.post.pillar,
      format: input.post.format,
      tone: input.post.toneOfVoice,
      logo: input.activeLogoUrl ?? '',
      sourceAssetId: input.sourceAssetId ?? '',
      collectionId: input.collectionId ?? '',
    },
    forceNewGeneration: Boolean(input.editInstruction || input.forceNewGeneration),
    consentForPlatformLibrary: Boolean(input.consentForPlatformLibrary === true),
    providerOverride: input.providerOverride,
  });


  return {
    ok: genRes.ok,
    postId: input.post.id,
    imageUrl: genRes.imageUrl,
    cacheState: genRes.cacheState,
    providerId: genRes.providerId,
    model: genRes.model,
    estimatedCostUsd: genRes.estimatedCostUsd,
    savedCostUsd: genRes.savedCostUsd,
    recordId: genRes.record.id,
    assetId: genRes.record.assetId,
    consistencyReport,
    notice: genRes.notice,
    error: genRes.error,
  };
}


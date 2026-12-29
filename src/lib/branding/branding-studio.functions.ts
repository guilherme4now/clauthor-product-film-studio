import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { runLogoPhaseAExplorationServer, runLogoPhaseBRefinementServer } from './logo-workflow.server';
import {
  commitBrandingGenerationServer,
  reserveBrandingGenerationServer,
  rollbackBrandingGenerationServer,
} from './branding-entitlements.server';
import {
  SOCIAL_CAMPAIGN_FORMATS,
  SOCIAL_CAMPAIGN_PILLARS,
  SOCIAL_TONES_OF_VOICE,
  type SocialCampaignPostItem,
} from './social-campaign-15';
import { generateSocialCampaignArtServer, generateSocialPostCopyServer, generateSocialEditorialPlanServer } from './social-campaign-15.server';
import { BRANDING_SEGMENT_IDS, BRANDING_SEGMENT_PROFILES } from './segment-intelligence';

export const runLogoExplorationPhaseAFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1).max(80),
        count: z.number().int().min(4).max(8).default(4),
        desiredElements: z.array(z.string().max(60)).max(8).optional(),
        forbiddenElements: z.array(z.string().max(60)).max(10).optional(),
        referenceDirectionSummary: z.string().max(1200).optional(),
        referenceIds: z.array(z.string().max(80)).max(12).optional(),
        editInstruction: z.string().trim().min(3).max(600).optional(),
        sourceAssetId: z.string().max(80).optional(),
        forceNewGeneration: z.boolean().optional(),
        requestId: z.string().max(80).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getServerBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna) throw new Error('Gere o Brand DNA antes de iniciar a Fase A de exploração do logo.');

    const reserve = await reserveBrandingGenerationServer({
      userId: context.userId,
      projectId: data.projectId,
      assetKey: 'logo-phase-a',
      cost: 1,
      isVariation: Boolean(data.forceNewGeneration),
      requestId: data.requestId,
    });
    if (!reserve.ok) {
      throw new Error(reserve.message);
    }

    try {
      const result = await runLogoPhaseAExplorationServer({
        userId: context.userId,
        projectId: data.projectId,
        dna,
        count: data.count,
        briefOverrides: {
          desiredElements: data.desiredElements,
          forbiddenElements: data.forbiddenElements,
        },
        referenceDirectionSummary: data.referenceDirectionSummary,
        referenceIds: data.referenceIds,
        forceNewGeneration: data.forceNewGeneration,
      });

      const hasAnySuccess = result.concepts.some((c) => Boolean(c.imageUrl));
      if (!hasAnySuccess) {
        await rollbackBrandingGenerationServer(
          reserve.reservation,
          'Falha técnica na geração da logo (Fase A) — crédito preservado.',
        );
        throw new Error(result.concepts[0]?.error || 'Não foi possível gerar os conceitos de logo agora.');
      }

      const entitlement = await commitBrandingGenerationServer(
        reserve.reservation,
        `Logo Fase A (${result.concepts.length} conceitos)`,
      );
      return { ...result, entitlement };
    } catch (err) {
      await rollbackBrandingGenerationServer(
        reserve.reservation,
        'Erro técnico na geração da logo (Fase A) — crédito preservado.',
      );
      throw err;
    }
  });

export const runLogoRefinementPhaseBFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1).max(80),
        approvedConceptNumber: z.number().int().min(1).max(8),
        approvedConceptImageUrl: z.string().max(8_000_000).optional(),
        extraInstruction: z.string().max(400).optional(),
        forceNewGeneration: z.boolean().optional(),
        requestId: z.string().max(80).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getServerBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna) throw new Error('Gere o Brand DNA antes de iniciar a Fase B de refinamento.');

    const reserve = await reserveBrandingGenerationServer({
      userId: context.userId,
      projectId: data.projectId,
      assetKey: `logo-concept-${data.approvedConceptNumber}`,
      cost: 1,
      isVariation: true,
      requestId: data.requestId,
    });
    if (!reserve.ok) {
      throw new Error(reserve.message);
    }

    try {
      const result = await runLogoPhaseBRefinementServer({
        userId: context.userId,
        projectId: data.projectId,
        dna,
        approvedConceptNumber: data.approvedConceptNumber,
        approvedConceptImageUrl: data.approvedConceptImageUrl,
        extraInstruction: data.extraInstruction,
        forceNewGeneration: data.forceNewGeneration,
      });

      if (!result.refinedSymbolUrl) {
        await rollbackBrandingGenerationServer(
          reserve.reservation,
          'Falha técnica no refinamento da logo — variação e crédito preservados.',
        );
        throw new Error(result.error || 'Não foi possível refinar o logotipo agora.');
      }

      const entitlement = await commitBrandingGenerationServer(
        reserve.reservation,
        `Refinamento da logo (Conceito #${data.approvedConceptNumber})`,
      );
      return { ...result, entitlement };
    } catch (err) {
      await rollbackBrandingGenerationServer(
        reserve.reservation,
        'Erro técnico no refinamento da logo — variação e crédito preservados.',
      );
      throw err;
    }
  });

export const enhanceSocialPostCopyFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1).max(80),
        campaignSegment: z.enum(BRANDING_SEGMENT_IDS).optional(),
        toneOfVoice: z.enum(SOCIAL_TONES_OF_VOICE),
        knownBusinessFacts: z.array(z.string().max(240)).max(12).optional(),
        post: z.object({
          title: z.string().max(160),
          subtitle: z.string().max(200),
          pillar: z.enum(SOCIAL_CAMPAIGN_PILLARS),
          objective: z.string().max(240),
          artText: z.string().max(240),
          cta: z.string().max(140),
          hook: z.string().max(220),
          caption: z.string().max(1400),
          shortVariation: z.string().max(300),
          storyVariation: z.string().max(300),
          hashtags: z.array(z.string().max(40)).max(10),
          includeHashtags: z.boolean(),
        }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getServerBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna) throw new Error('Gere o Brand DNA antes de gerar legendas.');
    return generateSocialPostCopyServer({
      dna: data.campaignSegment ? { ...dna, segment: BRANDING_SEGMENT_PROFILES[data.campaignSegment].label, category: BRANDING_SEGMENT_PROFILES[data.campaignSegment].label } : dna,
      post: data.post,
      toneOfVoice: data.toneOfVoice,
      knownBusinessFacts: data.knownBusinessFacts,
    });
  });

export const planSocialEditorialCampaignFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    projectId: z.string().min(1).max(80),
    expectedDnaVersion: z.number().int().nonnegative(),
    campaignSegment: z.enum(BRANDING_SEGMENT_IDS),
    toneOfVoice: z.enum(SOCIAL_TONES_OF_VOICE),
    includeHashtags: z.boolean(),
    theme: z.string().max(600),
    direction: z.string().max(2400),
    knownBusinessFacts: z.array(z.string().max(240)).max(12),
    posts: z.array(z.object({
      index: z.number().int().min(1).max(15),
      pillar: z.enum(SOCIAL_CAMPAIGN_PILLARS),
      objective: z.string().max(240),
      format: z.enum(SOCIAL_CAMPAIGN_FORMATS),
      title: z.string().max(160),
    })).length(15).refine(posts => new Set(posts.map(p => p.index)).size === 15),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const repo = getServerBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna || dna.version !== data.expectedDnaVersion) throw new Error('Atualize o DNA da campanha antes de planejar.');
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (!quota.ok) throw new Error(quota.message);
    try {
      const result = await generateSocialEditorialPlanServer({
        dna: { ...dna, segment: BRANDING_SEGMENT_PROFILES[data.campaignSegment].label, category: BRANDING_SEGMENT_PROFILES[data.campaignSegment].label },
        theme: data.theme, direction: data.direction, toneOfVoice: data.toneOfVoice,
        includeHashtags: data.includeHashtags, knownBusinessFacts: data.knownBusinessFacts, posts: data.posts,
      });
      await settleAiQuota(quota.reservation, 7000);
      return result;
    } catch (error) {
      await releaseAiQuota(quota.reservation);
      throw error;
    }
  });

export const generateSocialCampaignArtFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1).max(80),
        expectedDnaVersion: z.number().int().nonnegative().optional(),
        campaignSegment: z.enum(BRANDING_SEGMENT_IDS).optional(),
        collectionId: z.string().max(80).optional(),
        visualDirectionDoc: z.string().max(2400).optional(),
        referenceIds: z.array(z.string().max(80)).max(12).optional(),
        clientReferenceImageDataUrl: z.string().max(8_000_000).optional(),
        knownBusinessFacts: z.array(z.string().max(240)).max(12).optional(),
        forceNewGeneration: z.boolean().optional(),
        isVariation: z.boolean().optional(),
        requestId: z.string().max(80).optional(),
        consentForPlatformLibrary: z.boolean().optional(),
        editInstruction: z.string().trim().min(3).max(600).optional(),
        sourceAssetId: z.string().max(80).optional(),
        post: z.object({
          index: z.number().int().min(1).max(15),
          id: z.string().min(1).max(80),
          pillar: z.enum(SOCIAL_CAMPAIGN_PILLARS),
          objective: z.string().max(240),
          format: z.enum(SOCIAL_CAMPAIGN_FORMATS),
          title: z.string().max(160),
          subtitle: z.string().max(200),
          artText: z.string().max(240),
          cta: z.string().max(140),
          hook: z.string().max(220),
          caption: z.string().max(1600),
          shortVariation: z.string().max(300),
          storyVariation: z.string().max(300),
          hashtags: z.array(z.string().max(40)).max(10),
          includeHashtags: z.boolean(),
          calendarDay: z.string().max(60),
          calendarStage: z.string().max(80),
          toneOfVoice: z.enum(SOCIAL_TONES_OF_VOICE),
          imageSuggestion: z.string().max(1800),
          visualPrompt: z.string().max(2400),
        }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getServerBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna) throw new Error('Gere o Brand DNA antes de gerar artes sociais.');
    if (data.expectedDnaVersion !== undefined && dna.version !== data.expectedDnaVersion) {
      throw new Error('O DNA da marca foi atualizado. Recarregue a campanha e revise o planejamento antes de gerar.');
    }

    const campaignDna = data.campaignSegment
      ? { ...dna, segment: BRANDING_SEGMENT_PROFILES[data.campaignSegment].label, category: BRANDING_SEGMENT_PROFILES[data.campaignSegment].label }
      : dna;
    const identity = await repo.getVisualIdentity(context.userId, data.projectId);
    const { loadBrandProjectMediaData } = await import('./brand-project-media.server');
    const shared = await loadBrandProjectMediaData(context.userId, data.projectId, data.editInstruction ? ['logo'] : data.clientReferenceImageDataUrl ? ['logo'] : ['logo','product','location']);
    const activeLogoUrl = shared.logo ?? identity?.logoProposals?.find((logo) => logo.id === identity.activeLogoProposalId)?.imageUrl ?? identity?.aiLogoShowcaseUrl;
    const isVariation = Boolean(data.editInstruction || (data.isVariation ?? data.forceNewGeneration));
    const reserve = await reserveBrandingGenerationServer({
      userId: context.userId,
      projectId: data.projectId,
      assetKey: `social-art-${data.post.id}`,
      cost: 1,
      isVariation,
      requestId: data.requestId,
    });
    if (!reserve.ok) {
      throw new Error(reserve.message);
    }

    const fullPost: SocialCampaignPostItem = {
      ...data.post,
      generationStatus: 'idle',
      approvalStatus: 'pending',
      estimatedCostUsd: 0,
      savedCostUsd: 0,
      brandAdherenceScore: 0,
      consistencyReport: {
        score: 0,
        passed: false,
        issues: [],
        warnings: [],
        suggestions: [],
        checks: [],
        plainLanguageSummary: '',
      },
    };

    try {
      const result = await generateSocialCampaignArtServer({
        userId: context.userId,
        projectId: data.projectId,
        dna: campaignDna,
        collectionId: data.collectionId,
        post: fullPost,
        visualDirectionDoc: data.visualDirectionDoc,
        referenceIds: data.referenceIds,
        activeLogoUrl,
        editInstruction: data.editInstruction,
        sourceAssetId: data.sourceAssetId,
        clientReferenceImageDataUrl: data.clientReferenceImageDataUrl ?? shared.product ?? shared.location,
        clientReferenceKind: data.clientReferenceImageDataUrl ? undefined : shared.product ? 'product' : shared.location ? 'location' : undefined,
        knownBusinessFacts: data.knownBusinessFacts,
        forceNewGeneration: data.forceNewGeneration,
        consentForPlatformLibrary: data.consentForPlatformLibrary,
      });

      if (!result.ok || !result.imageUrl) {
        await rollbackBrandingGenerationServer(
          reserve.reservation,
          `Falha técnica ao gerar arte #${data.post.index} — crédito e variação preservados.`,
        );
        return { ...result, entitlement: reserve.state };
      }

      const entitlement = await commitBrandingGenerationServer(
        reserve.reservation,
        `Arte social #${data.post.index} (${data.post.title})`,
      );
      return { ...result, entitlement };
    } catch (err) {
      await rollbackBrandingGenerationServer(
        reserve.reservation,
        `Erro técnico ao gerar arte #${data.post.index} — crédito e variação preservados.`,
      );
      throw err;
    }
  });


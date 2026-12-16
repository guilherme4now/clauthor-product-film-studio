import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { runLogoPhaseAExplorationServer, runLogoPhaseBRefinementServer } from './logo-workflow.server';
import {
  SOCIAL_CAMPAIGN_FORMATS,
  SOCIAL_CAMPAIGN_PILLARS,
  SOCIAL_TONES_OF_VOICE,
  type SocialCampaignPostItem,
} from './social-campaign-15';
import { generateSocialCampaignArtServer, generateSocialPostCopyServer } from './social-campaign-15.server';

export const runLogoExplorationPhaseAFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1).max(80),
        count: z.number().int().min(4).max(8).default(4),
        desiredElements: z.array(z.string().max(60)).max(8).optional(),
        forbiddenElements: z.array(z.string().max(60)).max(10).optional(),
        referenceDirectionSummary: z.string().max(600).optional(),
        referenceIds: z.array(z.string().max(80)).max(12).optional(),
        forceNewGeneration: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getServerBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna) throw new Error('Gere o Brand DNA antes de iniciar a Fase A de exploração do logo.');

    return runLogoPhaseAExplorationServer({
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
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getServerBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna) throw new Error('Gere o Brand DNA antes de iniciar a Fase B de refinamento.');

    return runLogoPhaseBRefinementServer({
      userId: context.userId,
      projectId: data.projectId,
      dna,
      approvedConceptNumber: data.approvedConceptNumber,
      approvedConceptImageUrl: data.approvedConceptImageUrl,
      extraInstruction: data.extraInstruction,
      forceNewGeneration: data.forceNewGeneration,
    });
  });

export const enhanceSocialPostCopyFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1).max(80),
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
      dna,
      post: data.post,
      toneOfVoice: data.toneOfVoice,
      knownBusinessFacts: data.knownBusinessFacts,
    });
  });

export const generateSocialCampaignArtFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1).max(80),
        visualDirectionDoc: z.string().max(1000).optional(),
        referenceIds: z.array(z.string().max(80)).max(12).optional(),
        clientReferenceImageDataUrl: z.string().max(8_000_000).optional(),
        knownBusinessFacts: z.array(z.string().max(240)).max(12).optional(),
        forceNewGeneration: z.boolean().optional(),
        consentForPlatformLibrary: z.boolean().optional(),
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
          imageSuggestion: z.string().max(400),
          visualPrompt: z.string().max(2400),
        }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getServerBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna) throw new Error('Gere o Brand DNA antes de gerar artes sociais.');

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

    return generateSocialCampaignArtServer({
      userId: context.userId,
      projectId: data.projectId,
      dna,
      post: fullPost,
      visualDirectionDoc: data.visualDirectionDoc,
      referenceIds: data.referenceIds,
      clientReferenceImageDataUrl: data.clientReferenceImageDataUrl,
      knownBusinessFacts: data.knownBusinessFacts,
      forceNewGeneration: data.forceNewGeneration,
      consentForPlatformLibrary: data.consentForPlatformLibrary,
    });
  });

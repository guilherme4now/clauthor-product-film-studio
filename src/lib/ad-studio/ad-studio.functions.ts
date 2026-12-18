import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { clauthorAdCreativeService } from './ad-creative-service.server';
import type { AdBriefing } from './types';

const formatEnum = z.enum([
  'reels',
  'stories',
  'tiktok',
  'feed_vertical',
  'feed_square',
  'youtube_horizontal',
  'youtube_shorts',
  'custom',
]);

const durationSchema = z.union([z.literal(6), z.literal(10), z.literal(15), z.literal(30)]);

export const getAdStudioWorkspace = createServerFn({ method: 'GET' })
  .middleware([requireFullWorkspaceAuth])
  .handler(async ({ context }) => {
    return clauthorAdCreativeService.getWorkspace(context.userId);
  });

export const generateAdBriefing = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        prompt: z.string().max(4000).default(''),
        autoDecide: z.boolean().optional(),
        presetIds: z.array(z.string()).max(5).optional(),
        productId: z.string().nullable().optional(),
        brandId: z.string().nullable().optional(),
        formatId: formatEnum.optional(),
        customWidth: z.number().int().min(320).max(3840).optional(),
        customHeight: z.number().int().min(320).max(3840).optional(),
        durationSeconds: durationSchema.optional(),
        objective: z.string().max(120).optional(),
        audience: z.string().max(400).optional(),
        cta: z.string().max(200).optional(),
        productionModes: z.array(z.string()).max(10).optional(),
        referenceNotes: z.array(z.string().max(300)).max(8).optional(),
        productImages: z
          .array(
            z.object({
              name: z.string().max(200),
              mimeType: z.string().max(60),
              base64: z.string().max(12_000_000),
            }),
          )
          .max(3)
          .optional(),
        variationMode: z.enum(['new', 'another_idea', 'variation']).optional(),
        existingProjectId: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const quota = await acquireAiQuota(context.userId, 'influencer_plan');
    if (!quota.ok) {
      throw new Error(quota.message);
    }
    try {
      const result = await clauthorAdCreativeService.generateBriefing(context.userId, data);
      await settleAiQuota(quota.reservation, 2200);
      return result;
    } catch (err) {
      await releaseAiQuota(quota.reservation);
      throw err;
    }
  });

export const saveAdBriefingDraft = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1),
        briefing: z.record(z.string(), z.unknown()),
        status: z
          .enum(['rascunho', 'aguardando_aprovacao', 'aprovado', 'gerando', 'concluido', 'erro'])
          .optional(),
        note: z.string().max(200).optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const project = await clauthorAdCreativeService.saveProjectDraft(
      context.userId,
      data.projectId,
      data.briefing as unknown as AdBriefing,
      data.status,
      data.note,
    );
    return { ok: Boolean(project), project };
  });

export const approveAndStartAdVideo = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().min(1),
        generateVoiceover: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return clauthorAdCreativeService.approveAndGenerateVideo(context.userId, data.projectId, {
      generateVoiceover: data.generateVoiceover,
    });
  });

export const pollAdVideoStatus = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ projectId: z.string().min(1) }).parse(input))
  .handler(async ({ context, data }) => {
    return clauthorAdCreativeService.pollVideoJob(context.userId, data.projectId);
  });

export const createCustomAdPreset = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        name: z.string().min(2).max(120),
        tag: z.string().max(40).default('MEU PRESET'),
        description: z.string().min(5).max(500),
        defaultFormat: formatEnum.default('reels'),
        defaultDuration: durationSchema.default(10),
        cameraStyle: z.string().max(300).default(''),
        lightingAndPalette: z.string().max(300).default(''),
        editingRhythm: z.string().max(300).default(''),
        soundDirection: z.string().max(300).default(''),
        endingStyle: z.string().max(300).default(''),
        visualTraits: z.array(z.string().max(80)).default([]),
        accentColor: z.string().max(20).default('#e11d48'),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return clauthorAdCreativeService.saveCustomPreset(context.userId, data);
  });


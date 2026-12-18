import { createServerFn } from '@tanstack/react-start';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { carouselCopyRequestSchema, editorialVisualRequestSchema } from './carousel-ai';
import { createCarouselCopy, createEditorialVisual } from './carousel-ai.server';

/** Signed-in only: generates real AI editorial carousel slides and visual prompts with token quota guard. */
export const generateCarouselCopy = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => carouselCopyRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, 'carousel_copy');
    if (!quota.ok) return { ok: false as const, error: quota.message };
    try {
      const res = await createCarouselCopy(data);
      if (res.ok) {
        await settleAiQuota(quota.reservation);
      } else {
        await releaseAiQuota(quota.reservation);
      }
      return res;
    } catch (err) {
      await releaseAiQuota(quota.reservation);
      throw err;
    }
  });

/** Signed-in only: generates magazine-grade editorial photography for a slide or ad creative with token quota guard. */
export const generateEditorialVisual = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => editorialVisualRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, 'editorial_visual');
    if (!quota.ok) return { ok: false as const, error: quota.message };
    try {
      const res = await createEditorialVisual(data);
      if (res.ok) {
        await settleAiQuota(quota.reservation);
      } else {
        await releaseAiQuota(quota.reservation);
      }
      return res;
    } catch (err) {
      await releaseAiQuota(quota.reservation);
      throw err;
    }
  });


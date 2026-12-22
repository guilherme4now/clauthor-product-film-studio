import { createServerFn } from '@tanstack/react-start';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { reelsAiRequestSchema } from './reels-ai';
import { createReelsContent } from './reels-ai.server';

export const generateReelsContent = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => reelsAiRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, 'reels_ai');
    if (!quota.ok) {
      throw new Error(quota.message);
    }
    try {
      const result = await createReelsContent(data);
      await settleAiQuota(quota.reservation, 2200);
      return result;
    } catch (err) {
      await releaseAiQuota(quota.reservation);
      throw err;
    }
  });


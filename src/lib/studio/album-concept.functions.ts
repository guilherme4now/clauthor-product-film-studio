import { createServerFn } from '@tanstack/react-start';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { albumConceptRequestSchema } from './album-concept';
import { createAlbumConcept } from './album-concept.server';

/** Signed-in customers only: proposes the album concept and texts with quota & rate-limit protection. */
export const generateAlbumConcept = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => albumConceptRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, 'album_concept');
    if (!quota.ok) {
      throw new Error(quota.message);
    }
    try {
      const result = await createAlbumConcept(data);
      if ('ok' in result && result.ok === false) {
        await releaseAiQuota(quota.reservation);
      } else {
        await settleAiQuota(quota.reservation, 1200);
      }
      return result;
    } catch (err) {
      await releaseAiQuota(quota.reservation);
      throw err;
    }
  });

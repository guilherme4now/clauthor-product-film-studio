import { createServerFn } from '@tanstack/react-start';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { albumImageRequestSchema } from './album-image';
import { createAlbumImage } from './album-image.server';

/** Signed-in customers only: creates one album scene from the uploaded product photo with token quota & rate guard. */
export const generateAlbumImage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => albumImageRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, 'album_image');
    if (!quota.ok) return { ok: false as const, error: quota.message };
    try {
      const res = await createAlbumImage(data);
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

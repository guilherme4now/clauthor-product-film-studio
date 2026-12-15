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
        try {
          const { createServiceClient } = await import('@/lib/backend/clients.server');
          const admin = createServiceClient();
          await admin.from('audit_logs').insert({
            user_id: context.userId,
            event_type: 'studio_photo_generated',
            metadata: {
              sceneTitle: data.theme ? `Foto de produto (${data.theme})` : 'Foto de produto',
              tokensUsed: quota.reservation.reservedTokens,
              detail: `Foto de produto gerada${data.theme ? ` (${data.theme})` : ''} · -1 crédito de foto`,
            },
          });
        } catch {
          // non-blocking history log
        }
      } else {
        await releaseAiQuota(quota.reservation);
      }
      return res;
    } catch (err) {
      await releaseAiQuota(quota.reservation);
      throw err;
    }
  });

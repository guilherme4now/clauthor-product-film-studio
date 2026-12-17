import { createServerFn } from '@tanstack/react-start';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { albumImageRequestSchema } from './album-image';
import { createAlbumImage } from './album-image.server';

const inFlightAlbumImageKeys = new Set<string>();

/** Signed-in customers only: creates one album scene from the uploaded product photo with token quota, idempotency & refund guard. */
export const generateAlbumImage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => albumImageRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const lockKey = data.idempotencyKey ? `${context.userId}:${data.idempotencyKey}` : null;
    if (lockKey && inFlightAlbumImageKeys.has(lockKey)) {
      return {
        ok: false as const,
        error: 'Esta imagem já está sendo gerada. Aguarde a conclusão para evitar cobrança duplicada.',
      };
    }
    if (lockKey) inFlightAlbumImageKeys.add(lockKey);

    try {
      const quota = await acquireAiQuota(context.userId, 'album_image');
      if (!quota.ok) return { ok: false as const, error: quota.message };
      let settled = false;
      try {
        const res = await createAlbumImage(data);
        if (res.ok) {
          settled = true;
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
        }
        return res;
      } finally {
        if (!settled) {
          const released = await releaseAiQuota(quota.reservation);
          if (released) {
            try {
              const { createServiceClient } = await import('@/lib/backend/clients.server');
              const admin = createServiceClient();
              await admin.from('audit_logs').insert({
                user_id: context.userId,
                event_type: 'studio_photo_refunded',
                metadata: {
                  sceneTitle: data.theme ? `Foto de produto (${data.theme})` : 'Foto de produto',
                  detail: `Estorno automático (${data.theme || 'Foto de produto'}) · +1 crédito devolvido`,
                },
              });
            } catch {
              // non-blocking refund audit log
            }
          }
        }
      }
    } finally {
      if (lockKey) inFlightAlbumImageKeys.delete(lockKey);
    }
  });

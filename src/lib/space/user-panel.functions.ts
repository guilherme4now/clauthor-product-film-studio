import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  getUserPanelSnapshotServer,
  markUserNotificationReadServer,
  pushUserNotificationServer,
  readUserNotificationsServer,
  recordUserActivityServer,
} from './user-panel.server';

const periodSchema = z.object({
  period: z.enum(['7d', '30d', '90d', 'all']).default('30d'),
});

const markReadSchema = z.object({
  notificationId: z.string().min(1).max(160),
});

const logActivitySchema = z.object({
  action: z.enum([
    'album_created',
    'album_downloaded',
    'album_deleted',
    'generation_completed',
    'generation_failed',
  ]),
  title: z.string().max(160).optional(),
  albumId: z.string().max(120).optional(),
  description: z.string().max(260).optional(),
});

export const getUserPanelSnapshot = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => periodSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const snapshot = await getUserPanelSnapshotServer(context.userId, data.period);
    return { ok: true as const, snapshot };
  });

export const listUserNotifications = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const items = await readUserNotificationsServer(context.userId);
    return {
      ok: true as const,
      notifications: items,
      unreadCount: items.filter((n) => !n.read).length,
    };
  });

export const markUserNotificationRead = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => markReadSchema.parse(input))
  .handler(async ({ data, context }) => {
    return markUserNotificationReadServer(context.userId, data.notificationId);
  });

export const logUserPanelActivity = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => logActivitySchema.parse(input))
  .handler(async ({ data, context }) => {
    await recordUserActivityServer(context.userId, data.action, {
      title: data.title,
      albumId: data.albumId,
      description: data.description,
    });
    if (data.action === 'generation_completed') {
      await pushUserNotificationServer(context.userId, {
        id: data.albumId ? `notif_album_done_${data.albumId}` : undefined,
        type: 'album_completed',
        title: data.title ? `Álbum concluído: ${data.title}` : 'Geração finalizada',
        message: data.description || 'Seu álbum está pronto para visualização e download.',
        relatedId: data.albumId,
        href: '/space?view=activity&tab=albums',
      }).catch(() => undefined);
    } else if (data.action === 'generation_failed') {
      await pushUserNotificationServer(context.userId, {
        id: data.albumId ? `notif_album_err_${data.albumId}` : undefined,
        type: 'generation_error',
        title: data.title ? `Problema na geração: ${data.title}` : 'Problema na geração',
        message: data.description || 'Os créditos da tentativa com falha foram devolvidos automaticamente.',
        relatedId: data.albumId,
        href: '/space?view=activity&tab=albums',
      }).catch(() => undefined);
    }
    return { ok: true as const };
  });

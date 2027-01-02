import { MCP_USAGE_EVENT } from '@/lib/plugins/mcp-usage';
import { createServiceClient } from '@/lib/backend/clients.server';
import { storageProvider, type StorageProvider } from '@/lib/ai/providers.server';
import { listPaymentLedgerRecords } from '@/lib/billing/payments-ledger.server';
import { listUserAlbumsServer } from '@/lib/studio/user-albums.server';
import type { UserAlbumRecord } from '@/lib/studio/user-albums';
import {
  buildUserActivityFeed,
  buildUserDashboardAnalytics,
  buildUserWalletSummary,
  mergeDerivedNotifications,
  type DashboardCharts,
  type DashboardKpis,
  type DashboardPeriod,
  type RawAgentRunInput,
  type RawAuditLogInput,
  type RawPaymentRecordInput,
  type RawProfileInput,
  type RawSubscriptionEventInput,
  type RawVideoGenerationInput,
  type UserActivityItem,
  type UserNotification,
  type UserNotificationType,
  type UserPanelAggregationInput,
  type UserWalletSummary,
} from './user-panel';

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'user';
}

export function userNotificationsPath(userId: string): string {
  return `users/${sanitizeSegment(userId)}/notifications.json`;
}

interface NotificationsFile {
  version: 1;
  updatedAt: string;
  items: UserNotification[];
}

function emptyNotificationsFile(): NotificationsFile {
  return { version: 1, updatedAt: new Date().toISOString(), items: [] };
}

export async function readUserNotificationsServer(
  userId: string,
  storage: StorageProvider = storageProvider,
): Promise<UserNotification[]> {
  const file = await storage.readJson<Partial<NotificationsFile>>(
    userNotificationsPath(userId),
    emptyNotificationsFile(),
  );
  if (!Array.isArray(file?.items)) return [];
  return file.items.filter((n): n is UserNotification => Boolean(n && n.userId === userId));
}

async function writeUserNotificationsServer(
  userId: string,
  items: UserNotification[],
  storage: StorageProvider = storageProvider,
): Promise<void> {
  await storage.writeJson(userNotificationsPath(userId), {
    version: 1,
    updatedAt: new Date().toISOString(),
    items: items.slice(0, 50),
  } satisfies NotificationsFile);
}

export async function pushUserNotificationServer(
  userId: string,
  input: {
    id?: string;
    type: UserNotificationType;
    title: string;
    message: string;
    relatedId?: string;
    href?: string;
  },
  storage: StorageProvider = storageProvider,
): Promise<UserNotification> {
  const existing = await readUserNotificationsServer(userId, storage);
  const id = input.id || `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const found = existing.find((n) => n.id === id);
  if (found) return found;

  const created: UserNotification = {
    id,
    userId,
    type: input.type,
    title: input.title.slice(0, 140),
    message: input.message.slice(0, 280),
    createdAt: new Date().toISOString(),
    read: false,
    relatedId: input.relatedId,
    href: input.href,
  };
  await writeUserNotificationsServer(userId, [created, ...existing], storage);
  return created;
}

export async function markUserNotificationReadServer(
  userId: string,
  notificationId: string | 'all',
  storage: StorageProvider = storageProvider,
): Promise<{ ok: true; unreadCount: number }> {
  const existing = await readUserNotificationsServer(userId, storage);
  const next = existing.map((n) => {
    if (notificationId === 'all' || n.id === notificationId) {
      return { ...n, read: true };
    }
    return n;
  });
  await writeUserNotificationsServer(userId, next, storage);
  return { ok: true, unreadCount: next.filter((n) => !n.read).length };
}

export async function recordUserActivityServer(
  userId: string,
  action: string,
  details: Record<string, unknown>,
): Promise<void> {
  try {
    const admin = createServiceClient();
    await admin.from('audit_logs').insert({
      user_id: userId,
      event_type: action,
      metadata: details as unknown as never,
    });
  } catch (err) {
    console.warn('[user-panel] Failed to record activity audit log:', err);
  }
}

export interface UserPanelSnapshot {
  period: DashboardPeriod;
  wallet: UserWalletSummary;
  kpis: DashboardKpis;
  charts: DashboardCharts;
  albums: UserAlbumRecord[];
  activities: UserActivityItem[];
  notifications: UserNotification[];
  unreadCount: number;
}

/**
 * Fetches the complete, strictly owner-scoped real snapshot for the signed-in user panel.
 */
export async function getUserPanelSnapshotServer(
  userId: string,
  period: DashboardPeriod = '30d',
): Promise<UserPanelSnapshot> {
  const admin = createServiceClient();

  const [
    profileRes,
    auditLogsRes,
    subEventsRes,
    videosRes,
    agentRunsRes,
    allPayments,
    albumsRes,
    storedNotifs,
  ] = await Promise.all([
    admin
      .from('company_profiles')
      .select('id, plan, subscription_status, tokens_limit, tokens_used, tokens_reserved, credits')
      .eq('id', userId)
      .maybeSingle(),
    admin
      .from('audit_logs')
      .select('id, user_id, event_type, metadata, created_at')
      .eq('user_id', userId)
      .neq('event_type', MCP_USAGE_EVENT)
      .order('created_at', { ascending: false })
      .limit(250),
    admin
      .from('subscription_events')
      .select('id, profile_id, event, detail, created_at')
      .eq('profile_id', userId)
      .order('created_at', { ascending: false })
      .limit(150),
    admin
      .from('video_generations')
      .select('id, user_id, status, credits_cost, duration_seconds, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100),
    admin
      .from('agent_runs')
      .select('id, user_id, agent_slug, status, tokens_used, input_preview, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(150),
    listPaymentLedgerRecords().catch(() => []),
    listUserAlbumsServer(userId).catch(() => ({ albums: [], prunedCount: 0 })),
    readUserNotificationsServer(userId).catch(() => []),
  ]);

  const profile: RawProfileInput = (profileRes.data as RawProfileInput | null) ?? {
    id: userId,
    plan: 'free',
    subscription_status: 'inactive',
    tokens_limit: 0,
    tokens_used: 0,
    tokens_reserved: 0,
    credits: 0,
  };

  const ownPayments: RawPaymentRecordInput[] = allPayments
    .filter((p) => p.userId === userId)
    .map((p) => ({
      id: p.id,
      userId: p.userId,
      createdAt: p.createdAt,
      status:
        p.status === 'approved'
          ? 'approved'
          : p.status === 'refunded'
            ? 'refunded'
            : p.status === 'pending' || p.status === 'in_process'
              ? 'pending'
              : 'rejected',
      amountBrl: p.amountBrl,
      totalPaidBrl: p.totalPaidBrl,
      paymentMethod: p.paymentMethod,
      albumTitle: p.albumTitle,
      albumId: p.albumId,
      photoCount: p.photoCount,
      gateway: p.provider,
    }));

  const mappedAuditLogs: RawAuditLogInput[] = (auditLogsRes.data ?? []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    action: row.event_type,
    details:
      row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
    created_at: row.created_at,
  }));

  const mappedSubEvents: RawSubscriptionEventInput[] = (subEventsRes.data ?? []).map((row) => ({
    id: row.id,
    user_id: row.profile_id,
    event: row.event,
    detail: row.detail,
    created_at: row.created_at,
  }));

  const mappedVideos: RawVideoGenerationInput[] = (videosRes.data ?? []).map((v) => ({
    id: v.id,
    user_id: v.user_id,
    status: v.status,
    credits_used: v.credits_cost,
    prompt: `Vídeo de campanha (${v.duration_seconds}s)`,
    created_at: v.created_at ?? new Date().toISOString(),
  }));

  const aggInput: UserPanelAggregationInput = {
    userId,
    profile,
    payments: ownPayments,
    auditLogs: mappedAuditLogs,
    subscriptionEvents: mappedSubEvents,
    albums: albumsRes.albums,
    videos: mappedVideos,
    agentRuns: (agentRunsRes.data ?? []) as RawAgentRunInput[],
  };

  const wallet = buildUserWalletSummary(aggInput);
  const { kpis, charts } = buildUserDashboardAnalytics(aggInput, period);
  const activities = buildUserActivityFeed(aggInput);
  const notifications = mergeDerivedNotifications(userId, wallet, albumsRes.albums, storedNotifs);

  if (notifications.length !== storedNotifs.length) {
    void writeUserNotificationsServer(userId, notifications).catch(() => undefined);
  }

  return {
    period,
    wallet,
    kpis,
    charts,
    albums: albumsRes.albums,
    activities,
    notifications,
    unreadCount: notifications.filter((n) => !n.read).length,
  };
}

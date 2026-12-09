import { storageProvider } from '@/lib/ai/providers.server';

export type AdminNotificationCategory =
  | 'quota_exceeded'
  | 'generation_error'
  | 'api_failure'
  | 'payment_failure'
  | 'processing_error'
  | 'support_request';

export type AdminNotificationStatus = 'unread' | 'read' | 'resolved';

export interface AdminNotificationItem {
  id: string;
  category: AdminNotificationCategory;
  severity: 'info' | 'warning' | 'error';
  userId?: string;
  userEmail?: string;
  feature: string;
  message: string;
  errorCode?: string;
  status: AdminNotificationStatus;
  createdAt: string;
  updatedAt: string;
}

interface AdminNotificationsStore {
  version: number;
  items: AdminNotificationItem[];
}

const NOTIFICATIONS_PATH = 'system/admin/notifications.json';
const MAX_ITEMS = 300;
const EMPTY_STORE: AdminNotificationsStore = { version: 1, items: [] };

export async function listAdminNotifications(): Promise<AdminNotificationItem[]> {
  try {
    const store = await storageProvider.readJson<AdminNotificationsStore>(NOTIFICATIONS_PATH, EMPTY_STORE);
    return Array.isArray(store.items) ? store.items : [];
  } catch {
    return [];
  }
}

export async function pushAdminNotification(input: {
  category: AdminNotificationCategory;
  severity?: 'info' | 'warning' | 'error';
  userId?: string;
  userEmail?: string;
  feature: string;
  message: string;
  errorCode?: string;
}): Promise<void> {
  try {
    const store = await storageProvider.readJson<AdminNotificationsStore>(NOTIFICATIONS_PATH, EMPTY_STORE);
    const items = Array.isArray(store.items) ? [...store.items] : [];
    const now = new Date().toISOString();

    // Deduplicate identical unread alerts for the same user+category within 5 minutes
    const fiveMinAgo = Date.now() - 5 * 60_000;
    const recentDup = items.find(
      (n) =>
        n.status === 'unread' &&
        n.category === input.category &&
        n.userId === input.userId &&
        n.feature === input.feature &&
        new Date(n.createdAt).getTime() > fiveMinAgo,
    );
    if (recentDup) return;

    const item: AdminNotificationItem = {
      id: `notif-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      category: input.category,
      severity: input.severity ?? (input.category === 'quota_exceeded' ? 'warning' : 'error'),
      userId: input.userId,
      userEmail: input.userEmail,
      feature: input.feature,
      message: input.message.slice(0, 400),
      errorCode: input.errorCode,
      status: 'unread',
      createdAt: now,
      updatedAt: now,
    };

    items.unshift(item);
    await storageProvider.writeJson(NOTIFICATIONS_PATH, { version: 1, items: items.slice(0, MAX_ITEMS) });
  } catch {
    // Non-blocking: never interrupt user flow if notification write fails
  }
}

export async function updateAdminNotificationStatus(
  id: string,
  status: AdminNotificationStatus,
): Promise<AdminNotificationItem[]> {
  const store = await storageProvider.readJson<AdminNotificationsStore>(NOTIFICATIONS_PATH, EMPTY_STORE);
  const now = new Date().toISOString();
  const next = (Array.isArray(store.items) ? store.items : []).map((item) =>
    item.id === id ? { ...item, status, updatedAt: now } : item,
  );
  await storageProvider.writeJson(NOTIFICATIONS_PATH, { version: 1, items: next });
  return next;
}

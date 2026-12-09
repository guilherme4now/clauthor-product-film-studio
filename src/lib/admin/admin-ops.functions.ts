import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import {
  listPaymentLedgerRecords,
  type PaymentLedgerRecord,
} from '@/lib/billing/payments-ledger.server';
import {
  listAdminNotifications,
  updateAdminNotificationStatus,
  type AdminNotificationItem,
  type AdminNotificationStatus,
} from '@/lib/admin/admin-notifications.server';
import { getNfseIssuerStatus, type NfseIssuerConfigStatus } from '@/lib/billing/nfse.server';

async function requireAdmin(userId: string): Promise<boolean> {
  const admin = createServiceClient();
  const { data, error } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();
  return !error && Boolean(data);
}

export const getAdminPaymentsAndAlerts = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<
      | {
          ok: true;
          payments: PaymentLedgerRecord[];
          notifications: AdminNotificationItem[];
          nfseStatus: NfseIssuerConfigStatus;
        }
      | { ok: false; error: string }
    > => {
      if (!(await requireAdmin(context.userId))) {
        return { ok: false, error: 'Acesso restrito a administradores.' };
      }
      const [payments, notifications] = await Promise.all([
        listPaymentLedgerRecords(),
        listAdminNotifications(),
      ]);
      return {
        ok: true,
        payments,
        notifications,
        nfseStatus: getNfseIssuerStatus(),
      };
    },
  );

export const setAdminNotificationStatus = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().min(1).max(120),
        status: z.enum(['unread', 'read', 'resolved']),
      })
      .parse(input),
  )
  .handler(
    async ({
      context,
      data,
    }): Promise<
      { ok: true; notifications: AdminNotificationItem[] } | { ok: false; error: string }
    > => {
      if (!(await requireAdmin(context.userId))) {
        return { ok: false, error: 'Acesso restrito a administradores.' };
      }
      const notifications = await updateAdminNotificationStatus(
        data.id,
        data.status as AdminNotificationStatus,
      );
      return { ok: true, notifications };
    },
  );

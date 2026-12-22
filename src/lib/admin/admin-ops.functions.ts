import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import {
  readAdminPaymentLedger,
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
          ledgerComplete: boolean;
          ledgerMessage: string | null;
          notifications: AdminNotificationItem[];
          nfseStatus: NfseIssuerConfigStatus;
        }
      | { ok: false; error: string }
    > => {
      if (!(await requireAdmin(context.userId))) {
        return { ok: false, error: 'Acesso restrito a administradores.' };
      }

      const admin = createServiceClient();
      const [ledger, notifications, profilesRes, authUsersRes] =
        await Promise.all([
          readAdminPaymentLedger(),
          listAdminNotifications(),
          admin
            .from('company_profiles')
            .select('id, full_name, plan, subscription_status, payment_provider, created_at')
            .limit(1000),
          admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
        ]);

      const profileMap = new Map<
        string,
        { fullName: string; plan: string; status: string; provider: string | null; createdAt: string }
      >();
      for (const p of (profilesRes.data ?? []) as Array<Record<string, unknown>>) {
        const id = String(p.id);
        profileMap.set(id, {
          fullName: typeof p.full_name === 'string' && p.full_name.trim() ? p.full_name.trim() : 'Cliente',
          plan: typeof p.plan === 'string' ? p.plan : 'essential',
          status: typeof p.subscription_status === 'string' ? p.subscription_status : 'none',
          provider: typeof p.payment_provider === 'string' ? p.payment_provider : null,
          createdAt: typeof p.created_at === 'string' ? p.created_at : new Date().toISOString(),
        });
      }

      const emailMap = new Map<string, string>();
      for (const u of authUsersRes.data?.users ?? []) {
        if (u.id && u.email) emailMap.set(u.id, u.email);
      }

      // Enrich ledger rows with real user name/email if missing
      const merged: PaymentLedgerRecord[] = ledger.records.map((rec) => {
        const prof = profileMap.get(rec.userId);
        return {
          ...rec,
          userName: rec.userName && rec.userName !== 'Cliente' ? rec.userName : (prof?.fullName ?? rec.userName),
          userEmail: rec.userEmail || emailMap.get(rec.userId) || '',
        };
      });

      merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return {
        ok: true,
        payments: merged,
        ledgerComplete: ledger.complete,
        ledgerMessage: ledger.message,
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


// Read-only, admin-only: never replays payments or changes credits.
export const getAdminMpReconciliation = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await requireAdmin(context.userId))) return { ok: false as const, error: 'Acesso restrito.' };
    try {
      const { readMpReconciliation } = await import('@/lib/billing/mercadopago-finance.server');
      return { ok: true as const, report: await readMpReconciliation() };
    } catch {
      return { ok: false as const, error: 'Não foi possível conferir os pagamentos no Mercado Pago. Tente novamente.' };
    }
  });

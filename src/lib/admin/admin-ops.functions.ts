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

      const admin = createServiceClient();
      const [ledgerPayments, notifications, subEventsRes, profilesRes, authUsersRes] =
        await Promise.all([
          listPaymentLedgerRecords(),
          listAdminNotifications(),
          admin
            .from('subscription_events')
            .select('id, user_id, event, details, created_at')
            .order('created_at', { ascending: false })
            .limit(200),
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
      const merged: PaymentLedgerRecord[] = ledgerPayments.map((rec) => {
        const prof = profileMap.get(rec.userId);
        return {
          ...rec,
          userName: rec.userName && rec.userName !== 'Cliente' ? rec.userName : (prof?.fullName ?? rec.userName),
          userEmail: rec.userEmail || emailMap.get(rec.userId) || '',
        };
      });

      const seenExternal = new Set(merged.map((m) => m.externalId).filter(Boolean));
      const seenUserProviders = new Set(merged.map((m) => `${m.userId}:${m.provider}:${m.status}`));

      // Backfill historical Mercado Pago / Stripe events from subscription_events
      for (const ev of (subEventsRes.data ?? []) as Array<Record<string, unknown>>) {
        const eventName = typeof ev.event === 'string' ? ev.event : '';
        if (!eventName.startsWith('mercadopago_') && !eventName.startsWith('stripe_')) continue;
        const userId = typeof ev.user_id === 'string' ? ev.user_id : '';
        if (!userId) continue;
        const details = (ev.details && typeof ev.details === 'object' ? ev.details : {}) as Record<string, unknown>;
        const externalId =
          typeof details.paymentId === 'string'
            ? details.paymentId
            : typeof details.payment_id === 'string'
              ? details.payment_id
              : `ev-${String(ev.id)}`;
        if (seenExternal.has(externalId)) continue;

        const isMp = eventName.startsWith('mercadopago_');
        const provider: 'mercadopago' | 'stripe' = isMp ? 'mercadopago' : 'stripe';
        const rawAmount = Number(details.amountBrl ?? details.amount ?? (isMp ? 50 : 97));
        const amountBrl = Number.isFinite(rawAmount) && rawAmount > 0 ? rawAmount : isMp ? 50 : 97;
        const installments = Math.max(1, Number(details.installments ?? 1) || 1);
        const createdAt = typeof ev.created_at === 'string' ? ev.created_at : new Date().toISOString();
        const prof = profileMap.get(userId);
        const status: PaymentLedgerRecord['status'] =
          eventName.includes('paid') || eventName.includes('approved') || eventName.includes('completed')
            ? 'approved'
            : eventName.includes('refund')
              ? 'refunded'
              : eventName.includes('cancel')
                ? 'cancelled'
                : eventName.includes('fail') || eventName.includes('reject')
                  ? 'rejected'
                  : 'pending';

        seenExternal.add(externalId);
        seenUserProviders.add(`${userId}:${provider}:${status}`);
        merged.push({
          id: `hist-${String(ev.id)}`,
          externalId,
          provider,
          userId,
          userName: prof?.fullName ?? 'Cliente',
          userEmail: emailMap.get(userId) ?? '',
          albumId: typeof details.albumKey === 'string' ? details.albumKey : undefined,
          albumTitle:
            typeof details.albumTitle === 'string'
              ? details.albumTitle
              : isMp
                ? 'Álbum 2K Avulso (15 fotos)'
                : `Plano ${prof?.plan ?? 'essential'}`,
          amountBrl,
          totalPaidBrl: amountBrl,
          paymentMethod:
            typeof details.paymentMethod === 'string'
              ? details.paymentMethod
              : eventName.includes('pix')
                ? 'pix'
                : 'credit_card',
          installments,
          installmentAmountBrl: Number((amountBrl / installments).toFixed(2)),
          status,
          createdAt,
          updatedAt: createdAt,
          history: [
            {
              at: createdAt,
              status,
              detail: `Sincronizado de subscription_events (${eventName})`,
            },
          ],
        });
      }

      // Backfill active Mercado Pago customers whose purchase predated both ledger and subscription_events
      for (const [userId, prof] of profileMap.entries()) {
        if (prof.provider === 'mercadopago' && prof.status === 'active') {
          if (seenUserProviders.has(`${userId}:mercadopago:approved`)) continue;
          const amountBrl = prof.plan === 'scale' ? 197 : prof.plan === 'enterprise' ? 497 : 50;
          merged.push({
            id: `profile-mp-${userId}`,
            externalId: `mp-profile-${userId}`,
            provider: 'mercadopago',
            userId,
            userName: prof.fullName,
            userEmail: emailMap.get(userId) ?? '',
            albumTitle: amountBrl === 50 ? 'Álbum 2K Avulso (15 fotos)' : `Plano ${prof.plan}`,
            amountBrl,
            totalPaidBrl: amountBrl,
            paymentMethod: 'pix',
            installments: 1,
            installmentAmountBrl: amountBrl,
            status: 'approved',
            createdAt: prof.createdAt,
            updatedAt: prof.createdAt,
            history: [
              {
                at: prof.createdAt,
                status: 'approved',
                detail: 'Sincronizado do perfil ativo Mercado Pago',
              },
            ],
          });
        }
      }

      merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return {
        ok: true,
        payments: merged,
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

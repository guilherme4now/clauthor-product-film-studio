import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';

export type AccountPreferences = {
  email_notifications: boolean;
  in_app_notifications: boolean;
  billing_alerts: boolean;
  renewal_notices: boolean;
  payment_failed_alerts: boolean;
  product_updates: boolean;
  marketing_emails: boolean;
  cookie_analytics: boolean;
};

export const DEFAULT_ACCOUNT_PREFERENCES: AccountPreferences = {
  email_notifications: true,
  in_app_notifications: true,
  billing_alerts: true,
  renewal_notices: true,
  payment_failed_alerts: true,
  product_updates: true,
  marketing_emails: false,
  cookie_analytics: true,
};

export type AccountExtendedDetails = {
  avatar_url: string;
  display_name: string;
  phone: string;
  tax_id: string;
  birth_date: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  language: string;
  timezone: string;
  billing_name: string;
  billing_tax_id: string;
  billing_address: string;
  referral_code: string;
  preferences: AccountPreferences;
};

export type StripePaymentItem = {
  id: string;
  description: string;
  planName: string;
  createdAt: string;
  amountCents: number;
  currency: string;
  method: string;
  status: 'paid' | 'pending' | 'failed' | 'refunded' | 'canceled';
  receiptUrl: string | null;
};

export type StripeInvoiceItem = {
  id: string;
  number: string;
  createdAt: string;
  amountCents: number;
  currency: string;
  status: string;
  invoicePdf: string | null;
  hostedInvoiceUrl: string | null;
  description: string;
};

export type StripePaymentMethodItem = {
  id: string;
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  isDefault: boolean;
};

export type AccountPlanOption = {
  id: 'essential' | 'scale' | 'enterprise';
  name: string;
  description: string;
  monthlyPriceBrl: number;
  annualPriceBrl: number;
  tokensLimit: number;
  creditsIncluded: number;
  features: string[];
  highlighted?: boolean;
};

import { GLOBAL_PLANS } from '@/lib/billing/pricing-catalog';

export const SAAS_PLANS: AccountPlanOption[] = GLOBAL_PLANS.map((plan) => ({
  id: plan.id,
  name: plan.name,
  description: plan.tagline,
  monthlyPriceBrl: plan.monthlyPriceBrl,
  annualPriceBrl: plan.annualPriceBrl,
  tokensLimit: plan.tokensLimit,
  creditsIncluded: plan.creditsIncluded,
  highlighted: plan.highlighted,
  features: plan.features,
}));

function sanitizeReturnOrigin(rawOrigin: string): string {
  const fallback = 'https://clauthor.com';
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
    const host = parsed.hostname.toLowerCase();
    const isTrusted =
      host === 'clauthor.com' ||
      host === 'www.clauthor.com' ||
      host.endsWith('.lovable.app') ||
      host.endsWith('.lovableproject.com') ||
      host === 'localhost' ||
      host === '127.0.0.1';
    return isTrusted ? `${parsed.protocol}//${parsed.host}` : fallback;
  } catch {
    return fallback;
  }
}

async function loadStripeSecretKey(): Promise<string | null> {
  const envKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (envKey) return envKey;
  const admin = createServiceClient();
  const { data } = await admin
    .from('api_keys_config')
    .select('config_data')
    .eq('id', 'stripe')
    .maybeSingle();
  const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
  const dbKey = typeof cfg.secret_key === 'string' ? cfg.secret_key.trim() : '';
  return dbKey || null;
}

async function stripeGet<T>(secretKey: string, path: string): Promise<T | null> {
  try {
    const resp = await fetch(`https://api.stripe.com/v1${path}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

function buildReferralCode(userId: string): string {
  return `CL-${userId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

type AccountSection = 'details' | 'financial' | 'subscriptions' | 'usage' | 'timeline' | 'support' | 'legal';

async function withReadDeadline<T>(read: () => PromiseLike<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(read),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('account_read_timeout')), timeoutMs); }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

// Account read/write endpoints enforce the verified second factor independently of the UI.
type AssuranceContext = { userId: string; claims?: { aal?: unknown }; supabase: { auth: { getUser: () => PromiseLike<{ data: { user: { id: string; factors?: Array<{ status: string }> } | null }; error: unknown }> } } };
function assertAccountAssurance(context: AssuranceContext, user: { id: string; factors?: Array<{ status: string }> } | null) {
  if (!user || user.id !== context.userId) throw new Error('account_identity_unavailable');
  if (user.factors?.some(factor => factor.status === 'verified') && context.claims?.aal !== 'aal2') {
    throw new Error('account_second_factor_required');
  }
}

async function requireAccountAssurance(context: AssuranceContext) {
  const result = await withReadDeadline(() => context.supabase.auth.getUser(), 10_000);
  if (result.error) throw new Error('account_identity_unavailable');
  assertAccountAssurance(context, result.data.user);
}

export const getAccountCenterOverview = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const userId = context.userId;
    // Core identity and balances are read under the authenticated user's RLS,
    // just as in the workspace. Never manufacture a zero balance on a failed read.
    const [authUserRes, profileRes] = await Promise.all([
      withReadDeadline(() => context.supabase.auth.getUser(), 10_000),
      withReadDeadline(() => context.supabase.from('company_profiles').select('id, full_name, company_name, company_segment, company_size, company_website, role, plan, subscription_status, tokens_limit, tokens_used, tokens_reserved, credits, cycle_started_at, created_at, payment_customer_id, payment_provider').eq('id', userId).maybeSingle(), 10_000),
    ]);
    const authUser = authUserRes.data?.user;
    const profile = profileRes.data;
    if (authUserRes.error || !authUser || authUser.id !== userId) {
      console.warn('[account-center] authenticated identity unavailable');
      throw new Error('account_identity_unavailable');
    }
    assertAccountAssurance(context, authUser);
    if (profileRes.error || !profile || profile.id !== userId ||
        ![profile.tokens_limit, profile.tokens_used, profile.tokens_reserved, profile.credits].every(Number.isFinite)) {
      console.warn('[account-center] account profile or balance unavailable');
      throw new Error('account_profile_unavailable');
    }

    const unavailable = new Set<AccountSection>();
    const markUnavailable = (section: AccountSection) => {
      unavailable.add(section);
      // Log only a fixed section name, never IDs, metadata or provider credentials.
      console.warn('[account-center] optional section unavailable:', section);
    };
    const optional = async <T,>(section: AccountSection, read: () => PromiseLike<T>): Promise<T | null> => {
      try {
        return await withReadDeadline(read, 6_000);
      } catch {
        markUnavailable(section);
        return null;
      }
    };
    const optionalQuery = <T,>(
      section: AccountSection,
      read: () => PromiseLike<{ data: T | null; error: unknown }>,
      allowMissingTable = false,
    ) => optional(section, async () => {
      const result = await read();
      if (result.error) {
        // The optional legacy account-details table may not be deployed.
        // Auth metadata is the existing compatibility source in that case.
        const code = (result.error as { code?: string }).code;
        if (allowMissingTable && (code === '42P01' || code === 'PGRST205')) return null;
        throw new Error('account_section_read_failed');
      }
      return result.data;
    });

    // A missing/slow auxiliary service must not block the profile or Brand Kit.
    // Scope every privileged query to the middleware-verified user.
    const admin = () => createServiceClient();
    const stripeAccount = profile.payment_provider === 'stripe' ||
      (!profile.payment_provider && Boolean(profile.payment_customer_id?.startsWith('cus_')));
    const [
      squadSubs,
      subEvents,
      auditLogs,
      runsData,
      squadRunsData,
      videos,
      tickets,
      legal,
      dbDetailsData,
      stripeKey,
      ledgerRecords,
    ] = await Promise.all([
      optionalQuery('subscriptions', () => admin().from('user_squad_subscriptions').select('*')
        .eq('user_id', userId).order('created_at', { ascending: false })),
      optionalQuery('timeline', () => admin().from('subscription_events').select('id, event, detail, created_at')
        .eq('profile_id', userId).order('created_at', { ascending: false }).limit(50)),
      optionalQuery('usage', () => admin().from('audit_logs').select('id, event_type, metadata, created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(200)),
      optionalQuery('usage', () => admin().from('agent_runs').select('id, agent_slug, status, tokens_used, created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(500)),
      optionalQuery('usage', () => admin().from('squad_runs').select('id, total_tokens, created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(300)),
      optionalQuery('usage', () => admin().from('video_generations').select('id, status, credits_cost, created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(100)),
      optionalQuery('support', () => admin().from('support_tickets').select('id, subject, message, status, priority, response, responded_at, created_at, updated_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(30)),
      optionalQuery('legal', () => admin().from('legal_acceptances').select('terms_version, privacy_version, accepted_at')
        .eq('user_id', userId).order('accepted_at', { ascending: false }).limit(20)),
      optionalQuery('details', () => context.supabase.from('user_account_details' as never).select('*')
        .eq('user_id', userId).maybeSingle(), true),
      stripeAccount ? optional('financial', loadStripeSecretKey) : Promise.resolve(null),
      optional('financial', async () => {
        const { listPaymentLedgerRecords } = await import('@/lib/billing/payments-ledger.server');
        return (await listPaymentLedgerRecords()).filter((record) => record?.userId === userId);
      }),
    ]);

    if (!auditLogs) unavailable.add('timeline');
    if (stripeAccount && !stripeKey) unavailable.add('financial');
    const meta = ((authUser?.user_metadata ?? {}) as Record<string, unknown>);
    const metaExtended = ((meta.account_details ?? {}) as Partial<AccountExtendedDetails>);
    const dbDetails = (dbDetailsData ?? null) as Partial<AccountExtendedDetails> | null;

    const mergedPrefs: AccountPreferences = {
      ...DEFAULT_ACCOUNT_PREFERENCES,
      ...(metaExtended.preferences ?? {}),
      ...(dbDetails?.preferences ?? {}),
    };

    const details: AccountExtendedDetails = {
      avatar_url: dbDetails?.avatar_url ?? metaExtended.avatar_url ?? '',
      display_name: dbDetails?.display_name ?? metaExtended.display_name ?? profile?.full_name ?? '',
      phone: dbDetails?.phone ?? metaExtended.phone ?? '',
      tax_id: dbDetails?.tax_id ?? metaExtended.tax_id ?? '',
      birth_date: dbDetails?.birth_date ?? metaExtended.birth_date ?? '',
      address_line: dbDetails?.address_line ?? metaExtended.address_line ?? '',
      city: dbDetails?.city ?? metaExtended.city ?? '',
      state: dbDetails?.state ?? metaExtended.state ?? '',
      postal_code: dbDetails?.postal_code ?? metaExtended.postal_code ?? '',
      country: dbDetails?.country ?? metaExtended.country ?? 'Brasil',
      language: dbDetails?.language ?? metaExtended.language ?? 'pt-BR',
      timezone: dbDetails?.timezone ?? metaExtended.timezone ?? 'America/Sao_Paulo',
      billing_name: dbDetails?.billing_name ?? metaExtended.billing_name ?? profile?.company_name ?? profile?.full_name ?? '',
      billing_tax_id: dbDetails?.billing_tax_id ?? metaExtended.billing_tax_id ?? '',
      billing_address: dbDetails?.billing_address ?? metaExtended.billing_address ?? '',
      referral_code: dbDetails?.referral_code ?? metaExtended.referral_code ?? buildReferralCode(userId),
      preferences: mergedPrefs,
    };

    // Real Stripe Financial Sync (if Stripe is configured)
    const stripeConfigured = Boolean(stripeKey);
    let stripeCustomerId: string | null = stripeAccount && profile.payment_customer_id?.startsWith('cus_') ? profile.payment_customer_id : null;
    let payments: StripePaymentItem[] = [];
    let invoices: StripeInvoiceItem[] = [];
    let paymentMethods: StripePaymentMethodItem[] = [];
    let nextBillingDate: string | null = null;
    let nextBillingAmountCents: number | null = null;
    let billingInterval: 'month' | 'year' = 'month';
    let cancelAtPeriodEnd = false;

    if (stripeKey) {
      try {
        if (!stripeCustomerId && authUser?.email) {
          const customers = await stripeGet<{ data?: Array<{ id: string }> }>(
            stripeKey,
            `/customers?email=${encodeURIComponent(authUser.email)}&limit=1`,
          );
          if (!customers) markUnavailable('financial');
          stripeCustomerId = customers?.data?.[0]?.id ?? null;
        }

        if (stripeCustomerId) {
          const [chargesRes, invoicesRes, pmRes, subsRes, customerRes] = await Promise.all([
            stripeGet<{
              data?: Array<{
                id: string;
                amount: number;
                currency: string;
                status: string;
                refunded?: boolean;
                description?: string | null;
                created: number;
                receipt_url?: string | null;
                payment_method_details?: { type?: string; card?: { brand?: string; last4?: string } };
              }>;
            }>(stripeKey, `/charges?customer=${encodeURIComponent(stripeCustomerId)}&limit=50`),
            stripeGet<{
              data?: Array<{
                id: string;
                number?: string | null;
                created: number;
                amount_paid: number;
                amount_due: number;
                currency: string;
                status?: string | null;
                invoice_pdf?: string | null;
                hosted_invoice_url?: string | null;
                lines?: { data?: Array<{ description?: string | null }> };
              }>;
            }>(stripeKey, `/invoices?customer=${encodeURIComponent(stripeCustomerId)}&limit=30`),
            stripeGet<{
              data?: Array<{
                id: string;
                card?: { brand?: string; last4?: string; exp_month?: number; exp_year?: number };
              }>;
            }>(stripeKey, `/payment_methods?customer=${encodeURIComponent(stripeCustomerId)}&type=card`),
            stripeGet<{
              data?: Array<{
                status: string;
                current_period_end?: number;
                cancel_at_period_end?: boolean;
                items?: {
                  data?: Array<{
                    price?: { unit_amount?: number | null; recurring?: { interval?: string } };
                  }>;
                };
              }>;
            }>(stripeKey, `/subscriptions?customer=${encodeURIComponent(stripeCustomerId)}&limit=5`),
            stripeGet<{ invoice_settings?: { default_payment_method?: string | null } }>(
              stripeKey,
              `/customers/${encodeURIComponent(stripeCustomerId)}`,
            ),
          ]);

          if ([chargesRes, invoicesRes, pmRes, subsRes, customerRes].some((result) => result === null)) {
            markUnavailable('financial');
          }
          const defaultPmId = customerRes?.invoice_settings?.default_payment_method ?? null;

          payments = (chargesRes?.data ?? []).map((c) => {
            const card = c.payment_method_details?.card;
            const type = c.payment_method_details?.type;
            const method = card
              ? `${(card.brand ?? 'Cartão').toUpperCase()} •••• ${card.last4 ?? '****'}`
              : type === 'pix'
                ? 'PIX'
                : (type ?? 'Stripe').toUpperCase();
            const status: StripePaymentItem['status'] = c.refunded
              ? 'refunded'
              : c.status === 'succeeded'
                ? 'paid'
                : c.status === 'pending'
                  ? 'pending'
                  : 'failed';
            return {
              id: c.id,
              description: c.description || 'Pagamento Clauthor',
              planName: profile?.plan ?? 'essential',
              createdAt: new Date(c.created * 1000).toISOString(),
              amountCents: c.amount,
              currency: (c.currency ?? 'brl').toUpperCase(),
              method,
              status,
              receiptUrl: c.receipt_url ?? null,
            };
          });

          invoices = (invoicesRes?.data ?? []).map((inv) => ({
            id: inv.id,
            number: inv.number ?? inv.id.slice(-8).toUpperCase(),
            createdAt: new Date(inv.created * 1000).toISOString(),
            amountCents: inv.amount_paid || inv.amount_due || 0,
            currency: (inv.currency ?? 'brl').toUpperCase(),
            status: inv.status ?? 'open',
            invoicePdf: inv.invoice_pdf ?? null,
            hostedInvoiceUrl: inv.hosted_invoice_url ?? null,
            description: inv.lines?.data?.[0]?.description ?? 'Fatura Clauthor',
          }));

          paymentMethods = (pmRes?.data ?? [])
            .filter((pm) => pm.card)
            .map((pm) => ({
              id: pm.id,
              brand: (pm.card?.brand ?? 'card').toUpperCase(),
              last4: pm.card?.last4 ?? '****',
              expMonth: pm.card?.exp_month ?? 0,
              expYear: pm.card?.exp_year ?? 0,
              isDefault: pm.id === defaultPmId,
            }));

          const activeSub = (subsRes?.data ?? []).find((s) => s.status === 'active' || s.status === 'trialing');
          if (activeSub) {
            if (activeSub.current_period_end) {
              nextBillingDate = new Date(activeSub.current_period_end * 1000).toISOString();
            }
            const firstItem = activeSub.items?.data?.[0];
            nextBillingAmountCents = firstItem?.price?.unit_amount ?? null;
            billingInterval = firstItem?.price?.recurring?.interval === 'year' ? 'year' : 'month';
            cancelAtPeriodEnd = Boolean(activeSub.cancel_at_period_end);
          }
        }
      } catch {
        markUnavailable('financial');
      }
    }

    // Merge Mercado Pago (and persisted ledger) payments so Financeiro reflects ALL real purchases, not just Stripe
    const stripePaymentIds = new Set(payments.map((p) => p.id));
    for (const rec of ledgerRecords ?? []) {
      if (!rec || rec.userId !== userId) continue;
      if (typeof rec.createdAt !== 'string' || typeof (rec.externalId || rec.id) !== 'string') {
        markUnavailable('financial');
        continue;
      }
      if (stripePaymentIds.has(rec.externalId)) continue;
      const mappedStatus: StripePaymentItem['status'] =
        rec.status === 'approved'
          ? 'paid'
          : rec.status === 'refunded'
            ? 'refunded'
            : rec.status === 'pending' || rec.status === 'in_process'
              ? 'pending'
              : rec.status === 'cancelled'
                ? 'canceled'
                : 'failed';
      const amountBrl = Number(rec.totalPaidBrl ?? rec.amountBrl);
      if (!Number.isFinite(amountBrl)) { markUnavailable('financial'); continue; }
      payments.push({
        id: rec.externalId || rec.id,
        description: rec.albumTitle || `Pagamento ${rec.provider === 'mercadopago' ? 'Mercado Pago' : 'Stripe'}`,
        planName: rec.albumTitle || profile?.plan || 'avulso',
        createdAt: rec.createdAt,
        amountCents: Math.round(amountBrl * 100),
        currency: 'BRL',
        method: rec.paymentMethod || (rec.provider === 'mercadopago' ? 'Mercado Pago' : 'Stripe'),
        status: mappedStatus,
        receiptUrl: rec.nfseUrl ?? null,
      });
    }
    payments.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    // Build real usage history (daily last 14 days + monthly last 6 months) from agent_runs + squad_runs + studio audit_logs
    const runs = runsData ?? [];
    const squadRuns = squadRunsData ?? [];
    const photoAuditEvents = (auditLogs ?? []).filter((l) => l.event_type === 'studio_photo_generated');

    const usageEvents: Array<{ createdAt: string; tokens: number }> = [
      ...runs.map((r) => ({ createdAt: r.created_at, tokens: Number(r.tokens_used ?? 0) })),
      ...squadRuns.map((s) => ({ createdAt: s.created_at, tokens: Number(s.total_tokens ?? 0) })),
      ...photoAuditEvents.map((l) => {
        const meta =
          l.metadata && typeof l.metadata === 'object' && !Array.isArray(l.metadata)
            ? (l.metadata as Record<string, unknown>)
            : {};
        return { createdAt: l.created_at, tokens: Number(meta.tokensUsed ?? 50_000) };
      }),
    ];

    const now = new Date();
    const dailyUsage: Array<{ label: string; tokens: number; runs: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      const key = d.toISOString().slice(0, 10);
      const dayEvents = usageEvents.filter((e) => String(e.createdAt ?? '').slice(0, 10) === key);
      dailyUsage.push({
        label: `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
        tokens: dayEvents.reduce((sum, e) => sum + e.tokens, 0),
        runs: dayEvents.length,
      });
    }

    const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const monthlyUsage: Array<{ label: string; tokens: number; runs: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const prefix = `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}`;
      const mEvents = usageEvents.filter((e) => String(e.createdAt ?? '').startsWith(prefix));
      monthlyUsage.push({
        label: `${monthNames[target.getUTCMonth()]}/${String(target.getUTCFullYear()).slice(-2)}`,
        tokens: mEvents.reduce((sum, e) => sum + e.tokens, 0),
        runs: mEvents.length,
      });
    }

    // Build unified real account timeline
    const timeline: Array<{ id: string; title: string; detail: string; category: 'account' | 'billing' | 'security' | 'usage'; createdAt: string }> = [];
    if (authUser?.created_at) {
      timeline.push({
        id: 'account-created',
        title: 'Conta criada',
        detail: `Cadastro realizado com ${authUser.email ?? 'e-mail verificado'}.`,
        category: 'account',
        createdAt: authUser.created_at,
      });
    }
    if (authUser?.last_sign_in_at) {
      timeline.push({
        id: 'last-sign-in',
        title: 'Último acesso registrado',
        detail: 'Sessão autenticada com sucesso.',
        category: 'security',
        createdAt: authUser.last_sign_in_at,
      });
    }
    for (const ev of subEvents ?? []) {
      const labelMap: Record<string, string> = {
        plan_changed: 'Plano alterado',
        mercadopago_pix_album_paid: 'Álbum liberado via Mercado Pago',
        mp_token_purchase: 'Compra de pacote de tokens (Mercado Pago)',
        mp_credit_purchase: 'Compra de créditos de vídeo (Mercado Pago)',
        mp_plan_pix: 'Plano ativado via Pix',
        mp_plan_subscription: 'Assinatura Mercado Pago ativa',
        mp_addon_purchase: 'Add-on ativado via Mercado Pago',
        stripe_token_purchase: 'Compra de pacote de tokens',
        stripe_video_credits_purchase: 'Compra de créditos de vídeo',
        stripe_plan_upgrade: 'Upgrade de plano via Stripe',
        stripe_plan_renewal: 'Renovação mensal creditada',
        stripe_team_upgrade: 'Assinatura de time ativada',
        admin_token_grant: 'Tokens creditados',
        profile_updated: 'Dados da conta atualizados',
        lgpd_deletion_requested: 'Solicitação de exclusão LGPD',
      };
      timeline.push({
        id: `sub-${ev.id}`,
        title: labelMap[ev.event] ?? ev.event,
        detail: ev.detail ?? 'Evento registrado na conta.',
        category:
          ev.event.includes('stripe') ||
          ev.event.includes('mp_') ||
          ev.event.includes('mercadopago') ||
          ev.event.includes('plan') ||
          ev.event.includes('token')
            ? 'billing'
            : 'account',
        createdAt: ev.created_at,
      });
    }
    for (const log of (auditLogs ?? []).slice(0, 15)) {
      const meta =
        log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata)
          ? (log.metadata as Record<string, unknown>)
          : {};
      timeline.push({
        id: `audit-${log.id}`,
        title: typeof meta.label === 'string' ? meta.label : log.event_type,
        detail: typeof meta.detail === 'string' ? meta.detail : typeof meta.sceneTitle === 'string' ? meta.sceneTitle : 'Ação registrada na plataforma.',
        category: 'usage',
        createdAt: log.created_at,
      });
    }
    timeline.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const paidPayments = payments.filter((p) => p.status === 'paid');
    const pendingPayments = payments.filter((p) => p.status === 'pending');
    const failedPayments = payments.filter((p) => p.status === 'failed');
    const totalInvestedCents = paidPayments.reduce((sum, p) => sum + p.amountCents, 0);

    const factors = (authUser?.factors ?? []) as Array<{ id: string; factor_type: string; status: string }>;
    const mfaEnabled = factors.some((f) => f.status === 'verified');

    const rawPlan = String(profile?.plan ?? 'free').toLowerCase();
    const normalizedPlan = (['free', 'essential', 'scale', 'enterprise'].includes(rawPlan)
      ? rawPlan
      : 'free') as 'free' | 'essential' | 'scale' | 'enterprise';

    return {
      user: {
        id: userId,
        email: authUser?.email ?? '',
        createdAt: authUser?.created_at ?? profile?.created_at ?? new Date().toISOString(),
        lastSignInAt: authUser?.last_sign_in_at ?? null,
        mfaEnabled,
      },
      profile: {
        full_name: profile?.full_name ?? '',
        company_name: profile?.company_name ?? '',
        company_segment: profile?.company_segment ?? '',
        company_size: profile?.company_size ?? '',
        company_website: profile?.company_website ?? '',
        role: profile?.role ?? 'member',
        plan: normalizedPlan,
        subscription_status: profile?.subscription_status ?? 'inactive',
        tokens_used: profile.tokens_used,
        tokens_limit: profile.tokens_limit,
        tokens_reserved: profile.tokens_reserved,
        credits: profile.credits,
        cycle_started_at: profile?.cycle_started_at ?? null,
        payment_provider: profile?.payment_provider ?? (stripeConfigured ? 'stripe' : null),
      },
      details,
      unavailableSections: [...unavailable],
      financial: {
        stripeConfigured,
        hasStripeCustomer: Boolean(stripeCustomerId),
        totalInvestedCents,
        approvedCount: paidPayments.length,
        pendingCount: pendingPayments.length,
        failedCount: failedPayments.length,
        nextBillingDate,
        nextBillingAmountCents,
        billingInterval,
        cancelAtPeriodEnd,
        lastPayment: payments[0] ?? null,
        payments,
        invoices,
        paymentMethods,
      },
      squadSubscriptions: squadSubs ?? [],
      usage: {
        daily: dailyUsage,
        monthly: monthlyUsage,
        totalRuns: runs.length + squadRuns.length + photoAuditEvents.length,
        totalVideos: (videos ?? []).length,
        videosCreditsSpent: (videos ?? []).reduce((sum, v) => sum + Number((v as { credits_cost?: number }).credits_cost ?? 0), 0),
      },
      tickets: tickets ?? [],
      legalAcceptances: legal ?? [],
      timeline: timeline.slice(0, 40),
    };
  });

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  company_name: z.string().trim().max(140).optional().default(''),
  company_segment: z.string().trim().max(120).optional().default(''),
  company_size: z.string().trim().max(60).optional().default(''),
  company_website: z.string().trim().max(200).optional().default(''),
  avatar_url: z.string().trim().max(500).optional().default(''),
  display_name: z.string().trim().max(100).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  tax_id: z.string().trim().max(32).optional().default(''),
  birth_date: z.string().trim().max(20).optional().default(''),
  address_line: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(60).optional().default(''),
  postal_code: z.string().trim().max(24).optional().default(''),
  country: z.string().trim().max(80).optional().default('Brasil'),
  language: z.string().trim().max(20).optional().default('pt-BR'),
  timezone: z.string().trim().max(60).optional().default('America/Sao_Paulo'),
  billing_name: z.string().trim().max(140).optional().default(''),
  billing_tax_id: z.string().trim().max(32).optional().default(''),
  billing_address: z.string().trim().max(240).optional().default(''),
  preferences: z
    .object({
      email_notifications: z.boolean(),
      in_app_notifications: z.boolean(),
      billing_alerts: z.boolean(),
      renewal_notices: z.boolean(),
      payment_failed_alerts: z.boolean(),
      product_updates: z.boolean(),
      marketing_emails: z.boolean(),
      cookie_analytics: z.boolean(),
    })
    .optional(),
});

export const updateAccountProfile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateProfileSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAccountAssurance(context);
    const userId = context.userId;
    const admin = createServiceClient();

    const { data: savedProfile, error: profileErr } = await admin
      .from('company_profiles')
      .update({
        full_name: data.full_name,
        company_name: data.company_name,
        company_segment: data.company_segment,
        company_size: data.company_size,
        company_website: data.company_website || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId).select('id').maybeSingle();

    if (profileErr || savedProfile?.id !== userId) {
      return { ok: false as const, message: 'Não foi possível salvar os dados principais do perfil.' };
    }

    const detailsPayload = {
      user_id: userId,
      avatar_url: data.avatar_url,
      display_name: data.display_name || data.full_name,
      phone: data.phone,
      tax_id: data.tax_id,
      birth_date: data.birth_date,
      address_line: data.address_line,
      city: data.city,
      state: data.state,
      postal_code: data.postal_code,
      country: data.country,
      language: data.language,
      timezone: data.timezone,
      billing_name: data.billing_name,
      billing_tax_id: data.billing_tax_id,
      billing_address: data.billing_address,
      referral_code: buildReferralCode(userId),
      preferences: data.preferences ?? DEFAULT_ACCOUNT_PREFERENCES,
      updated_at: new Date().toISOString(),
    };

    // The optional legacy table may be absent; metadata is its compatibility store.
    // Do not report success when a real write fails, or overwrite unrelated metadata keys.
    const detailsResult = await admin
      .from('user_account_details' as never)
      .upsert(detailsPayload as never, { onConflict: 'user_id' });
    const detailsErrorCode = (detailsResult.error as { code?: string } | null)?.code;
    if (detailsResult.error && detailsErrorCode !== '42P01' && detailsErrorCode !== 'PGRST205') {
      return { ok: false as const, message: 'Dados principais salvos, mas não foi possível salvar os dados complementares. Tente novamente.' };
    }

    const { error: metadataError } = await admin.auth.admin.updateUserById(userId, {
      user_metadata: { account_details: detailsPayload },
    });
    if (metadataError) {
      return { ok: false as const, message: 'Não foi possível confirmar a sincronização dos dados complementares. Tente novamente.' };
    }

    const { error: auditError } = await admin.from('subscription_events').insert({
      profile_id: userId,
      actor_id: userId,
      event: 'profile_updated',
      detail: 'Perfil e preferências atualizados pelo usuário.',
    });
    if (auditError) console.warn('[account-center] profile history unavailable');

    return { ok: true as const };
  });

const billingPortalSchema = z.object({
  returnOrigin: z.string().url(),
});

export const createStripeBillingPortalSession = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => billingPortalSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAccountAssurance(context);
    const userId = context.userId;
    const secretKey = await loadStripeSecretKey();
    if (!secretKey) {
      return { ok: false as const, message: 'Stripe ainda não está configurado no Admin (aba APIs).' };
    }

    const admin = createServiceClient();
    const [{ data: profile }, { data: authData }] = await Promise.all([
      admin.from('company_profiles').select('payment_customer_id, full_name').eq('id', userId).maybeSingle(),
      admin.auth.admin.getUserById(userId),
    ]);

    let customerId = profile?.payment_customer_id ?? null;
    const email = authData?.user?.email;

    if (!customerId && email) {
      const existing = await stripeGet<{ data?: Array<{ id: string }> }>(
        secretKey,
        `/customers?email=${encodeURIComponent(email)}&limit=1`,
      );
      customerId = existing?.data?.[0]?.id ?? null;

      if (!customerId) {
        const createResp = await fetch('https://api.stripe.com/v1/customers', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            email,
            name: profile?.full_name ?? email,
            'metadata[user_id]': userId,
          }).toString(),
          signal: AbortSignal.timeout(10000),
        });
        if (createResp.ok) {
          const created = (await createResp.json()) as { id?: string };
          customerId = created.id ?? null;
        }
      }

      if (customerId) {
        await admin
          .from('company_profiles')
          .update({ payment_customer_id: customerId, payment_provider: 'stripe' })
          .eq('id', userId);
      }
    }

    if (!customerId) {
      return { ok: false as const, message: 'Não foi possível localizar ou criar seu cadastro financeiro no Stripe.' };
    }

    const origin = sanitizeReturnOrigin(data.returnOrigin);
    const resp = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        customer: customerId,
        return_url: `${origin}/space?view=account`,
      }).toString(),
      signal: AbortSignal.timeout(10000),
    });

    if (!resp.ok) {
      return {
        ok: false as const,
        message: 'Ative o Customer Portal no painel do Stripe (Settings → Billing → Customer portal) para gerenciar cartões e assinaturas.',
      };
    }

    const portal = (await resp.json()) as { url?: string };
    if (!portal.url) {
      return { ok: false as const, message: 'Resposta inválida do Portal Stripe.' };
    }
    return { ok: true as const, url: portal.url };
  });

const planCheckoutSchema = z.object({
  planId: z.enum(['essential', 'scale', 'enterprise']),
  interval: z.enum(['month', 'year']),
  returnOrigin: z.string().url(),
});

export const createPlanUpgradeCheckoutSession = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => planCheckoutSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAccountAssurance(context);
    const {readDynamicPricingCatalog}=await import('@/lib/billing/plans-store.server');
    const catalog=await readDynamicPricingCatalog(true);
    if(catalog.paymentConfig.officialGateway!=='stripe'&&!catalog.paymentConfig.stripeFallbackEnabled) return {ok:false as const,message:'Use Mercado Pago para contratar seu plano.'};
    const plan=catalog.plans.find(p=>p.id===data.planId&&p.status==='active'&&p.billingType==='subscription');
    if(!plan)return {ok:false as const,message:'Plano inválido.'};

    const secretKey = await loadStripeSecretKey();
    if (!secretKey) {
      return { ok: false as const, message: 'Stripe ainda não está configurado no Admin (aba APIs).' };
    }

    const userId = context.userId;
    const email = typeof context.claims?.email === 'string' ? context.claims.email : undefined;
    const origin = sanitizeReturnOrigin(data.returnOrigin);
    const unitAmount = data.interval === 'year' ? plan.annualPriceBrl * 12 * 100 : plan.monthlyPriceBrl * 100;

    const params = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price_data][currency]': 'brl',
      'line_items[0][price_data][product_data][name]': `Clauthor · Plano ${plan.name} (${data.interval === 'year' ? 'Anual' : 'Mensal'})`,
      'line_items[0][price_data][product_data][description]': plan.tagline,
      'line_items[0][price_data][unit_amount]': String(Math.round(unitAmount)),
      'line_items[0][price_data][recurring][interval]': data.interval,
      'line_items[0][quantity]': '1',
      success_url: `${origin}/space?view=account&checkout=plan_success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/space?view=account&checkout=cancel`,
      client_reference_id: userId,
      'metadata[user_id]': userId,
      'metadata[plan_id]': plan.id,
      'metadata[kind]': 'plan_upgrade',
      'subscription_data[metadata][user_id]': userId,
      'subscription_data[metadata][plan_id]': plan.id,
      'subscription_data[metadata][kind]': 'plan_upgrade',
    });
    if (email) params.set('customer_email', email);

    const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
      signal: AbortSignal.timeout(12000),
    });

    if (!resp.ok) {
      return { ok: false as const, message: 'Não foi possível iniciar a assinatura do plano no Stripe.' };
    }
    const session = (await resp.json()) as { url?: string };
    if (!session.url) return { ok: false as const, message: 'Resposta inválida do Stripe.' };
    return { ok: true as const, checkoutUrl: session.url };
  });

export const exportPersonalDataLgpd = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAccountAssurance(context);
    const userId = context.userId;
    const admin = createServiceClient();

    const [authRes, profileRes, subsRes, runsRes, ticketsRes, legalRes, eventsRes, reelsKitRes, reelsRes, videosRes, squadRunsRes] = await Promise.all([
      admin.auth.admin.getUserById(userId),
      admin.from('company_profiles').select('*').eq('id', userId).maybeSingle(),
      admin.from('user_squad_subscriptions').select('*').eq('user_id', userId),
      admin.from('agent_runs').select('id, agent_slug, status, tokens_used, created_at').eq('user_id', userId).limit(500),
      admin.from('support_tickets').select('*').eq('user_id', userId),
      admin.from('legal_acceptances').select('*').eq('user_id', userId),
      admin.from('subscription_events').select('*').eq('profile_id', userId),
      admin.from('reels_brand_kits').select('*').eq('user_id', userId),
      admin.from('reels_projects').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(500),
      admin.from('video_generations').select('id,campaign_id,created_at,duration_seconds,credits_cost,status,updated_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(500),
      admin.from('squad_runs').select('id,status,created_at,request_text,final_output,total_tokens').eq('user_id', userId).order('created_at', { ascending: false }).limit(500),
    ]);

    if (authRes.error || authRes.data?.user?.id !== userId || profileRes.error ||
        subsRes.error || runsRes.error || ticketsRes.error || legalRes.error || eventsRes.error ||
        reelsKitRes.error || reelsRes.error || videosRes.error || squadRunsRes.error) {
      throw new Error('account_export_unavailable');
    }

    return {
      ok: true as const,
      exportedAt: new Date().toISOString(),
      scope: 'Dados principais, registros recentes de uso e projetos Reels. Não inclui arquivos binários, Brand Studio completo, Base de Conhecimento ou arquivos locais de conversas. Solicite uma exportação complementar pelo Suporte.',
      data: {
        account: {
          id: userId,
          email: authRes.data?.user?.email ?? null,
          created_at: authRes.data?.user?.created_at ?? null,
          last_sign_in_at: authRes.data?.user?.last_sign_in_at ?? null,
          account_details: authRes.data?.user?.user_metadata?.account_details ?? null,
          chat_continuity: authRes.data?.user?.user_metadata?.clauthor_continuity ?? null,
        },
        profile: profileRes.data ?? null,
        subscriptions: subsRes.data ?? [],
        usage_runs: runsRes.data ?? [],
        support_tickets: ticketsRes.data ?? [],
        legal_acceptances: legalRes.data ?? [],
        timeline_events: eventsRes.data ?? [],
        reels_brand_kit: reelsKitRes.data ?? [],
        reels_projects: reelsRes.data ?? [],
        video_history: videosRes.data ?? [],
        squad_runs: squadRunsRes.data ?? [],
      },
    };
  });

const deletionSchema = z.object({
  confirmation: z.literal('EXCLUIR MINHA CONTA'),
  reason: z.string().trim().max(500).optional().default(''),
});

export const requestAccountDeletionLgpd = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => deletionSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAccountAssurance(context);
    const userId = context.userId;
    const admin = createServiceClient();

    const { data: ticket, error: ticketError } = await admin.from('support_tickets').insert({
      user_id: userId,
      subject: '[LGPD] Solicitação de exclusão de conta',
      message: `O usuário confirmou a solicitação de exclusão definitiva da conta.${data.reason ? `\nMotivo: ${data.reason}` : ''}`,
      priority: 'high',
      status: 'open',
    }).select('id').single();
    if (ticketError || !ticket) {
      return { ok: false as const, message: 'Não foi possível registrar a solicitação de exclusão. Tente novamente.' };
    }

    const { error: auditError } = await admin.from('subscription_events').insert({
      profile_id: userId,
      actor_id: userId,
      event: 'lgpd_deletion_requested',
      detail: 'Solicitação de exclusão de conta registrada conforme LGPD.',
    });
    if (auditError) console.warn('[account-center] deletion history unavailable');

    return {
      ok: true as const,
      message: 'Solicitação LGPD registrada com prioridade alta. Acompanhe o chamado na aba Suporte; a exclusão não é imediata.',
    };
  });

const supportTicketSchema = z.object({
  category: z.string().trim().min(2).max(60),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(3000),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
});

export const createAccountSupportTicket = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => supportTicketSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAccountAssurance(context);
    const userId = context.userId;
    const admin = createServiceClient();

    const { data: inserted, error } = await admin
      .from('support_tickets')
      .insert({
        user_id: userId,
        subject: `[${data.category}] ${data.subject}`,
        message: data.message,
        priority: data.priority,
        status: 'open',
      })
      .select('id, subject, message, status, priority, response, responded_at, created_at, updated_at')
      .single();

    if (error || !inserted) {
      return { ok: false as const, message: 'Não foi possível abrir o chamado agora.' };
    }
    return { ok: true as const, ticket: inserted };
  });

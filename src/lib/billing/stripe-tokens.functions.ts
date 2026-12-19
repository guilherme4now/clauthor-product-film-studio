import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { productSquads } from '@/lib/product-squads-data';
import { readDynamicPricingCatalog } from './plans-store.server';
import { applyBillingDelta } from './atomic-billing.server';
import { invalidateSubscriptionStatusCache } from '@/lib/ai/usage-guard.server';
import { TOKEN_PACKS, VIDEO_CREDIT_PACKS } from './token-packs';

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
    if (!isTrusted) return fallback;
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return fallback;
  }
}

function getAuthenticatedUser(context: { userId: string; claims?: Record<string, unknown> }): {
  id: string;
  email?: string;
} {
  const email = typeof context.claims?.email === 'string' ? context.claims.email : undefined;
  return { id: context.userId, email };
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

const checkoutSchema = z.object({
  packId: z.enum(['pack-1m', 'pack-2m', 'pack-5m', 'pack-10m']),
  returnOrigin: z.string().url(),
});

export const createTokenCheckoutSession = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => checkoutSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { readAlbumLaunchRestricted } = await import('@/lib/auth/tester-access.server');
    if (await readAlbumLaunchRestricted(context.userId)) return {ok:false as const, notConfigured:true,message:'Planos e pacotes extras em breve.'};
    const { readAlbumOnlyAccess } = await import('./album-only-access.server');
    if (await readAlbumOnlyAccess(context.userId)) return {ok:false as const, notConfigured:true,message:'Compre outro álbum ou faça upgrade pelo Mercado Pago.'};
    const { paymentConfig } = await readDynamicPricingCatalog(true);
    if (paymentConfig.officialGateway !== 'stripe' && !paymentConfig.stripeFallbackEnabled) return {ok:false as const,notConfigured:true,message:'O Clauthor utiliza Mercado Pago. Escolha Pix ou cartão.'};
    const pack = TOKEN_PACKS.find((p) => p.id === data.packId);
    if (!pack) {
      return { ok: false as const, notConfigured: false, message: 'Pacote inválido.' };
    }

    const secretKey = await loadStripeSecretKey();
    if (!secretKey) {
      return {
        ok: false as const,
        notConfigured: true,
        message: 'Stripe ainda não foi configurado no Admin (aba APIs). Configure a Secret Key para habilitar o checkout.',
      };
    }

    const user = getAuthenticatedUser(context);
    const origin = sanitizeReturnOrigin(data.returnOrigin);
    const params = new URLSearchParams({
      mode: 'payment',
      'line_items[0][price_data][currency]': 'brl',
      'line_items[0][price_data][product_data][name]': `Clauthor · ${pack.label}`,
      'line_items[0][price_data][product_data][description]': `${pack.tokens.toLocaleString('pt-BR')} tokens para uso nos agentes de IA`,
      'line_items[0][price_data][unit_amount]': String(pack.priceBrl * 100),
      'line_items[0][quantity]': '1',
      success_url: `${origin}/space?view=account&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/space?view=account&checkout=cancel`,
      client_reference_id: user.id,
      'metadata[user_id]': user.id,
      'metadata[pack_id]': pack.id,
      'metadata[tokens]': String(pack.tokens),
    });
    if (user.email) params.set('customer_email', user.email);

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
      return {
        ok: false as const,
        notConfigured: false,
        message: 'Não foi possível iniciar o checkout no Stripe. Confira a chave configurada no Admin.',
      };
    }

    const session = (await resp.json()) as { url?: string };
    if (!session.url) {
      return { ok: false as const, notConfigured: false, message: 'Resposta inválida do Stripe.' };
    }

    return { ok: true as const, checkoutUrl: session.url };
  });

const verifySchema = z.object({
  sessionId: z.string().min(8).max(200),
});

export const verifyStripeCheckoutAndCredit = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => verifySchema.parse(input))
  .handler(async ({ data, context }) => {
    const user = getAuthenticatedUser(context);
    const secretKey = await loadStripeSecretKey();
    if (!secretKey) {
      return { ok: false as const, message: 'Stripe não configurado.' };
    }

    const resp = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(data.sessionId)}`,
      {
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!resp.ok) {
      return { ok: false as const, message: 'Não foi possível validar o pagamento no Stripe.' };
    }

    const session = (await resp.json()) as {
      id: string;
      payment_status?: string;
      metadata?: { user_id?: string; pack_id?: string; tokens?: string };
    };

    if (session.payment_status !== 'paid') {
      return { ok: false as const, message: 'Pagamento ainda não confirmado pelo Stripe.' };
    }

    if (session.metadata?.user_id !== user.id) {
      return { ok: false as const, message: 'Sessão de pagamento não pertence a esta conta.' };
    }

    const tokensToAdd = Number(session.metadata?.tokens ?? 0);
    if (!Number.isFinite(tokensToAdd) || tokensToAdd <= 0) {
      return { ok: false as const, message: 'Quantidade de tokens inválida.' };
    }

    try {
      const result = await applyBillingDelta({userId:user.id,event:'stripe_token_purchase',detail:session.id,tokens:tokensToAdd,activate:true});
      invalidateSubscriptionStatusCache(user.id);
      return { ok:true as const, alreadyCredited:result.duplicate,tokensAdded:result.duplicate?0:tokensToAdd,newLimit:result.tokensLimit };
    } catch { return { ok:false as const,message:'Pagamento confirmado. Não foi possível atualizar o saldo; tente novamente.' }; }
  });

const videoCreditsCheckoutSchema = z.object({
  packId: z.enum(['credits-5', 'credits-15', 'credits-30', 'credits-60']),
  returnOrigin: z.string().url(),
});

export const createVideoCreditsCheckoutSession = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => videoCreditsCheckoutSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { readAlbumLaunchRestricted } = await import('@/lib/auth/tester-access.server');
    if (await readAlbumLaunchRestricted(context.userId)) return {ok:false as const, notConfigured:true,message:'Planos e pacotes extras em breve.'};
    const { readAlbumOnlyAccess } = await import('./album-only-access.server');
    if (await readAlbumOnlyAccess(context.userId)) return {ok:false as const, notConfigured:true,message:'Compre outro álbum ou faça upgrade pelo Mercado Pago.'};
    const { paymentConfig } = await readDynamicPricingCatalog(true);
    if (paymentConfig.officialGateway !== 'stripe' && !paymentConfig.stripeFallbackEnabled) return {ok:false as const,notConfigured:true,message:'O Clauthor utiliza Mercado Pago. Escolha Pix ou cartão.'};
    const pack = VIDEO_CREDIT_PACKS.find((p) => p.id === data.packId);
    if (!pack) {
      return { ok: false as const, notConfigured: false, message: 'Pacote de créditos inválido.' };
    }

    const secretKey = await loadStripeSecretKey();
    if (!secretKey) {
      return {
        ok: false as const,
        notConfigured: true,
        message: 'Stripe ainda não foi configurado no Admin (aba APIs). Configure a Secret Key para habilitar o checkout.',
      };
    }

    const user = getAuthenticatedUser(context);
    const origin = sanitizeReturnOrigin(data.returnOrigin);
    const params = new URLSearchParams({
      mode: 'payment',
      'line_items[0][price_data][currency]': 'brl',
      'line_items[0][price_data][product_data][name]': `Clauthor · ${pack.label}`,
      'line_items[0][price_data][product_data][description]': `${pack.credits} créditos de vídeo para animar fotos do álbum (2 créditos) e gerar vídeos Influencer IA (3 créditos)`,
      'line_items[0][price_data][unit_amount]': String(pack.priceBrl * 100),
      'line_items[0][quantity]': '1',
      success_url: `${origin}/space?view=account&checkout=credits_success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/space?view=account&checkout=cancel`,
      client_reference_id: user.id,
      'metadata[user_id]': user.id,
      'metadata[pack_id]': pack.id,
      'metadata[credits]': String(pack.credits),
      'metadata[kind]': 'video_credits',
    });
    if (user.email) params.set('customer_email', user.email);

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
      return {
        ok: false as const,
        notConfigured: false,
        message: 'Não foi possível iniciar o checkout no Stripe. Confira a chave configurada no Admin.',
      };
    }

    const session = (await resp.json()) as { url?: string };
    if (!session.url) {
      return { ok: false as const, notConfigured: false, message: 'Resposta inválida do Stripe.' };
    }

    return { ok: true as const, checkoutUrl: session.url };
  });

export const verifyVideoCreditsCheckoutAndCredit = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => verifySchema.parse(input))
  .handler(async ({ data, context }) => {
    const user = getAuthenticatedUser(context);
    const secretKey = await loadStripeSecretKey();
    if (!secretKey) {
      return { ok: false as const, message: 'Stripe não configurado.' };
    }

    const resp = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(data.sessionId)}`,
      {
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!resp.ok) {
      return { ok: false as const, message: 'Não foi possível validar o pagamento no Stripe.' };
    }

    const session = (await resp.json()) as {
      id: string;
      payment_status?: string;
      metadata?: { user_id?: string; pack_id?: string; credits?: string; kind?: string };
    };

    if (session.payment_status !== 'paid') {
      return { ok: false as const, message: 'Pagamento ainda não confirmado pelo Stripe.' };
    }

    if (session.metadata?.user_id !== user.id || session.metadata?.kind !== 'video_credits') {
      return { ok: false as const, message: 'Sessão de pagamento inválida para esta conta.' };
    }

    const creditsToAdd = Number(session.metadata?.credits ?? 0);
    if (!Number.isFinite(creditsToAdd) || creditsToAdd <= 0) {
      return { ok: false as const, message: 'Quantidade de créditos inválida.' };
    }

    try {
      const result = await applyBillingDelta({userId:user.id,event:'stripe_video_credits_purchase',detail:session.id,credits:creditsToAdd,activate:true});
      invalidateSubscriptionStatusCache(user.id);
      return {ok:true as const,alreadyCredited:result.duplicate,creditsAdded:result.duplicate?0:creditsToAdd,newCredits:result.credits};
    } catch { return {ok:false as const,message:'Pagamento confirmado. Não foi possível atualizar o saldo; tente novamente.'}; }
  });

const grantSchema = z.object({
  targetUserId: z.string().uuid(),
  tokensAmount: z.number().int().min(100_000).max(50_000_000),
});

export const grantUserTokens = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => grantSchema.parse(input))
  .handler(async ({ data, context }) => {
    const callerUser = getAuthenticatedUser(context);
    const admin = createServiceClient();
    const { data: adminRole } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', callerUser.id)
      .eq('role', 'admin')
      .maybeSingle();

    if (!adminRole) {
      throw new Error('Not authorized');
    }

    try {
      const result = await applyBillingDelta({ userId:data.targetUserId,actorId:callerUser.id,event:'admin_token_grant',detail:`+${data.tokensAmount} tokens · ${crypto.randomUUID()}`,tokens:data.tokensAmount });
      return {ok:true as const,newLimit:result.tokensLimit};
    } catch { return {ok:false as const,message:'Não foi possível distribuir os tokens.'}; }
  });

const teamCheckoutSchema = z.object({
  squadId: z.string().min(2).max(100),
  squadName: z.string().min(2).max(120).optional(),
  priceBrl: z.number().min(1).max(50_000).optional(),
  returnOrigin: z.string().url(),
});

export const createTeamUpgradeCheckoutSession = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => teamCheckoutSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { readAlbumLaunchRestricted } = await import('@/lib/auth/tester-access.server');
    if (await readAlbumLaunchRestricted(context.userId)) return {ok:false as const, notConfigured:true,message:'Planos e pacotes extras em breve.'};
    const { readAlbumOnlyAccess } = await import('./album-only-access.server');
    if (await readAlbumOnlyAccess(context.userId)) return {ok:false as const, notConfigured:true,message:'Compre outro álbum ou faça upgrade pelo Mercado Pago.'};
    const { paymentConfig } = await readDynamicPricingCatalog(true);
    if (paymentConfig.officialGateway !== 'stripe' && !paymentConfig.stripeFallbackEnabled) return {ok:false as const,notConfigured:true,message:'O Clauthor utiliza Mercado Pago. Escolha Pix ou cartão.'};
    // Authoritative server-side price lookup — never trust client-supplied prices
    const team = productSquads.find((t) => t.id === data.squadId);
    if (!team || team.comingSoon || !team.price || team.price <= 0) {
      return {
        ok: false as const,
        notConfigured: false,
        message: 'Time indisponível para contratação neste momento.',
      };
    }

    const secretKey = await loadStripeSecretKey();
    if (!secretKey) {
      return {
        ok: false as const,
        notConfigured: true,
        message: 'Stripe ainda não configurado no Admin (aba APIs). Configure a Secret Key para habilitar upgrades.',
      };
    }

    const user = getAuthenticatedUser(context);
    const origin = sanitizeReturnOrigin(data.returnOrigin);
    const authoritativeName = team.name || data.squadName || team.id;
    const authoritativePriceBrl = team.price;

    const params = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price_data][currency]': 'brl',
      'line_items[0][price_data][product_data][name]': `Clauthor · ${authoritativeName}`,
      'line_items[0][price_data][product_data][description]': 'Assinatura mensal do time de agentes de IA',
      'line_items[0][price_data][unit_amount]': String(Math.round(authoritativePriceBrl * 100)),
      'line_items[0][price_data][recurring][interval]': 'month',
      'line_items[0][quantity]': '1',
      success_url: `${origin}/space?view=agents&checkout=team_success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/space?view=agents&checkout=cancel`,
      client_reference_id: user.id,
      'metadata[user_id]': user.id,
      'metadata[squad_id]': team.id,
      'metadata[squad_name]': authoritativeName,
      'metadata[kind]': 'team_upgrade',
    });
    if (user.email) params.set('customer_email', user.email);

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
      return {
        ok: false as const,
        notConfigured: false,
        message: 'Não foi possível iniciar o checkout do time no Stripe.',
      };
    }

    const session = (await resp.json()) as { url?: string };
    if (!session.url) {
      return { ok: false as const, notConfigured: false, message: 'Resposta inválida do Stripe.' };
    }

    return { ok: true as const, checkoutUrl: session.url };
  });

export const verifyTeamUpgradeAndActivate = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => verifySchema.parse(input))
  .handler(async ({ data, context }) => {
    const user = getAuthenticatedUser(context);
    const secretKey = await loadStripeSecretKey();
    if (!secretKey) return { ok: false as const, message: 'Stripe não configurado.' };

    const resp = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(data.sessionId)}`,
      {
        headers: { Authorization: `Bearer ${secretKey}` },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!resp.ok) return { ok: false as const, message: 'Não foi possível validar o upgrade no Stripe.' };

    const session = (await resp.json()) as {
      id: string;
      payment_status?: string;
      metadata?: { user_id?: string; squad_id?: string; squad_name?: string; kind?: string };
    };

    if (session.payment_status !== 'paid') {
      return { ok: false as const, message: 'Pagamento ainda não confirmado pelo Stripe.' };
    }
    if (session.metadata?.user_id !== user.id || !session.metadata?.squad_id) {
      return { ok: false as const, message: 'Sessão de upgrade inválida para esta conta.' };
    }

    const admin = createServiceClient();
    const squadId = session.metadata.squad_id;
    const squadName = session.metadata.squad_name || squadId;

    const { data: existingEvent } = await admin
      .from('subscription_events')
      .select('id')
      .eq('event', 'stripe_team_upgrade')
      .eq('detail', session.id)
      .maybeSingle();

    if (!existingEvent) {
      await admin.from('user_squad_subscriptions').upsert(
        {
          user_id: user.id,
          squad_id: squadId,
          squad_name: squadName,
          status: 'active',
          plan: 'paid',
        },
        { onConflict: 'user_id,squad_id' },
      );

      await admin.from('subscription_events').insert({
        profile_id: user.id,
        actor_id: user.id,
        event: 'stripe_team_upgrade',
        detail: session.id,
      });
    }

    return { ok: true as const, squadName };
  });

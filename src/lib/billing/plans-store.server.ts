import { normalizeAlbumTestPricing, selectAlbumPrice, type AlbumTestPricing } from './album-test-pricing';
import { TOKEN_PACKS, VIDEO_CREDIT_PACKS } from './token-packs';
import { createServiceClient } from '@/lib/backend/clients.server';
import { storageProvider } from '@/lib/ai/providers.server';
import {
  GLOBAL_PLANS,
  SINGLE_ALBUM_OFFER,
  type GlobalPlanSpec,
  type SingleAlbumOffer,
} from './pricing-catalog';
import {
  ECOSYSTEM_ADDON_PACKS,
  resolveMpStoreItem,
  type MpStoreGrant,
  type MpStoreItem,
} from './mp-store-catalog';

export type PlanBillingType = 'subscription' | 'one_time' | 'custom_enterprise';
export type PlanVisibilityStatus = 'active' | 'coming_soon' | 'hidden';
export type PaymentGatewayId = 'mercado_pago' | 'stripe';
export type PaymentMethodOption = 'pix' | 'card';

export interface DynamicPaymentConfig {
  officialGateway: PaymentGatewayId;
  pixEnabled: boolean;
  cardEnabled: boolean;
  subscriptionEnabled: boolean;
  stripeFallbackEnabled: boolean;
  statementDescriptor: string;
}

export interface DynamicEcosystemAddon {
  id: string;
  label: string;
  description: string;
  priceBrl: number;
  tokens: number;
  credits: number;
  billingCycle: 'monthly' | 'one_time';
  active: boolean;
  badge?: string;
  paymentGateway: PaymentGatewayId;
  allowedMethods: PaymentMethodOption[];
  isBuiltIn?: boolean;
  sortOrder: number;
}

export interface DynamicPlanSpec {
  id: string;
  name: string;
  studioName: string;
  tagline: string;
  billingType: PlanBillingType;
  monthlyPriceBrl: number;
  annualPriceBrl: number;
  /** Optional label like "Sob consulta" for custom Enterprise tiers */
  customPriceLabel?: string;
  tokensLimit: number;
  approxPhotos: number;
  creditsIncluded: number;
  approxAlbumVideos: number;
  approxInfluencerVideos: number;
  highlighted?: boolean;
  status: PlanVisibilityStatus;
  badge?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  paymentGateway?: PaymentGatewayId;
  allowedMethods?: PaymentMethodOption[];
  stripeMonthlyPriceId?: string;
  stripeAnnualPriceId?: string;
  features: string[];
  studioFeatures: string[];
  isBuiltIn?: boolean;
  sortOrder: number;
}

export interface DynamicSingleAlbumOffer {
  id: string;
  postsCount: number;
  priceBrl: number;
  installmentsCount: number;
  title: string;
  badge: string;
  description: string;
  ctaLabel: string;
}

export interface DynamicPricingCatalog {
  version: number;
  updatedAt: string;
  paymentConfig: DynamicPaymentConfig;
  singleAlbumOffer: DynamicSingleAlbumOffer;
  albumTestPricing: AlbumTestPricing;
  packPrices: Record<string, number>;
  plans: DynamicPlanSpec[];
  ecosystemAddons: DynamicEcosystemAddon[];
}

const CATALOG_PATH = 'system/billing/plans-catalog.json';

export const DEFAULT_PAYMENT_CONFIG: DynamicPaymentConfig = {
  officialGateway: 'mercado_pago',
  pixEnabled: true,
  cardEnabled: true,
  subscriptionEnabled: true,
  stripeFallbackEnabled: false,
  statementDescriptor: 'CLAUTHOR',
};

const ADDON_DESCRIPTIONS: Record<string, { description: string; badge?: string }> = {
  'site-publish-49': {
    description: 'Site no ar em subdomínio + domínio próprio (DNS/SSL) + CRM de leads capturados.',
    badge: 'Mais vendido',
  },
  'crm-funnel': {
    description: 'CRM Kanban completo + captura automática de leads do site + alertas no WhatsApp.',
  },
  'prospecting-wa': {
    description: 'Prospecção ativa + atendimento e follow-up automatizado com IA no WhatsApp.',
  },
  'erp-finance': {
    description: 'Mini-ERP com fluxo de caixa, contas a pagar/receber e baixa automática do CRM.',
  },
  'ecosystem-combo': {
    description: 'Todos os módulos liberados (Site + CRM + Prospecção + ERP) + 1,5M tokens + 3 créditos de vídeo.',
    badge: 'Melhor custo-benefício',
  },
};

export function buildDefaultEcosystemAddons(): DynamicEcosystemAddon[] {
  return ECOSYSTEM_ADDON_PACKS.map((pack, idx) => ({
    id: pack.id,
    label: pack.label,
    description: ADDON_DESCRIPTIONS[pack.id]?.description ?? pack.label,
    priceBrl: pack.priceBrl,
    tokens: pack.tokens,
    credits: pack.credits,
    billingCycle: 'monthly',
    active: true,
    badge: ADDON_DESCRIPTIONS[pack.id]?.badge,
    paymentGateway: 'mercado_pago',
    allowedMethods: ['pix', 'card'],
    isBuiltIn: true,
    sortOrder: (idx + 1) * 10,
  }));
}

function toDynamicPlan(plan: GlobalPlanSpec, idx: number): DynamicPlanSpec {
  return {
    id: plan.id,
    name: plan.name,
    studioName: plan.studioName,
    tagline: plan.tagline,
    billingType: 'subscription',
    monthlyPriceBrl: plan.monthlyPriceBrl,
    annualPriceBrl: plan.annualPriceBrl,
    tokensLimit: plan.tokensLimit,
    approxPhotos: plan.approxPhotos,
    creditsIncluded: plan.creditsIncluded,
    approxAlbumVideos: plan.approxAlbumVideos,
    approxInfluencerVideos: plan.approxInfluencerVideos,
    highlighted: plan.highlighted,
    status: 'active',
    badge: plan.highlighted ? 'Mais escolhido' : undefined,
    paymentGateway: 'mercado_pago',
    allowedMethods: ['pix', 'card'],
    features: [...plan.features],
    studioFeatures: [...plan.studioFeatures],
    isBuiltIn: true,
    sortOrder: (idx + 1) * 10,
  };
}

export function buildDefaultPricingCatalog(): DynamicPricingCatalog {
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    paymentConfig: { ...DEFAULT_PAYMENT_CONFIG },
    singleAlbumOffer: {
      id: SINGLE_ALBUM_OFFER.id,
      postsCount: SINGLE_ALBUM_OFFER.postsCount,
      priceBrl: SINGLE_ALBUM_OFFER.priceBrl,
      installmentsCount: SINGLE_ALBUM_OFFER.installmentsCount,
      title: SINGLE_ALBUM_OFFER.title,
      badge: SINGLE_ALBUM_OFFER.badge,
      description: SINGLE_ALBUM_OFFER.description,
      ctaLabel: SINGLE_ALBUM_OFFER.ctaLabel,
    },
    albumTestPricing: normalizeAlbumTestPricing(),
    packPrices: Object.fromEntries([...TOKEN_PACKS, ...VIDEO_CREDIT_PACKS].map(p => [p.id, p.priceBrl])),
    plans: GLOBAL_PLANS.map(toDynamicPlan),
    ecosystemAddons: buildDefaultEcosystemAddons(),
  };
}

export function formatSingleAlbumOffer(offer: DynamicSingleAlbumOffer): SingleAlbumOffer {
  const priceBrl = Math.max(1, Number(offer.priceBrl) || SINGLE_ALBUM_OFFER.priceBrl);
  const postsCount = Math.max(1, Math.round(Number(offer.postsCount) || SINGLE_ALBUM_OFFER.postsCount));
  const installmentsCount = Math.max(1, Math.min(12, Math.round(Number(offer.installmentsCount) || 5)));
  const perPhoto = (priceBrl / postsCount).toFixed(2).replace('.', ',');
  const priceFormatted = priceBrl.toFixed(2).replace('.', ',');
  const priceShort = Number.isInteger(priceBrl) ? String(priceBrl) : priceFormatted;

  return {
    id: offer.id || SINGLE_ALBUM_OFFER.id,
    postsCount,
    priceBrl,
    priceCents: Math.round(priceBrl * 100),
    installmentsCount,
    installmentPriceBrl: Number((priceBrl / installmentsCount).toFixed(2)),
    installmentLabel: `até ${installmentsCount}x no cartão (com juros)`,
    paymentMethod: 'pix',
    title: offer.title || `${postsCount} postagens prontas · R$ ${priceShort} à vista`,
    priceLabel: `R$ ${priceFormatted}`,
    badge:
      offer.badge ||
      `R$ ${perPhoto}/foto à vista · Pix ou até ${installmentsCount}x no cartão · Sem mensalidade`,
    description:
      offer.description ||
      `Libere seu álbum completo com ${postsCount} fotos de estúdio pagando R$ ${priceShort} à vista no Pix ou parcelado em até ${installmentsCount}x no cartão (com juros calculados pelo Mercado Pago).`,
    ctaLabel:
      offer.ctaLabel || `Liberar ${postsCount} postagens · R$ ${priceShort} à vista ou até ${installmentsCount}x`,
    highlights: [
      `${postsCount} fotos prontas para postar com qualidade de estúdio`,
      `Apenas R$ ${perPhoto} por foto à vista — sem assinatura nem renovação`,
      `Pix à vista (R$ ${priceFormatted}) ou parcelado em até ${installmentsCount}x no cartão pelo Mercado Pago`,
      'Continue exatamente de onde parou no seu álbum',
    ],
  };
}

const PRICING_CACHE_TTL_MS = 60_000;
let pricingCatalogCache: { catalog: DynamicPricingCatalog; expiresAt: number } | null = null;

export function invalidateDynamicPricingCache(): void {
  pricingCatalogCache = null;
}

export async function readDynamicPricingCatalog(strict = false): Promise<DynamicPricingCatalog> {
  if (!strict && pricingCatalogCache && Date.now() < pricingCatalogCache.expiresAt) {
    return pricingCatalogCache.catalog;
  }
  const defaults = buildDefaultPricingCatalog();
  try {
    let parsed: Partial<DynamicPricingCatalog>;
    if (strict) {
      const {data,error}=await createServiceClient().storage.from('squad-attachments').download(CATALOG_PATH);
      if(error){
        const code=String((error as {statusCode?:string|number;status?:number}).statusCode??(error as {status?:number}).status??'');
        if(code==='404'||/^object not found$/i.test(error.message)) return defaults;
        throw new Error('Catálogo indisponível. Tente novamente.');
      }
      if(!data) throw new Error('Catálogo indisponível.');
      parsed=JSON.parse(await data.text());
    } else parsed=await storageProvider.readJson<Partial<DynamicPricingCatalog>>(CATALOG_PATH,defaults);
    if (!parsed || !Array.isArray(parsed.plans) || parsed.plans.length === 0) {
      if(strict) throw new Error('Catálogo inválido.');
      return defaults;
    }

    // Merge built-in ecosystem add-ons if the stored JSON predates them
    const storedAddons = Array.isArray(parsed.ecosystemAddons) ? parsed.ecosystemAddons : [];
    const mergedAddons: DynamicEcosystemAddon[] = [...storedAddons];
    for (const defAddon of defaults.ecosystemAddons) {
      if (!mergedAddons.some((a) => a.id === defAddon.id)) {
        mergedAddons.push(defAddon);
      }
    }

    const resolved: DynamicPricingCatalog = {
      version: Math.max(parsed.version ?? 1, 2),
      updatedAt: parsed.updatedAt ?? defaults.updatedAt,
      paymentConfig: {
        ...DEFAULT_PAYMENT_CONFIG,
        ...(parsed.paymentConfig ?? {}),
      },
      singleAlbumOffer: {
        ...defaults.singleAlbumOffer,
        ...(parsed.singleAlbumOffer ?? {}),
      },
      albumTestPricing: normalizeAlbumTestPricing(parsed.albumTestPricing),
      packPrices: Object.fromEntries([...TOKEN_PACKS, ...VIDEO_CREDIT_PACKS].map(p => { const price = parsed.packPrices?.[p.id]; return [p.id, typeof price === 'number' && Number.isFinite(price) && price >= 1 && price <= 500_000 ? Math.round(price * 100) / 100 : p.priceBrl]; })),
      plans: [...parsed.plans]
        .map((p) => ({
          ...p,
          paymentGateway: p.paymentGateway ?? 'mercado_pago',
          allowedMethods: p.allowedMethods?.length ? p.allowedMethods : (['pix', 'card'] as PaymentMethodOption[]),
        }))
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
      ecosystemAddons: mergedAddons.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    };
    pricingCatalogCache = { catalog: resolved, expiresAt: Date.now() + PRICING_CACHE_TTL_MS };
    return resolved;
  } catch (error) {
    if(strict) throw error;
    return defaults;
  }
}

async function writeDynamicPricingCatalog(catalog: DynamicPricingCatalog): Promise<DynamicPricingCatalog> {
  const next: DynamicPricingCatalog = {
    ...catalog,
    version: 2,
    updatedAt: new Date().toISOString(),
    plans: [...catalog.plans].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    ecosystemAddons: [...catalog.ecosystemAddons].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
  };
  await storageProvider.writeJson(CATALOG_PATH, next);
  pricingCatalogCache = { catalog: next, expiresAt: Date.now() + PRICING_CACHE_TTL_MS };
  return next;
}

export function buildPlanPriceOverrides(catalog: DynamicPricingCatalog): {
  planPrices: Record<string, number>;
  singleAlbumPriceBrl: number;
} {
  const planPrices: Record<string, number> = {};
  for (const plan of catalog.plans) {
    if (Number.isFinite(plan.monthlyPriceBrl) && plan.monthlyPriceBrl >= 0) {
      planPrices[plan.id] = plan.monthlyPriceBrl;
    }
  }
  return {
    planPrices,
    singleAlbumPriceBrl: Math.max(
      1,
      Number(catalog.singleAlbumOffer.priceBrl) || SINGLE_ALBUM_OFFER.priceBrl,
    ),
  };
}

export async function upsertDynamicPlan(plan: DynamicPlanSpec): Promise<DynamicPricingCatalog> {
  const catalog = await readDynamicPricingCatalog(true);
  const normalizedId = plan.id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!normalizedId) throw new Error('ID do plano inválido.');

  const idx = catalog.plans.findIndex((p) => p.id === normalizedId);
  const sanitized: DynamicPlanSpec = {
    ...plan,
    id: normalizedId,
    name: plan.name.trim(),
    studioName: (plan.studioName || plan.name).trim(),
    tagline: plan.tagline.trim(),
    monthlyPriceBrl: Math.max(0, Number(plan.monthlyPriceBrl) || 0),
    annualPriceBrl: Math.max(0, Number(plan.annualPriceBrl) || 0),
    tokensLimit: Math.max(0, Math.round(Number(plan.tokensLimit) || 0)),
    approxPhotos: Math.max(0, Math.round(Number(plan.approxPhotos) || 0)),
    creditsIncluded: Math.max(0, Math.round(Number(plan.creditsIncluded) || 0)),
    approxAlbumVideos: Math.max(0, Math.round(Number(plan.approxAlbumVideos) || 0)),
    approxInfluencerVideos: Math.max(0, Math.round(Number(plan.approxInfluencerVideos) || 0)),
    features: plan.features.map((f) => f.trim()).filter(Boolean),
    studioFeatures: (plan.studioFeatures.length > 0 ? plan.studioFeatures : plan.features)
      .map((f) => f.trim())
      .filter(Boolean),
    isBuiltIn: idx >= 0 ? catalog.plans[idx]!.isBuiltIn : false,
    sortOrder: Number.isFinite(plan.sortOrder) ? plan.sortOrder : (catalog.plans.length + 1) * 10,
  };

  if (idx >= 0) {
    catalog.plans[idx] = sanitized;
  } else {
    catalog.plans.push(sanitized);
  }

  return writeDynamicPricingCatalog(catalog);
}

export async function deleteDynamicPlan(planId: string): Promise<DynamicPricingCatalog> {
  const catalog = await readDynamicPricingCatalog(true);
  const target = catalog.plans.find((p) => p.id === planId);
  if (!target) return catalog;
  if (target.isBuiltIn) {
    // Built-in core plans are hidden rather than permanently deleted so existing subscribers never break
    target.status = 'hidden';
  } else {
    catalog.plans = catalog.plans.filter((p) => p.id !== planId);
  }
  return writeDynamicPricingCatalog(catalog);
}

export async function updateDynamicSingleAlbumOffer(
  patch: Partial<DynamicSingleAlbumOffer>,
): Promise<DynamicPricingCatalog> {
  const catalog = await readDynamicPricingCatalog(true);
  const nextPrice =
    patch.priceBrl !== undefined
      ? Math.max(1, Number(patch.priceBrl) || SINGLE_ALBUM_OFFER.priceBrl)
      : catalog.singleAlbumOffer.priceBrl;
  const nextPosts =
    patch.postsCount !== undefined
      ? Math.max(1, Math.round(Number(patch.postsCount) || 15))
      : catalog.singleAlbumOffer.postsCount;
  const nextInstallments =
    patch.installmentsCount !== undefined
      ? Math.max(1, Math.min(12, Math.round(Number(patch.installmentsCount) || 5)))
      : catalog.singleAlbumOffer.installmentsCount;
  const priceShort = Number.isInteger(nextPrice)
    ? String(nextPrice)
    : nextPrice.toFixed(2).replace('.', ',');
  const perPhoto = (nextPrice / nextPosts).toFixed(2).replace('.', ',');

  catalog.singleAlbumOffer = {
    ...catalog.singleAlbumOffer,
    ...patch,
    priceBrl: nextPrice,
    postsCount: nextPosts,
    installmentsCount: nextInstallments,
    title: patch.title?.trim() || `${nextPosts} postagens prontas · R$ ${priceShort} à vista`,
    badge:
      patch.badge?.trim() ||
      `R$ ${perPhoto}/foto à vista · Pix ou até ${nextInstallments}x no cartão · Sem mensalidade`,
    description:
      patch.description?.trim() ||
      `Libere seu álbum completo com ${nextPosts} fotos de estúdio pagando R$ ${priceShort} à vista no Pix ou parcelado em até ${nextInstallments}x no cartão (com juros calculados pelo Mercado Pago).`,
    ctaLabel:
      patch.ctaLabel?.trim() ||
      `Liberar ${nextPosts} postagens · R$ ${priceShort} à vista ou até ${nextInstallments}x`,
  };

  return writeDynamicPricingCatalog(catalog);
}

export async function upsertDynamicEcosystemAddon(
  addon: DynamicEcosystemAddon,
): Promise<DynamicPricingCatalog> {
  const catalog = await readDynamicPricingCatalog(true);
  const normalizedId = addon.id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!normalizedId) throw new Error('ID do plano/add-on inválido.');

  const idx = catalog.ecosystemAddons.findIndex((a) => a.id === normalizedId);
  const methods: PaymentMethodOption[] =
    addon.allowedMethods && addon.allowedMethods.length > 0 ? addon.allowedMethods : ['pix', 'card'];

  const sanitized: DynamicEcosystemAddon = {
    ...addon,
    id: normalizedId,
    label: addon.label.trim(),
    description: (addon.description || addon.label).trim(),
    priceBrl: Math.max(1, Number(addon.priceBrl) || 49),
    tokens: Math.max(0, Math.round(Number(addon.tokens) || 0)),
    credits: Math.max(0, Math.round(Number(addon.credits) || 0)),
    billingCycle: addon.billingCycle === 'one_time' ? 'one_time' : 'monthly',
    active: addon.active !== false,
    badge: addon.badge?.trim() || undefined,
    paymentGateway: addon.paymentGateway === 'stripe' ? 'stripe' : 'mercado_pago',
    allowedMethods: methods,
    isBuiltIn: idx >= 0 ? catalog.ecosystemAddons[idx]!.isBuiltIn : false,
    sortOrder: Number.isFinite(addon.sortOrder)
      ? addon.sortOrder
      : (catalog.ecosystemAddons.length + 1) * 10,
  };

  if (idx >= 0) {
    catalog.ecosystemAddons[idx] = sanitized;
  } else {
    catalog.ecosystemAddons.push(sanitized);
  }

  return writeDynamicPricingCatalog(catalog);
}

export async function deleteDynamicEcosystemAddon(addonId: string): Promise<DynamicPricingCatalog> {
  const catalog = await readDynamicPricingCatalog(true);
  const target = catalog.ecosystemAddons.find((a) => a.id === addonId);
  if (!target) return catalog;
  if (target.isBuiltIn) {
    target.active = false;
  } else {
    catalog.ecosystemAddons = catalog.ecosystemAddons.filter((a) => a.id !== addonId);
  }
  return writeDynamicPricingCatalog(catalog);
}

export async function updateDynamicPaymentConfig(
  patch: Partial<DynamicPaymentConfig>,
): Promise<DynamicPricingCatalog> {
  const catalog = await readDynamicPricingCatalog(true);
  catalog.paymentConfig = {
    ...DEFAULT_PAYMENT_CONFIG,
    ...catalog.paymentConfig,
    ...patch,
    officialGateway: patch.officialGateway === 'stripe' ? 'stripe' : 'mercado_pago',
    statementDescriptor: (patch.statementDescriptor ?? catalog.paymentConfig.statementDescriptor ?? 'CLAUTHOR')
      .trim()
      .toUpperCase()
      .slice(0, 16) || 'CLAUTHOR',
  };
  return writeDynamicPricingCatalog(catalog);
}

/**
 * Resolves a Mercado Pago Store item using live Admin prices/grants from DynamicPricingCatalog,
 * falling back cleanly to the static catalog. Prices are ALWAYS resolved server-side.
 */
export async function resolveDynamicMpStoreItem(item: MpStoreItem, strict=false, forNewCheckout=strict): Promise<MpStoreGrant | null> {
  const catalog = await readDynamicPricingCatalog(strict);

  if (item.kind === 'ecosystem_addon') {
    const dyn = catalog.ecosystemAddons.find((a) => a.id === item.packId);
    if (dyn) {
      if (!dyn.active) return null;
      return {
        kind: 'ecosystem_addon',
        ref: dyn.id,
        title: `Clauthor · ${dyn.label}`,
        amountBrl: dyn.priceBrl,
        tokens: dyn.tokens,
        credits: dyn.credits,
      };
    }
    return strict ? null : resolveMpStoreItem(item);
  }

  if (item.kind === 'plan') {
    const dynPlan = catalog.plans.find((p) => p.id === item.planId);
    if (forNewCheckout && (!dynPlan || dynPlan.status !== 'active' || dynPlan.billingType !== 'subscription')) return null;
    if (dynPlan && (item.interval === 'month' || item.interval === 'year')) {
      const amountBrl =
        item.interval === 'year' ? dynPlan.annualPriceBrl * 12 : dynPlan.monthlyPriceBrl;
      if (amountBrl <= 0) return null;
      return {
        kind: 'plan',
        ref: `${dynPlan.id}:${item.interval}`,
        title: `Clauthor · Plano ${dynPlan.name} (${item.interval === 'year' ? 'Anual' : 'Mensal'})`,
        amountBrl,
        tokens: dynPlan.tokensLimit,
        credits: dynPlan.creditsIncluded,
        planId: dynPlan.id,
        interval: item.interval,
      };
    }
    return resolveMpStoreItem(item);
  }

  const grant = resolveMpStoreItem(item);
  // New checkout gets today's price, legacy verification still uses historical static price.
  if (grant && forNewCheckout && (item.kind === 'token_pack' || item.kind === 'credit_pack')) return { ...grant, amountBrl: catalog.packPrices[item.packId] ?? grant.amountBrl };
  return grant;
}


export function resolveAuthenticatedAlbumOffer(catalog: DynamicPricingCatalog, user?: { email?: string | null; email_confirmed_at?: string | null } | null): SingleAlbumOffer {
  const offer = selectAlbumPrice(catalog.singleAlbumOffer, catalog.albumTestPricing, user);
  // Regenerate descriptive labels for the private price, not the public copy.
  return formatSingleAlbumOffer(offer === catalog.singleAlbumOffer ? offer : { ...offer, title: '', badge: '', description: '', ctaLabel: '' });
}

export async function updateAdminTestAndPackPrices(patch: { albumTestPricing: AlbumTestPricing; packPrices: Record<string, number> }): Promise<DynamicPricingCatalog> {
  const catalog = await readDynamicPricingCatalog(true);
  const packPrices = { ...catalog.packPrices };
  for (const pack of [...TOKEN_PACKS, ...VIDEO_CREDIT_PACKS]) {
    const price = patch.packPrices[pack.id];
    if (typeof price === 'number' && Number.isFinite(price) && price >= 1 && price <= 500_000) packPrices[pack.id] = Math.round(price * 100) / 100;
  }
  return writeDynamicPricingCatalog({ ...catalog, albumTestPricing: normalizeAlbumTestPricing(patch.albumTestPricing), packPrices });
}

import { storageProvider } from '@/lib/ai/providers.server';
import {
  GLOBAL_PLANS,
  SINGLE_ALBUM_OFFER,
  type GlobalPlanSpec,
  type SingleAlbumOffer,
} from './pricing-catalog';

export type PlanBillingType = 'subscription' | 'one_time' | 'custom_enterprise';
export type PlanVisibilityStatus = 'active' | 'coming_soon' | 'hidden';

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
  singleAlbumOffer: DynamicSingleAlbumOffer;
  plans: DynamicPlanSpec[];
}

const CATALOG_PATH = 'system/billing/plans-catalog.json';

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
    features: [...plan.features],
    studioFeatures: [...plan.studioFeatures],
    isBuiltIn: true,
    sortOrder: (idx + 1) * 10,
  };
}

export function buildDefaultPricingCatalog(): DynamicPricingCatalog {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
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
    plans: GLOBAL_PLANS.map(toDynamicPlan),
  };
}

export function formatSingleAlbumOffer(offer: DynamicSingleAlbumOffer): SingleAlbumOffer {
  const priceBrl = Math.max(1, Number(offer.priceBrl) || 50);
  const postsCount = Math.max(1, Math.round(Number(offer.postsCount) || 15));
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

export async function readDynamicPricingCatalog(): Promise<DynamicPricingCatalog> {
  if (pricingCatalogCache && Date.now() < pricingCatalogCache.expiresAt) {
    return pricingCatalogCache.catalog;
  }
  const defaults = buildDefaultPricingCatalog();
  try {
    const parsed = await storageProvider.readJson<Partial<DynamicPricingCatalog>>(
      CATALOG_PATH,
      defaults,
    );
    if (!parsed || !Array.isArray(parsed.plans) || parsed.plans.length === 0) {
      return defaults;
    }
    const resolved: DynamicPricingCatalog = {
      version: parsed.version ?? 1,
      updatedAt: parsed.updatedAt ?? defaults.updatedAt,
      singleAlbumOffer: {
        ...defaults.singleAlbumOffer,
        ...(parsed.singleAlbumOffer ?? {}),
      },
      plans: [...parsed.plans].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    };
    pricingCatalogCache = { catalog: resolved, expiresAt: Date.now() + PRICING_CACHE_TTL_MS };
    return resolved;
  } catch {
    return defaults;
  }
}

async function writeDynamicPricingCatalog(catalog: DynamicPricingCatalog): Promise<DynamicPricingCatalog> {
  const next: DynamicPricingCatalog = {
    ...catalog,
    updatedAt: new Date().toISOString(),
    plans: [...catalog.plans].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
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
    singleAlbumPriceBrl: Math.max(1, Number(catalog.singleAlbumOffer.priceBrl) || 50),
  };
}

export async function upsertDynamicPlan(plan: DynamicPlanSpec): Promise<DynamicPricingCatalog> {
  const catalog = await readDynamicPricingCatalog();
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
  const catalog = await readDynamicPricingCatalog();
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
  const catalog = await readDynamicPricingCatalog();
  const nextPrice =
    patch.priceBrl !== undefined ? Math.max(1, Number(patch.priceBrl) || 50) : catalog.singleAlbumOffer.priceBrl;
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

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { invalidateAdminDashboardCache } from '@/lib/admin/admin-dashboard.server';
import {
  deleteDynamicPlan,
  formatSingleAlbumOffer,
  readDynamicPricingCatalog,
  updateDynamicSingleAlbumOffer,
  upsertDynamicPlan,
  type DynamicPlanSpec,
  type DynamicPricingCatalog,
} from './plans-store.server';
import type { SingleAlbumOffer } from './pricing-catalog';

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

const planSchema = z.object({
  id: z.string().min(2).max(64),
  name: z.string().min(2).max(80),
  studioName: z.string().max(80).optional().default(''),
  tagline: z.string().min(2).max(240),
  billingType: z.enum(['subscription', 'one_time', 'custom_enterprise']).default('subscription'),
  monthlyPriceBrl: z.number().min(0).max(500_000),
  annualPriceBrl: z.number().min(0).max(500_000),
  customPriceLabel: z.string().max(60).optional(),
  tokensLimit: z.number().min(0).max(500_000_000),
  approxPhotos: z.number().min(0).max(100_000),
  creditsIncluded: z.number().min(0).max(10_000),
  approxAlbumVideos: z.number().min(0).max(10_000).optional().default(0),
  approxInfluencerVideos: z.number().min(0).max(10_000).optional().default(0),
  highlighted: z.boolean().optional().default(false),
  status: z.enum(['active', 'coming_soon', 'hidden']).default('active'),
  badge: z.string().max(48).optional(),
  ctaLabel: z.string().max(64).optional(),
  ctaUrl: z.string().max(300).optional(),
  stripeMonthlyPriceId: z.string().max(120).optional(),
  stripeAnnualPriceId: z.string().max(120).optional(),
  features: z.array(z.string().min(1).max(200)).min(1).max(20),
  studioFeatures: z.array(z.string().min(1).max(200)).optional().default([]),
  sortOrder: z.number().min(0).max(10_000).optional().default(100),
});

const singleAlbumSchema = z.object({
  priceBrl: z.number().min(1).max(50_000),
  postsCount: z.number().int().min(1).max(200),
  installmentsCount: z.number().int().min(1).max(12),
  title: z.string().max(120).optional(),
  badge: z.string().max(160).optional(),
  description: z.string().max(320).optional(),
  ctaLabel: z.string().max(120).optional(),
});

/** Public read-only endpoint returning visible plans and live single-album offer for the website. */
export const getPublicPricingCatalog = createServerFn({ method: 'GET' }).handler(
  async (): Promise<{
    ok: true;
    plans: DynamicPlanSpec[];
    singleAlbumOffer: SingleAlbumOffer;
    updatedAt: string;
  }> => {
    const catalog = await readDynamicPricingCatalog();
    return {
      ok: true,
      plans: catalog.plans.filter((p) => p.status !== 'hidden'),
      singleAlbumOffer: formatSingleAlbumOffer(catalog.singleAlbumOffer),
      updatedAt: catalog.updatedAt,
    };
  },
);

export const getAdminPricingCatalog = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ ok: true; catalog: DynamicPricingCatalog } | { ok: false; error: string }> => {
      if (!(await requireAdmin(context.userId))) {
        return { ok: false, error: 'Acesso restrito a administradores.' };
      }
      const catalog = await readDynamicPricingCatalog();
      return { ok: true, catalog };
    },
  );

export const saveAdminPlan = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => planSchema.parse(input))
  .handler(
    async ({
      context,
      data,
    }): Promise<{ ok: true; catalog: DynamicPricingCatalog } | { ok: false; error: string }> => {
      if (!(await requireAdmin(context.userId))) {
        return { ok: false, error: 'Acesso restrito a administradores.' };
      }
      const catalog = await upsertDynamicPlan({
        ...data,
        studioName: data.studioName || data.name,
        studioFeatures: data.studioFeatures.length > 0 ? data.studioFeatures : data.features,
      });
      invalidateAdminDashboardCache();
      return { ok: true, catalog };
    },
  );

export const removeAdminPlan = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ planId: z.string().min(1).max(64) }).parse(input))
  .handler(
    async ({
      context,
      data,
    }): Promise<{ ok: true; catalog: DynamicPricingCatalog } | { ok: false; error: string }> => {
      if (!(await requireAdmin(context.userId))) {
        return { ok: false, error: 'Acesso restrito a administradores.' };
      }
      const catalog = await deleteDynamicPlan(data.planId);
      invalidateAdminDashboardCache();
      return { ok: true, catalog };
    },
  );

export const saveSingleAlbumPricing = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => singleAlbumSchema.parse(input))
  .handler(
    async ({
      context,
      data,
    }): Promise<{ ok: true; catalog: DynamicPricingCatalog } | { ok: false; error: string }> => {
      if (!(await requireAdmin(context.userId))) {
        return { ok: false, error: 'Acesso restrito a administradores.' };
      }
      const catalog = await updateDynamicSingleAlbumOffer(data);
      invalidateAdminDashboardCache();
      return { ok: true, catalog };
    },
  );

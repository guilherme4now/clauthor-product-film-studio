/**
 * TanStack Start Server Functions for the Admin Branding Studio Panel.
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  ADMIN_BRANDING_ASSET_KINDS,
  ADMIN_BRANDING_CATEGORIES,
  ADMIN_BRANDING_FORMATS,
} from './admin-branding-catalog';
import {
  deleteBrandingAssetServer,
  deleteBrandingCollectionServer,
  listAdminBrandingCatalogServer,
  listPublishedBrandingCatalogServer,
  updateBrandingAssetServer,
  uploadBrandingAssetServer,
  upsertBrandingCollectionServer,
} from './admin-branding-catalog.server';
import { BRANDING_SEGMENT_IDS } from './segment-intelligence';

export const listAdminBrandingCatalogFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => listAdminBrandingCatalogServer(context.userId));

export const listPublishedBrandingCatalogFn = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) =>
    z
      .object({
        segment: z.enum(BRANDING_SEGMENT_IDS).optional(),
        kind: z.enum(ADMIN_BRANDING_ASSET_KINDS).optional(),
        surface: z.enum(['branding', 'social', 'website']).optional(),
      })
      .optional()
      .parse(input),
  )
  .handler(async ({ data }) => listPublishedBrandingCatalogServer(data));

export const upsertAdminBrandingCollectionFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().max(120).optional(),
        title: z.string().trim().min(2).max(120),
        subtitle: z.string().max(260).optional(),
        segment: z.enum(BRANDING_SEGMENT_IDS),
        category: z.enum(ADMIN_BRANDING_CATEGORIES),
        badge: z.string().max(40).optional(),
        showInBranding: z.boolean().default(true),
        showInSocial: z.boolean().default(true),
        showInWebsite: z.boolean().default(false),
        isPublished: z.boolean().default(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => upsertBrandingCollectionServer(context.userId, data));

export const deleteAdminBrandingCollectionFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ collectionId: z.string().min(1).max(120) }).parse(input))
  .handler(async ({ data, context }) => deleteBrandingCollectionServer(context.userId, data.collectionId));

export const uploadAdminBrandingAssetFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        collectionId: z.string().min(1).max(120),
        title: z.string().trim().min(2).max(140),
        description: z.string().max(400).optional(),
        kind: z.enum(ADMIN_BRANDING_ASSET_KINDS),
        segment: z.enum(BRANDING_SEGMENT_IDS),
        format: z.enum(ADMIN_BRANDING_FORMATS),
        style: z.string().max(120).optional(),
        campaign: z.string().max(120).optional(),
        theme: z.string().max(120).optional(),
        prompt: z.string().max(2400).optional(),
        fileDataUrl: z.string().max(25_000_000).optional(),
        mimeType: z.string().max(120).optional(),
        htmlCode: z.string().max(200_000).optional(),
        license: z.string().max(160).optional(),
        sourceName: z.string().max(160).optional(),
        sourceUrl: z.string().max(400).optional(),
        usageAuthorization: z.string().max(200).optional(),
        observation: z.string().max(400).optional(),
        isPublished: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => uploadBrandingAssetServer(context.userId, data));

export const updateAdminBrandingAssetFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        collectionId: z.string().min(1).max(120),
        assetId: z.string().min(1).max(120),
        title: z.string().trim().min(2).max(140).optional(),
        description: z.string().max(400).optional(),
        segment: z.enum(BRANDING_SEGMENT_IDS).optional(),
        format: z.enum(ADMIN_BRANDING_FORMATS).optional(),
        style: z.string().max(120).optional(),
        campaign: z.string().max(120).optional(),
        prompt: z.string().max(2400).optional(),
        htmlCode: z.string().max(200_000).optional(),
        license: z.string().max(160).optional(),
        observation: z.string().max(400).optional(),
        isPublished: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => updateBrandingAssetServer(context.userId, data));

export const deleteAdminBrandingAssetFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        collectionId: z.string().min(1).max(120),
        assetId: z.string().min(1).max(120),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    deleteBrandingAssetServer(context.userId, data.collectionId, data.assetId),
  );

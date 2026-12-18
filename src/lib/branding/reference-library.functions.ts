import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import {
  ASSET_APPROVAL_STATUSES,
  LICENSE_STATUSES,
  REFERENCE_ASSET_TYPES,
  REFERENCE_ROLES,
  REFERENCE_VISIBILITIES,
} from './reference-library';
import { analyzeReferenceCropServer } from './reference-analyzer.server';
import {
  deletePlatformReferenceServer,
  isReferenceAdmin,
  listReferenceCollectionsServer,
  publishReferenceCollectionServer,
  searchReferencesServer,
  updateAssetApprovalServer,
  updateAssetConsentServer,
  uploadClientPrivateAssetServer,
  upsertPlatformReferenceServer,
} from './reference-library.server';

const cropRectSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0.01).max(1),
  h: z.number().min(0.01).max(1),
  row: z.number().int().positive().optional(),
  col: z.number().int().positive().optional(),
});

const cropAnalysisSchema = z.object({
  aspectRatio: z.string().max(24),
  palette: z.array(z.string().max(16)).max(8),
  structure: z.string().max(260),
  textHierarchy: z.string().max(240),
  approximateTypography: z.string().max(200),
  logoPosition: z.string().max(160),
  imageType: z.string().max(140),
  lighting: z.string().max(180),
  texture: z.string().max(180),
  density: z.enum(['baixa', 'media', 'alta']),
  ctaStyle: z.string().max(160),
  photographicStyle: z.string().max(200),
  recurringElements: z.array(z.string().max(80)).max(10),
  summary: z.string().max(280).optional(),
});

export const searchBrandReferencesFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        query: z.string().max(240).optional(),
        segment: z.string().max(100).optional(),
        style: z.string().max(80).optional(),
        color: z.string().max(40).optional(),
        type: z.enum(REFERENCE_ASSET_TYPES).optional(),
        format: z.string().max(24).optional(),
        purpose: z.string().max(80).optional(),
        approvalStatus: z.enum(ASSET_APPROVAL_STATUSES).optional(),
        license: z.string().max(100).optional(),
        licenseStatus: z.enum(LICENSE_STATUSES).optional(),
        origin: z.string().max(100).optional(),
        visibility: z.enum(REFERENCE_VISIBILITIES).optional(),
        referenceRole: z.enum(REFERENCE_ROLES).optional(),
        projectId: z.string().max(80).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      })
      .optional()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const isAdmin = await isReferenceAdmin(context.userId);
    return searchReferencesServer(
      { userId: context.userId, isAdmin, projectId: data?.projectId ?? null },
      data ?? {},
    );
  });

export const listReferenceCollectionsFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        segment: z.string().max(100).optional(),
      })
      .optional()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const isAdmin = await isReferenceAdmin(context.userId);
    const collections = await listReferenceCollectionsServer(
      { userId: context.userId, isAdmin },
      data ?? {},
    );
    return { collections };
  });

export const upsertPlatformReferenceFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().max(80).optional(),
        title: z.string().trim().min(2).max(180),
        type: z.enum(REFERENCE_ASSET_TYPES),
        category: z.string().trim().min(1).max(80),
        segment: z.string().trim().min(2).max(100),
        style: z.string().trim().min(2).max(80),
        predominantColors: z.array(z.string().max(16)).max(6).optional(),
        format: z.string().max(24).optional(),
        purpose: z.string().max(80).optional(),
        tags: z.array(z.string().max(40)).max(20).optional(),
        referenceRoles: z.array(z.enum(REFERENCE_ROLES)).max(6).optional(),
        origin: z.string().max(100).optional(),
        author: z.string().max(100).optional(),
        license: z.string().max(120).optional(),
        licenseStatus: z.enum(LICENSE_STATUSES).optional(),
        approvalStatus: z.enum(ASSET_APPROVAL_STATUSES).optional(),
        imageDataUrl: z.string().max(8_000_000).optional(),
        analysis: cropAnalysisSchema.nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const asset = await upsertPlatformReferenceServer(context.userId, data);
    return { asset };
  });

export const deletePlatformReferenceFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ assetId: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data, context }) => {
    return deletePlatformReferenceServer(context.userId, data.assetId);
  });

export const analyzeReferenceCropFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        imageDataUrl: z.string().max(6_000_000).optional(),
        segment: z.string().trim().min(2).max(100),
        aspectRatio: z.string().max(24).optional(),
        style: z.string().max(80).optional(),
        label: z.string().max(120).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const isAdmin = await isReferenceAdmin(context.userId);
    if (!isAdmin) {
      throw new Error('Somente administradores podem analisar recortes de referências da plataforma.');
    }
    return analyzeReferenceCropServer(data);
  });

export const publishReferenceCollectionFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        title: z.string().trim().min(2).max(160),
        segment: z.string().trim().min(2).max(100),
        description: z.string().max(500).optional(),
        rows: z.number().int().min(1).max(12),
        cols: z.number().int().min(1).max(12),
        sheetWidth: z.number().int().min(10).max(20000),
        sheetHeight: z.number().int().min(10).max(20000),
        originalImageDataUrl: z.string().max(12_000_000).optional(),
        confirmedByAdmin: z.boolean(),
        origin: z.string().max(100).optional(),
        author: z.string().max(100).optional(),
        license: z.string().max(120).optional(),
        crops: z
          .array(
            z.object({
              id: z.string().max(80),
              label: z.string().trim().min(1).max(120),
              rect: cropRectSchema,
              type: z.enum(REFERENCE_ASSET_TYPES),
              segment: z.string().max(100),
              style: z.string().max(80),
              tags: z.array(z.string().max(40)).max(20),
              referenceRoles: z.array(z.enum(REFERENCE_ROLES)).max(6),
              previewDataUrl: z.string().max(4_000_000).optional(),
              analysis: cropAnalysisSchema.nullable().optional(),
            }),
          )
          .min(1)
          .max(36),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return publishReferenceCollectionServer(context.userId, data);
  });

export const uploadClientPrivateAssetFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().max(80).nullable().optional(),
        title: z.string().trim().min(2).max(160),
        type: z.enum(REFERENCE_ASSET_TYPES),
        segment: z.string().max(100).optional(),
        style: z.string().max(80).optional(),
        tags: z.array(z.string().max(40)).max(16).optional(),
        predominantColors: z.array(z.string().max(16)).max(6).optional(),
        format: z.string().max(24).optional(),
        imageDataUrl: z.string().max(8_000_000).optional(),
        referenceRoles: z.array(z.enum(REFERENCE_ROLES)).max(6).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const asset = await uploadClientPrivateAssetServer(context.userId, data);
    return { asset };
  });

export const updateAssetConsentFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        assetId: z.string().min(1).max(80),
        consentForPlatformLibrary: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const asset = await updateAssetConsentServer(
      context.userId,
      data.assetId,
      data.consentForPlatformLibrary,
    );
    return { asset };
  });

export const updateAssetApprovalFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        assetId: z.string().min(1).max(80),
        approvalStatus: z.enum(ASSET_APPROVAL_STATUSES),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const isAdmin = await isReferenceAdmin(context.userId);
    const asset = await updateAssetApprovalServer(
      { userId: context.userId, isAdmin },
      data.assetId,
      data.approvalStatus,
    );
    return { asset };
  });


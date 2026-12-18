/**
 * TanStack Start Server Functions for Branding Trial Credits, 2-Variation Limits & Download Locks.
 */
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import {
  authorizeBrandingDownloadServer,
  getBrandingEntitlementStateServer,
} from './branding-entitlements.server';

/** Fetches the signed-in user's trial/subscription branding entitlements (consumes 0 credits). */
export const getBrandingEntitlementFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .handler(async ({ context }) => {
    return getBrandingEntitlementStateServer(context.userId);
  });

/**
 * Validates download/export permission on the backend.
 * Unpaid trial users receive `{ allowed: false, status: 403, message: 'Você pode visualizar sua logo gratuitamente. Assine um plano para baixar o arquivo.' }`.
 */
export const authorizeBrandingDownloadFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        projectId: z.string().max(120).optional(),
        assetType: z.enum([
          'logo_svg',
          'logo_png',
          'social_art',
          'canvas_export',
          'website_html',
          'brand_kit_zip',
        ]),
        assetId: z.string().max(120).optional(),
        filename: z.string().max(180).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return authorizeBrandingDownloadServer({
      userId: context.userId,
      projectId: data.projectId,
      assetType: data.assetType,
      assetId: data.assetId,
      filename: data.filename,
    });
  });


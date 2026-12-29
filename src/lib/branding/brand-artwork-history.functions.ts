import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { BRAND_ARTWORK_MAX_DATA_URL, brandArtworkMetadataSchema, brandArtworkProjectIdSchema } from './brand-artwork-history';
import { listBrandArtworksServer, loadBrandArtworkServer, saveBrandArtworkServer } from './brand-artwork-history.server';

async function requireProject(owner: string, projectId: string) {
  if (!await getServerBrandRepository().getProject(owner, projectId)) throw new Error('Projeto de marca não encontrado.');
}

export const listBrandArtworksFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ projectId: brandArtworkProjectIdSchema, offset: z.number().int().min(0).max(100_000).default(0) }).parse(input))
  .handler(async ({ data, context }) => {
    await requireProject(context.userId, data.projectId);
    return listBrandArtworksServer(context.userId, data.projectId, data.offset);
  });

export const refreshBrandArtworkFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ projectId: brandArtworkProjectIdSchema, id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireProject(context.userId, data.projectId);
    return loadBrandArtworkServer(context.userId, data.projectId, data.id);
  });

/** Recovery uploads an existing raster, never invokes AI or reserves credits. */
export const retrySaveBrandArtworkFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    projectId: brandArtworkProjectIdSchema, metadata: brandArtworkMetadataSchema,
    dataUrl: z.string().max(BRAND_ARTWORK_MAX_DATA_URL),
  }).parse(input))
  .handler(async ({ data, context }) => {
    await requireProject(context.userId, data.projectId);
    return saveBrandArtworkServer(context.userId, data.projectId, data.metadata, data.dataUrl);
  });

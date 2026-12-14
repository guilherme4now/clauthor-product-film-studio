import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { resolveTemplateDownloadUrlServer } from './templates-catalog.server';

const downloadRequestSchema = z.object({
  collectionId: z.string().min(1).max(120),
});

/**
 * Generates a real signed download URL from Supabase Storage for a catalog template ZIP.
 */
export const getTemplateDownloadUrl = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => downloadRequestSchema.parse(input))
  .handler(async ({ data }) => {
    return resolveTemplateDownloadUrlServer(data.collectionId);
  });

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  deleteUserAlbumServer,
  duplicateUserAlbumServer,
  listUserAlbumsServer,
  saveUserAlbumServer,
  selectAlbumImageVersionServer,
} from './user-albums.server';

const categoryEnum = z.enum(['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet']);
const formatEnum = z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']);
const statusEnum = z.enum(['creating', 'queued', 'processing', 'completed', 'partial', 'preview', 'failed', 'cancelled']);

const albumVisualContextSchema = z.object({
  albumId: z.string().min(1).max(160),
  albumTitle: z.string().min(1).max(200),
  theme: z.string().min(1).max(160),
  category: categoryEnum,
  productName: z.string().min(1).max(160),
  outputFormat: formatEnum,
  aspectRatio: z.enum(['9:16', '4:5', '1:1']),
  scenario: z.string().max(500),
  colorPalette: z.string().max(500),
  lighting: z.object({
    temperature: z.string().max(300),
    direction: z.string().max(300),
    intensity: z.string().max(300),
    shadows: z.string().max(300),
  }),
  exposureAndContrast: z.string().max(400),
  reflections: z.string().max(400),
  perspectiveAndScale: z.string().max(400),
  framing: z.string().max(500),
  photographicStyle: z.string().max(400),
  productIdentityRules: z.string().max(600),
  consistencyRules: z.array(z.string().max(400)).max(12),
  avoidanceRules: z.array(z.string().max(400)).max(16),
});

const imageVersionSchema = z.object({
  id: z.string().min(1).max(180),
  versionNumber: z.number().int().min(0).max(2),
  label: z.string().min(1).max(80),
  storagePath: z.string().max(400).optional(),
  imageUrl: z.string().max(14_000_000).optional(),
  originalPrompt: z.string().max(4000),
  editedPrompt: z.string().max(4000).optional(),
  feedback: z.string().max(1000).optional(),
  finalPrompt: z.string().max(8000),
  createdAt: z.string().max(80),
  creditsCharged: z.number().int().min(0).max(5),
});

const saveUserAlbumSchema = z.object({
  albumId: z.string().min(1).max(120).optional(),
  title: z.string().min(1).max(140),
  productName: z.string().min(1).max(140),
  catalogAlbumId: z.string().min(1).max(140),
  category: categoryEnum,
  format: formatEnum,
  status: statusEnum,
  isPaid: z.boolean().optional(),
  visualContext: albumVisualContextSchema.optional(),
  expectedCount: z.number().int().min(0).max(50),
  creditsUsed: z.number().int().min(0).max(200),
  referenceDataUrl: z.string().max(8_000_000).optional(),
  images: z
    .array(
      z.object({
        id: z.string().min(1).max(160),
        sceneId: z.string().min(1).max(160),
        sceneTitle: z.string().min(1).max(200),
        sceneSrc: z.string().min(1).max(2000),
        sceneStoragePath: z.string().max(400).optional(),
        seasonTag: z.string().max(120).default('Estúdio'),
        category: categoryEnum,
        format: formatEnum,
        watermarked: z.boolean(),
        imageUrl: z.string().min(1).max(14_000_000),
        storagePath: z.string().max(400).optional(),
        variationCount: z.number().int().min(0).max(2).optional(),
        activeVersionId: z.string().max(180).optional(),
        originalPrompt: z.string().max(4000).optional(),
        currentPrompt: z.string().max(8000).optional(),
        versions: z.array(imageVersionSchema).max(4).optional(),
      }),
    )
    .max(30),
});

const albumIdSchema = z.object({
  albumId: z.string().min(1).max(120),
});

const selectImageVersionSchema = z.object({
  albumId: z.string().min(1).max(120),
  imageId: z.string().min(1).max(160),
  versionId: z.string().min(1).max(180),
});

export const listMyStudioAlbums = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const res = await listUserAlbumsServer(context.userId);
    const {listDeliveredAlbums}=await import('./album-delivery.server');
    const delivered=await listDeliveredAlbums(context.userId);
    const ids=new Set(delivered.map(a=>a.id));
    return { ok: true as const, albums: [...delivered,...res.albums.filter(a=>!ids.has(a.id))], prunedCount: res.prunedCount };
  });

export const saveMyStudioAlbum = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveUserAlbumSchema.parse(input))
  .handler(async ({ data, context }) => {
    const album = await saveUserAlbumServer(context.userId, data);
    return { ok: true as const, album };
  });

export const selectMyStudioAlbumImageVersion = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => selectImageVersionSchema.parse(input))
  .handler(async ({ data, context }) => {
    return selectAlbumImageVersionServer(context.userId, data);
  });

export const deleteMyStudioAlbum = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => albumIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    const res = await deleteUserAlbumServer(context.userId, data.albumId);
    return res;
  });

export const duplicateMyStudioAlbum = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => albumIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    const album = await duplicateUserAlbumServer(context.userId, data.albumId);
    if (!album) {
      return { ok: false as const, error: 'Álbum não encontrado.' };
    }
    return { ok: true as const, album };
  });

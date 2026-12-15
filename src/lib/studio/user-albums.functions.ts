import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  deleteUserAlbumServer,
  duplicateUserAlbumServer,
  listUserAlbumsServer,
  saveUserAlbumServer,
} from './user-albums.server';

const categoryEnum = z.enum(['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet']);
const formatEnum = z.enum(['reels', 'stories', 'feed-4-5', 'feed-1-1']);
const statusEnum = z.enum(['creating', 'queued', 'processing', 'completed', 'partial', 'preview', 'failed', 'cancelled']);

const saveUserAlbumSchema = z.object({
  albumId: z.string().min(1).max(120).optional(),
  title: z.string().min(1).max(140),
  productName: z.string().min(1).max(140),
  catalogAlbumId: z.string().min(1).max(140),
  category: categoryEnum,
  format: formatEnum,
  status: statusEnum,
  expectedCount: z.number().int().min(0).max(50),
  creditsUsed: z.number().int().min(0).max(100),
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
      }),
    )
    .max(30),
});

const albumIdSchema = z.object({
  albumId: z.string().min(1).max(120),
});

export const listMyStudioAlbums = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const res = await listUserAlbumsServer(context.userId);
    return { ok: true as const, albums: res.albums, prunedCount: res.prunedCount };
  });

export const saveMyStudioAlbum = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveUserAlbumSchema.parse(input))
  .handler(async ({ data, context }) => {
    const album = await saveUserAlbumServer(context.userId, data);
    return { ok: true as const, album };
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

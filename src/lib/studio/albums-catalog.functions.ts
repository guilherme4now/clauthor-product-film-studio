import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import {
  deleteStudioAlbumSceneServer,
  deleteStudioAlbumServer,
  listAdminAlbumsServer,
  listPublishedAlbumsServer,
  suggestStudioScenePromptServer,
  updateStudioAlbumSceneServer,
  uploadStudioAlbumSceneServer,
  upsertStudioAlbumServer,
} from './albums-catalog.server';

const subjectEnum = z.enum(['pet', 'produto', 'mulher', 'homem', 'familia', 'bebe']);
const petSpeciesEnum = z.enum(['both', 'dog', 'cat']);

export const getPublishedStudioAlbums = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) =>
    z
      .object({
        surface: z.enum(['estudio', 'chat']).optional(),
        albumSlug: z.string().max(120).optional(),
        scope: z.enum(['general', 'christmas']).optional(),
      })
      .optional()
      .parse(input),
  )
  .handler(async ({ data }) => {
    const albums = await listPublishedAlbumsServer(data?.surface, data);
    return { ok: true as const, albums };
  });

export const getAdminStudioAlbums = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return listAdminAlbumsServer(context.userId);
  });

export const upsertStudioAlbum = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().min(1).max(100).optional(),
        title: z.string().min(2).max(120),
        subtitle: z.string().max(240).optional(),
        theme: z.string().min(2).max(60),
        badge: z.string().max(40).optional(),
        subjectType: subjectEnum,
        showInEstudio: z.boolean(),
        showInChat: z.boolean(),
        isPublished: z.boolean(),
        publishPublicPage: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return upsertStudioAlbumServer(context.userId, data);
  });

export const deleteStudioAlbum = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        albumId: z.string().min(1).max(120),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return deleteStudioAlbumServer(context.userId, data.albumId);
  });

export const uploadStudioAlbumScene = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        albumId: z.string().min(1).max(120),
        title: z.string().min(2).max(140),
        alt: z.string().max(400).optional(),
        swapPrompt: z.string().max(2400).optional(),
        subjectType: subjectEnum.optional(),
        petSpecies: petSpeciesEnum.optional(),
        referenceSpecies: z.enum(['dog', 'cat']).optional(),
        imageBase64: z.string().min(20),
        mimeType: z.string().min(3).max(80),
        width: z.number().int().positive().max(8000).optional(),
        height: z.number().int().positive().max(8000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return uploadStudioAlbumSceneServer(context.userId, data);
  });

export const updateStudioAlbumScene = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        albumId: z.string().min(1).max(120),
        sceneId: z.string().min(1).max(120),
        title: z.string().min(2).max(140).optional(),
        alt: z.string().max(400).optional(),
        swapPrompt: z.string().min(10).max(2400).optional(),
        petSpecies: petSpeciesEnum.optional(),
        referenceSpecies: z.enum(['dog', 'cat']).optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return updateStudioAlbumSceneServer(context.userId, data);
  });

export const deleteStudioAlbumScene = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        albumId: z.string().min(1).max(120),
        sceneId: z.string().min(1).max(120),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return deleteStudioAlbumSceneServer(context.userId, data.albumId, data.sceneId);
  });

export const suggestStudioScenePrompt = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        imageBase64: z.string().min(20),
        mimeType: z.string().min(3).max(80),
        subjectType: subjectEnum,
        theme: z.string().min(1).max(60),
        title: z.string().max(140).optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return suggestStudioScenePromptServer(context.userId, data);
  });

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { clauthorKnowledgeService } from './knowledge-service.server';

const permissionsSchema = z
  .object({
    visibility: z.enum(['private', 'team', 'brand', 'project', 'agents']),
    brandId: z.string().nullable().optional(),
    projectId: z.string().nullable().optional(),
    allowedAgents: z.array(z.string()).optional(),
  })
  .optional();

export const getKnowledgeWorkspace = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return clauthorKnowledgeService.getWorkspace(context.userId);
  });

export const ingestKnowledgeDocument = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        title: z.string().max(180).optional(),
        sourceType: z.enum(['upload', 'url', 'text', 'form']),
        categoryId: z.string().min(1).max(80),
        brandId: z.string().nullable().optional(),
        projectId: z.string().nullable().optional(),
        author: z.string().max(120).optional(),
        rawText: z.string().max(80_000).optional(),
        sourceUrl: z.string().max(1000).optional(),
        fileName: z.string().max(240).optional(),
        mimeType: z.string().max(120).optional(),
        fileBase64: z.string().max(22_000_000).optional(),
        permissions: permissionsSchema,
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return clauthorKnowledgeService.ingestDocument(context.userId, data);
  });

export const updateKnowledgeDocument = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        documentId: z.string().min(1),
        title: z.string().max(180).optional(),
        categoryId: z.string().max(80).optional(),
        status: z
          .enum([
            'aguardando_processamento',
            'processando',
            'processado',
            'parcialmente_processado',
            'erro',
            'aguardando_revisao',
            'arquivado',
          ])
          .optional(),
        isFavorite: z.boolean().optional(),
        extractedText: z.string().max(80_000).optional(),
        summary: z.string().max(1000).optional(),
        tags: z.array(z.string().max(40)).max(20).optional(),
        brandId: z.string().nullable().optional(),
        projectId: z.string().nullable().optional(),
        permissions: permissionsSchema,
        note: z.string().max(240).optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const { documentId, ...patch } = data;
    return clauthorKnowledgeService.updateDocument(context.userId, documentId, patch);
  });

export const deleteKnowledgeDocument = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ documentId: z.string().min(1) }).parse(input))
  .handler(async ({ context, data }) => {
    return { ok: await clauthorKnowledgeService.deleteDocument(context.userId, data.documentId) };
  });

export const saveKnowledgeProduct = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().optional(),
        name: z.string().min(1).max(160),
        images: z
          .array(z.object({ path: z.string().optional(), url: z.string().optional(), name: z.string() }))
          .default([]),
        videos: z
          .array(z.object({ path: z.string().optional(), url: z.string().optional(), name: z.string() }))
          .default([]),
        description: z.string().max(4000).default(''),
        benefits: z.array(z.string().max(200)).default([]),
        features: z.array(z.string().max(200)).default([]),
        price: z.string().max(80).default(''),
        audience: z.string().max(500).default(''),
        differentials: z.array(z.string().max(200)).default([]),
        category: z.string().max(100).default(''),
        brandId: z.string().nullable().optional(),
        forbiddenWords: z.array(z.string().max(80)).default([]),
        requiredWords: z.array(z.string().max(80)).default([]),
        visualInstructions: z.string().max(1500).default(''),
        buyUrl: z.string().max(500).default(''),
        stock: z.string().max(80).optional(),
        technicalInfo: z.string().max(3000).default(''),
        communicationRestrictions: z.string().max(1500).default(''),
        imageUpload: z
          .object({ name: z.string(), mimeType: z.string(), base64: z.string().max(14_000_000) })
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return clauthorKnowledgeService.saveProduct(context.userId, data);
  });

export const deleteKnowledgeProduct = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ productId: z.string().min(1) }).parse(input))
  .handler(async ({ context, data }) => {
    return { ok: await clauthorKnowledgeService.deleteProduct(context.userId, data.productId) };
  });

export const saveKnowledgeBrand = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().optional(),
        brandProjectId: z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/).nullable().optional(),
        name: z.string().min(1).max(160),
        logoPath: z.string().nullable().optional(),
        logoUrl: z.string().nullable().optional(),
        colors: z.array(z.string().max(30)).default([]),
        fonts: z.array(z.string().max(60)).default([]),
        slogan: z.string().max(240).default(''),
        positioning: z.string().max(1200).default(''),
        mission: z.string().max(1200).default(''),
        values: z.array(z.string().max(120)).default([]),
        audience: z.string().max(500).default(''),
        toneOfVoice: z.string().max(500).default(''),
        preferredWords: z.array(z.string().max(80)).default([]),
        forbiddenWords: z.array(z.string().max(80)).default([]),
        communicationExamples: z.array(z.string().max(600)).default([]),
        visualRules: z.string().max(1500).default(''),
        legalRules: z.string().max(1500).default(''),
        defaultCta: z.string().max(240).default(''),
        officialChannels: z.array(z.string().max(160)).default([]),
        logoUpload: z
          .object({ name: z.string(), mimeType: z.string(), base64: z.string().max(10_000_000) })
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return clauthorKnowledgeService.saveBrand(context.userId, data);
  });

export const deleteKnowledgeBrand = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ brandId: z.string().min(1) }).parse(input))
  .handler(async ({ context, data }) => {
    return { ok: await clauthorKnowledgeService.deleteBrand(context.userId, data.brandId) };
  });

export const addCustomKnowledgeCategory = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ label: z.string().min(2).max(60), description: z.string().max(180).default('') }).parse(input),
  )
  .handler(async ({ context, data }) => {
    return clauthorKnowledgeService.addCustomCategory(context.userId, data.label, data.description);
  });

export const queryKnowledgeBase = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        query: z.string().min(1).max(1000),
        brandId: z.string().nullable().optional(),
        productId: z.string().nullable().optional(),
        projectId: z.string().nullable().optional(),
        categoryId: z.string().nullable().optional(),
        agentName: z.string().max(80).optional(),
        topK: z.number().int().min(1).max(12).optional(),
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    return clauthorKnowledgeService.queryKnowledge(context.userId, data);
  });

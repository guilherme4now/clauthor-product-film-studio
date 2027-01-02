import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { clauthorKnowledgeService } from '@/lib/knowledge/knowledge-service.server';
import { isSafeProjectMemoryNote } from './project-chat-memory';

export const rememberProjectNote = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    owner: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
    projectId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
    note: z.string().min(4).max(1200),
  }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.owner !== context.userId) throw new Error('A conta mudou. Reabra a conversa.');
    if (!isSafeProjectMemoryNote(data.note)) throw new Error('Não guarde senhas, tokens, identificadores sensíveis ou links na memória da empresa.');
    const project = await getServerBrandRepository().getProject(context.userId, data.projectId);
    if (!project || project.userId !== context.userId) throw new Error('Marca não disponível nesta conta.');
    const doc = await clauthorKnowledgeService.ingestDocument(context.userId, {
      title: 'Memória do chat · ' + data.note.trim().replace(/\s+/g, ' ').slice(0, 55),
      sourceType: 'text',
      categoryId: 'conhecimento_personalizado',
      projectId: data.projectId,
      author: 'Memória do chat',
      rawText: data.note,
      permissions: { visibility: 'project', projectId: data.projectId },
      localIndexOnly: true,
    });
    if (doc.status !== 'processado') throw new Error('Não foi possível confirmar a gravação da memória.');
    return { ok: true as const, id: doc.id };
  });

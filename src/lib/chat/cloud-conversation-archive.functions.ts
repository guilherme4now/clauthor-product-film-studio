import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';

import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { archiveEntrySchema as entrySchema, archiveOwnerSchema as ownerSchema } from './brand-history-memory.server';
import { archiveObjectName as archiveName, parseArchiveObjectName } from './brand-history-memory';

function ownerFolder(userId: string, expectedOwner: string) {
  if (userId !== expectedOwner) throw new Error('A conta mudou. Entre novamente para sincronizar o histórico.');
  return `${ownerSchema.parse(userId)}/chat-archive/v1`;
}

/** One immutable object per archived conversation revision. Retries are idempotent
 * and devices do not overwrite a shared index. No database migration is required. */
export const saveCloudConversationArchive = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ owner: ownerSchema, entry: entrySchema }).parse(input))
  .handler(async ({ data, context }) => {
    const folder = ownerFolder(context.userId, data.owner);
    const projectIds = new Set([data.entry.brandProjectId, ...data.entry.messages.map(message => message.brandProjectId)].filter((id): id is string => typeof id === 'string'));
    for (const projectId of projectIds) {
      const project = await getServerBrandRepository().getProject(context.userId, projectId);
      if (!project || project.userId !== context.userId) throw new Error('Marca não disponível nesta conta.');
    }
    const body = JSON.stringify(data.entry);
    if (Buffer.byteLength(body, 'utf8') > 2_000_000) throw new Error('Conversa muito grande para sincronizar automaticamente.');
    const { error } = await createServiceClient().storage.from('squad-attachments').upload(
      `${folder}/${archiveName(data.entry)}`, new Blob([body], { type: 'application/json' }),
      { contentType: 'application/json', upsert: false },
    );
    if (error && String((error as { statusCode?: unknown }).statusCode) !== '409' && !/already exists/i.test(error.message)) {
      throw new Error('Não foi possível salvar o histórico na nuvem.');
    }
    return { ok: true as const };
  });

export const listCloudConversationArchive = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ owner: ownerSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const folder = ownerFolder(context.userId, data.owner);
    const bucket = createServiceClient().storage.from('squad-attachments');
    const { data: files, error } = await bucket.list(folder, { limit: 50, sortBy: { column: 'name', order: 'desc' } });
    if (error) throw new Error('Não foi possível consultar o histórico na nuvem.');
    const names = (files ?? []).map(file => file.name).filter(name => parseArchiveObjectName(name) !== null);
    const entries: Array<z.infer<typeof entrySchema>> = [];
    // Limit concurrent downloads; a failed read must not be described as a successful sync.
    for (let i = 0; i < names.length; i += 5) {
      const batch = await Promise.all(names.slice(i, i + 5).map(async name => {
        const { data: blob, error } = await bucket.download(`${folder}/${name}`);
        if (error || !blob || blob.size > 2_000_000) throw new Error('Não foi possível recuperar uma conversa.');
        const entry = entrySchema.parse(JSON.parse(await blob.text()));
        if (archiveName(entry) !== name) throw new Error('Histórico inválido.');
        return entry;
      }));
      entries.push(...batch);
    }
    return { entries };
  });

import { z } from 'zod';
import { createServiceClient } from '@/lib/backend/clients.server';
import { archiveObjectName, scopedArchiveNames, selectHistoricalBrandNotes } from './brand-history-memory';

export const archiveOwnerSchema = z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/);
export const archiveEntrySchema = z.object({
  id: z.string().uuid(),
  endedAt: z.string().datetime(),
  brandProjectId: archiveOwnerSchema.optional(),
  messages: z.array(z.object({
    id: z.string().min(1).max(160),
    role: z.enum(['user', 'assistant']),
    text: z.string().min(1).max(60_000),
  })).min(1).max(40),
});

/** Caller must validate brand ownership before invoking. Only same-brand
 * revisions are downloaded; older archives without scope are never recalled. */
export async function readBrandHistoryMemory(userId: string, projectId: string, query: string) {
  const folder = archiveOwnerSchema.parse(userId) + '/chat-archive/v1';
  const bucket = createServiceClient().storage.from('squad-attachments');
  const { data: files, error } = await bucket.list(folder, { limit: 50, sortBy: { column: 'name', order: 'desc' } });
  if (error) throw new Error('Histórico da marca indisponível.');
  const names = scopedArchiveNames((files ?? []).map(file => file.name), projectId);
  const entries = await Promise.all(names.map(async name => {
    const { data: blob, error } = await bucket.download(folder + '/' + name);
    if (error || !blob || blob.size > 2_000_000) throw new Error('Histórico da marca indisponível.');
    const entry = archiveEntrySchema.parse(JSON.parse(await blob.text()));
    if (archiveObjectName(entry) !== name || entry.brandProjectId !== projectId) throw new Error('Histórico inválido.');
    return entry;
  }));
  return selectHistoricalBrandNotes(entries, projectId, query);
}

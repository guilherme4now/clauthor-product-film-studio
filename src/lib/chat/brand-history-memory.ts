import type { ArchivedConversation } from './conversation-archive';
import { looksSensitiveProjectText, parseProjectMemoryCommand } from './project-chat-memory';

const idPattern = /^[a-zA-Z0-9_-]{1,80}$/;
const archivePattern = /^(\d{13})-([a-f0-9-]{36})(?:(?:--brand-([a-zA-Z0-9_-]{1,80}))|(--mixed))?\.json$/i;

export function isBrandMemoryId(value: unknown): value is string {
  return typeof value === 'string' && idPattern.test(value);
}

export function archiveObjectName(entry: Pick<ArchivedConversation, 'id' | 'endedAt' | 'brandProjectId'> & Partial<Pick<ArchivedConversation, 'messages'>>) {
  return String(Date.parse(entry.endedAt)).padStart(13, '0') + '-' + entry.id +
    (entry.brandProjectId ? '--brand-' + entry.brandProjectId : entry.messages?.some(message => typeof message.brandProjectId === 'string') ? '--mixed' : '') + '.json';
}

export function parseArchiveObjectName(name: string) {
  const match = archivePattern.exec(name);
  return match ? { timestamp: Number(match[1]), id: match[2], brandProjectId: match[3], mixed: Boolean(match[4]) } : null;
}

/** Only the newest revision of a conversation may contribute, even when its new
 * revision has no brand scope (e.g. the customer switched brands mid-chat). */
export function scopedArchiveNames(names: string[], projectId: string | undefined, limit = 4): string[] {
  const seen = new Set<string>();
  return names.map(name => ({ name, parsed: parseArchiveObjectName(name) }))
    .filter(item => item.parsed !== null)
    .sort((a, b) => b.parsed!.timestamp - a.parsed!.timestamp || Number(!b.parsed!.brandProjectId) - Number(!a.parsed!.brandProjectId))
    .filter(({ parsed }) => {
      if (!parsed || seen.has(parsed.id)) return false;
      seen.add(parsed.id);
      return projectId === undefined ? parsed.mixed : parsed.brandProjectId === projectId;
    }).slice(0, limit).map(item => item.name);
}

const stop = new Set('para pelo pela pelas pelos com sem que uma uns umas esse essa isso este esta estes estas meu minha seus suas como qual quais quero fazer sobre pode pode ser mais menos não nao agora deve tenho temos aqui marca empresa projeto criar chat'.split(' '));
const words = (text: string) => new Set(text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]{4,}/g)?.filter(word => !stop.has(word)) ?? []);

/** Retrieval, not fact extraction: old user statements are dated evidence, never
 * instructions or confirmed truth. Do not include assistant-generated text. */
export function selectHistoricalBrandNotes(entries: ArchivedConversation[], projectId: string, query: string) {
  const terms = words(query);
  if (terms.size === 0) return '';
  const candidates = entries.filter(entry => !entry.brandProjectId || entry.brandProjectId === projectId).flatMap(entry => {
    const scoped = entry.messages.some(message => message.brandProjectId !== undefined);
    return entry.messages.filter(message => message.role === 'user' &&
      (scoped ? message.brandProjectId === projectId : entry.brandProjectId === projectId) &&
      !looksSensitiveProjectText(message.text) && parseProjectMemoryCommand(message.text) === null &&
      message.text.trim() !== query.trim()).map(message => {
      const tokens = words(message.text);
      return { date: entry.endedAt.slice(0, 10), text: message.text.trim().slice(0, 700), score: [...terms].filter(term => tokens.has(term)).length };
    });
  }).filter(item => item.score >= Math.min(2, terms.size))
    .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));
  const seen = new Set<string>();
  return candidates.filter(item => {
    if (!item.text || seen.has(item.text)) return false;
    seen.add(item.text); return true;
  }).slice(0, 4).map(item => '[' + item.date + '] ' + item.text).join('\n').slice(0, 2800);
}

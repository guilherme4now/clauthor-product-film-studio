import type { WorkspaceConversationMessage } from '@/lib/workspace-conversation';

export type ArchivedConversation = {
  id: string;
  endedAt: string;
  brandProjectId?: string;
  messages: WorkspaceConversationMessage[];
};

const MAX_CONVERSATIONS = 30;
const MAX_MESSAGES = 40;
const archiveKey = (ownerId: string) => 'clauthor:chat:archive:v1:' + ownerId;

export function sameConversation(a: WorkspaceConversationMessage[], b: WorkspaceConversationMessage[]) {
  const ids = new Set(a.map(message => message.id));
  return b.some(message => ids.has(message.id));
}

function validMessages(value: unknown): value is WorkspaceConversationMessage[] {
  return Array.isArray(value) && value.length > 0 && value.every(message =>
    typeof message?.id === 'string' && (message.role === 'user' || message.role === 'assistant') &&
    typeof message.text === 'string');
}

/** Only account-scoped transcripts explicitly archived on this browser are read. */
export function readConversationArchive(ownerId: string | null | undefined): ArchivedConversation[] {
  if (!ownerId || typeof window === 'undefined') return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(archiveKey(ownerId)) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(item => typeof item?.id === 'string' &&
      typeof item.endedAt === 'string' && Number.isFinite(Date.parse(item.endedAt)) &&
      validMessages(item.messages)).slice(0, MAX_CONVERSATIONS);
  } catch { return []; }
}

/** A failed write must not silently discard the customer's active conversation. */
export function archiveConversation(ownerId: string | null | undefined, messages: WorkspaceConversationMessage[], brandProjectId?: string): boolean {
  if (!messages.length) return true;
  if (!ownerId || typeof window === 'undefined' || !validMessages(messages)) return false;
  try {
    const archive = readConversationArchive(ownerId);
    const match = archive.find(item => sameConversation(item.messages, messages));
    const userMessages = messages.filter(message => message.role === 'user');
    if (userMessages.some(message => message.brandProjectId !== undefined)) {
      const first = userMessages[0]?.brandProjectId;
      brandProjectId = first && userMessages.every(message => message.brandProjectId === first) ? first : undefined;
    }
    const entry: ArchivedConversation = {
      id: match?.id ?? crypto.randomUUID(),
      endedAt: new Date().toISOString(),
      // Never inherit a previous scope when a transcript is subsequently mixed.
      ...(brandProjectId ? { brandProjectId } : {}),
      messages: messages.slice(-MAX_MESSAGES),
    };
    localStorage.setItem(archiveKey(ownerId), JSON.stringify([entry, ...archive.filter(item => item.id !== entry.id)].slice(0, MAX_CONVERSATIONS)));
    return true;
  } catch { return false; }
}

export function conversationTitle(messages: WorkspaceConversationMessage[]) {
  const text = messages.find(message => message.role === 'user')?.text || messages[0]?.text || 'Conversa';
  const compact = text.replace(/\s+/g, ' ').trim();
  return compact.length > 76 ? compact.slice(0, 73) + '…' : compact;
}

/** Prefer the newest complete revision, deduplicate by conversation ID or shared
 * message identity across devices. Never collapse unrelated conversations by title. */
export function mergeConversationArchives(...groups: ArchivedConversation[][]): ArchivedConversation[] {
  const merged: ArchivedConversation[] = [];
  for (const entry of groups.flat().sort((a,b) => Date.parse(b.endedAt) - Date.parse(a.endedAt))) {
    if (!merged.some(current => current.id === entry.id || sameConversation(current.messages, entry.messages))) merged.push(entry);
  }
  return merged;
}

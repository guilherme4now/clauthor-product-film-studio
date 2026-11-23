export const OPEN_CONVERSATION_WINDOW_MS = 24 * 60 * 60 * 1000;

export type ActivityMessage = {
  id: string;
  remote_jid: string;
  direction: 'in' | 'out';
  body: string | null;
  agent_name: string | null;
  message_type: string | null;
  status: string;
  created_at: string;
};

export type ConversationThread = {
  id: string;
  messages: ActivityMessage[];
  lastMessage: ActivityMessage;
  isOpen: boolean;
};

export function isConversationOpen(lastMessageAt: string, now: Date): boolean {
  const timestamp = new Date(lastMessageAt).getTime();
  if (!Number.isFinite(timestamp)) return false;
  return now.getTime() - timestamp <= OPEN_CONVERSATION_WINDOW_MS;
}

export function groupConversationThreads(messages: ActivityMessage[], now: Date): ConversationThread[] {
  const byConversation = new Map<string, ActivityMessage[]>();
  const newestFirst = [...messages].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  for (const message of newestFirst) {
    const thread = byConversation.get(message.remote_jid) ?? [];
    thread.push(message);
    byConversation.set(message.remote_jid, thread);
  }

  const threads: ConversationThread[] = [];
  for (const [id, descendingMessages] of byConversation) {
    const lastMessage = descendingMessages[0];
    if (!lastMessage) continue;
    threads.push({
      id,
      messages: [...descendingMessages].reverse(),
      lastMessage,
      isOpen: isConversationOpen(lastMessage.created_at, now),
    });
  }
  return threads;
}

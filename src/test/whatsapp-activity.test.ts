import { describe, expect, it } from 'vitest';
import { groupConversationThreads, isConversationOpen, type ActivityMessage } from '@/lib/whatsapp/activity';

const now = new Date('2026-11-23T12:00:00.000Z');
const message = (id: string, remoteJid: string, createdAt: string): ActivityMessage => ({
  id,
  remote_jid: remoteJid,
  direction: 'in',
  body: id,
  agent_name: null,
  message_type: 'text',
  status: 'replied',
  created_at: createdAt,
});

describe('WhatsApp activity dashboard', () => {
  it('keeps a conversation open for 24 hours after its latest activity', () => {
    expect(isConversationOpen('2026-11-22T12:00:00.000Z', now)).toBe(true);
  });

  it('closes a conversation after more than 24 hours without activity', () => {
    expect(isConversationOpen('2026-11-22T11:59:59.000Z', now)).toBe(false);
  });

  it('groups messages by contact and presents each thread chronologically', () => {
    const threads = groupConversationThreads([
      message('segunda', '5511999990000', '2026-11-23T11:00:00.000Z'),
      message('primeira', '5511999990000', '2026-11-23T10:00:00.000Z'),
      message('outra conversa', '5521988880000', '2026-11-23T09:00:00.000Z'),
    ], now);
    expect(threads).toHaveLength(2);
    expect(threads[0]?.messages.map((item) => item.id)).toEqual(['primeira', 'segunda']);
    expect(threads[0]?.lastMessage.id).toBe('segunda');
  });
});

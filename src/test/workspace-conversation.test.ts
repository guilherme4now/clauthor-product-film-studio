import { describe, expect, it } from 'vitest';
import { appendConversationMessage, type WorkspaceConversationMessage } from '@/lib/workspace-conversation';

describe('workspace conversation', () => {
  it('adds every submitted user message with its exact text', () => {
    const first = appendConversationMessage([], 'user', 'Quero criar 3 reels para minha pizzaria', 'message-1');
    const second = appendConversationMessage(first, 'user', 'Use um tom descontraído', 'message-2');

    expect(second).toHaveLength(2);
    expect(second[0]).toEqual({ id: 'message-1', role: 'user', text: 'Quero criar 3 reels para minha pizzaria' });
    expect(second[1]).toEqual({ id: 'message-2', role: 'user', text: 'Use um tom descontraído' });
  });

  it('does not erase previous messages when an assistant answer arrives', () => {
    const existing: WorkspaceConversationMessage[] = [{ id: 'message-1', role: 'user', text: 'Abrir Reels IA' }];
    const result = appendConversationMessage(existing, 'assistant', 'O time está pronto.', 'message-2');

    expect(result[0]).toEqual(existing[0]);
    expect(result[1]?.role).toBe('assistant');
  });
});

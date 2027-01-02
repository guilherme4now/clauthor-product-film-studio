import { describe, expect, it } from 'vitest';
import { appendConversationMessage, partitionStudioMessages, scopeWorkspaceHistory, type WorkspaceConversationMessage } from '@/lib/workspace-conversation';

describe('workspace conversation', () => {
  it('adds every submitted user message with its exact text', () => {
    const first = appendConversationMessage([], 'user', 'Quero criar 3 reels para minha pizzaria', 'message-1');
    const second = appendConversationMessage(first, 'user', 'Use um tom descontraído', 'message-2');

    expect(second).toHaveLength(2);
    expect(second[0]).toEqual({ id: 'message-1', role: 'user', text: 'Quero criar 3 reels para minha pizzaria' });
    expect(second[1]).toEqual({ id: 'message-2', role: 'user', text: 'Use um tom descontraído' });
  });

  it('preserves the previous universal chat separately from messages in the opened studio', () => {
    const site = appendConversationMessage([], 'assistant', 'Cor alterada.', 'site-1');
    const ugc = appendConversationMessage(site, 'assistant', 'Vídeo pronto.', 'ugc-1');
    expect(partitionStudioMessages(ugc, 'site-1')).toEqual({previous: site, current: [ugc[1]]});
    expect(partitionStudioMessages(ugc, null)).toEqual({previous: [], current: ugc});
  });
  it('does not duplicate a job milestone on remount, but preserves milestones of another job', () => {
    const first = appendConversationMessage([], 'assistant', 'Vídeo pronto.', 'ugc:job1:completed');
    expect(appendConversationMessage(first, 'assistant', 'Vídeo pronto.', 'ugc:job1:completed')).toBe(first);
    expect(appendConversationMessage(first, 'assistant', 'Vídeo pronto.', 'ugc:job2:completed')).toHaveLength(2);
  });
  it('isolates stored project messages across changes of brand and browser reload', () => {
    const a = appendConversationMessage([], 'user', 'Café orgânico', 'a', 'cafe');
    const b = appendConversationMessage(a, 'user', 'Pneus', 'b', 'auto');
    const c = appendConversationMessage(b, 'user', 'Pergunta geral', 'c', null);
    expect(scopeWorkspaceHistory(c,'cafe')).toEqual([a[0]]);
    expect(scopeWorkspaceHistory(c,'auto')).toEqual([b[1]]);
    expect(scopeWorkspaceHistory(c,undefined)).toEqual([c[2]]);
    expect(scopeWorkspaceHistory(c,undefined,'b')).toEqual([c[2]]);
    expect(scopeWorkspaceHistory(c,undefined,'missing')).toEqual([]);
    expect(scopeWorkspaceHistory([...c, {id:'legacy',role:'assistant',text:'Outro estúdio'}],undefined)).toEqual([c[2]]);
  });
  it('does not erase previous messages when an assistant answer arrives', () => {
    const existing: WorkspaceConversationMessage[] = [{ id: 'message-1', role: 'user', text: 'Abrir Reels IA' }];
    const result = appendConversationMessage(existing, 'assistant', 'O time está pronto.', 'message-2');

    expect(result[0]).toEqual(existing[0]);
    expect(result[1]?.role).toBe('assistant');
  });
});

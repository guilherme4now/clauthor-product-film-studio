import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { archiveConversation, readConversationArchive, mergeConversationArchives } from '@/lib/chat/conversation-archive';
import { ConversationArchivePanel } from '@/components/space/conversation-archive-panel';
import type { WorkspaceConversationMessage } from '@/lib/workspace-conversation';

const message = (id: string, text: string): WorkspaceConversationMessage => ({id, text, role:'user'});
beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe('Historic chat conversations', () => {
  it('preserves multiple recent conversations across navigation and separates accounts', () => {
    expect(archiveConversation('owner-a', [message('1','Restaurante árabe')])).toBe(true);
    expect(archiveConversation('owner-a', [message('2','Site para escola')])).toBe(true);
    expect(readConversationArchive('owner-a').map(x=>x.messages[0].text)).toEqual(['Site para escola','Restaurante árabe']);
    expect(readConversationArchive('owner-b')).toEqual([]);
    expect(readConversationArchive(undefined)).toEqual([]);
    expect(archiveConversation('owner-a', [message('1','Restaurante árabe'),message('3','Logo')])).toBe(true);
    expect(readConversationArchive('owner-a')).toHaveLength(2);
    expect(readConversationArchive('owner-a')[0].messages).toHaveLength(2);
  });
  it('stores scope only for explicitly single-brand conversations and drops it on mixed revisions', () => {
    archiveConversation('owner-a', [message('1','Café')], 'cafe');
    expect(readConversationArchive('owner-a')[0].brandProjectId).toBe('cafe');
    archiveConversation('owner-a', [message('1','Café'),message('2','Outra marca')]);
    expect(readConversationArchive('owner-a')[0].brandProjectId).toBeUndefined();
  });
  it('merges local and cloud revisions without duplicate conversations or unrelated title matches', () => {
    const first = {id:'first',endedAt:'2026-12-30T10:00:00Z',messages:[message('a','Café')]};
    const next = {id:'first',endedAt:'2026-12-30T11:00:00Z',messages:[message('a','Café'),message('b','Logo')]};
    const unrelated = {id:'second',endedAt:'2026-12-30T10:30:00Z',messages:[message('c','Café')]};
    expect(mergeConversationArchives([first], [next, unrelated])).toEqual([next, unrelated]);
  });
  it('reports failed persistence instead of pretending the transcript was saved', () => {
    vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('quota')});
    expect(archiveConversation('owner-a',[message('1','Preserve me')])).toBe(false);
  });
  it('shows the current conversation and resumes a selected transcript without starting any generation', () => {
    archiveConversation('owner-a',[message('1','Restaurante árabe')]);
    archiveConversation('owner-a',[message('2','Site para escola')]);
    const onResume=vi.fn(), onContinue=vi.fn();
    const props={active:[message('2','Site para escola')], archives:readConversationArchive('owner-a'),search:'',onResume,onContinue};
    const {rerender}=render(<ConversationArchivePanel {...props}/>);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button',{name:/Site para escola/}));
    expect(onContinue).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button',{name:/Restaurante árabe/}));
    expect(onResume).toHaveBeenCalledWith(expect.objectContaining({messages:[message('1','Restaurante árabe')]}));
    rerender(<ConversationArchivePanel {...props} search="inexistente"/>);
    expect(screen.getByText('Nenhuma conversa encontrada.')).toBeInTheDocument();
  });
});

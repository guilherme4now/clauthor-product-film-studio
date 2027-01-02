import { describe, expect, it } from 'vitest';
import { selectHistoricalBrandNotes } from '@/lib/chat/brand-history-memory';
import type { ArchivedConversation } from '@/lib/chat/conversation-archive';

describe('project chat archive memory', () => {
  it('ranks relevant user text and excludes assistant output, secrets, duplicates and ambiguous legacy scope', () => {
    const archive: ArchivedConversation = {id:'a',endedAt:'2026-12-31T00:00:00.000Z',messages:[
      {id:'related',role:'user',brandProjectId:'a',text:'Vendemos café orgânico e artesanal'},
      {id:'unrelated',role:'user',brandProjectId:'a',text:'Recebemos clientes no domingo'},
      {id:'password',role:'user',brandProjectId:'a',text:'Minha senha é café artesanal'},
      {id:'assistant',role:'assistant',brandProjectId:'a',text:'Café artesanal venda confirmada sem confirmação'},
      {id:'legacy',role:'user',text:'Café artesanal marca não verificada'},
      {id:'note',role:'user',brandProjectId:'a',text:'Lembre que café artesanal é caro'},
      {id:'other',role:'user',brandProjectId:'b',text:'Café artesanal pertence a outra empresa'},
    ]};
    const result = selectHistoricalBrandNotes([archive,archive], 'a', 'café artesanal');
    expect(result).toBe('[2026-12-31] Vendemos café orgânico e artesanal');
    expect(selectHistoricalBrandNotes([archive], 'c', 'café')).toBe('');
  });
});

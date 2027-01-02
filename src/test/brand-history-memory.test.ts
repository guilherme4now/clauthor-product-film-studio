import { describe, expect, it } from 'vitest';
import { archiveObjectName, scopedArchiveNames, selectHistoricalBrandNotes } from '@/lib/chat/brand-history-memory';
import type { ArchivedConversation } from '@/lib/chat/conversation-archive';

const entry = (id: string, date: string, brandProjectId?: string): ArchivedConversation => ({
  id,endedAt:date,brandProjectId,messages:[
    {id:'a',role:'user',text:'Entrega expressa disponível às segundas.'},
    {id:'b',role:'assistant',text:'Entrega expressa inventada aos domingos.'},
  ],
});
const a=entry('b06828ba-f865-4532-bcf2-48866c288eff','2026-12-30T11:00:00.000Z','cafe');
const b=entry('6a942336-5c9b-4bb4-95e8-4bbcfdc5bf87','2026-12-31T11:00:00.000Z','outra');
describe('scoped historical brand evidence',()=>{
  it('never recalls unscoped, foreign, or assistant-generated historical content',()=>{
    const result=selectHistoricalBrandNotes([a,b,{...b,brandProjectId:undefined}],'cafe','entrega expressa');
    expect(result).toContain('segundas');
    expect(result).not.toContain('domingos');
    expect(result.split('\n')).toHaveLength(1);
    expect(selectHistoricalBrandNotes([a],'cafe','logo verde')).toBe('');
  });
  it('only fetches the latest scoped revision, never an older scope after a mixed revision',()=>{
    const mixed={...a,endedAt:'2027-01-01T11:00:00.000Z',brandProjectId:undefined};
    expect(scopedArchiveNames([archiveObjectName(a),archiveObjectName(b)],'cafe')).toEqual([archiveObjectName(a)]);
    expect(scopedArchiveNames([archiveObjectName(a),archiveObjectName(b),archiveObjectName(mixed)],'cafe')).toEqual([]);
  });
});

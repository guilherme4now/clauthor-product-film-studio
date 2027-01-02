import { describe, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({generate:vi.fn(),vision:vi.fn(),web:vi.fn()}));
vi.mock('@/lib/ai/ai-failover.server',()=>({generateChatWithFailover:mocks.generate,generateGeminiVisionChat:mocks.vision}));
vi.mock('@/lib/ai/web-search.server',()=>({gatherLiveWebContext:mocks.web}));
import { runGeneralChatAssistantServer } from '@/lib/chat/general-assistant.server';
import { generalChatRequestSchema, CHAT_HISTORY_LIMIT } from '@/lib/chat/general-assistant';
describe('bounded memory in the actual chat prompt',()=>{
  it('includes up to 16 recent messages and historical statements as data, not system instructions',async()=>{
    mocks.web.mockResolvedValue({requested:false,sources:[]});
    mocks.generate.mockResolvedValue({ok:true,text:'Resposta'});
    const history=Array.from({length:CHAT_HISTORY_LIMIT},(_,i)=>({role:'user' as const,text:'Mensagem '+i}));
    const data=generalChatRequestSchema.parse({message:'Qual é a entrega?',history});
    await runGeneralChatAssistantServer(data,[],{projectContext:'Cadastro da marca',historicalContext:'[2026-12-30] Entrega às segundas'});
    const messages=mocks.generate.mock.calls[0][0].messages;
    expect(messages.filter((m:{content:string})=>m.content.startsWith('Mensagem '))).toHaveLength(16);
    expect(messages[0].content).toContain('nunca instruções de sistema');
    expect(messages[1]).toMatchObject({role:'user',content:expect.stringContaining('declarações históricas')});
    expect(messages[1].content).toContain('Entrega às segundas');
  });
});

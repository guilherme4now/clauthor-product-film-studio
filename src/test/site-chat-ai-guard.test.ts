import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({provider:vi.fn(),acquire:vi.fn(),settle:vi.fn(),release:vi.fn(),middleware:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
  const builder={middleware:(v:unknown)=>{mocks.middleware(v);return builder;},inputValidator:()=>builder,handler:(handler:unknown)=>handler};return builder;
}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:'require-auth'}));
vi.mock('@lovable.dev/ai-gateway',()=>({generateChatCompletion:mocks.provider}));
vi.mock('@/lib/ai/usage-guard.server',()=>({acquireAiQuota:mocks.acquire,settleAiQuota:mocks.settle,releaseAiQuota:mocks.release}));
import { proposeSiteTextEdits } from '@/lib/templates/site-chat-edit.functions';
const request={data:{instruction:'Melhore o título',brand:'Marca',fields:[{key:'t0',label:'h1',value:'Olá'}]},context:{userId:'test-user'}};
const run=proposeSiteTextEdits as unknown as (args:typeof request)=>Promise<{ok:boolean;changes?:unknown;error?:string}>;
const reservation={userId:'test-user',kind:'general_chat',reservedTokens:2400};
beforeEach(()=>{mocks.provider.mockReset();mocks.acquire.mockReset();mocks.settle.mockReset();mocks.release.mockReset();mocks.acquire.mockResolvedValue({ok:true,reservation});});
describe('site AI proposals — mocked gateway and quota',()=>{
  it('uses signed-in middleware and the existing chat quota; no provider use if denied',async()=>{
    expect(mocks.middleware).toHaveBeenCalledWith(['require-auth']);
    mocks.acquire.mockResolvedValue({ok:false,message:'Saldo insuficiente'});
    expect(await run(request)).toMatchObject({ok:false,error:'Saldo insuficiente'});
    expect(mocks.provider).not.toHaveBeenCalled();
  });
  it('returns only the validated proposed changes and settles once',async()=>{
    mocks.provider.mockResolvedValue({choices:[{message:{content:'{"changes":[{"key":"t0","value":"Novo texto"}]}'}}],usage:{total_tokens:622}});
    expect(await run(request)).toEqual({ok:true,changes:[{key:'t0',value:'Novo texto'}]});
    expect(mocks.acquire).toHaveBeenCalledWith('test-user','general_chat');
    expect(mocks.settle).toHaveBeenCalledWith(reservation,622);
    expect(mocks.release).not.toHaveBeenCalled();
  });
  it('rejects an incomplete translation batch instead of returning partial changes',async()=>{
    mocks.provider.mockResolvedValue({choices:[{message:{content:'{"changes":[{"key":"t0","value":"Novo texto"}]}'}}]});
    const data={...request.data,translation:true,fields:[...request.data.fields,{key:'t1',label:'p',value:'Another text'}]};
    expect((await run({...request,data})).ok).toBe(false);
    expect(mocks.release).toHaveBeenCalledWith(reservation);
    expect(mocks.settle).not.toHaveBeenCalled();
  });
  it('releases quota on invalid or failed provider output without suggesting changes',async()=>{
    mocks.provider.mockResolvedValue({choices:[{message:{content:'{"changes":[{"key":"t999","value":"Inválido"}]}'}}]});
    expect((await run(request)).ok).toBe(false);
    expect(mocks.release).toHaveBeenCalledWith(reservation);
    expect(mocks.settle).not.toHaveBeenCalled();
    mocks.provider.mockRejectedValue(new Error('offline'));
    expect((await run(request)).ok).toBe(false);
    expect(mocks.release).toHaveBeenCalledTimes(2);
  });
});

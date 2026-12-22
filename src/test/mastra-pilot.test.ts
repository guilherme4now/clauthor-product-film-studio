import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveMastraPilotMessage } from '../lib/chat/mastra-pilot-intent';
import { isMastraPilotIdentity, runMastraPilot } from '../lib/chat/mastra-pilot.server';
import { boundedPilotHistory, readPilotUsage } from '../lib/chat/mastra-pilot-usage';
const demo = { id: 'demo-user', email: 'demo@clauthor.com', email_confirmed_at: '2026-12-21' };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe('isolated Mastra text pilot', () => {
  it('requires the exact confirmed demo identity', () => {
    expect(isMastraPilotIdentity(demo)).toBe(true);
    expect(isMastraPilotIdentity({ ...demo, email: 'demo@clauthor.com.attacker.test' })).toBe(false);
    expect(isMastraPilotIdentity({ email: demo.email })).toBe(false);
    expect(isMastraPilotIdentity(null)).toBe(false);
  });
  it('fails closed when disabled, unauthorized, or missing credentials', async () => {
    const fetchStub = vi.fn(); vi.stubGlobal('fetch', fetchStub);
    vi.stubEnv('CLAUTHOR_SERVICE_TOKEN', '');
    vi.stubEnv('MASTRA_PILOT_ENABLED', 'false');
    expect((await runMastraPilot('teste', demo)).ok).toBe(false);
    vi.stubEnv('MASTRA_PILOT_ENABLED', 'true'); vi.stubEnv('MASTRA_PILOT_AUTHORIZATION', '');
    expect((await runMastraPilot('teste', demo)).ok).toBe(false);
    vi.stubEnv('MASTRA_PILOT_AUTHORIZATION', 'Bearer test-only');
    expect((await runMastraPilot('teste', { ...demo, email: 'client@example.test' })).ok).toBe(false);
    expect(fetchStub).not.toHaveBeenCalled();
  });
  it('uses the existing dedicated token only after explicit enablement and reports unauthorized upstream', async () => {
    vi.stubEnv('MASTRA_PILOT_AUTHORIZATION', 'Basic obsolete');
    vi.stubEnv('CLAUTHOR_SERVICE_TOKEN', 'A'.repeat(32));
    vi.stubEnv('MASTRA_PILOT_ENABLED', 'true');
    const fetchStub = vi.fn(async (_url: string, _init: RequestInit) => new Response('', { status: 401 }));
    vi.stubGlobal('fetch', fetchStub);
    const result = await runMastraPilot('teste', demo);
    expect(result).toEqual({ ok: false, error: expect.stringContaining('recusou a autenticação') });
    expect((fetchStub.mock.calls[0][1].headers as Record<string, string>).Authorization).toBe('Bearer ' + 'A'.repeat(32));
  });
  it('reports the output limit when the provider has no final answer', async () => {
    vi.stubEnv('MASTRA_PILOT_ENABLED', 'true'); vi.stubEnv('CLAUTHOR_SERVICE_TOKEN', ''); vi.stubEnv('MASTRA_PILOT_AUTHORIZATION', 'Bearer test-only');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ text: '', finishReason: 'length' })));
    expect(await runMastraPilot('teste', demo)).toEqual({ ok: false, error: expect.stringContaining('MASTRA_LENGTH') });
  });
  it('uses a fixed HTTPS endpoint, no redirects, no user tokens or attachments', async () => {
    vi.stubEnv('MASTRA_PILOT_ENABLED', 'true'); vi.stubEnv('CLAUTHOR_SERVICE_TOKEN', ''); vi.stubEnv('MASTRA_PILOT_AUTHORIZATION', 'Bearer test-only');
    const fetchStub = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ text: 'Olá!' })); vi.stubGlobal('fetch', fetchStub);
    expect(await runMastraPilot('teste', demo)).toEqual({ ok: true, reply: 'Olá!', usage: {inputTokens:null,outputTokens:null} });
    const [url, init] = fetchStub.mock.calls[0];
    expect(url).toBe('https://agents.clauthor.com/api/agents/clauthor-orchestrator/generate');
    expect(init.redirect).toBe('error');
    expect(JSON.parse(String(init.body))).toEqual({ messages: [{ role: 'user', content: 'teste' }], maxSteps: 1, modelSettings: { maxOutputTokens: 1500, maxRetries: 0 } });
  });
});

describe('demo-only natural-language pilot', () => {
  it('does not route ordinary chats or album requests to Mastra by default', () => {
    expect(resolveMastraPilotMessage('Olá', false)).toBeNull();
    expect(resolveMastraPilotMessage('Quero um álbum de pets', false)).toBeNull();
    expect(resolveMastraPilotMessage('/agentes', false)).toBeNull();
  });
  it('routes natural marketing requests in the demo home without any toggle', () => {
    for (const text of ['estrategia de marketiing', 'Estratégia de marketing', 'Crie um plano de marketing em cinco etapas', 'Olá', 'Pode detalhar a segunda etapa?']) {
      expect(resolveMastraPilotMessage(text, false, true)).toBe(text);
      expect(resolveMastraPilotMessage(text, false, false)).toBeNull();
    }
  });
  it('does not intercept album creation, pricing, attachments or unrelated slash commands', () => {
    for (const text of ['Quero um álbum de pets', 'Quanto custa o álbum?', 'Pix', '/agentes']) {
      expect(resolveMastraPilotMessage(text, false, true)).toBeNull();
    }
    expect(resolveMastraPilotMessage('Plano de marketing', false, true, true)).toBeNull();
  });
  it('accepts a natural message after mode selection, or the explicit one-shot command', () => {
    expect(resolveMastraPilotMessage('Olá', true)).toBe('Olá');
    expect(resolveMastraPilotMessage(' /AGENTE Crie um plano ', false)).toBe('Crie um plano');
    expect(resolveMastraPilotMessage('/agente', false)).toBe('');
  });
});

describe('bounded pilot conversation and provider metering', () => {
  it('reads reported counts and never invents usage', () => {
    expect(readPilotUsage({usage:{inputTokens:100,outputTokens:25}})).toEqual({inputTokens:100,outputTokens:25});
    expect(readPilotUsage({usage:{prompt_tokens:321,completion_tokens:0}})).toEqual({inputTokens:321,outputTokens:0});
    expect(readPilotUsage({usage:{inputTokens:-1,outputTokens:"5"}})).toEqual({inputTokens:null,outputTokens:null});
    expect(boundedPilotHistory([{role:'system',content:'not a turn'}])).toEqual([]);
    const pairs = Array.from({length:4},()=>[{role:'user',content:'a'.repeat(2000)},{role:'assistant',content:'b'.repeat(2000)}]).flat();
    expect(boundedPilotHistory(pairs)).toHaveLength(2);
  });
  it('remembers only successful turns for the same verified user and thread', async () => {
    vi.stubEnv('MASTRA_PILOT_ENABLED','true');
    vi.stubEnv('MASTRA_PILOT_DURABLE_ENABLED','false');
    vi.stubEnv('CLAUTHOR_SERVICE_TOKEN','A'.repeat(32));
    const fetchStub = vi.fn(async (_url: string,_init: RequestInit)=>Response.json({text:'Seu nome é Ana.',usage:{inputTokens:31,outputTokens:5}}));
    vi.stubGlobal('fetch',fetchStub);
    const result=await runMastraPilot('Meu nome é Ana.',demo,'thread-one');
    expect(result).toMatchObject({ok:true,usage:{inputTokens:31,outputTokens:5}});
    await runMastraPilot('Qual meu nome?',demo,'thread-one');
    expect(JSON.parse(String(fetchStub.mock.calls[1][1].body)).messages).toEqual([
      {role:'user',content:'Meu nome é Ana.'},{role:'assistant',content:'Seu nome é Ana.'},{role:'user',content:'Qual meu nome?'}
    ]);
    await runMastraPilot('Olá',demo,'thread-two');
    expect(JSON.parse(String(fetchStub.mock.calls[2][1].body)).messages).toEqual([{role:'user',content:'Olá'}]);
    await runMastraPilot('Olá',{...demo,id:'different-user'},'thread-one');
    expect(JSON.parse(String(fetchStub.mock.calls[3][1].body)).messages).toEqual([{role:'user',content:'Olá'}]);
  });
  it('blocks generation if durable metering cannot reserve an attempt', async () => {
    vi.stubEnv('MASTRA_PILOT_ENABLED','true');
    vi.stubEnv('MASTRA_PILOT_DURABLE_ENABLED','true');
    vi.stubEnv('CLAUTHOR_SERVICE_TOKEN','A'.repeat(32));
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','');
    const fetchStub=vi.fn(); vi.stubGlobal('fetch',fetchStub);
    expect(await runMastraPilot('Olá',demo,'thread-one')).toEqual({ok:false,error:expect.stringContaining('MASTRA_METER')});
    expect(fetchStub).not.toHaveBeenCalled();
  });
});

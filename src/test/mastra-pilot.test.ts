import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveMastraPilotMessage } from '../lib/chat/mastra-pilot-intent';
import { isMastraPilotIdentity, runMastraPilot } from '../lib/chat/mastra-pilot.server';
const demo = { email: 'demo@clauthor.com', email_confirmed_at: '2026-12-21' };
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
    expect(await runMastraPilot('teste', demo)).toEqual({ ok: true, reply: 'Olá!' });
    const [url, init] = fetchStub.mock.calls[0];
    expect(url).toBe('https://agents.clauthor.com/api/agents/clauthor-orchestrator/generate');
    expect(init.redirect).toBe('error');
    expect(JSON.parse(String(init.body))).toEqual({ messages: [{ role: 'user', content: 'teste' }], maxSteps: 1, modelSettings: { maxOutputTokens: 1500, maxRetries: 0 } });
  });
});

describe('explicit opt-in natural-language pilot', () => {
  it('does not route ordinary chats or album requests to Mastra by default', () => {
    expect(resolveMastraPilotMessage('Olá', false)).toBeNull();
    expect(resolveMastraPilotMessage('Quero um álbum de pets', false)).toBeNull();
    expect(resolveMastraPilotMessage('/agentes', false)).toBeNull();
  });
  it('accepts a natural message only after mode selection, or the explicit one-shot command', () => {
    expect(resolveMastraPilotMessage('Olá', true)).toBe('Olá');
    expect(resolveMastraPilotMessage(' /AGENTE Crie um plano ', false)).toBe('Crie um plano');
    expect(resolveMastraPilotMessage('/agente', false)).toBe('');
  });
});

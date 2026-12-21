import { afterEach, describe, expect, it, vi } from 'vitest';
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
    vi.stubEnv('MASTRA_PILOT_ENABLED', 'false');
    expect((await runMastraPilot('teste', demo)).ok).toBe(false);
    vi.stubEnv('MASTRA_PILOT_ENABLED', 'true'); vi.stubEnv('MASTRA_PILOT_AUTHORIZATION', '');
    expect((await runMastraPilot('teste', demo)).ok).toBe(false);
    vi.stubEnv('MASTRA_PILOT_AUTHORIZATION', 'Bearer test-only');
    expect((await runMastraPilot('teste', { ...demo, email: 'client@example.test' })).ok).toBe(false);
    expect(fetchStub).not.toHaveBeenCalled();
  });
  it('uses a fixed HTTPS endpoint, no redirects, no user tokens or attachments', async () => {
    vi.stubEnv('MASTRA_PILOT_ENABLED', 'true'); vi.stubEnv('MASTRA_PILOT_AUTHORIZATION', 'Bearer test-only');
    const fetchStub = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ text: 'Olá!' })); vi.stubGlobal('fetch', fetchStub);
    expect(await runMastraPilot('teste', demo)).toEqual({ ok: true, reply: 'Olá!' });
    const [url, init] = fetchStub.mock.calls[0];
    expect(url).toBe('https://agents.clauthor.com/api/agents/clauthor-orchestrator/generate');
    expect(init.redirect).toBe('error');
    expect(JSON.parse(String(init.body))).toEqual({ messages: [{ role: 'user', content: 'teste' }], maxSteps: 1, modelSettings: { maxOutputTokens: 800, maxRetries: 0 } });
  });
});

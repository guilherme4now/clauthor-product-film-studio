import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ chat: vi.fn(), fetch: vi.fn() }));
vi.mock('@lovable.dev/ai-gateway', async importOriginal => ({
  ...await importOriginal<typeof import('@lovable.dev/ai-gateway')>(),
  generateChatCompletion: mocks.chat,
}));
vi.mock('@/lib/backend/clients.server', () => ({
  env: () => undefined,
  createServiceClient: () => { throw new Error('no database in test'); },
}));
import { generateChatWithFailover, invalidateBackupAICredentialsCache, resetProviderCooldowns, isProviderInCooldown } from '@/lib/ai/ai-failover.server';
import { aiBrandNameGenerator } from '@/lib/brand-launch/name-generator.server';
import { brandBriefSchema } from '@/lib/brand-launch/domain';

beforeEach(() => {
  vi.resetAllMocks();
  invalidateBackupAICredentialsCache();
  resetProviderCooldowns();
  vi.stubGlobal('fetch', mocks.fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe('naming latency guard', () => {
  const messages = [{ role: 'user' as const, content: 'Teste' }];

  it('does not contact any provider once the budget is already exhausted', async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await generateChatWithFailover({ messages, signal: controller.signal })).toMatchObject({ ok: false, code: 'error' });
    expect(mocks.chat).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('cancels an in-flight gateway request and does not start a second provider or apply global cooldown', async () => {
    const controller = new AbortController();
    mocks.chat.mockImplementation((_payload, options: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    }));
    const result = generateChatWithFailover({ messages, signal: controller.signal, skipPublicFallback: true });
    await vi.waitFor(() => expect(mocks.chat).toHaveBeenCalledTimes(1));
    controller.abort();
    expect(await result).toMatchObject({ ok: false, code: 'error' });
    expect(mocks.chat).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(isProviderInCooldown('lovable_chat')).toBe(false);
  });

  it('keeps the naming result real and does not send briefs to the unconfigured public fallback', async () => {
    mocks.chat.mockRejectedValue(new Error('Provider temporarily unavailable'));
    const brief = brandBriefSchema.parse({ brief: 'Cafeteria artesanal de cafés especiais', segment: 'Cafeteria' });
    const result = await aiBrandNameGenerator.names({ brief, positioning: 'Cafés especiais', mode: 'more', exclude: [], count: 10 });
    expect(result.model).toBe('clauthor-local-engine');
    expect(result.raw).toMatchObject({ names: expect.any(Array) });
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.chat.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});

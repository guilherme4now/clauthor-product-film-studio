import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  limit: vi.fn(), domains: vi.fn(), single: vi.fn(), trademark: vi.fn(),
}));
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    const builder = { middleware: () => builder, inputValidator: () => builder, handler: (fn: unknown) => fn };
    return builder;
  },
}));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/lib/ai/usage-guard.server', () => ({ checkSlidingRateLimit: mocks.limit }));
vi.mock('@/lib/brand-launch/domain-check.server', () => ({ checkBrandDomains: mocks.domains, checkSingleDomain: mocks.single }));
vi.mock('@/lib/brand-launch/trademark-service.server', () => ({ trademarkSearchService: { analyzeNameLive: mocks.trademark } }));
import { runStandaloneBrandLookup } from '@/lib/chat/brand-lookup.functions';
type Input = { kind: 'domain' | 'inpi' | 'both'; target: string; domainTarget?: string };
const call = (data: Input) => (runStandaloneBrandLookup as unknown as (args: { data: Input; context: { userId: string } }) => Promise<{ reply: string }>)({ data, context: { userId: 'test-user' } });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.limit.mockReturnValue({ allowed: true });
  mocks.domains.mockResolvedValue([{ domain: 'cedral.com.br', status: 'registered', source: 'Fonte de teste' }]);
  mocks.single.mockResolvedValue({ domain: 'cedral.com', status: 'unknown', source: 'Fonte de teste' });
  mocks.trademark.mockResolvedValue({ baseLoaded: true, query: 'Cedral', source: 'Base de teste', baseVersion: 'teste', classesSearched: ['43'], matches: [] });
});
describe('combined read-only brand report', () => {
  it('uses independent name and exact domain targets, without claiming unverified availability', async () => {
    const result = await call({ kind: 'both', target: 'Cedral', domainTarget: 'cedral.com' });
    expect(mocks.single).toHaveBeenCalledWith('cedral.com');
    expect(mocks.trademark).toHaveBeenCalledWith(expect.objectContaining({ query: 'Cedral' }));
    expect(result.reply).toContain('Não foi possível confirmar');
    expect(result.reply).toContain('Isso não significa que a marca esteja livre');
  });
  it('returns domain information even if INPI fails', async () => {
    mocks.trademark.mockRejectedValue(new Error('offline'));
    const result = await call({ kind: 'both', target: 'Cedral' });
    expect(result.reply).toContain('Já registrado');
    expect(result.reply).toContain('Não foi possível consultar a base');
  });
  it('returns INPI information even if domain fails', async () => {
    mocks.domains.mockRejectedValue(new Error('offline'));
    const result = await call({ kind: 'both', target: 'Cedral' });
    expect(result.reply).toContain('Não foi possível consultar a disponibilidade');
    expect(result.reply).toContain('Base de teste');
  });
  it('does not perform any provider lookup when rate limited', async () => {
    mocks.limit.mockReturnValue({ allowed: false });
    expect((await call({ kind: 'both', target: 'Cedral' })).reply).toContain('Limite');
    expect(mocks.domains).not.toHaveBeenCalled();
    expect(mocks.trademark).not.toHaveBeenCalled();
  });
});

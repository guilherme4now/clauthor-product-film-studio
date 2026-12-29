import { beforeEach, describe, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => ({
  session: vi.fn(),
  profile: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getSession: mock.session, onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })) },
    from: vi.fn(() => ({ select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: mock.profile })) })) })),
    rpc: mock.rpc,
  },
}));
vi.mock('@/lib/next-compat/navigation', () => ({ useRouter: vi.fn() }));
import { resolveAuth } from '@/lib/auth-guard';

describe('Account authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mock.session.mockResolvedValue({ data: { session: { user: { id: 'fake-owner' } } } });
    mock.profile.mockResolvedValue({ data: { role: 'admin', onboarding_completed: true } });
  });
  it('never grants admin on the profile mirror alone', async () => {
    mock.rpc.mockResolvedValue({ data: false, error: null });
    expect(await resolveAuth()).toMatchObject({ userId: 'fake-owner', role: 'member' });
    expect(mock.rpc).toHaveBeenCalledWith('has_role', { _role: 'admin', _user_id: 'fake-owner' });
  });
  it('allows admin only with confirmation from the protected role function', async () => {
    mock.rpc.mockResolvedValue({ data: true, error: null });
    expect(await resolveAuth()).toMatchObject({ role: 'admin' });
  });
  it('fails closed when the protected role lookup fails', async () => {
    mock.rpc.mockResolvedValue({ data: null, error: { message: 'unavailable' } });
    expect(await resolveAuth()).toMatchObject({ role: 'member' });
  });
  it('does not call the admin permission RPC for a regular account', async () => {
    mock.profile.mockResolvedValue({ data: { role: 'member', onboarding_completed: true } });
    expect(await resolveAuth()).toMatchObject({ role: 'member' });
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it('rejects a missing session without reading profile or role data', async () => {
    mock.session.mockResolvedValue({ data: { session: null } });
    expect(await resolveAuth()).toMatchObject({ state: 'unauthenticated', userId: null });
    expect(mock.profile).not.toHaveBeenCalled();
    expect(mock.rpc).not.toHaveBeenCalled();
  });
});

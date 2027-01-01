import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocked = vi.hoisted(() => ({
  replace: vi.fn(), getSession: vi.fn(), assurance: vi.fn(), factors: vi.fn(), challenge: vi.fn(), updateUser: vi.fn(), ensure: vi.fn(async () => ({})),
  listener: undefined as undefined | ((event: string) => void),
}));
const router = { replace: mocked.replace };
vi.mock('@/lib/next-compat/navigation', () => ({ useRouter: () => router }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: () => mocked.ensure }));
vi.mock('@/lib/account/ensure-profile.functions', () => ({ ensureUserProfile: {} }));
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: {
    getSession: mocked.getSession,
    mfa: { getAuthenticatorAssuranceLevel: mocked.assurance, listFactors: mocked.factors, challengeAndVerify: mocked.challenge },
    updateUser: mocked.updateUser,
    onAuthStateChange: (callback: (event: string) => void) => {
      mocked.listener = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    },
  } },
}));
import { AuthPanel } from '@/components/auth/auth-panel';

describe('Account password recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/login?reset=1');
    mocked.assurance.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
    mocked.getSession.mockResolvedValue({ data: { session: { user: { id: 'test-owner' } } }, error: null });
    mocked.updateUser.mockResolvedValue({ data: { user: { id: 'test-owner' } }, error: null });
  });
  afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); });
  it('keeps a verified recovery session on the new password page instead of redirecting to chat', async () => {
    render(<AuthPanel />);
    expect(await screen.findByRole('heading', { name: 'Definir nova senha' })).toBeInTheDocument();
    expect(mocked.replace).not.toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText('Mínimo de 8 caracteres'), { target: { value: 'SenhaTeste123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    await waitFor(() => expect(mocked.updateUser).toHaveBeenCalledWith({ password: 'SenhaTeste123!' }));
    await waitFor(() => expect(mocked.replace).toHaveBeenCalledWith('/space'));
  });
  it('keeps ordinary authenticated sessions on the usual route', async () => {
    window.history.replaceState({}, '', '/login');
    render(<AuthPanel />);
    await waitFor(() => expect(mocked.replace).toHaveBeenCalledWith('/space'));
    expect(screen.queryByRole('heading', { name: 'Definir nova senha' })).not.toBeInTheDocument();
  });
  it('blocks the chat until the enrolled second factor is verified', async () => {
    window.history.replaceState({}, '', '/login');
    mocked.assurance.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
    mocked.factors.mockResolvedValue({ data: { totp: [{ id: 'factor', status: 'verified' }] }, error: null });
    mocked.challenge.mockImplementation(async () => {
      mocked.assurance.mockResolvedValue({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null });
      return { error: null };
    });
    render(<AuthPanel />);
    await screen.findByRole('heading', { name: 'Verificação em duas etapas' });
    expect(mocked.replace).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Código do aplicativo autenticador'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar e entrar' }));
    await waitFor(() => expect(mocked.replace).toHaveBeenCalledWith('/space'));
    expect(mocked.challenge).toHaveBeenCalledWith({ factorId: 'factor', code: '123456' });
  });
  it('does not treat a failed or expired recovery as success', async () => {
    mocked.updateUser.mockResolvedValue({ data: { user: null }, error: { message: 'expired' } });
    render(<AuthPanel />);
    await screen.findByRole('heading', { name: 'Definir nova senha' });
    fireEvent.change(screen.getByPlaceholderText('Mínimo de 8 caracteres'), { target: { value: 'SenhaTeste123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    await waitFor(() => expect(mocked.updateUser).toHaveBeenCalled());
    expect(mocked.replace).not.toHaveBeenCalled();
  });
});

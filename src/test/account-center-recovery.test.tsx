import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  createServiceClient: vi.fn(),
  listPayments: vi.fn(),
  context: { current: undefined as unknown },
}));

// Run the actual server handler with its authenticated context and stub database I/O.
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (handler: (args: unknown) => unknown) => handler,
    };
    return builder;
  },
  useServerFn: (fn: (args: unknown) => unknown) => {
    // React test renders should see a stable server function identity.
    if (!clientFns.has(fn)) clientFns.set(fn, (args?: object) => fn({ ...args, context: mocks.context.current }));
    return clientFns.get(fn);
  },
}));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/lib/backend/clients.server', () => ({ createServiceClient: mocks.createServiceClient }));
vi.mock('@/lib/billing/payments-ledger.server', () => ({ listPaymentLedgerRecords: mocks.listPayments }));
vi.mock('@/components/billing/mercadopago-purchase-dialog', () => ({
  MercadoPagoPurchaseDialog: () => null,
  useMercadoPagoReturn: () => undefined,
}));
vi.mock('@/components/space/creatives-library-panel', () => ({
  CreativesLibraryPanel: ({ userId }: { userId: string }) => <div>Brand Kit de {userId}</div>,
}));
vi.mock('@/components/theme-toggle', () => ({ ThemeToggle: () => null }));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));

const clientFns = new Map<Function, Function>();
import { getAccountCenterOverview, updateAccountProfile, requestAccountDeletionLgpd, exportPersonalDataLgpd } from '@/lib/account/account-center.functions';
import { AccountCenter } from '@/components/space/account-center';

const userId = 'user-account-test';
const profile = {
  id: userId,
  full_name: 'Cliente teste',
  company_name: 'Marca teste',
  company_segment: 'Moda',
  company_size: 'Só eu',
  company_website: null,
  payment_provider: 'mercadopago',
  payment_customer_id: null,
  tokens_limit: 750_000,
  tokens_used: 100_000,
  tokens_reserved: 50_000,
  credits: 7,
  plan: 'free',
  role: 'member',
  subscription_status: 'inactive',
  created_at: '2026-12-01T12:00:00.000Z',
};

type DbResult = { data: unknown; error: unknown };
function tableResult(result: DbResult | Error) {
  const resolve = () => result instanceof Error ? Promise.reject(result) : Promise.resolve(result);
  const builder = {
    select: vi.fn(() => builder),
    update: vi.fn(() => builder),
    upsert: vi.fn(() => builder),
    insert: vi.fn(() => builder),
    single: vi.fn(resolve),
    eq: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    maybeSingle: vi.fn(resolve),
    then: (fulfilled: (value: DbResult) => unknown, rejected?: (error: unknown) => unknown) => resolve().then(fulfilled, rejected),
  };
  return builder;
}

function makeContext(options: { profileResult?: DbResult; identity?: string; details?: DbResult | Error } = {}) {
  const profileQuery = tableResult(options.profileResult ?? { data: profile, error: null });
  const detailsQuery = tableResult(options.details ?? { data: null, error: { code: 'PGRST205' } });
  const context = {
    userId,
    supabase: {
      auth: { getUser: vi.fn(async () => ({ data: { user: {
        id: options.identity ?? userId, email: 'cliente@example.invalid',
        created_at: profile.created_at, user_metadata: { account_details: { display_name: 'Cliente', phone: '1234' } },
      } }, error: null })) },
      from: vi.fn((table: string) => {
        if (table === 'company_profiles') return profileQuery;
        if (table === 'user_account_details') return detailsQuery;
        throw new Error('unexpected authenticated query');
      }),
    },
  };
  mocks.context.current = context;
  return { context, profileQuery, detailsQuery };
}

const overview = (context: unknown) => (getAccountCenterOverview as unknown as (args: { context: unknown }) => ReturnType<typeof getAccountCenterOverview>)({ context });

function renderAccount(initialTab: 'overview' | 'profile' | 'billing' | 'subscription' | 'privacy' = 'profile') {
  return render(<AccountCenter initialTab={initialTab} checkoutFeedback={null}
    buyingPackId={null} buyingCreditPackId={null}
    onBuyTokenPack={vi.fn()} onBuyVideoCreditPack={vi.fn()}
    onOpenIntegrations={vi.fn()} onOpenAdmin={vi.fn()}
    onSignOut={vi.fn()} onProfileRefresh={vi.fn()} />);
}

describe('Minha Conta – recovery without changing the wallet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocks.createServiceClient.mockReturnValue({
      from: vi.fn(() => tableResult({ data: [], error: null })),
    });
    mocks.listPayments.mockResolvedValue([
      { id: 'own', externalId: 'mp-own', userId, provider: 'mercadopago', status: 'approved', amountBrl: 50, createdAt: profile.created_at },
      { id: 'other', externalId: 'mp-other', userId: 'other-user', provider: 'mercadopago', status: 'approved', amountBrl: 999, createdAt: profile.created_at },
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('loads the authenticated account, real wallet and own payments, without querying Stripe for Mercado Pago', async () => {
    const { context, profileQuery, detailsQuery } = makeContext();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await overview(context);
    expect(result.profile).toMatchObject({ tokens_limit: 750_000, tokens_used: 100_000, tokens_reserved: 50_000, credits: 7 });
    expect(result.financial.payments.map(p => p.id)).toEqual(['mp-own']);
    expect(result.financial.totalInvestedCents).toBe(5000);
    expect(result.details.phone).toBe('1234');
    expect(result.unavailableSections).toEqual([]);
    expect(result.financial.stripeConfigured).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(profileQuery.eq).toHaveBeenCalledWith('id', userId);
    expect(detailsQuery.eq).toHaveBeenCalledWith('user_id', userId);
  });

  it('requires server-side AAL2 when the account has a verified factor', async () => {
    const { context } = makeContext();
    const original = await context.supabase.auth.getUser();
    context.supabase.auth.getUser.mockResolvedValue({ ...original, data: { user: { ...original.data.user, factors: [{ status: 'verified' }] } } } as never);
    await expect(overview({ ...context, claims: { aal: 'aal1' } })).rejects.toThrow('account_second_factor_required');
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
    expect(await overview({ ...context, claims: { aal: 'aal2' } })).toMatchObject({ user: { mfaEnabled: true } });
  });

  it('preserves unsaved profile text during a background credits update', async () => {
    const { context } = makeContext();
    renderAccount();
    await screen.findByText('Brand Kit de user-account-test');
    const name = screen.getByDisplayValue(profile.full_name);
    fireEvent.change(name, { target: { value: 'Nome ainda não salvo' } });
    const initialReads = context.supabase.auth.getUser.mock.calls.length;
    await act(async () => { window.dispatchEvent(new CustomEvent('clauthor:credits-updated')); });
    await waitFor(() => expect(context.supabase.auth.getUser.mock.calls.length).toBeGreaterThan(initialReads));
    expect(screen.getByDisplayValue('Nome ainda não salvo')).toBeInTheDocument();
  });

  it('recovers from the failure of a secondary query and history, keeping the confirmed balance', async () => {
    const { context } = makeContext();
    mocks.createServiceClient.mockReturnValue({
      from: vi.fn((name) => tableResult(name === 'agent_runs' ? new Error('connection interrupted') : { data: [], error: null })),
    });
    mocks.listPayments.mockRejectedValue(new Error('ledger unavailable'));
    const result = await overview(context);
    expect(result.profile.credits).toBe(7);
    expect(result.profile.tokens_limit - result.profile.tokens_used - result.profile.tokens_reserved).toBe(600_000);
    expect(result.unavailableSections).toEqual(expect.arrayContaining(['financial', 'usage']));
    expect(result.financial.payments).toEqual([]);
  });

  it('recovers even when the optional service client itself is unavailable', async () => {
    const { context } = makeContext();
    mocks.createServiceClient.mockImplementation(() => { throw new Error('optional service unavailable'); });
    mocks.listPayments.mockRejectedValue(new Error('ledger unavailable'));
    const result = await overview(context);
    expect(result.user.email).toBe('cliente@example.invalid');
    expect(result.profile.credits).toBe(7);
    expect(result.unavailableSections).toEqual(expect.arrayContaining(['financial', 'usage', 'timeline', 'support', 'subscriptions']));
  });

  it('times out a stalled optional request, rather than keeping Minha Conta loading forever', async () => {
    vi.useFakeTimers();
    const { context } = makeContext();
    mocks.listPayments.mockImplementation(() => new Promise(() => {}));
    const pending = overview(context);
    await vi.advanceTimersByTimeAsync(6_001);
    const result = await pending;
    expect(result.profile.credits).toBe(7);
    expect(result.unavailableSections).toContain('financial');
  });

  it('fails closed if the actual wallet cannot be loaded or belongs to another user', async () => {
    const { context } = makeContext({ profileResult: { data: null, error: { code: 'transient' } } });
    await expect(overview(context)).rejects.toThrow('account_profile_unavailable');
    const wrong = makeContext({ identity: 'other-user' });
    await expect(overview(wrong.context)).rejects.toThrow('account_identity_unavailable');
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
    expect(mocks.listPayments).not.toHaveBeenCalled();
  });

  it('renders Brand Kit and blocks saving incomplete personal details, even when billing fails', async () => {
    makeContext({ details: { data: null, error: { code: 'transient' } } });
    mocks.listPayments.mockRejectedValue(new Error('ledger unavailable'));
    renderAccount();
    expect(await screen.findByText('Brand Kit de user-account-test')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('histórico financeiro');
    expect(screen.queryByText('Não foi possível consultar sua conta com segurança.', { exact: false })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Financeiro' }));
    expect(screen.getByText('O histórico está temporariamente indisponível.', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('R$ 0,00')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar / Gerenciar cartões' })).not.toBeInTheDocument();
  });

  it('allows retry after a genuine profile failure and restores the account', async () => {
    makeContext({ profileResult: { data: null, error: { code: 'transient' } } });
    renderAccount();
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    makeContext();
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByText('Brand Kit de user-account-test')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
  });

  it('loads the actual legal acceptance schema without requesting nonexistent document columns', async () => {
    const { context } = makeContext();
    const legal = tableResult({ data: [{ terms_version: 'terms-v1', privacy_version: 'privacy-v1', accepted_at: profile.created_at }], error: null });
    mocks.createServiceClient.mockReturnValue({ from: vi.fn((name) => name === 'legal_acceptances' ? legal : tableResult({ data: [], error: null })) });
    const result = await overview(context);
    expect(legal.select).toHaveBeenCalledWith('terms_version, privacy_version, accepted_at');
    expect(legal.eq).toHaveBeenCalledWith('user_id', userId);
    expect(result.legalAcceptances).toEqual([{ terms_version: 'terms-v1', privacy_version: 'privacy-v1', accepted_at: profile.created_at }]);
    expect(result.unavailableSections).not.toContain('legal');
  });

  it.each(['inactive', 'none', 'canceled'])('does not disguise %s as an active Essencial subscription or block its purchase', async (status) => {
    makeContext({ profileResult: { data: { ...profile, plan: 'essential', subscription_status: status }, error: null } });
    renderAccount('subscription');
    expect(await screen.findByRole('heading', { name: 'Sem assinatura mensal ativa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assinar Essencial' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Plano atual' })).not.toBeInTheDocument();
  });

  it.each(['active', 'trialing', 'past_due'])('prevents starting a duplicate %s subscription on the same plan', async (status) => {
    makeContext({ profileResult: { data: { ...profile, plan: 'essential', subscription_status: status }, error: null } });
    renderAccount('subscription');
    expect(await screen.findByRole('heading', { name: 'Plano Essencial' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: status === 'past_due' ? 'Pagamento pendente' : 'Plano atual' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Assinar Essencial' })).not.toBeInTheDocument();
  });

  it('does not claim a profile save when no authenticated owner row was updated', async () => {
    const { context } = makeContext();
    const missingProfile = tableResult({ data: null, error: null });
    mocks.createServiceClient.mockReturnValue({ from: vi.fn(() => missingProfile) });
    const save = updateAccountProfile as unknown as (x: unknown) => Promise<{ ok: boolean }>;
    expect(await save({ data: { full_name: 'Cliente' }, context })).toMatchObject({ ok: false });
    expect(missingProfile.eq).toHaveBeenCalledWith('id', userId);
  });

  it('does not report success when complementary data persistence fails', async () => {
    const { context } = makeContext();
    const primary = tableResult({ data: { id: userId }, error: null });
    const details = tableResult({ data: null, error: { code: 'transient' } });
    const updateUserById = vi.fn();
    mocks.createServiceClient.mockReturnValue({ from: vi.fn((name) => name === 'company_profiles' ? primary : details), auth: { admin: { updateUserById } } });
    const save = updateAccountProfile as unknown as (x: unknown) => Promise<{ ok: boolean }>;
    expect(await save({ data: { full_name: 'Cliente' }, context })).toMatchObject({ ok: false });
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('uses the existing metadata fallback only for a missing optional account details table', async () => {
    const { context } = makeContext();
    const primary = tableResult({ data: { id: userId }, error: null });
    const details = tableResult({ data: null, error: { code: 'PGRST205' } });
    const audit = tableResult({ data: null, error: null });
    const updateUserById = vi.fn(async () => ({ error: null }));
    mocks.createServiceClient.mockReturnValue({
      from: vi.fn((name) => name === 'company_profiles' ? primary : name === 'user_account_details' ? details : audit),
      auth: { admin: { updateUserById } },
    });
    const save = updateAccountProfile as unknown as (x: unknown) => Promise<{ ok: boolean }>;
    expect(await save({ data: { full_name: 'Cliente' }, context })).toMatchObject({ ok: true });
    expect(updateUserById).toHaveBeenCalledWith(userId, { user_metadata: { account_details: expect.objectContaining({ user_id: userId }) } });
    updateUserById.mockResolvedValueOnce({ error: { message: 'write failed' } } as never);
    expect(await save({ data: { full_name: 'Cliente' }, context })).toMatchObject({ ok: false });
  });

  it('confirms LGPD request only after the support ticket exists', async () => {
    const { context } = makeContext();
    const failed = tableResult({ data: null, error: { code: 'transient' } });
    const audit = tableResult({ data: null, error: null });
    mocks.createServiceClient.mockReturnValue({ from: vi.fn((name) => name === 'support_tickets' ? failed : audit) });
    const request = requestAccountDeletionLgpd as unknown as (x: unknown) => Promise<{ ok: boolean }>;
    expect(await request({ data: { confirmation: 'EXCLUIR MINHA CONTA' }, context })).toMatchObject({ ok: false });
    expect(audit.insert).not.toHaveBeenCalled();
    const confirmed = tableResult({ data: { id: 'ticket-test' }, error: null });
    mocks.createServiceClient.mockReturnValue({ from: vi.fn((name) => name === 'support_tickets' ? confirmed : audit) });
    expect(await request({ data: { confirmation: 'EXCLUIR MINHA CONTA' }, context })).toMatchObject({ ok: true });
    expect(confirmed.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: userId }));
  });

  it('does not mark an incomplete export as successfully retrieved', async () => {
    const { context } = makeContext();
    const empty = tableResult({ data: [], error: null });
    const failed = tableResult({ data: null, error: { code: 'transient' } });
    mocks.createServiceClient.mockReturnValue({
      from: vi.fn((name) => name === 'legal_acceptances' ? failed : empty),
      auth: { admin: { getUserById: vi.fn(async () => ({ data: { user: { id: userId } }, error: null })) } },
    });
    const exportData = exportPersonalDataLgpd as unknown as (x: unknown) => Promise<unknown>;
    await expect(exportData({ context })).rejects.toThrow('account_export_unavailable');
  });

});

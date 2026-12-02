
import { useServerFn } from '@tanstack/react-start';
import { invokeFunction } from '@/lib/backend/invoke';
import { useRouter, useSearchParams } from '@/lib/next-compat/navigation';
import { useCallback, useEffect, useMemo, useState, Suspense } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  ArrowRight, Crown, CreditCard, Power, Search, Send,
  ShieldCheck, Users, X, Zap, TrendingUp, DollarSign,
  UserCircle, Coins, Ticket, Plug, Settings as SettingsIcon, ChevronRight,
  Check, LoaderCircle, Activity, AlertTriangle, Bot, Clapperboard, Film,
  Gauge, MessageCircle, RefreshCw, Sparkles,
} from 'lucide-react';
import { productSquads } from '@/lib/product-squads-data';
import { tokensToWords } from '@/lib/token-display';
import { supabase } from '@/lib/supabase';
import { AppShell } from '@/components/app-shell';
import { useAuthGuard } from '@/lib/auth-guard';
import { integrationRegistry, CATEGORY_LABELS, STATUS_LABELS, maskSecret, type IntegrationDef, type IntegrationStatus } from '@/lib/integration-registry';
import { CommunicationCenter } from '@/components/admin/communication-center';
import { AdminAssistant } from '@/components/admin/admin-assistant';
import { TechnicalMonitoring } from '@/components/admin/technical-monitoring';
import { TokenReservePanel } from '@/components/admin/token-reserve-panel';
import { TokenUsageChart } from '@/components/admin/token-usage-chart';
import { SherlockPocPanel } from '@/components/admin/sherlock-poc-panel';
import { getAdminKpiSummary } from '@/lib/admin/admin-dashboard.functions';
import type { AdminKpiSummary } from '@/lib/admin/admin-dashboard.server';
import {
  computeAdminStats,
  computeRevenueTrend,
  resolveAdminTab,
  resolveTicketReplyStatus,
  type AdminTabKey,
} from '@/lib/admin/admin-metrics';

type AdminRow = {
  id: string;
  full_name: string;
  company_name: string;
  company_segment: string;
  company_size: string;
  company_website: string | null;
  role: 'member' | 'admin';
  plan: 'essential' | 'scale' | 'enterprise';
  tokens_used: number;
  tokens_limit: number;
  created_at: string;
  payment_provider: string | null;
  payment_customer_id: string | null;
  subscription_status: string;
};

type AgentRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  is_active: boolean;
  license: string;
  created_at: string;
};

type AuditEvent = {
  id: string;
  profile_id: string;
  event: string;
  detail: string | null;
  actor_id: string | null;
  created_at: string;
};

type TeamSetting = {
  id: string;
  squad_id: string;
  squad_name: string;
  is_active: boolean;
  sort_order: number;
};

type SupportTicket = {
  id: string;
  user_id: string;
  full_name: string | null;
  company_name: string | null;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high';
  response: string | null;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
};

type CatalogAgent = { id: string; name: string; description: string };

const PLAN_LABEL: Record<string, string> = { essential: 'Essencial', scale: 'Escala', enterprise: 'Enterprise' };
const SUB_LABEL: Record<string, string> = { active: 'Ativa', past_due: 'Pagamento atrasado', canceled: 'Cancelada', trialing: 'Em trial', none: 'Sem assinatura' };
const EVENT_LABEL: Record<string, string> = {
  plan_changed: 'Plano alterado',
  admin_promoted: 'Promovido a admin',
  admin_demoted: 'Admin revogado',
  admin_token_grant: 'Tokens distribuídos',
  token_reserve_updated: 'Reserva global atualizada',
  stripe_token_purchase: 'Compra de tokens (Stripe)',
  stripe_video_credits_purchase: 'Créditos de vídeo (Stripe)',
  stripe_team_upgrade: 'Upgrade de time (Stripe)',
  stripe_plan_upgrade: 'Upgrade de plano (Stripe)',
};

function AdminContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const auth = useAuthGuard('admin');
  const dispatchKpiSummary = useServerFn(getAdminKpiSummary);

  const [rows, setRows] = useState<AdminRow[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [kpiSummary, setKpiSummary] = useState<AdminKpiSummary | null>(null);
  const [refreshingKpis, setRefreshingKpis] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actingId, setActingId] = useState('');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<AdminTabKey>(() => resolveAdminTab(tabParam));
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [ticketStatuses, setTicketStatuses] = useState<Record<string, SupportTicket['status']>>({});
  const [teamSettings, setTeamSettings] = useState<TeamSetting[]>([]);
  const [catalogAgents, setCatalogAgents] = useState<CatalogAgent[]>([]);
  const [newTeam, setNewTeam] = useState({ name: '', description: '', objective: '' });
  const [newTeamAgents, setNewTeamAgents] = useState<string[]>([]);
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [paymentProvider, setPaymentProvider] = useState<Record<string, string>>({});
  const [paymentStatus, setPaymentStatus] = useState<Record<string, string>>({});
  const [actingPayment, setActingPayment] = useState('');
  const [userSubs, setUserSubs] = useState<Record<string, Array<{ squad_id: string; squad_name: string; status: string; plan: string }>>>({});
  const [actingSub, setActingSub] = useState('');
  const [apiKeys, setApiKeys] = useState<Array<{
    id: string; display_name: string; description: string; provider: string;
    is_configured: boolean; category: string; config_data: Record<string, string>;
    has_secret: boolean; last_tested_at: string | null; last_test_status: string | null;
    last_test_message: string | null; last_sync_at: string | null; environment: string | null;
    error_message: string | null;
  }>>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const selectedUser = useMemo(
    () => (selectedUserId ? rows.find((r) => r.id === selectedUserId) ?? null : null),
    [rows, selectedUserId],
  );
  const setSelectedUser = useCallback((user: AdminRow | null) => {
    setSelectedUserId(user ? user.id : null);
  }, []);
  const [configIntegration, setConfigIntegration] = useState<IntegrationDef | null>(null);
  const [configValues, setConfigValues] = useState<Record<string, string>>({});
  const [configEnv, setConfigEnv] = useState<string>('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingIntegration, setTestingIntegration] = useState<string | null>(null);
  const [intSearch, setIntSearch] = useState('');
  const [intCategoryFilter, setIntCategoryFilter] = useState<string>('all');
  const [intStatusFilter, setIntStatusFilter] = useState<string>('all');
  const [selfId, setSelfId] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setRefreshingKpis(true);
    setError('');
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setLoading(false);
      setRefreshingKpis(false);
      router.replace('/login');
      return;
    }
    setSelfId(sessionData.session.user.id);
    const { data, error: rpcError } = await supabase.rpc('get_admin_overview');
    if (rpcError) {
      if (rpcError.message.includes('Not authorized')) {
        setAuthorized(false);
      } else {
        setError('Não foi possível carregar o painel agora.');
      }
      setLoading(false);
      setRefreshingKpis(false);
      return;
    }
    setAuthorized(true);
    setRows((data as AdminRow[]) ?? []);
    const [
      { data: eventData, error: eventError },
      { data: agentData, error: agentError },
      { data: ticketData, error: ticketError },
      { data: teamData, error: teamError },
      { data: catalogData, error: catalogError },
      { data: subsData, error: subsError },
      { data: apiData, error: apiError },
      kpiResult,
    ] = await Promise.all([
      supabase.rpc('get_admin_audit_events'),
      supabase.from('agent_instructions').select('id, slug, name, description, is_active, license, created_at').order('created_at', { ascending: false }),
      supabase.rpc('get_admin_support_tickets'),
      supabase.from('squad_settings').select('id, squad_id, squad_name, is_active, sort_order').order('sort_order', { ascending: true }),
      supabase.from('agent_catalog').select('id, name, description').eq('is_active', true).order('name'),
      supabase.from('user_squad_subscriptions').select('user_id, squad_id, squad_name, status, plan'),
      supabase.from('api_keys_config').select('id, display_name, description, provider, is_configured, category, config_data, has_secret, last_tested_at, last_test_status, last_test_message, last_sync_at, environment, error_message'),
      dispatchKpiSummary().catch(() => ({ ok: false as const, error: 'KPIs indisponíveis' })),
    ]);

    const failedSections = [
      eventError && 'auditoria',
      agentError && 'agentes',
      ticketError && 'suporte',
      teamError && 'times',
      catalogError && 'catálogo de agentes',
      subsError && 'assinaturas de times',
      apiError && 'integrações',
    ].filter(Boolean) as string[];

    if (failedSections.length > 0) {
      setError(`Algumas seções não puderam ser carregadas: ${failedSections.join(', ')}.`);
    }

    if (!eventError) setEvents((eventData as AuditEvent[]) ?? []);
    if (!agentError) setAgents((agentData as AgentRow[]) ?? []);
    if (!ticketError) setSupportTickets((ticketData as SupportTicket[]) ?? []);
    if (!teamError) setTeamSettings((teamData as TeamSetting[]) ?? []);
    if (!catalogError) setCatalogAgents((catalogData as CatalogAgent[]) ?? []);
    if (!subsError) {
      const map: Record<string, Array<{ squad_id: string; squad_name: string; status: string; plan: string }>> = {};
      ((subsData ?? []) as Array<{ user_id: string; squad_id: string; squad_name: string; status: string; plan: string }>).forEach((s) => {
        if (!map[s.user_id]) map[s.user_id] = [];
        map[s.user_id].push({ squad_id: s.squad_id, squad_name: s.squad_name, status: s.status, plan: s.plan });
      });
      setUserSubs(map);
    }
    if (!apiError) setApiKeys((apiData as typeof apiKeys) ?? []);
    if (kpiResult.ok) setKpiSummary(kpiResult.data);
    setLoading(false);
    setRefreshingKpis(false);
  }, [dispatchKpiSummary, router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setView(resolveAdminTab(tabParam));
  }, [tabParam]);

  const changePlan = async (profileId: string, plan: 'essential' | 'scale' | 'enterprise') => {
    setActingId(profileId);
    setError('');
    setNotice('');
    const { error: rpcError } = await supabase.rpc('set_account_plan', { p_profile: profileId, p_plan: plan });
    setActingId('');
    if (rpcError) {
      setError(rpcError.message.includes('Not authorized') ? 'Você não tem permissão para isso.' : 'Não foi possível alterar o plano.');
      return;
    }
    setNotice(`Plano atualizado para ${PLAN_LABEL[plan]}.`);
    void load(true);
  };

  const promote = async (profileId: string) => {
    setActingId(profileId);
    setError('');
    setNotice('');
    const { error: rpcError } = await supabase.rpc('promote_to_admin', { p_profile: profileId });
    setActingId('');
    if (rpcError) {
      setError(rpcError.message.includes('Not authorized') ? 'Você não tem permissão para isso.' : 'Não foi possível promover a conta.');
      return;
    }
    setNotice('Conta promovida a administrador.');
    void load(true);
  };

  const demote = async (profileId: string) => {
    setActingId(profileId);
    setError('');
    setNotice('');
    const { error: rpcError } = await supabase.rpc('demote_from_admin', { p_profile: profileId });
    setActingId('');
    if (rpcError) {
      if (rpcError.message.includes('Cannot demote yourself')) {
        setError('Você não pode revogar seu próprio admin.');
      } else if (rpcError.message.includes('last admin')) {
        setError('Não é possível revogar o único admin restante.');
      } else {
        setError('Não foi possível revogar o admin.');
      }
      return;
    }
    setNotice('Permissão de admin revogada.');
    void load(true);
  };

  const toggleAgent = async (slug: string, active: boolean) => {
    setError('');
    setNotice('');
    const { error: rpcError } = await supabase.rpc('toggle_agent_active', { p_slug: slug, p_active: active });
    if (rpcError) {
      setError('Não foi possível alterar o agente.');
      return;
    }
    void load(true);
  };

  const toggleTeam = async (teamId: string, active: boolean) => {
    setError('');
    setNotice('');
    const { error: rpcError } = await supabase.rpc('toggle_squad_active', { p_squad_id: teamId, p_active: active });
    if (rpcError) {
      setError(rpcError.message.includes('Not authorized') ? 'Você não tem permissão para isso.' : 'Não foi possível alterar o time de agentes.');
      return;
    }
    void load(true);
  };

  const createTeam = async () => {
    setCreatingTeam(true);
    setError('');
    setNotice('');
    const { error: rpcError } = await supabase.rpc('create_custom_squad', {
      p_name: newTeam.name,
      p_description: newTeam.description,
      p_objective: newTeam.objective,
      p_agents: newTeamAgents,
    });
    setCreatingTeam(false);
    if (rpcError) {
      setError(rpcError.message.includes('Not authorized') ? 'Você não tem permissão para isso.' : 'Não foi possível criar o time. Confira o nome, o objetivo e os agentes escolhidos.');
      return;
    }
    setNewTeam({ name: '', description: '', objective: '' });
    setNewTeamAgents([]);
    setNotice('Time personalizado criado com sucesso.');
    void load(true);
  };

  const grantTeam = async (profileId: string, teamId: string, price: number) => {
    setActingSub(`${profileId}:${teamId}`);
    setError('');
    setNotice('');
    const { error: grantError } = await supabase.rpc('grant_squad', {
      p_profile: profileId, p_squad_id: teamId, p_plan: 'essential', p_price_cents: price * 100,
    });
    setActingSub('');
    if (grantError) { setError(grantError.message.includes('Not authorized') ? 'Você não tem permissão para isso.' : 'Não foi possível conceder acesso ao time de agentes.'); return; }
    void load(true);
  };

  const revokeTeam = async (profileId: string, teamId: string) => {
    setActingSub(`${profileId}:${teamId}`);
    setError('');
    setNotice('');
    const { error: revokeError } = await supabase.rpc('revoke_squad', { p_profile: profileId, p_squad_id: teamId });
    setActingSub('');
    if (revokeError) { setError(revokeError.message.includes('Not authorized') ? 'Você não tem permissão para isso.' : 'Não foi possível revogar o time de agentes.'); return; }
    void load(true);
  };

  const respondToTicket = async (ticket: SupportTicket) => {
    const response = replyDrafts[ticket.id]?.trim();
    if (!response) return;
    const status = resolveTicketReplyStatus(ticket, ticketStatuses);
    setActingId(`ticket:${ticket.id}`);
    setError('');
    setNotice('');
    const { error: rpcError } = await supabase.rpc('respond_support_ticket', {
      p_ticket: ticket.id,
      p_response: response,
      p_status: status,
    });
    setActingId('');
    if (rpcError) {
      setError('Não foi possível responder ao chamado.');
      return;
    }
    setReplyDrafts((current) => ({ ...current, [ticket.id]: '' }));
    setNotice('Resposta enviada ao chamado.');
    void load(true);
  };

  const filteredRows = useMemo(() => {
    if (!search.trim()) return rows;
    const q = search.toLowerCase();
    return rows.filter((r) =>
      (r.full_name ?? '').toLowerCase().includes(q)
      || (r.company_name ?? '').toLowerCase().includes(q)
      || (r.company_segment ?? '').toLowerCase().includes(q),
    );
  }, [rows, search]);

  const stats = useMemo(() => computeAdminStats(rows, supportTickets), [rows, supportTickets]);
  const {
    enterpriseCount, scaleCount, essentialCount, totalTokensUsed, totalTokensLimit, mrr, arr, arpu,
    churnRate, openTickets, activeSubs, canceledSubs, pastDueSubs, newThisMonth, newThisWeek,
    activeUsers, inactiveUsers,
  } = stats;

  // Chart data
  const planDistribution = [
    { name: 'Essencial', value: essentialCount, fill: 'hsl(var(--scheme-chart-1))' },
    { name: 'Escala', value: scaleCount, fill: 'hsl(var(--scheme-chart-2))' },
    { name: 'Enterprise', value: enterpriseCount, fill: 'hsl(var(--scheme-chart-3))' },
  ];

  const tokenUsageData = [
    { name: 'Usados', value: totalTokensUsed, fill: 'hsl(var(--scheme-chart-1))' },
    { name: 'Disponíveis', value: Math.max(0, totalTokensLimit - totalTokensUsed), fill: 'hsl(var(--scheme-muted-foreground) / 0.3)' },
  ];

  // Real cumulative monthly history across the last 6 months computed from actual account created_at dates
  const revenueTrend = useMemo(() => computeRevenueTrend(rows), [rows]);

  if (loading || auth.state === 'loading') return (
    <div className="ds-empty" style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <div className="ds-skeleton" style={{ width: 48, height: 48, borderRadius: 12 }} />
      <p>Carregando painel administrativo</p>
    </div>
  );

  if (auth.state === 'authenticated' && auth.role !== 'admin') {
    return (
      <div className="app-content-narrow" style={{ paddingTop: 80 }}>
        <div className="ds-card ds-card-pad-lg" style={{ textAlign: 'center' }}>
          <ShieldCheck size={32} style={{ margin: '0 auto 16px', color: 'hsl(var(--scheme-muted-foreground))' }} />
          <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Acesso restrito</h2>
          <p style={{ fontSize: 14, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 24 }}>
            Este painel é disponível apenas para contas administrativas.
          </p>
          <button className="ds-btn ds-btn-primary" onClick={() => router.push('/space')}>
            Voltar ao meu espaço <ArrowRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="app-content-narrow" style={{ paddingTop: 80 }}>
        <div className="ds-card ds-card-pad-lg" style={{ textAlign: 'center' }}>
          <ShieldCheck size={32} style={{ margin: '0 auto 16px', color: 'hsl(var(--scheme-muted-foreground))' }} />
          <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Acesso restrito</h2>
          <p style={{ fontSize: 14, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 24 }}>
            Este painel é disponível apenas para contas administrativas.
          </p>
          <button className="ds-btn ds-btn-primary" onClick={() => router.push('/space')}>
            Voltar ao meu espaço <ArrowRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-content-wide">
      <div className="ds-section-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div className="ds-section-title">Painel administrativo</div>
          <div className="ds-section-sub">Gerencie planos, tokens, suporte, KPIs em tempo real e configurações da plataforma.</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {kpiSummary?.generatedAt && (
            <span style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>
              Atualizado às {new Date(kpiSummary.generatedAt).toLocaleTimeString('pt-BR')}
            </span>
          )}
          <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={refreshingKpis} onClick={() => void load(true)}>
            <RefreshCw size={13} className={refreshingKpis ? 'ds-spinner' : undefined} /> {refreshingKpis ? 'Atualizando...' : 'Atualizar KPIs'}
          </button>
        </div>
      </div>

      {error && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '12px 16px', marginBottom: 16, borderRadius: 10,
          background: 'hsl(var(--scheme-destructive) / 0.08)',
          border: '1px solid hsl(var(--scheme-destructive) / 0.2)',
          color: 'hsl(var(--scheme-destructive))', fontSize: 13,
        }}>
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}><X size={15} /></button>
        </div>
      )}

      {notice && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '12px 16px', marginBottom: 16, borderRadius: 10,
          background: 'hsl(142 45% 45% / 0.08)',
          border: '1px solid hsl(142 45% 45% / 0.25)',
          color: 'hsl(142 45% 45%)', fontSize: 13,
        }}>
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}><X size={15} /></button>
        </div>
      )}

      {/* ── Dashboard ── */}
      {view === 'dashboard' && (() => {
        const totalMrr = kpiSummary?.finance.totalMrr ?? mrr;
        const planMrr = kpiSummary?.finance.planMrr ?? mrr;
        const squadsMrr = kpiSummary?.finance.squadsMrr ?? 0;
        const totalArr = kpiSummary?.finance.arr ?? arr;
        const displayArpu = kpiSummary?.finance.arpu ?? arpu;
        const displayActiveSubs = kpiSummary?.finance.payingAccounts ?? activeSubs;
        const activeTeamSubs = kpiSummary?.finance.activeTeamSubs ?? 0;
        const conversionRate = kpiSummary?.finance.conversionRate ?? 0;
        const trialAccounts = kpiSummary?.finance.trialAccounts ?? 0;
        const displayChurnRate = kpiSummary?.finance.churnRate ?? churnRate;
        const totalUsersCount = kpiSummary?.users.total ?? rows.length;
        const newToday = kpiSummary?.users.newToday ?? 0;
        const newLast7d = kpiSummary?.users.newLast7d ?? newThisWeek;
        const newLast30d = kpiSummary?.users.newLast30d ?? newThisMonth;
        const onboardingRate = kpiSummary?.users.onboardingRate ?? 0;
        const onboardingCompleted = kpiSummary?.users.onboardingCompleted ?? 0;
        const reserveTotal = kpiSummary?.tokens.reserveTotal ?? 0;
        const reserveAvailable = kpiSummary?.tokens.reserveAvailable ?? 0;
        const reserveUsedPct = kpiSummary?.tokens.reserveUsedPct ?? 0;
        const tokensLast30d = kpiSummary?.tokens.tokensLast30d ?? 0;
        const prod = kpiSummary?.production;
        const health = kpiSummary?.supportAndHealth;

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Bloco 1: KPIs Executivos */}
            <div className="admin-exec-row">
              <div className="admin-exec-card admin-exec-primary">
                <div className="admin-exec-icon"><DollarSign size={18} /></div>
                <div className="admin-exec-body">
                  <div className="admin-exec-label">MRR Total (Planos + Times)</div>
                  <div className="admin-exec-value">R$ {totalMrr.toLocaleString('pt-BR')}<span className="admin-exec-unit">/mês</span></div>
                  <div className="admin-exec-delta">
                    <TrendingUp size={11} /> ARR R$ {totalArr.toLocaleString('pt-BR')} · Planos R$ {planMrr.toLocaleString('pt-BR')} · Times R$ {squadsMrr.toLocaleString('pt-BR')}
                  </div>
                </div>
              </div>
              <div className="admin-exec-card">
                <div className="admin-exec-icon" style={{ background: 'hsl(var(--scheme-chart-2) / 0.1)', color: 'hsl(var(--scheme-chart-2))' }}><Users size={18} /></div>
                <div className="admin-exec-body">
                  <div className="admin-exec-label">Contas cadastradas</div>
                  <div className="admin-exec-value">{totalUsersCount.toLocaleString('pt-BR')}</div>
                  <div className="admin-exec-delta">
                    <TrendingUp size={11} /> +{newToday} hoje · +{newLast7d} (7d) · +{newLast30d} (30d)
                  </div>
                </div>
              </div>
              <div className="admin-exec-card">
                <div className="admin-exec-icon" style={{ background: 'hsl(var(--scheme-chart-3) / 0.1)', color: 'hsl(var(--scheme-chart-3))' }}><Sparkles size={18} /></div>
                <div className="admin-exec-body">
                  <div className="admin-exec-label">Operações de IA</div>
                  <div className="admin-exec-value">{(prod?.totalAiOperations ?? 0).toLocaleString('pt-BR')}</div>
                  <div className="admin-exec-delta">
                    {(prod?.agentRunsTotal ?? 0).toLocaleString('pt-BR')} agentes · {(prod?.squadRunsTotal ?? 0).toLocaleString('pt-BR')} times · {(prod?.videosTotal ?? 0).toLocaleString('pt-BR')} vídeos
                  </div>
                </div>
              </div>
              <div className="admin-exec-card" style={{ cursor: 'pointer' }} onClick={() => { setView('tokens'); router.replace('/admin?tab=tokens'); }}>
                <div className="admin-exec-icon" style={{ background: 'hsl(142 45% 45% / 0.1)', color: 'hsl(142 45% 45%)' }}><Gauge size={18} /></div>
                <div className="admin-exec-body">
                  <div className="admin-exec-label">Reserva global de tokens</div>
                  <div className="admin-exec-value">{reserveTotal > 0 ? reserveAvailable.toLocaleString('pt-BR') : tokensToWords(totalTokensUsed)}</div>
                  <div className="admin-exec-delta">
                    {reserveTotal > 0
                      ? `${reserveUsedPct}% usados de ${reserveTotal.toLocaleString('pt-BR')} · 30d: ${tokensLast30d.toLocaleString('pt-BR')}`
                      : `palavras processadas · clique para configurar reserva`}
                  </div>
                </div>
              </div>
            </div>

            {/* Bloco 2: KPIs Financeiros & Crescimento */}
            <div className="ds-grid-4">
              <div className="ds-stat">
                <div className="ds-stat-header">
                  <div>
                    <div className="ds-stat-label">Assinaturas ativas</div>
                    <div className="ds-stat-value">{displayActiveSubs}</div>
                  </div>
                  <div className="ds-stat-icon" style={{ background: 'hsl(142 45% 45% / 0.1)', color: 'hsl(142 45% 45%)' }}>
                    <CreditCard size={18} />
                  </div>
                </div>
                <span style={{ fontSize: 12, color: pastDueSubs > 0 ? 'hsl(var(--scheme-destructive))' : 'hsl(var(--scheme-muted-foreground))' }}>
                  {activeTeamSubs} times · {trialAccounts} trial · {pastDueSubs} atrasados · {canceledSubs} cancelados
                </span>
              </div>
              <div className="ds-stat">
                <div className="ds-stat-header">
                  <div>
                    <div className="ds-stat-label">Ticket médio (ARPU)</div>
                    <div className="ds-stat-value">R$ {displayArpu.toLocaleString('pt-BR')}</div>
                  </div>
                  <div className="ds-stat-icon" style={{ background: 'hsl(var(--scheme-chart-1) / 0.1)', color: 'hsl(var(--scheme-chart-1))' }}>
                    <TrendingUp size={18} />
                  </div>
                </div>
                <span style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
                  conversão {conversionRate}% · churn {displayChurnRate}%
                </span>
              </div>
              <div className="ds-stat">
                <div className="ds-stat-header">
                  <div>
                    <div className="ds-stat-label">Onboarding concluído</div>
                    <div className="ds-stat-value">{onboardingRate}%</div>
                  </div>
                  <div className="ds-stat-icon" style={{ background: 'hsl(var(--scheme-chart-2) / 0.1)', color: 'hsl(var(--scheme-chart-2))' }}>
                    <UserCircle size={18} />
                  </div>
                </div>
                <span style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
                  {onboardingCompleted} de {totalUsersCount} contas ativadas
                </span>
              </div>
              <div className="ds-stat">
                <div className="ds-stat-header">
                  <div>
                    <div className="ds-stat-label">Usuários ativos (uso IA)</div>
                    <div className="ds-stat-value">{activeUsers}</div>
                  </div>
                  <div className="ds-stat-icon" style={{ background: 'hsl(var(--scheme-chart-3) / 0.1)', color: 'hsl(var(--scheme-chart-3))' }}>
                    <Activity size={18} />
                  </div>
                </div>
                <span style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
                  {inactiveUsers} sem consumo · {tokensToWords(totalTokensUsed)} palavras
                </span>
              </div>
            </div>

            {/* Bloco 3: KPIs de Produção IA, Canais & Saúde */}
            <div className="ds-grid-4">
              <div className="ds-stat">
                <div className="ds-stat-header">
                  <div>
                    <div className="ds-stat-label">Agentes & Times IA</div>
                    <div className="ds-stat-value">{((prod?.agentRunsTotal ?? 0) + (prod?.squadRunsTotal ?? 0)).toLocaleString('pt-BR')}</div>
                  </div>
                  <div className="ds-stat-icon" style={{ background: 'hsl(var(--scheme-chart-1) / 0.1)', color: 'hsl(var(--scheme-chart-1))' }}>
                    <Bot size={18} />
                  </div>
                </div>
                <span style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
                  30d: {(prod?.agentRuns30d ?? 0) + (prod?.squadRuns30d ?? 0)} · sucesso {prod?.agentSuccessRate ?? 0}% / {prod?.squadSuccessRate ?? 0}%
                </span>
              </div>
              <div className="ds-stat">
                <div className="ds-stat-header">
                  <div>
                    <div className="ds-stat-label">Vídeos & Influencer IA</div>
                    <div className="ds-stat-value">{(prod?.videosCompleted ?? 0).toLocaleString('pt-BR')} / {(prod?.videosTotal ?? 0).toLocaleString('pt-BR')}</div>
                  </div>
                  <div className="ds-stat-icon" style={{ background: 'hsl(var(--scheme-chart-3) / 0.1)', color: 'hsl(var(--scheme-chart-3))' }}>
                    <Film size={18} />
                  </div>
                </div>
                <span style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
                  {prod?.influencerCampaignsTotal ?? 0} campanhas · {(prod?.videoCreditsInCirculation ?? 0).toLocaleString('pt-BR')} créd. ativos
                </span>
              </div>
              <div className="ds-stat">
                <div className="ds-stat-header">
                  <div>
                    <div className="ds-stat-label">Reels & WhatsApp IA</div>
                    <div className="ds-stat-value">{(prod?.reelsProjectsTotal ?? 0).toLocaleString('pt-BR')} / {(prod?.whatsappConnected ?? 0).toLocaleString('pt-BR')}</div>
                  </div>
                  <div className="ds-stat-icon" style={{ background: 'hsl(142 45% 45% / 0.1)', color: 'hsl(142 45% 45%)' }}>
                    <MessageCircle size={18} />
                  </div>
                </div>
                <span style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>
                  {prod?.reelsProjectsTotal ?? 0} reels · {prod?.whatsappConnected ?? 0} instâncias · {(prod?.whatsappMessages30d ?? 0).toLocaleString('pt-BR')} msgs (30d)
                </span>
              </div>
              <div className="ds-stat" style={{ cursor: 'pointer' }} onClick={() => { setView((health?.unresolvedErrors ?? 0) > 0 ? 'monitoring' : 'support'); router.replace(`/admin?tab=${(health?.unresolvedErrors ?? 0) > 0 ? 'monitoring' : 'support'}`); }}>
                <div className="ds-stat-header">
                  <div>
                    <div className="ds-stat-label">Suporte & Saúde</div>
                    <div className="ds-stat-value">{openTickets} / {health?.unresolvedErrors ?? 0}</div>
                  </div>
                  <div className="ds-stat-icon" style={{ background: (health?.unresolvedErrors ?? 0) > 0 ? 'hsl(var(--scheme-destructive) / 0.1)' : 'hsl(var(--scheme-chart-4) / 0.1)', color: (health?.unresolvedErrors ?? 0) > 0 ? 'hsl(var(--scheme-destructive))' : 'hsl(var(--scheme-chart-4))' }}>
                    {(health?.unresolvedErrors ?? 0) > 0 ? <AlertTriangle size={18} /> : <Ticket size={18} />}
                  </div>
                </div>
                <span style={{ fontSize: 12, color: (health?.unresolvedErrors ?? 0) > 0 ? 'hsl(var(--scheme-destructive))' : 'hsl(var(--scheme-muted-foreground))' }}>
                  {openTickets} chamados ({health?.highPriorityTickets ?? 0} alta) · {health?.unresolvedErrors ?? 0} erros · {health?.unresolvedWarnings ?? 0} avisos
                </span>
              </div>
            </div>

            {/* Bloco 4: Gráficos de Receita e Crescimento */}
            <div className="ds-grid-2">
              <div className="ds-card ds-card-pad-lg">
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Receita recorrente (MRR de planos)</h3>
                <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 20 }}>Evolução real acumulada nos últimos 6 meses (contas pagantes ativas)</p>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={revenueTrend}>
                    <defs>
                      <linearGradient id="mrrGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="hsl(var(--scheme-chart-1))" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="hsl(var(--scheme-chart-1))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--scheme-border))" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'hsl(var(--scheme-muted-foreground))' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--scheme-muted-foreground))' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v}`} />
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--scheme-popover))',
                        border: '1px solid hsl(var(--scheme-border))',
                        borderRadius: 8, fontSize: 12,
                      }}
                    />
                    <Area type="monotone" dataKey="mrr" stroke="hsl(var(--scheme-chart-1))" strokeWidth={2} fill="url(#mrrGradient)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="ds-card ds-card-pad-lg">
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Usuários cadastrados</h3>
                <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 20 }}>Crescimento real acumulado nos últimos 6 meses</p>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={revenueTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--scheme-border))" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'hsl(var(--scheme-muted-foreground))' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--scheme-muted-foreground))' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--scheme-popover))',
                        border: '1px solid hsl(var(--scheme-border))',
                        borderRadius: 8, fontSize: 12,
                      }}
                    />
                    <Bar dataKey="users" fill="hsl(var(--scheme-chart-2))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Bloco 5: Consumo Diário de Tokens (30d) & Atividade por Canal */}
            <div className="ds-grid-2">
              <TokenUsageChart initialData={kpiSummary?.dailyUsage30d} />

              <div className="ds-card ds-card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <div className="ds-section-title" style={{ fontSize: 15 }}>Volume por módulo da plataforma</div>
                  <div style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>Distribuição real de uso entre agentes, times, vídeo, reels e WhatsApp</div>
                </div>
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={kpiSummary?.channelActivity ?? []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--scheme-border))" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--scheme-muted-foreground))' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--scheme-muted-foreground))' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          background: 'hsl(var(--scheme-popover))',
                          border: '1px solid hsl(var(--scheme-border))',
                          borderRadius: 8, fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" name="Volume" fill="hsl(var(--scheme-chart-3))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Bloco 6: Distribuição de Planos & Tokens */}
            <div className="ds-grid-2">
              <div className="ds-card ds-card-pad-lg">
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 20 }}>Distribuição de planos</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                  <ResponsiveContainer width={160} height={160}>
                    <PieChart>
                      <Pie data={planDistribution} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={2}>
                        {planDistribution.map((entry, i) => (
                          <Cell key={i} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ background: 'hsl(var(--scheme-popover))', border: '1px solid hsl(var(--scheme-border))', borderRadius: 8, fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                    {planDistribution.map((p) => (
                      <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: p.fill }} />
                        <span style={{ fontWeight: 500 }}>{p.name}</span>
                        <span style={{ color: 'hsl(var(--scheme-muted-foreground))', marginLeft: 'auto' }}>{p.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="ds-card ds-card-pad-lg">
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 20 }}>Uso de tokens (contas)</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                  <ResponsiveContainer width={160} height={160}>
                    <PieChart>
                      <Pie data={tokenUsageData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={2}>
                        {tokenUsageData.map((entry, i) => (
                          <Cell key={i} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ background: 'hsl(var(--scheme-popover))', border: '1px solid hsl(var(--scheme-border))', borderRadius: 8, fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                    {tokenUsageData.map((t) => (
                      <div key={t.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: t.fill }} />
                        <span style={{ fontWeight: 500 }}>{t.name}</span>
                        <span style={{ color: 'hsl(var(--scheme-muted-foreground))', marginLeft: 'auto' }}>{t.value.toLocaleString('pt-BR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Bloco 7: Rankings reais (Top Contas por Consumo & Top Agentes / Times) */}
            <div className="ds-grid-2">
              <div className="ds-card ds-card-pad-lg">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Coins size={15} /> Top 5 contas por consumo
                  </h3>
                  <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => { setView('tokens'); router.replace('/admin?tab=tokens'); }}>
                    Ver reserva <ChevronRight size={14} />
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {(kpiSummary?.topAccounts ?? []).map((acc) => (
                    <div key={acc.id} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, gap: 8 }}>
                        <div style={{ minWidth: 0 }}>
                          <strong>{acc.fullName}</strong>{' '}
                          <span style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>· {acc.companyName}</span>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {acc.tokensUsed.toLocaleString('pt-BR')} <small style={{ color: 'hsl(var(--scheme-muted-foreground))' }}>({acc.usagePct}%)</small>
                        </span>
                      </div>
                      <div className="ds-progress">
                        <div className={`ds-progress-bar ${acc.usagePct > 80 ? 'warning' : ''}`} style={{ width: `${acc.usagePct}%` }} />
                      </div>
                    </div>
                  ))}
                  {(!kpiSummary || kpiSummary.topAccounts.length === 0) && (
                    <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))' }}>Sem dados de consumo ainda.</p>
                  )}
                </div>
              </div>

              <div className="ds-card ds-card-pad-lg">
                <h3 style={{ fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                  <Clapperboard size={15} /> Top agentes & times ativos
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <div className="ds-stat-label" style={{ marginBottom: 8 }}>Agentes mais executados</div>
                    {(kpiSummary?.topAgents ?? []).length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {kpiSummary!.topAgents.map((a) => (
                          <div key={a.slug} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                            <code style={{ background: 'hsl(var(--scheme-muted))', padding: '2px 6px', borderRadius: 4 }}>{a.slug}</code>
                            <span style={{ color: 'hsl(var(--scheme-muted-foreground))' }}>
                              <strong>{a.runs}</strong> exec. · {a.tokens.toLocaleString('pt-BR')} tokens
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma execução de agente registrada.</p>
                    )}
                  </div>
                  <div style={{ borderTop: '1px solid hsl(var(--scheme-border))', paddingTop: 12 }}>
                    <div className="ds-stat-label" style={{ marginBottom: 8 }}>Times mais assinados</div>
                    {(kpiSummary?.topTeams ?? []).length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {kpiSummary!.topTeams.map((t) => (
                          <div key={t.squadId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                            <strong>{t.squadName}</strong>
                            <span className="ds-badge ds-badge-info">{t.subscribers} ativas</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma assinatura ativa de time ainda.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Bloco 8: Contas recentes */}
            <div className="ds-card ds-card-pad-lg">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <h3 style={{ fontSize: 15, fontWeight: 600 }}>Contas recentes</h3>
                <button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => { setView('accounts'); router.replace('/admin?tab=accounts'); }}>
                  Ver todas <ChevronRight size={14} />
                </button>
              </div>
              <div className="ds-table-wrap" style={{ border: 'none' }}>
                <table className="ds-table">
                  <thead>
                    <tr><th>Conta</th><th>Empresa</th><th>Plano</th><th>Tokens</th></tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 5).map((row) => (
                      <tr key={row.id} onClick={() => setSelectedUser(row)} style={{ cursor: 'pointer' }}>
                        <td><strong>{row.full_name}</strong><small>{new Date(row.created_at).toLocaleDateString('pt-BR')}</small></td>
                        <td>{row.company_name}<small>{row.company_segment}</small></td>
                        <td><span className="ds-badge ds-badge-info">{PLAN_LABEL[row.plan]}</span></td>
                        <td>{row.tokens_used.toLocaleString('pt-BR')}<small>de {row.tokens_limit.toLocaleString('pt-BR')}</small></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Accounts ── */}
      {view === 'accounts' && (
        <>
          <div style={{ position: 'relative', marginBottom: 16, maxWidth: 400 }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'hsl(var(--scheme-muted-foreground))' }} />
            <input
              className="ds-input"
              style={{ paddingLeft: 38 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, empresa ou segmento..."
            />
            {search && (
              <button onClick={() => setSearch('')} style={{ position: 'absolute', right: 10, top: 10 }}>
                <X size={14} />
              </button>
            )}
          </div>

          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead>
                <tr><th>Conta</th><th>Empresa</th><th>Plano</th><th>Tokens</th><th>Papel</th><th>Ações</th></tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id} onClick={() => setSelectedUser(row)} style={{ cursor: 'pointer' }}>
                    <td>
                      <strong>{row.full_name}</strong>
                      <small>{new Date(row.created_at).toLocaleDateString('pt-BR')}</small>
                    </td>
                    <td>
                      {row.company_name}
                      <small>{row.company_segment} · {row.company_size}</small>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {(['essential', 'scale', 'enterprise'] as const).map((plan) => (
                          <button
                            key={plan}
                            className={`ds-btn ds-btn-sm ${row.plan === plan ? 'ds-btn-primary' : 'ds-btn-ghost'}`}
                            onClick={() => changePlan(row.id, plan)}
                            disabled={actingId === row.id}
                          >
                            {PLAN_LABEL[plan]}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div style={{ marginBottom: 4 }}>{row.tokens_used.toLocaleString('pt-BR')} / {row.tokens_limit.toLocaleString('pt-BR')}</div>
                      <div className="ds-progress">
                        <div
                          className={`ds-progress-bar ${row.tokens_limit > 0 && row.tokens_used / row.tokens_limit > 0.8 ? 'warning' : ''}`}
                          style={{ width: `${row.tokens_limit > 0 ? Math.min(100, (row.tokens_used / row.tokens_limit) * 100) : 0}%` }}
                        />
                      </div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <span className={`ds-badge ${row.role === 'admin' ? 'ds-badge-info' : ''}`}>{row.role === 'admin' ? 'Admin' : 'Membro'}</span>
                      {row.subscription_status && row.subscription_status !== 'none' && (
                        <div style={{ marginTop: 4 }}>
                          <span className="ds-badge" style={{ fontSize: 10 }}>{SUB_LABEL[row.subscription_status] ?? row.subscription_status}</span>
                        </div>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {row.role !== 'admin' ? (
                        <button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => promote(row.id)} disabled={actingId === row.id}>
                          <Crown size={12} /> Promover
                        </button>
                      ) : (
                        <button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => demote(row.id)} disabled={actingId === row.id}>
                          Revogar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma conta encontrada.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ── Communication ── */}
      {view === 'communication' && (
        <CommunicationCenter adminRows={rows.map((r) => ({ id: r.id, full_name: r.full_name, company_name: r.company_name, plan: r.plan, subscription_status: r.subscription_status, created_at: r.created_at, tokens_used: r.tokens_used }))} />
      )}

      {/* ── AI Assistant ── */}
      {view === 'assistant' && (
        <div>
          <div style={{ marginBottom: 16 }}>
            <div className="ds-section-title" style={{ fontSize: 18 }}>Assistente inteligente</div>
            <div className="ds-section-sub" style={{ marginTop: 4 }}>Consulte dados, gere relatórios e execute ações com IA.</div>
          </div>
          <AdminAssistant adminId={selfId} />
        </div>
      )}

      {/* ── Technical Monitoring ── */}
      {view === 'monitoring' && (
        <div>
          <div style={{ marginBottom: 16 }}>
            <div className="ds-section-title" style={{ fontSize: 18 }}>Monitoramento técnico</div>
            <div className="ds-section-sub" style={{ marginTop: 4 }}>Erros, falhas de integração e eventos do sistema.</div>
          </div>
          <TechnicalMonitoring />
        </div>
      )}

      {/* ── Controlled Sherlock proof of concept ── */}
      {view === 'sherlock' && (
        <div>
          <div style={{ marginBottom: 16 }}>
            <div className="ds-section-title" style={{ fontSize: 18 }}>Sherlock PoC</div>
            <div className="ds-section-sub" style={{ marginTop: 4 }}>Execução real, isolada e auditável de um único usuário público.</div>
          </div>
          <SherlockPocPanel />
        </div>
      )}

      {/* ── Agents ── */}
      {view === 'agents' && (
        <div>
          <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 16 }}>
            Agentes importados do repositório <strong>msitarzewski/agency-agents</strong> (licença MIT).
          </p>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Agente</th><th>Slug</th><th>Licença</th><th>Status</th><th>Ação</th></tr></thead>
              <tbody>
                {agents.map((agent) => (
                  <tr key={agent.id}>
                    <td><strong>{agent.name}</strong><small>{agent.description}</small></td>
                    <td><code style={{ fontSize: 11, background: 'hsl(var(--scheme-muted))', padding: '2px 6px', borderRadius: 4 }}>{agent.slug}</code></td>
                    <td><span className="ds-badge">{agent.license}</span></td>
                    <td><span className={`ds-badge ${agent.is_active ? 'ds-badge-success' : ''}`}>{agent.is_active ? 'Ativo' : 'Inativo'}</span></td>
                    <td>
                      <button className={`ds-btn ds-btn-sm ${agent.is_active ? 'ds-btn-ghost' : 'ds-btn-secondary'}`} onClick={() => toggleAgent(agent.slug, !agent.is_active)}>
                        <Power size={12} /> {agent.is_active ? 'Desativar' : 'Ativar'}
                      </button>
                    </td>
                  </tr>
                ))}
                {agents.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhum agente importado.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Times ── */}
      {view === 'times' && (
        <div>
          <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 16 }}>
            Controle quais times de agentes estão disponíveis. Times inativos aparecem como &quot;em breve&quot;.
          </p>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Time de agentes</th><th>ID</th><th>Ordem</th><th>Status</th><th>Ação</th></tr></thead>
              <tbody>
                {teamSettings.map((team) => (
                  <tr key={team.id}>
                    <td><strong>{team.squad_name}</strong></td>
                    <td><code style={{ fontSize: 11, background: 'hsl(var(--scheme-muted))', padding: '2px 6px', borderRadius: 4 }}>{team.squad_id}</code></td>
                    <td>{team.sort_order}</td>
                    <td><span className={`ds-badge ${team.is_active ? 'ds-badge-success' : ''}`}>{team.is_active ? 'Ativo' : 'Em breve'}</span></td>
                    <td>
                      <button className={`ds-btn ds-btn-sm ${team.is_active ? 'ds-btn-ghost' : 'ds-btn-secondary'}`} onClick={() => toggleTeam(team.squad_id, !team.is_active)}>
                        <Power size={12} /> {team.is_active ? 'Desativar' : 'Ativar'}
                      </button>
                    </td>
                  </tr>
                ))}
                {teamSettings.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhum time configurado.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="ds-card ds-card-pad-lg" style={{ marginTop: 24 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Criar time personalizado</h3>
            <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 16 }}>
              O coordenador e o revisor entram automaticamente. Escolha os agentes que executarão as tarefas.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                className="ds-input"
                placeholder="Nome do time"
                value={newTeam.name}
                onChange={(e) => setNewTeam((c) => ({ ...c, name: e.target.value }))}
              />
              <textarea
                className="ds-textarea"
                rows={2}
                placeholder="Descrição curta para o cliente"
                value={newTeam.description}
                onChange={(e) => setNewTeam((c) => ({ ...c, description: e.target.value }))}
              />
              <textarea
                className="ds-textarea"
                rows={3}
                placeholder="Objetivo do time: o que ele deve entregar"
                value={newTeam.objective}
                onChange={(e) => setNewTeam((c) => ({ ...c, objective: e.target.value }))}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {catalogAgents.filter((a) => a.id !== 'coordinator' && a.id !== 'reviewer').map((agent) => {
                  const selected = newTeamAgents.includes(agent.id);
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      title={agent.description}
                      className={`ds-btn ds-btn-sm ${selected ? 'ds-btn-primary' : 'ds-btn-ghost'}`}
                      onClick={() => setNewTeamAgents((c) => (selected ? c.filter((x) => x !== agent.id) : [...c, agent.id]))}
                    >
                      {agent.name}
                    </button>
                  );
                })}
              </div>
              <div>
                <button
                  className="ds-btn ds-btn-primary"
                  onClick={createTeam}
                  disabled={creatingTeam || newTeam.name.trim().length < 3 || newTeam.objective.trim().length < 10 || newTeamAgents.length < 1}
                >
                  {creatingTeam ? 'Criando...' : 'Criar time'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Subscriptions ── */}
      {view === 'subs' && (
        <div>
          <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 16 }}>
            Gerencie quais times de agentes cada conta pode acessar.
          </p>
          <div style={{ position: 'relative', marginBottom: 16, maxWidth: 400 }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'hsl(var(--scheme-muted-foreground))' }} />
            <input className="ds-input" style={{ paddingLeft: 38 }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar conta..." />
          </div>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Conta</th><th>Empresa</th><th>Times ativos</th><th>Conceder / Revogar</th></tr></thead>
              <tbody>
                {filteredRows.map((row) => {
                  const subs = userSubs[row.id] ?? [];
                  const subTeamIds = new Set(subs.map((s) => s.squad_id));
                  const availableToGrant = teamSettings.filter((s) => s.is_active && !subTeamIds.has(s.squad_id));
                  return (
                    <tr key={row.id}>
                      <td><strong>{row.full_name}</strong></td>
                      <td>{row.company_name}</td>
                      <td>
                        {subs.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {subs.map((sub) => (
                              <span key={sub.squad_id} className="ds-badge ds-badge-info" style={{ gap: 6 }}>
                                {sub.squad_name}
                                <button onClick={() => revokeTeam(row.id, sub.squad_id)} disabled={actingSub === `${row.id}:${sub.squad_id}`} style={{ display: 'flex' }}>
                                  <X size={11} />
                                </button>
                              </span>
                            ))}
                          </div>
                        ) : <small style={{ color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhum time ativo</small>}
                      </td>
                      <td>
                        {availableToGrant.length > 0 ? (
                          <select
                            className="ds-select"
                            value=""
                            onChange={(e) => {
                              const teamId = e.target.value;
                              const team = teamSettings.find((s) => s.squad_id === teamId);
                              const template = productSquads.find((p) => p.id === teamId);
                              if (team) grantTeam(row.id, team.squad_id, template?.price ?? 0);
                            }}
                          >
                            <option value="">Conceder time...</option>
                            {availableToGrant.map((s) => (
                              <option key={s.squad_id} value={s.squad_id}>{s.squad_name}</option>
                            ))}
                          </select>
                        ) : <small style={{ color: 'hsl(var(--scheme-muted-foreground))' }}>Todas concedidas</small>}
                      </td>
                    </tr>
                  );
                })}
                {filteredRows.length === 0 && <tr><td colSpan={4} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma conta.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Support ── */}
      {view === 'support' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {supportTickets.map((ticket) => {
            const status = resolveTicketReplyStatus(ticket, ticketStatuses);
            return (
              <div key={ticket.id} className="ds-card ds-card-pad-lg">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                  <div>
                    <span className="ds-badge" style={{ marginBottom: 8 }}>
                      {ticket.priority === 'high' ? 'Prioridade alta' : ticket.priority === 'low' ? 'Prioridade baixa' : 'Prioridade normal'}
                    </span>
                    <h3 style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>{ticket.subject}</h3>
                    <small style={{ color: 'hsl(var(--scheme-muted-foreground))', fontSize: 12 }}>
                      {ticket.full_name ?? 'Sem nome'} · {ticket.company_name ?? 'Empresa não informada'} · {new Date(ticket.created_at).toLocaleString('pt-BR')}
                    </small>
                  </div>
                  <span className={`ds-badge ${ticket.status === 'resolved' || ticket.status === 'closed' ? 'ds-badge-success' : 'ds-badge-warning'}`}>
                    {ticket.status === 'open' ? 'Aberto' : ticket.status === 'in_progress' ? 'Em andamento' : ticket.status === 'resolved' ? 'Resolvido' : 'Fechado'}
                  </span>
                </div>
                <p style={{ fontSize: 13, color: 'hsl(var(--scheme-foreground) / 0.8)', lineHeight: 1.6, marginBottom: 12 }}>{ticket.message}</p>
                {ticket.response && (
                  <div style={{ padding: 12, borderRadius: 8, background: 'hsl(var(--scheme-muted) / 0.5)', marginBottom: 12 }}>
                    <small style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.1em', color: 'hsl(var(--scheme-muted-foreground))' }}>ÚLTIMA RESPOSTA</small>
                    <p style={{ fontSize: 13, marginTop: 6, color: 'hsl(var(--scheme-foreground) / 0.8)', lineHeight: 1.5 }}>{ticket.response}</p>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
                  <textarea
                    className="ds-textarea"
                    value={replyDrafts[ticket.id] ?? ''}
                    onChange={(e) => setReplyDrafts((c) => ({ ...c, [ticket.id]: e.target.value }))}
                    placeholder="Escreva uma resposta..."
                    rows={2}
                  />
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <select
                      className="ds-select"
                      value={status}
                      onChange={(e) => setTicketStatuses((c) => ({ ...c, [ticket.id]: e.target.value as SupportTicket['status'] }))}
                    >
                      <option value="in_progress">Em andamento</option>
                      <option value="resolved">Resolver</option>
                      <option value="closed">Fechar</option>
                    </select>
                    <button
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      onClick={() => void respondToTicket(ticket)}
                      disabled={actingId === `ticket:${ticket.id}` || !replyDrafts[ticket.id]?.trim()}
                    >
                      <Send size={12} /> {actingId === `ticket:${ticket.id}` ? 'Enviando...' : 'Responder'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {supportTickets.length === 0 && (
            <div className="ds-card ds-empty">
              <Ticket size={32} />
              <p>Nenhum chamado de suporte recebido.</p>
            </div>
          )}
        </div>
      )}

      {/* ── Payments ── */}
      {view === 'payments' && (
        <div>
          <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 12 }}>
            Configure o gateway de pagamento e o status da assinatura para cada conta.
          </p>
          <div style={{ position: 'relative', marginBottom: 16, maxWidth: 400 }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'hsl(var(--scheme-muted-foreground))' }} />
            <input
              className="ds-input"
              style={{ paddingLeft: 38 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar conta por nome, empresa ou segmento..."
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} style={{ position: 'absolute', right: 10, top: 10 }}>
                <X size={14} />
              </button>
            )}
          </div>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Conta</th><th>Empresa</th><th>Plano</th><th>Gateway</th><th>Status</th><th>Ação</th></tr></thead>
              <tbody>
                {filteredRows.map((row) => {
                  const currentProvider = paymentProvider[row.id] ?? row.payment_provider ?? '';
                  const currentStatus = paymentStatus[row.id] ?? row.subscription_status ?? 'none';
                  const hasChanges =
                    currentProvider !== (row.payment_provider ?? '') ||
                    currentStatus !== (row.subscription_status ?? 'none');
                  return (
                    <tr key={row.id}>
                      <td><strong>{row.full_name}</strong></td>
                      <td>{row.company_name}</td>
                      <td><span className="ds-badge">{PLAN_LABEL[row.plan]}</span></td>
                      <td>
                        <select
                          className="ds-select"
                          value={currentProvider}
                          onChange={(e) => setPaymentProvider((prev) => ({ ...prev, [row.id]: e.target.value }))}
                        >
                          <option value="">Nenhum</option>
                          <option value="asaas">Asaas</option>
                          <option value="mercado_pago">Mercado Pago</option>
                          <option value="stripe">Stripe</option>
                        </select>
                      </td>
                      <td>
                        <select
                          className="ds-select"
                          value={currentStatus}
                          onChange={(e) => setPaymentStatus((prev) => ({ ...prev, [row.id]: e.target.value }))}
                        >
                          {Object.entries(SUB_LABEL).map(([key, label]) => (
                            <option key={key} value={key}>{label}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button
                          className="ds-btn ds-btn-primary ds-btn-sm"
                          disabled={actingPayment === row.id || !hasChanges}
                          onClick={async () => {
                            setActingPayment(row.id);
                            setError('');
                            setNotice('');
                            const { error: rpcErr } = await supabase.rpc('set_payment_provider', {
                              p_profile: row.id,
                              p_provider: currentProvider,
                              p_subscription_status: currentStatus,
                            });
                            setActingPayment('');
                            if (rpcErr) { setError('Não foi possível configurar o pagamento.'); return; }
                            setNotice(`Configuração de pagamento de ${row.full_name} atualizada.`);
                            void load(true);
                          }}
                        >
                          <CreditCard size={12} /> {actingPayment === row.id ? 'Salvando...' : 'Salvar'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredRows.length === 0 && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma conta.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'tokens' && <TokenReservePanel />}

      {/* ── APIs / Integration Center ── */}
      {view === 'apis' && (() => {
        const apiMap = new Map(apiKeys.map((a) => [a.id, a]));
        const getIntStatus = (def: IntegrationDef): IntegrationStatus => {
          const db = apiMap.get(def.id);
          if (!db) return 'not_configured';
          if (db.error_message) return 'error';
          if (db.is_configured && db.has_secret) return 'connected';
          if (db.is_configured && !db.has_secret) return 'incomplete';
          return 'not_configured';
        };
        const filtered = integrationRegistry.filter((def) => {
          if (intCategoryFilter !== 'all' && def.category !== intCategoryFilter) return false;
          const status = getIntStatus(def);
          if (intStatusFilter !== 'all' && status !== intStatusFilter) return false;
          if (intSearch.trim()) {
            const q = intSearch.toLowerCase();
            if (!def.name.toLowerCase().includes(q) && !def.description.toLowerCase().includes(q)) return false;
          }
          return true;
        });
        const configuredCount = integrationRegistry.filter((d) => getIntStatus(d) === 'connected').length;
        const pendingCount = integrationRegistry.filter((d) => getIntStatus(d) === 'not_configured').length;
        const errorCount = integrationRegistry.filter((d) => getIntStatus(d) === 'error').length;

        return (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))' }}>
                Central de integrações. {configuredCount} conectadas, {pendingCount} pendentes{errorCount > 0 ? `, ${errorCount} com erro` : ''}.
              </p>
            </div>

            {/* Filters */}
            <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                <Search size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'hsl(var(--scheme-muted-foreground))' }} />
                <input className="ds-input" style={{ paddingLeft: 38 }} value={intSearch} onChange={(e) => setIntSearch(e.target.value)} placeholder="Buscar integração..." />
              </div>
              <select className="ds-select" style={{ width: 'auto' }} value={intCategoryFilter} onChange={(e) => setIntCategoryFilter(e.target.value)}>
                <option value="all">Todas as categorias</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select className="ds-select" style={{ width: 'auto' }} value={intStatusFilter} onChange={(e) => setIntStatusFilter(e.target.value)}>
                <option value="all">Todos os status</option>
                <option value="connected">Conectadas</option>
                <option value="not_configured">Pendentes</option>
                <option value="error">Com erro</option>
                <option value="incomplete">Incompletas</option>
              </select>
            </div>

            {/* Integration cards grid */}
            <div className="ds-grid-2" style={{ gap: 14 }}>
              {filtered.map((def) => {
                const db = apiMap.get(def.id);
                const status = getIntStatus(def);
                return (
                  <div key={def.id} className="ds-card ds-card-pad-lg" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                        <div style={{ width: 40, height: 40, borderRadius: 10, background: 'hsl(var(--scheme-muted) / 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Plug size={18} />
                        </div>
                        <div>
                          <strong style={{ fontSize: 14 }}>{def.name}</strong>
                          <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>{CATEGORY_LABELS[def.category]}</div>
                        </div>
                      </div>
                      <span className={`ds-badge ${status === 'connected' ? 'ds-badge-success' : status === 'error' ? 'ds-badge-danger' : status === 'incomplete' ? 'ds-badge-warning' : ''}`} style={{ fontSize: 10 }}>{STATUS_LABELS[status]}</span>
                    </div>
                    <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))', lineHeight: 1.5 }}>{def.description}</p>
                    {db?.error_message && (
                      <div style={{ fontSize: 11, color: 'hsl(var(--scheme-destructive))', padding: '8px 10px', borderRadius: 6, background: 'hsl(var(--scheme-destructive) / 0.06)' }}>
                        {db.error_message}
                      </div>
                    )}
                    {db?.last_tested_at && (
                      <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>
                        Último teste: {new Date(db.last_tested_at).toLocaleString('pt-BR')}
                        {db.last_test_status === 'success' ? ' - OK' : ` - ${db.last_test_message ?? ''}`}
                      </div>
                    )}
                    {!def.implemented && (
                      <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', fontStyle: 'italic' }}>
                        {def.notes ?? 'Estrutura preparada. Requer configuração externa.'}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, marginTop: 'auto', flexWrap: 'wrap' }}>
                      <button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => {
                        const db = apiMap.get(def.id);
                        setConfigIntegration(def);
                        setConfigValues(db?.config_data ?? (def.id === 'evolution_whatsapp' ? {
                          api_url: 'https://clauthor.com',
                          instance: 'clauthor',
                          webhook_url: 'https://clauthor.com/api/public/evolution/webhook?secret=',
                        } : {}));
                        setConfigEnv(db?.environment ?? db?.config_data?.environment ?? '');
                      }}>
                        <SettingsIcon size={12} /> Configurar
                      </button>
                      <button
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        disabled={testingIntegration === def.id}
                        onClick={async () => {
                          setTestingIntegration(def.id);
                          setError('');
                          setNotice('');
                          const { data, error: invokeError } = await invokeFunction('manage-integration', { body: { action: 'test', integrationId: def.id } });
                          setTestingIntegration(null);
                          if (invokeError) { setError(invokeError.message || 'Não foi possível testar a conexão.'); return; }
                          if (data?.error) { setError(data.error); return; }
                          if (data?.success) {
                            setNotice(data.message ?? `${def.name}: conexão validada com sucesso.`);
                          } else if (data?.message) {
                            setError(data.message);
                          }
                          void load(true);
                        }}
                      >
                        {testingIntegration === def.id ? <LoaderCircle size={12} className="ds-spinner" /> : <Zap size={12} />} Testar
                      </button>
                      {db?.is_configured && (
                        <button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={async () => {
                          setError('');
                          setNotice('');
                          const { error: invokeError } = await invokeFunction('manage-integration', { body: { action: 'clear', integrationId: def.id } });
                          if (invokeError) { setError('Não foi possível remover a configuração.'); return; }
                          setNotice(`Configuração de ${def.name} removida.`);
                          void load(true);
                        }} style={{ color: 'hsl(var(--scheme-destructive))' }}>
                          <X size={12} /> Remover
                        </button>
                      )}
                      {def.docsUrl && (
                        <a href={def.docsUrl} target="_blank" rel="noopener noreferrer" className="ds-btn ds-btn-ghost ds-btn-sm" style={{ textDecoration: 'none' }}>
                          Docs
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
              {filtered.length === 0 && (
                <div className="ds-card ds-empty" style={{ gridColumn: '1 / -1' }}>
                  <Plug size={32} />
                  <p>Nenhuma integração encontrada com os filtros selecionados.</p>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── Integration Config Modal ── */}
      {configIntegration && (
        <>
          <div onClick={() => setConfigIntegration(null)} style={{ position: 'fixed', inset: 0, background: 'hsl(0 0% 0% / 0.5)', zIndex: 90 }} />
          <div style={{
            position: 'fixed', top: 0, right: 0, bottom: 0, width: '100%', maxWidth: 520,
            background: 'hsl(var(--scheme-card))', borderLeft: '1px solid hsl(var(--scheme-border))',
            zIndex: 100, overflowY: 'auto',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: '1px solid hsl(var(--scheme-border))' }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{configIntegration.name}</div>
                <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))' }}>{CATEGORY_LABELS[configIntegration.category]}</div>
              </div>
              <button className="app-header-icon-btn" onClick={() => setConfigIntegration(null)}><X size={18} /></button>
            </div>
            <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p style={{ fontSize: 13, color: 'hsl(var(--scheme-muted-foreground))', lineHeight: 1.5 }}>{configIntegration.description}</p>
              {configIntegration.notes && (
                <div style={{ fontSize: 12, padding: '10px 12px', borderRadius: 8, background: 'hsl(var(--scheme-muted) / 0.4)', color: 'hsl(var(--scheme-muted-foreground))' }}>
                  {configIntegration.notes}
                </div>
              )}
              {configIntegration.fields.map((field) => (
                <div key={field.key}>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    {field.label}{field.required && <span style={{ color: 'hsl(var(--scheme-destructive))' }}> *</span>}
                  </label>
                  {field.helpText && <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 4 }}>{field.helpText}</div>}
                  {field.type === 'select' ? (
                    <select
                      className="ds-select"
                      value={configValues[field.key] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setConfigValues((c) => ({ ...c, [field.key]: val }));
                        if (field.key === 'environment') setConfigEnv(val);
                      }}
                    >
                      <option value="">{field.placeholder ?? 'Selecione...'}</option>
                      {field.options?.map((opt) => {
                        const value = typeof opt === 'string' ? opt : opt.value;
                        const label = typeof opt === 'string' ? opt : opt.label;
                        return <option key={value} value={value}>{label}</option>;
                      })}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea className="ds-textarea" value={configValues[field.key] ?? ''} placeholder={field.placeholder}
                      onChange={(e) => setConfigValues((c) => ({ ...c, [field.key]: e.target.value }))} rows={3} />
                  ) : (
                    <input className="ds-input" type={field.type === 'password' ? 'password' : 'text'}
                      value={configValues[field.key] ?? ''} placeholder={field.placeholder}
                      onChange={(e) => setConfigValues((c) => ({ ...c, [field.key]: e.target.value }))} />
                  )}
                  {field.isSecret && (
                    <div style={{ fontSize: 10, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 3 }}>
                      {field.type === 'password' && configValues[field.key] ? `Valor salvo: ${maskSecret(configValues[field.key])}` : 'Esta credencial é armazenada de forma segura no backend.'}
                    </div>
                  )}
                </div>
              ))}
              {configIntegration.docsUrl && (
                <a href={configIntegration.docsUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: 'hsl(var(--scheme-chart-1))' }}>
                  Como obter as credenciais para {configIntegration.name} →
                </a>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button className="ds-btn ds-btn-primary" disabled={savingConfig} onClick={async () => {
                  if (!configIntegration) return;
                  setSavingConfig(true);
                  setError('');
                  setNotice('');
                  const secretFields = configIntegration.fields.filter((f) => f.isSecret);
                  const computedHasSecret =
                    secretFields.length === 0
                      ? true
                      : secretFields.some((f) => Boolean(configValues[f.key]?.trim()));
                  const { data, error: invokeError } = await invokeFunction('manage-integration', {
                    body: {
                      action: 'save',
                      integrationId: configIntegration.id,
                      configData: configValues,
                      environment: configValues['environment'] || configEnv || null,
                      hasSecret: computedHasSecret,
                    },
                  });
                  setSavingConfig(false);
                  if (invokeError) { setError('Não foi possível salvar a configuração.'); return; }
                  if (data?.error) { setError(data.error); return; }
                  setNotice(`Configuração de ${configIntegration.name} salva com sucesso.`);
                  setConfigIntegration(null);
                  void load(true);
                }}>
                  {savingConfig ? <LoaderCircle size={14} className="ds-spinner" /> : <Check size={14} />} Salvar configuração
                </button>
                <button className="ds-btn ds-btn-ghost" onClick={() => setConfigIntegration(null)}>Cancelar</button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── Audit ── */}
      {view === 'audit' && (
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead><tr><th>Evento</th><th>Detalhe</th><th>Data</th></tr></thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td><span className="ds-badge ds-badge-info">{EVENT_LABEL[event.event] ?? event.event}</span></td>
                  <td>{event.detail ?? '—'}</td>
                  <td><small>{new Date(event.created_at).toLocaleString('pt-BR')}</small></td>
                </tr>
              ))}
              {events.length === 0 && <tr><td colSpan={3} style={{ textAlign: 'center', padding: 40, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhum evento registrado.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* ── User Detail Drawer ── */}
      {selectedUser && (
        <>
          <div
            onClick={() => setSelectedUser(null)}
            style={{ position: 'fixed', inset: 0, background: 'hsl(0 0% 0% / 0.5)', zIndex: 90 }}
          />
          <div
            style={{
              position: 'fixed', top: 0, right: 0, bottom: 0, width: '100%', maxWidth: 480,
              background: 'hsl(var(--scheme-card))', borderLeft: '1px solid hsl(var(--scheme-border))',
              zIndex: 100, overflowY: 'auto', animation: 'slide-in-right 0.3s ease-out',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: '1px solid hsl(var(--scheme-border))' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="app-header-avatar" style={{ width: 40, height: 40, fontSize: 15 }}>
                  {selectedUser.full_name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{selectedUser.full_name}</div>
                  <div style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>{selectedUser.company_name}</div>
                </div>
              </div>
              <button className="app-header-icon-btn" onClick={() => setSelectedUser(null)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Info grid */}
              <div className="ds-grid-2" style={{ gap: 12 }}>
                <div>
                  <div className="ds-stat-label">Segmento</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>{selectedUser.company_segment}</div>
                </div>
                <div>
                  <div className="ds-stat-label">Tamanho</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>{selectedUser.company_size}</div>
                </div>
                <div>
                  <div className="ds-stat-label">Website</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>{selectedUser.company_website || '—'}</div>
                </div>
                <div>
                  <div className="ds-stat-label">Criado em</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>{new Date(selectedUser.created_at).toLocaleDateString('pt-BR')}</div>
                </div>
              </div>

              {/* Plan */}
              <div>
                <div className="ds-stat-label" style={{ marginBottom: 8 }}>Plano atual</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['essential', 'scale', 'enterprise'] as const).map((plan) => (
                    <button
                      key={plan}
                      className={`ds-btn ds-btn-sm ${selectedUser.plan === plan ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                      onClick={() => {
                        changePlan(selectedUser.id, plan);
                      }}
                      disabled={actingId === selectedUser.id}
                    >
                      {PLAN_LABEL[plan]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tokens */}
              <div>
                <div className="ds-stat-label" style={{ marginBottom: 8 }}>Tokens</div>
                <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
                  {selectedUser.tokens_used.toLocaleString('pt-BR')} / {selectedUser.tokens_limit.toLocaleString('pt-BR')}
                </div>
                <div className="ds-progress">
                  <div
                    className={`ds-progress-bar ${selectedUser.tokens_limit > 0 && selectedUser.tokens_used / selectedUser.tokens_limit > 0.8 ? 'warning' : ''}`}
                    style={{ width: `${selectedUser.tokens_limit > 0 ? Math.min(100, (selectedUser.tokens_used / selectedUser.tokens_limit) * 100) : 0}%` }}
                  />
                </div>
              </div>

              {/* Role */}
              <div>
                <div className="ds-stat-label" style={{ marginBottom: 8 }}>Papel</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span className={`ds-badge ${selectedUser.role === 'admin' ? 'ds-badge-info' : ''}`}>
                    {selectedUser.role === 'admin' ? 'Admin' : 'Membro'}
                  </span>
                  {selectedUser.role !== 'admin' ? (
                    <button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => promote(selectedUser.id)} disabled={actingId === selectedUser.id}>
                      <Crown size={12} /> Promover
                    </button>
                  ) : (
                    <button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => demote(selectedUser.id)} disabled={actingId === selectedUser.id}>
                      Revogar
                    </button>
                  )}
                </div>
              </div>

              {/* Subscriptions */}
              <div>
                <div className="ds-stat-label" style={{ marginBottom: 8 }}>Times de agentes</div>
                {(userSubs[selectedUser.id] ?? []).length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(userSubs[selectedUser.id] ?? []).map((sub) => (
                      <span key={sub.squad_id} className="ds-badge ds-badge-info" style={{ gap: 6 }}>
                        {sub.squad_name}
                        <button onClick={() => revokeTeam(selectedUser.id, sub.squad_id)} disabled={actingSub === `${selectedUser.id}:${sub.squad_id}`}>
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <small style={{ color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhum time ativo</small>
                )}
              </div>

              {/* Payment */}
              <div>
                <div className="ds-stat-label" style={{ marginBottom: 8 }}>Pagamento</div>
                <div style={{ fontSize: 13 }}>
                  <div>Gateway: {selectedUser.payment_provider || 'Nenhum'}</div>
                  <div style={{ marginTop: 4, color: 'hsl(var(--scheme-muted-foreground))' }}>
                    {SUB_LABEL[selectedUser.subscription_status] ?? 'Sem assinatura'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <AppShell variant="admin">
      <Suspense fallback={<div className="ds-empty"><p>Carregando...</p></div>}>
        <AdminContent />
      </Suspense>
    </AppShell>
  );
}

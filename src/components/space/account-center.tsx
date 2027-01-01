import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { teamDirectoryHref } from '@/lib/space/team-directory-links';
import { useServerFn } from '@tanstack/react-start';
import { MercadoPagoPurchaseDialog, useMercadoPagoReturn, type MpPurchaseRequest } from '@/components/billing/mercadopago-purchase-dialog';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Gift,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  LoaderCircle,
  Lock,
  LogOut,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Aperture,
  Trash2,
  UserRound,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { TOKEN_PACKS, VIDEO_CREDIT_PACKS, type TokenPack, type VideoCreditPack } from '@/lib/billing/token-packs';
import { CURRENCY_GUIDE } from '@/lib/billing/pricing-catalog';
import { formatTokensFull, TOKEN_TOOLTIP } from '@/lib/token-display';
import { ThemeToggle } from '@/components/theme-toggle';
import {
  createAccountSupportTicket,
  createPlanUpgradeCheckoutSession,
  createStripeBillingPortalSession,
  DEFAULT_ACCOUNT_PREFERENCES,
  exportPersonalDataLgpd,
  getAccountCenterOverview,
  requestAccountDeletionLgpd,
  SAAS_PLANS,
  updateAccountProfile,
  type AccountExtendedDetails,
  type AccountPreferences,
  type StripePaymentItem,
} from '@/lib/account/account-center.functions';
import { CreativesLibraryPanel } from '@/components/space/creatives-library-panel';

type AccountTab =
  | 'overview'
  | 'tokens'
  | 'profile'
  | 'subscription'
  | 'billing'
  | 'invoices'
  | 'usage'
  | 'security'
  | 'preferences'
  | 'benefits'
  | 'timeline'
  | 'privacy'
  | 'support';

type OverviewData = Awaited<ReturnType<typeof getAccountCenterOverview>>;

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: AccountTab; label: string; icon: typeof LayoutDashboard }>;
}> = [
  { title: 'Minha conta', items: [
    { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
    { id: 'profile', label: 'Perfil & identidade', icon: UserRound },
    { id: 'tokens', label: 'Tokens & Créditos', icon: Zap },
    { id: 'subscription', label: 'Minha Assinatura', icon: Crown },
    { id: 'billing', label: 'Financeiro', icon: CreditCard },
    { id: 'security', label: 'Segurança', icon: Shield },
    { id: 'support', label: 'Suporte', icon: LifeBuoy },
  ] },
  { title: 'Financeiro e atividade', items: [
    { id: 'usage', label: 'Meu Consumo', icon: Activity },
    { id: 'invoices', label: 'Faturas & Fiscal', icon: Receipt },
    { id: 'benefits', label: 'Benefícios', icon: Gift },
    { id: 'timeline', label: 'Linha do Tempo', icon: Clock },
  ] },
  { title: 'Preferências e privacidade', items: [
    { id: 'preferences', label: 'Notificações', icon: Bell },
    { id: 'privacy', label: 'Privacidade (LGPD)', icon: Lock },
  ] },
];

const PLAN_LABEL: Record<string, string> = {
  free: 'Gratuito / Avulso',
  essential: 'Essencial',
  scale: 'Profissional',
  enterprise: 'Agência',
};

const SUB_STATUS_LABEL: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  active: { label: 'Ativa', tone: 'success' },
  trialing: { label: 'Em teste', tone: 'warning' },
  past_due: { label: 'Pagamento pendente', tone: 'danger' },
  canceled: { label: 'Cancelada', tone: 'danger' },
  inactive: { label: 'Sem assinatura', tone: 'neutral' },
  none: { label: 'Sem assinatura', tone: 'neutral' },
};

const ACCOUNT_SECTION_LABELS = {
  details: 'dados complementares',
  financial: 'histórico financeiro',
  subscriptions: 'assinaturas de times',
  usage: 'histórico de consumo',
  timeline: 'linha do tempo',
  support: 'chamados de suporte',
  legal: 'aceites legais',
} as const;

const PAYMENT_STATUS_LABEL: Record<StripePaymentItem['status'], string> = {
  paid: 'Pago',
  pending: 'Pendente',
  failed: 'Recusado',
  refunded: 'Reembolsado',
  canceled: 'Cancelado',
};

function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return withTime ? d.toLocaleString('pt-BR') : d.toLocaleDateString('pt-BR');
}

function relationshipDuration(createdAt: string): string {
  const diffDays = Math.max(1, Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24)));
  if (diffDays < 30) return `${diffDays} dia(s)`;
  const months = Math.floor(diffDays / 30);
  if (months < 12) return `${months} mês(es)`;
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  return remMonths > 0 ? `${years} ano(s) e ${remMonths} mês(es)` : `${years} ano(s)`;
}

export function AccountCenter({
  ownerId,
  initialTab,
  checkoutFeedback,
  buyingPackId,
  buyingCreditPackId,
  onBuyTokenPack,
  onBuyVideoCreditPack,
  onOpenIntegrations,
  onOpenAdmin,
  onSignOut,
  onProfileRefresh,
}: {
  ownerId?: string;
  initialTab?: AccountTab;
  checkoutFeedback: { type: 'success' | 'error'; text: string } | null;
  buyingPackId: string | null;
  buyingCreditPackId: string | null;
  onBuyTokenPack: (packId: TokenPack['id']) => Promise<void>;
  onBuyVideoCreditPack: (packId: VideoCreditPack['id']) => Promise<void>;
  onOpenIntegrations: () => void;
  onOpenAdmin: () => void;
  onSignOut: () => void;
  onProfileRefresh: () => void;
}) {
  const fetchOverview = useServerFn(getAccountCenterOverview);
  const saveProfileFn = useServerFn(updateAccountProfile);
  const openBillingPortalFn = useServerFn(createStripeBillingPortalSession);
  const startPlanCheckoutFn = useServerFn(createPlanUpgradeCheckoutSession);
  const exportLgpdFn = useServerFn(exportPersonalDataLgpd);
  const requestDeletionFn = useServerFn(requestAccountDeletionLgpd);
  const createTicketFn = useServerFn(createAccountSupportTicket);

  const [tab, setTab] = useState<AccountTab>(initialTab ?? 'overview');
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Profile & preferences form state
  const [form, setForm] = useState({
    full_name: '',
    company_name: '',
    company_segment: '',
    company_size: '',
    company_website: '',
    avatar_url: '',
    display_name: '',
    phone: '',
    tax_id: '',
    birth_date: '',
    address_line: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'Brasil',
    language: 'pt-BR',
    timezone: 'America/Sao_Paulo',
    billing_name: '',
    billing_tax_id: '',
    billing_address: '',
  });
  const [prefs, setPrefs] = useState<AccountPreferences>(DEFAULT_ACCOUNT_PREFERENCES);
  const [savingProfile, setSavingProfile] = useState(false);
  const profileEditVersion = useRef(0);
  const savedEditVersion = useRef(0);
  const emailEdited = useRef(false);
  const overviewRequest = useRef(0);
  const editProfile = (update: (current: typeof form) => typeof form) => {
    profileEditVersion.current += 1;
    setForm(update);
  };

  // Email change
  const [newEmail, setNewEmail] = useState('');
  const [changingEmail, setChangingEmail] = useState(false);

  // Plan comparison
  const [planInterval, setPlanInterval] = useState<'month' | 'year'>('month');
  const [upgradingPlanId, setUpgradingPlanId] = useState<string | null>(null);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [mpRequest, setMpRequest] = useState<MpPurchaseRequest | null>(null);

  // Payments filters & detail modal
  const [paySearch, setPaySearch] = useState('');
  const [payStatus, setPayStatus] = useState<'all' | StripePaymentItem['status']>('all');
  const [payPage, setPayPage] = useState(1);
  const [selectedPayment, setSelectedPayment] = useState<StripePaymentItem | null>(null);

  // Security states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [mfaQr, setMfaQr] = useState<{ factorId: string; qrCode: string; secret: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  // Referral copy
  const [copiedRef, setCopiedRef] = useState(false);

  // LGPD states
  const [exportingData, setExportingData] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [requestingDelete, setRequestingDelete] = useState(false);

  // Support center states
  const [ticketCategory, setTicketCategory] = useState('Financeiro');
  const [ticketPriority, setTicketPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);

  const loadOverview = useCallback(async () => {
    const request = ++overviewRequest.current;
    setLoading(true);
    setError('');
    try {
      const res = await fetchOverview();
      if (request !== overviewRequest.current) return;
      if (ownerId && res.user.id !== ownerId) throw new Error('account_identity_mismatch');
      if (profileEditVersion.current === savedEditVersion.current) {
        setForm({
          full_name: res.profile.full_name,
          company_name: res.profile.company_name,
          company_segment: res.profile.company_segment,
          company_size: res.profile.company_size,
          company_website: res.profile.company_website,
          avatar_url: res.details.avatar_url,
          display_name: res.details.display_name,
          phone: res.details.phone,
          tax_id: res.details.tax_id,
          birth_date: res.details.birth_date,
          address_line: res.details.address_line,
          city: res.details.city,
          state: res.details.state,
          postal_code: res.details.postal_code,
          country: res.details.country,
          language: res.details.language,
          timezone: res.details.timezone,
          billing_name: res.details.billing_name,
          billing_tax_id: res.details.billing_tax_id,
          billing_address: res.details.billing_address,
        });
        setPrefs(res.details.preferences);
      }
      if (!emailEdited.current) setNewEmail(res.user.email);
      setData(res);
    } catch {
      if (request !== overviewRequest.current) return;
      setData(null);
      setError('Não foi possível consultar sua conta com segurança. Tente novamente em instantes.');
    } finally {
      if (request === overviewRequest.current) setLoading(false);
    }
  }, [fetchOverview, ownerId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const onCreditsUpdated = () => {
      void loadOverview();
    };
    window.addEventListener('clauthor:credits-updated', onCreditsUpdated);
    return () => window.removeEventListener('clauthor:credits-updated', onCreditsUpdated);
  }, [loadOverview]);

  useMercadoPagoReturn((r) => {
    setNotice(r);
    if (r.type === 'success') {
      onProfileRefresh();
      void loadOverview();
    }
  });

  const tokenPercent = useMemo(() => {
    if (!data || data.profile.tokens_limit <= 0) return 0;
    return Math.min(100, Math.round((data.profile.tokens_used / data.profile.tokens_limit) * 100));
  }, [data]);

  const filteredPayments = useMemo(() => {
    if (!data) return [];
    return data.financial.payments.filter((p) => {
      if (payStatus !== 'all' && p.status !== payStatus) return false;
      if (paySearch.trim()) {
        const q = paySearch.toLowerCase();
        return (
          p.id.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.method.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, paySearch, payStatus]);

  const PAGE_SIZE = 8;
  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE));
  const pagedPayments = filteredPayments.slice((payPage - 1) * PAGE_SIZE, payPage * PAGE_SIZE);

  const handleSaveProfile = async (e?: FormEvent, overridePrefs?: AccountPreferences) => {
    if (e) e.preventDefault();
    if (!data || data.unavailableSections?.includes('details')) {
      setNotice({ type: 'error', text: 'Atualize os dados da conta antes de salvar alterações.' });
      return;
    }
    const savingVersion = profileEditVersion.current;
    setSavingProfile(true);
    setNotice(null);
    try {
      const res = await saveProfileFn({
        data: {
          ...form,
          preferences: overridePrefs ?? prefs,
        },
      });
      if (res.ok) {
        savedEditVersion.current = savingVersion;
        setNotice({ type: 'success', text: 'Alterações salvas com sucesso.' });
        onProfileRefresh();
        await loadOverview();
      } else {
        setNotice({ type: 'error', text: res.message });
      }
    } catch {
      setNotice({ type: 'error', text: 'Erro ao salvar alterações. Verifique os campos preenchidos.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangeEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || newEmail.trim() === data?.user.email) return;
    setChangingEmail(true);
    setNotice(null);
    const { error: emailErr } = await supabase.auth.updateUser({ email: newEmail.trim() });
    setChangingEmail(false);
    if (emailErr) {
      setNotice({ type: 'error', text: emailErr.message || 'Não foi possível solicitar a alteração de e-mail.' });
    } else {
      setNotice({
        type: 'success',
        text: 'Enviamos um link de confirmação de segurança para o novo e-mail. Confirme para concluir a troca.',
      });
    }
  };

  const handleOpenStripePortal = async () => {
    setOpeningPortal(true);
    setNotice(null);
    try {
      const res = await openBillingPortalFn({ data: { returnOrigin: window.location.origin } });
      if (res.ok) {
        window.location.href = res.url;
        return;
      }
      setNotice({ type: 'error', text: res.message });
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível abrir o portal financeiro do Stripe.' });
    } finally {
      setOpeningPortal(false);
    }
  };

  const handlePlanCheckout = async (planId: 'essential' | 'scale' | 'enterprise') => {
    setUpgradingPlanId(planId);
    setNotice(null);
    try {
      const res = await startPlanCheckoutFn({
        data: { planId, interval: planInterval, returnOrigin: window.location.origin },
      });
      if (res.ok) {
        window.location.href = res.checkoutUrl;
        return;
      }
      setNotice({ type: 'error', text: res.message });
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível iniciar o checkout do plano no Stripe.' });
    } finally {
      setUpgradingPlanId(null);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setNotice({ type: 'error', text: 'A nova senha deve ter pelo menos 8 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ type: 'error', text: 'As senhas digitadas não coincidem.' });
      return;
    }
    setSavingPassword(true);
    setNotice(null);
    const { error: passErr } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);
    if (passErr) {
      setNotice({ type: 'error', text: passErr.message || 'Não foi possível alterar a senha.' });
    } else {
      setNewPassword('');
      setConfirmPassword('');
      setNotice({ type: 'success', text: 'Senha alterada com sucesso.' });
    }
  };

  const handleSendPasswordReset = async () => {
    if (!data?.user.email) return;
    setNotice(null);
    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(data.user.email, {
      redirectTo: `${window.location.origin}/login?reset=1`,
    });
    if (resetErr) {
      setNotice({ type: 'error', text: 'Não foi possível enviar o e-mail de recuperação.' });
    } else {
      setNotice({ type: 'success', text: `Link de recuperação enviado para ${data.user.email}.` });
    }
  };

  const handleStartMfa = async () => {
    setMfaBusy(true);
    setNotice(null);
    const { data: enrolled, error: enrollErr } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
    setMfaBusy(false);
    if (enrollErr || !enrolled) {
      setNotice({ type: 'error', text: enrollErr?.message || 'Não foi possível iniciar a configuração do 2FA.' });
      return;
    }
    setMfaQr({
      factorId: enrolled.id,
      qrCode: enrolled.totp.qr_code,
      secret: enrolled.totp.secret,
    });
  };

  const handleVerifyMfa = async (e: FormEvent) => {
    e.preventDefault();
    if (!mfaQr || !/^\d{6}$/.test(mfaCode)) return;
    setMfaBusy(true);
    setNotice(null);
    const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId: mfaQr.factorId });
    if (chErr || !challenge) {
      setMfaBusy(false);
      setNotice({ type: 'error', text: chErr?.message || 'Falha ao validar desafio 2FA.' });
      return;
    }
    const { error: verErr } = await supabase.auth.mfa.verify({
      factorId: mfaQr.factorId,
      challengeId: challenge.id,
      code: mfaCode.trim(),
    });
    setMfaBusy(false);
    if (verErr) {
      setNotice({ type: 'error', text: 'Código inválido. Verifique o app autenticador e tente novamente.' });
    } else {
      setMfaQr(null);
      setMfaCode('');
      setNotice({ type: 'success', text: 'Autenticação em dois fatores (2FA) ativada com sucesso!' });
      await loadOverview();
    }
  };

  const handleRevokeAllSessions = async () => {
    setRevokingSessions(true);
    setNotice(null);
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'global' });
      if (signOutError) throw signOutError;
      onSignOut();
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível encerrar todas as sessões. Tente novamente.' });
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleExportLgpd = async () => {
    setExportingData(true);
    setNotice(null);
    try {
      const res = await exportLgpdFn();
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clauthor-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice({ type: 'success', text: 'Resumo dos dados da conta exportado em JSON.' });
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível exportar seus dados agora.' });
    } finally {
      setExportingData(false);
    }
  };

  const handleRequestDeletion = async (e: FormEvent) => {
    e.preventDefault();
    if (deleteConfirm !== 'EXCLUIR MINHA CONTA') {
      setNotice({ type: 'error', text: 'Digite exatamente EXCLUIR MINHA CONTA para confirmar.' });
      return;
    }
    setRequestingDelete(true);
    setNotice(null);
    try {
      const res = await requestDeletionFn({
        data: { confirmation: 'EXCLUIR MINHA CONTA', reason: deleteReason },
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setDeleteConfirm('');
      setDeleteReason('');
      setNotice({ type: 'success', text: res.message });
      await loadOverview();
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível registrar a solicitação de exclusão.' });
    } finally {
      setRequestingDelete(false);
    }
  };

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || ticketMessage.trim().length < 10) {
      setNotice({ type: 'error', text: 'Preencha o assunto e descreva sua solicitação (mínimo 10 caracteres).' });
      return;
    }
    setSendingTicket(true);
    setNotice(null);
    try {
      const res = await createTicketFn({
        data: {
          category: ticketCategory,
          priority: ticketPriority,
          subject: ticketSubject.trim(),
          message: ticketMessage.trim(),
        },
      });
      if (res.ok) {
        setTicketSubject('');
        setTicketMessage('');
        setNotice({ type: 'success', text: 'Chamado aberto! Você pode acompanhar a resposta aqui mesmo.' });
        await loadOverview();
      } else {
        setNotice({ type: 'error', text: res.message });
      }
    } catch {
      setNotice({ type: 'error', text: 'Erro ao enviar chamado de suporte.' });
    } finally {
      setSendingTicket(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="ds-empty" style={{ minHeight: '45vh' }}>
        <LoaderCircle size={24} className="ms-spinner" />
        <p>Carregando central Minha Conta…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="ds-card ds-card-pad-lg" style={{ maxWidth: 560 }}>
        <div className="ms-chat-error">
          <AlertCircle size={15} /> {error || 'Erro ao carregar dados.'}
        </div>
        <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" style={{ marginTop: 12 }} onClick={() => void loadOverview()}>
          <RefreshCw size={13} /> Tentar novamente
        </button>
      </div>
    );
  }

  const unavailable = data.unavailableSections ?? [];
  const financialUnavailable = unavailable.includes('financial');
  const detailsUnavailable = unavailable.includes('details');
  const usageUnavailable = unavailable.includes('usage');
  const stripeAvailable = data.financial.stripeConfigured;
  const subStatus = SUB_STATUS_LABEL[data.profile.subscription_status] ?? SUB_STATUS_LABEL.inactive;
  // A plan name alone is not proof of a subscription: legacy/new accounts
  // can have a default paid-plan ID without an active charge.
  const subscriptionStatus = data.profile.subscription_status;
  const isPaidPlan = SAAS_PLANS.some((p) => p.id === data.profile.plan) &&
    ['active', 'trialing', 'past_due'].includes(subscriptionStatus);
  const displayedPlanLabel = isPaidPlan ? (PLAN_LABEL[data.profile.plan] ?? data.profile.plan) : PLAN_LABEL.free;
  const currentPlan = SAAS_PLANS.find((p) => p.id === data.profile.plan) ?? SAAS_PLANS[0];
  const tokensRemainingExact = Math.max(
    0,
    data.profile.tokens_limit - data.profile.tokens_used - (data.profile.tokens_reserved ?? 0),
  );
  const initials = (data.details.display_name || data.profile.full_name || data.user.email || 'U')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="ac-shell">
      {/* Left sub-navigation (desktop) / horizontal tabs (mobile) */}
      <aside className="ac-nav" aria-label="Navegação Minha Conta">
        <div className="ac-nav-profile">
          {data.details.avatar_url ? (
            <img src={data.details.avatar_url} alt={data.details.display_name} className="ac-avatar-img" />
          ) : (
            <div className="ac-avatar-fallback">{initials}</div>
          )}
          <div className="ac-nav-profile-copy">
            <strong>{data.details.display_name || data.profile.full_name || 'Minha Conta'}</strong>
            <span>{data.user.email}</span>
            <span className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
              <Crown size={10} /> {displayedPlanLabel} · {subStatus.label}
            </span>
          </div>
        </div>

        <nav className="ac-nav-list">
          {NAV_GROUPS.slice(0, 1).map((group) => (
            <div key={group.title} className="space-y-1 pt-2 first:pt-0">
              <span className="hidden lg:block px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
                {group.title}
              </span>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={`Abrir ${item.label}`}
                    aria-current={tab === item.id ? 'page' : undefined}
                    className={cn('ac-nav-item', tab === item.id && 'is-active')}
                    onClick={() => {
                      setTab(item.id);
                      setNotice(null);
                    }}
                  >
                    <Icon size={15} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
          <details className="pt-2" open={['usage', 'invoices', 'benefits', 'preferences', 'privacy', 'timeline'].includes(tab)}>
            <summary className="cursor-pointer list-none px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground">
              Mais opções
            </summary>
            <div className="space-y-1 pt-1">
              {NAV_GROUPS.slice(1).map((group) => (
                <div key={group.title} className="space-y-1 pt-1">
                  <span className="hidden lg:block px-2.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                    {group.title}
                  </span>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={`Abrir ${item.label}`}
                        aria-current={tab === item.id ? 'page' : undefined}
                    className={cn('ac-nav-item', tab === item.id && 'is-active')}
                        onClick={() => {
                          setTab(item.id);
                          setNotice(null);
                        }}
                      >
                        <Icon size={15} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </details>
        </nav>

        <div className="ac-nav-footer">
          <button type="button" className="ac-nav-item" onClick={onOpenIntegrations}>
            <Link2 size={15} />
            <span>Integrações &amp; WhatsApp</span>
          </button>
          {data.profile.role === 'admin' && (
            <button type="button" className="ac-nav-item" onClick={onOpenAdmin}>
              <Settings size={15} />
              <span>Painel Admin</span>
            </button>
          )}
          <button type="button" className="ac-nav-item is-danger" onClick={onSignOut}>
            <LogOut size={15} />
            <span>Sair da conta</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="ac-main">
        {checkoutFeedback && (
          <div className={checkoutFeedback.type === 'success' ? 'auth-success' : 'ms-chat-error'}>
            {checkoutFeedback.text}
          </div>
        )}
        {notice && (
          <div className={notice.type === 'success' ? 'auth-success' : 'ms-chat-error'}>
            {notice.text}
          </div>
        )}

        {unavailable.length > 0 && (
          <div className="ms-account-section" role="status">
            <p className="ac-muted"><AlertCircle size={14} className="inline mr-1" />
              Não foi possível consultar: {unavailable.map((section) => ACCOUNT_SECTION_LABELS[section]).join(', ')}.
              Esses dados podem estar incompletos. O saldo exibido vem do seu perfil confirmado.
            </p>
            <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => void loadOverview()}>
              <RefreshCw size={13} /> Atualizar dados
            </button>
          </div>
        )}

        {/* ── 1. VISÃO GERAL ── */}
        {tab === 'overview' && (
          <div className="ac-stack">
            <div className="ac-hero-card">
              <div className="ac-hero-user">
                {data.details.avatar_url ? (
                  <img src={data.details.avatar_url} alt={data.details.display_name} className="ac-avatar-lg" />
                ) : (
                  <div className="ac-avatar-lg ac-avatar-fallback">{initials}</div>
                )}
                <div>
                  <div className="ac-hero-badges">
                    <span className="ds-badge ds-badge-info">{displayedPlanLabel}</span>
                    <span className={cn('ds-badge', subStatus.tone === 'success' ? 'ds-badge-success' : subStatus.tone === 'warning' ? 'ds-badge-warning' : subStatus.tone === 'neutral' ? 'ds-badge-info' : 'ds-badge-danger')}>
                      {subStatus.label}
                    </span>
                    {data.user.mfaEnabled && <span className="ds-badge ds-badge-success"><ShieldCheck size={11} /> 2FA ativo</span>}
                  </div>
                  <h2>{data.details.display_name || data.profile.full_name}</h2>
                  <p>{data.user.email} · {data.profile.company_name || 'Conta pessoal'}</p>
                  <div className="ac-hero-meta">
                    <span>Conta criada em {formatDate(data.user.createdAt)}</span>
                    <span>·</span>
                    <span>Relacionamento: {relationshipDuration(data.user.createdAt)}</span>
                    <span>·</span>
                    <span>Último acesso: {formatDate(data.user.lastSignInAt, true)}</span>
                  </div>
                </div>
              </div>
              <div className="ac-hero-actions">
                <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => setTab('tokens')}>
                  <Zap size={13} /> Comprar tokens
                </button>
                <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => setTab('subscription')}>
                  <Crown size={13} /> Gerenciar plano
                </button>
              </div>
            </div>

            <div className="ac-kpi-grid-4">
              <div className="ac-kpi">
                <span className="ac-kpi-label">Total investido</span>
                <strong className="ac-kpi-value">{financialUnavailable ? '—' : formatBrl(data.financial.totalInvestedCents)}</strong>
                <span className="ac-kpi-sub">{financialUnavailable ? 'Histórico temporariamente indisponível' : `${data.financial.approvedCount} pagamento(s) confirmado(s)`}</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Próxima cobrança</span>
                <strong className="ac-kpi-value">
                  {data.financial.nextBillingAmountCents !== null
                    ? formatBrl(data.financial.nextBillingAmountCents)
                    : isPaidPlan ? '—' : 'R$ 0,00'}
                </strong>
                <span className="ac-kpi-sub">
                  {data.financial.nextBillingDate
                    ? `Em ${formatDate(data.financial.nextBillingDate)}`
                    : isPaidPlan ? 'Data ainda não confirmada' : 'Sem assinatura mensal ativa'}
                </span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Saldo de tokens</span>
                <strong className="ac-kpi-value" title={TOKEN_TOOLTIP}>
                  {formatTokensFull(tokensRemainingExact)}
                </strong>
                <div className="ms-account-progress">
                  <i className={cn(tokenPercent >= 80 && 'is-warn', tokenPercent >= 95 && 'is-crit')} style={{ width: `${tokenPercent}%` }} />
                </div>
                <span className="ac-kpi-sub">
                  ~{Math.floor(tokensRemainingExact / 50_000)} foto(s) · {tokenPercent}% usado
                </span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Créditos de vídeo</span>
                <strong className="ac-kpi-value">{data.profile.credits}</strong>
                <span className="ac-kpi-sub">{usageUnavailable ? 'Histórico de vídeos indisponível' : `${data.usage.totalVideos} vídeo(s) gerado(s)`}</span>
              </div>
            </div>

            {/* Highlighted Token Store right on Overview for instant conversion */}
            <section className="ms-account-section ms-account-tokens-hero">
              <div className="ms-account-tokens-header">
                <div>
                  <span className="ms-account-tokens-kicker"><Zap size={12} /> RECARGA INSTANTÂNEA · PIX OU CARTÃO</span>
                  <h2>Comprar pacotes de tokens</h2>
                  <p>Adicione tokens extras sem alterar seu plano. Pague com Pix ou cartão pelo Mercado Pago. Liberação automática após a confirmação.</p>
                </div>
                <div className="ms-account-tokens-trust">
                  <ShieldCheck size={14} /> Pagamento seguro via Mercado Pago
                </div>
              </div>
              <div className="ms-token-packs-grid">
                {TOKEN_PACKS.map((pack) => {
                  const isFeatured = pack.id === 'pack-5m';
                  return (
                    <div key={pack.id} className={cn('ms-token-pack-card', isFeatured && 'is-featured')}>
                      <div className="ms-token-pack-head">
                        <strong>{pack.label}</strong>
                        {pack.badge && <span className={cn('ms-token-pack-badge', isFeatured && 'is-featured')}>{pack.badge}</span>}
                      </div>
                      <div className="ms-token-pack-price">
                        <b>R$ {pack.priceBrl}</b>
                        <span>R$ {pack.pricePerMillionBrl} por 1M tokens</span>
                      </div>
                      <button
                        type="button"
                        className={cn('ds-btn ds-btn-sm', isFeatured ? 'ds-btn-primary' : 'ds-btn-secondary')}
                        disabled={buyingPackId !== null}
                        onClick={() => setMpRequest({ item: { kind: 'token_pack', packId: pack.id }, title: pack.label, amountBrl: pack.priceBrl })}
                      >
                        {buyingPackId === pack.id ? <><LoaderCircle size={13} className="ms-spinner" /> Abrindo pagamento…</> : <><CreditCard size={13} /> Comprar agora</>}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ── 2. TOKENS & CRÉDITOS ── */}
        {tab === 'tokens' && (() => {
          const guide = CURRENCY_GUIDE['pt-BR'];
          return (
          <div className="ac-stack">
            {/* Crystal-clear Tokens vs Video Credits explainer */}
            <section className="ms-account-section">
              <div className="ms-account-tokens-header">
                <div>
                  <span className="ms-account-label">{guide.eyebrow}</span>
                  <h2>{guide.title}</h2>
                  <p>{guide.topUpNote}</p>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <div style={{ padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-elevated, rgba(255,255,255,0.03))' }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                    <Zap size={14} color="#f59e0b" /> {guide.tokensTitle}
                  </strong>
                  <p style={{ fontSize: 12, opacity: 0.78, margin: '6px 0 8px', lineHeight: 1.45 }}>{guide.tokensSummary}</p>
                  <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.9 }}>{guide.tokensRate}</span>
                </div>
                <div style={{ padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-elevated, rgba(255,255,255,0.03))' }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                    <Video size={14} color="#e11d48" /> {guide.creditsTitle}
                  </strong>
                  <p style={{ fontSize: 12, opacity: 0.78, margin: '6px 0 8px', lineHeight: 1.45 }}>{guide.creditsSummary}</p>
                  <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.9 }}>{guide.creditsRate}</span>
                </div>
              </div>
            </section>

            <section className="ms-account-section">
              <div className="ms-account-tokens-header">
                <div>
                  <span className="ms-account-label">CRÉDITOS DE VÍDEO · ANIMAÇÕES DE ÁLBUM &amp; UGC</span>
                  <h2>Recarregar créditos de vídeo</h2>
                  <p>
                    Saldo atual: <strong>{data.profile.credits} crédito(s)</strong> · Vídeo animado do álbum (6s HD) = <strong>2 créditos</strong> · Vídeo UGC (8s com voz) = <strong>3 créditos</strong>.
                  </p>
                </div>
                <div className="ms-account-tokens-trust"><ShieldCheck size={14} /> Crédito automático</div>
              </div>
              <div className="ms-token-packs-grid">
                {VIDEO_CREDIT_PACKS.map((pack) => {
                  const isFeatured = pack.id === 'credits-15';
                  return (
                    <div key={pack.id} className={cn('ms-token-pack-card', isFeatured && 'is-featured')}>
                      <div className="ms-token-pack-head">
                        <strong>{pack.label}</strong>
                        {pack.badge && <span className={cn('ms-token-pack-badge', isFeatured && 'is-featured')}>{pack.badge}</span>}
                      </div>
                      <div className="ms-token-pack-price">
                        <b>R$ {pack.priceBrl}</b>
                        <span>
                          Até {pack.approxAlbumVideos} vídeos animados ou {pack.approxInfluencerVideos} Influencer · R$ {pack.pricePerCreditBrl}/crédito
                        </span>
                      </div>
                      <button
                        type="button"
                        className={cn('ds-btn ds-btn-sm', isFeatured ? 'ds-btn-primary' : 'ds-btn-secondary')}
                        disabled={buyingCreditPackId !== null || buyingPackId !== null}
                        onClick={() => setMpRequest({ item: { kind: 'credit_pack', packId: pack.id }, title: pack.label, amountBrl: pack.priceBrl })}
                      >
                        {buyingCreditPackId === pack.id ? <><LoaderCircle size={13} className="ms-spinner" /> Abrindo pagamento…</> : <><Video size={13} /> Comprar créditos</>}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="ms-account-section ms-account-tokens-hero">
              <div className="ms-account-tokens-header">
                <div>
                  <span className="ms-account-tokens-kicker"><Zap size={12} /> PACOTES DE TOKENS · FOTOS, ÁLBUNS &amp; AGENTES</span>
                  <h2>Recarga de tokens</h2>
                  <p>
                    Saldo atual: <strong>{Math.max(0, data.profile.tokens_limit - data.profile.tokens_used).toLocaleString('pt-BR')} tokens</strong> (~{Math.floor(Math.max(0, data.profile.tokens_limit - data.profile.tokens_used) / 50_000)} fotos de álbum).
                  </p>
                </div>
                <div className="ms-account-tokens-trust"><ShieldCheck size={14} /> Crédito automático</div>
              </div>
              <div className="ms-token-packs-grid">
                {TOKEN_PACKS.map((pack) => {
                  const isFeatured = pack.id === 'pack-5m';
                  return (
                    <div key={pack.id} className={cn('ms-token-pack-card', isFeatured && 'is-featured')}>
                      <div className="ms-token-pack-head">
                        <strong>{pack.label}</strong>
                        {pack.badge && <span className={cn('ms-token-pack-badge', isFeatured && 'is-featured')}>{pack.badge}</span>}
                      </div>
                      <div className="ms-token-pack-price">
                        <b>R$ {pack.priceBrl}</b>
                        <span>Até {pack.approxPhotos} fotos de álbum · R$ {pack.pricePerMillionBrl}/1M tokens</span>
                      </div>
                      <button
                        type="button"
                        className={cn('ds-btn ds-btn-sm', isFeatured ? 'ds-btn-primary' : 'ds-btn-secondary')}
                        disabled={buyingPackId !== null || buyingCreditPackId !== null}
                        onClick={() => setMpRequest({ item: { kind: 'token_pack', packId: pack.id }, title: pack.label, amountBrl: pack.priceBrl })}
                      >
                        {buyingPackId === pack.id ? <><LoaderCircle size={13} className="ms-spinner" /> Abrindo pagamento…</> : <><CreditCard size={13} /> Comprar tokens</>}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
          );
        })()}

        {/* ── 3. MEU PERFIL ── */}
        {tab === 'profile' && (
          <div className="ac-stack">
            <CreativesLibraryPanel userId={data.user.id} section="brand-kit" />

            <form className="ms-account-section" onSubmit={(e) => void handleSaveProfile(e)}>
              <div className="ac-section-head">
                <div>
                  <h3>Dados pessoais e da empresa</h3>
                  <p>Mantenha seus dados atualizados para emissão de faturas e personalização dos agentes.</p>
                </div>
                <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={savingProfile || detailsUnavailable}>
                  {savingProfile ? <><LoaderCircle size={13} className="ms-spinner" /> Salvando…</> : <><Check size={13} /> Salvar alterações</>}
                </button>
              </div>

              <div className="ac-form-grid">
                <label className="ac-field">
                  <span>Nome completo *</span>
                  <input className="ds-input" required value={form.full_name} onChange={(e) => editProfile((c) => ({ ...c, full_name: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>Nome de exibição</span>
                  <input className="ds-input" value={form.display_name} onChange={(e) => editProfile((c) => ({ ...c, display_name: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>URL da foto de perfil</span>
                  <input className="ds-input" type="url" placeholder="https://..." value={form.avatar_url} onChange={(e) => editProfile((c) => ({ ...c, avatar_url: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>Telefone / WhatsApp</span>
                  <input className="ds-input" placeholder="+55 (11) 99999-9999" value={form.phone} onChange={(e) => editProfile((c) => ({ ...c, phone: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>CPF / CNPJ</span>
                  <input className="ds-input" placeholder="000.000.000-00" value={form.tax_id} onChange={(e) => editProfile((c) => ({ ...c, tax_id: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>Data de nascimento</span>
                  <input className="ds-input" type="date" value={form.birth_date} onChange={(e) => editProfile((c) => ({ ...c, birth_date: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>Empresa</span>
                  <input className="ds-input" value={form.company_name} onChange={(e) => editProfile((c) => ({ ...c, company_name: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>Segmento</span>
                  <input className="ds-input" value={form.company_segment} onChange={(e) => editProfile((c) => ({ ...c, company_segment: e.target.value }))} />
                </label>
                <label className="ac-field ac-field-span2">
                  <span>Endereço completo</span>
                  <input className="ds-input" placeholder="Rua, número, complemento" value={form.address_line} onChange={(e) => editProfile((c) => ({ ...c, address_line: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>Cidade</span>
                  <input className="ds-input" value={form.city} onChange={(e) => editProfile((c) => ({ ...c, city: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>Estado</span>
                  <input className="ds-input" value={form.state} onChange={(e) => editProfile((c) => ({ ...c, state: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>CEP</span>
                  <input className="ds-input" value={form.postal_code} onChange={(e) => editProfile((c) => ({ ...c, postal_code: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>País</span>
                  <input className="ds-input" value={form.country} onChange={(e) => editProfile((c) => ({ ...c, country: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>Idioma</span>
                  <select className="ds-select" value={form.language} onChange={(e) => editProfile((c) => ({ ...c, language: e.target.value }))}>
                    <option value="pt-BR">Português (Brasil)</option>
                    <option value="en">English</option>
                    <option value="es">Español</option>
                  </select>
                </label>
                <label className="ac-field">
                  <span>Fuso horário</span>
                  <select className="ds-select" value={form.timezone} onChange={(e) => editProfile((c) => ({ ...c, timezone: e.target.value }))}>
                    <option value="America/Sao_Paulo">Brasília (GMT-3)</option>
                    <option value="America/Manaus">Manaus (GMT-4)</option>
                    <option value="America/New_York">New York (EST)</option>
                    <option value="Europe/Lisbon">Lisboa (WET)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </label>
              </div>
            </form>

            <form className="ms-account-section" onSubmit={(e) => void handleChangeEmail(e)}>
              <div className="ac-section-head">
                <div>
                  <h3>Alterar e-mail de acesso</h3>
                  <p>Por segurança, enviamos um link de verificação para confirmar o novo endereço.</p>
                </div>
              </div>
              <div className="ac-inline-row">
                <input className="ds-input" type="email" required value={newEmail} onChange={(e) => { emailEdited.current = true; setNewEmail(e.target.value); }} />
                <button type="submit" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={changingEmail || newEmail.trim() === data.user.email}>
                  {changingEmail ? 'Enviando…' : 'Confirmar novo e-mail'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ── 4. MINHA ASSINATURA ── */}
        {tab === 'subscription' && (
          <div className="ac-stack">
            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <span className="ms-account-label">
                    {isPaidPlan ? `Assinatura · ${subStatus.label}` : 'Conta avulsa (sem mensalidade)'}
                  </span>
                  <h3>{isPaidPlan ? `Plano ${currentPlan.name}` : 'Sem assinatura mensal ativa'}</h3>
                  <p>
                    {isPaidPlan
                      ? currentPlan.description
                      : 'Você pode comprar álbuns avulsos quantas vezes quiser — ou assinar um plano abaixo para pagar menos por foto, ganhar vídeos IA e somar aos créditos que já possui.'}
                  </p>
                </div>
                {isPaidPlan && stripeAvailable && (
                  <div className="ac-inline-actions">
                    <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={openingPortal} onClick={() => void handleOpenStripePortal()}>
                      {openingPortal ? <LoaderCircle size={13} className="ms-spinner" /> : <ExternalLink size={13} />}
                      Gerenciar / Cancelar no Stripe
                    </button>
                  </div>
                )}
              </div>
              <div className="ac-kpi-grid-4">
                <div className="ac-kpi">
                  <span className="ac-kpi-label">Status</span>
                  <strong className="ac-kpi-value" style={{ fontSize: 18 }}>
                    {isPaidPlan ? subStatus.label : subscriptionStatus === 'canceled' ? 'Cancelada' : 'Avulso'}
                  </strong>
                  <span className="ac-kpi-sub">
                    {!isPaidPlan
                      ? 'Sem cobrança recorrente'
                      : data.financial.cancelAtPeriodEnd
                        ? 'Cancelamento agendado no fim do ciclo'
                        : !stripeAvailable || financialUnavailable ? 'Renovação não confirmada' : 'Renovação ativa'}
                  </span>
                </div>
                <div className="ac-kpi">
                  <span className="ac-kpi-label">Periodicidade</span>
                  <strong className="ac-kpi-value" style={{ fontSize: 18 }}>
                    {!isPaidPlan ? 'Por álbum' : !stripeAvailable || financialUnavailable ? 'Não confirmada' : data.financial.billingInterval === 'year' ? 'Anual' : 'Mensal'}
                  </strong>
                  <span className="ac-kpi-sub">
                    {isPaidPlan ? `Contratado em ${formatDate(data.profile.cycle_started_at)}` : 'Seus álbuns pagos ficam salvos'}
                  </span>
                </div>
                <div className="ac-kpi">
                  <span className="ac-kpi-label">Próxima renovação</span>
                  <strong className="ac-kpi-value" style={{ fontSize: 18 }}>
                    {isPaidPlan ? formatDate(data.financial.nextBillingDate) : '—'}
                  </strong>
                  <span className="ac-kpi-sub">
                    {isPaidPlan ? `Via ${data.profile.payment_provider?.toUpperCase() || 'Provedor não confirmado'}` : 'Nenhuma renovação automática'}
                  </span>
                </div>
                <div className="ac-kpi">
                  <span className="ac-kpi-label">Times contratados</span>
                  <strong className="ac-kpi-value" style={{ fontSize: 18 }}>{unavailable.includes('subscriptions') ? '—' : data.squadSubscriptions.filter((s) => s.status === 'active' || s.status === 'trialing').length}</strong>
                  <span className="ac-kpi-sub">Ativos no seu workspace</span>
                </div>
              </div>
            </section>

            {/* Plan Comparison */}
            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Comparar planos e fazer upgrade</h3>
                  <p>Troque de plano ou mude para cobrança anual com 20% de economia.</p>
                </div>
                <div className="ac-toggle-pills">
                  <button type="button" className={cn(planInterval === 'month' && 'is-active')} onClick={() => setPlanInterval('month')}>Mensal</button>
                  <button type="button" className={cn(planInterval === 'year' && 'is-active')} onClick={() => setPlanInterval('year')}>Anual (-20%)</button>
                </div>
              </div>
              <div className="ac-plans-grid">
                {SAAS_PLANS.map((plan) => {
                  const isCurrent = isPaidPlan && plan.id === data.profile.plan;
                  const price = planInterval === 'year' ? plan.annualPriceBrl : plan.monthlyPriceBrl;
                  return (
                    <div key={plan.id} className={cn('ac-plan-card', plan.highlighted && 'is-featured', isCurrent && 'is-current')}>
                      <div className="ac-plan-head">
                        <strong>{plan.name}</strong>
                        {isCurrent ? <span className="ds-badge ds-badge-success">Seu plano</span> : plan.highlighted ? <span className="ms-token-pack-badge is-featured">Recomendado</span> : null}
                      </div>
                      <div className="ac-plan-price">
                        <b>R$ {price}</b><span>/mês {planInterval === 'year' ? '(cobrado anualmente)' : ''}</span>
                      </div>
                      <p className="ac-plan-desc">{plan.description}</p>
                      <ul className="ac-plan-features">
                        {plan.features.map((f) => (
                          <li key={f}><Check size={13} /><span>{f}</span></li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        className={cn('ds-btn ds-btn-sm', isCurrent ? 'ds-btn-secondary' : 'ds-btn-primary')}
                        disabled={isCurrent || upgradingPlanId !== null}
                        onClick={() => setMpRequest({ item: { kind: 'plan', planId: plan.id, interval: planInterval }, title: `Plano ${plan.name} (${planInterval === 'year' ? 'Anual' : 'Mensal'})`, amountBrl: planInterval === 'year' ? plan.annualPriceBrl * 12 : plan.monthlyPriceBrl })}
                      >
                        {isCurrent ? subscriptionStatus === 'past_due' ? 'Pagamento pendente' : 'Plano atual' : upgradingPlanId === plan.id ? 'Abrindo pagamento…' : `Assinar ${plan.name}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Active Squad Subscriptions */}
            <section className="ms-account-section">
              <h3>Soluções contratadas</h3>
              {data.squadSubscriptions.length === 0 ? (
                <p className="ac-muted">{unavailable.includes('subscriptions') ? 'Não foi possível consultar as soluções contratadas.' : 'Nenhuma solução avulsa contratada além dos recursos incluídos no plano.'}</p>
              ) : (
                <div className="ds-table-wrap">
                  <table className="ds-table">
                    <thead>
                      <tr><th>Solução</th><th>Status</th><th>Valor</th><th>Início</th></tr>
                    </thead>
                    <tbody>
                      {data.squadSubscriptions.map((sub) => (
                        <tr key={sub.id}>
                          <td><strong>{sub.squad_name}</strong>{(sub.status === 'active' || sub.status === 'trialing') && <div><a className="text-sm underline underline-offset-4" href={teamDirectoryHref(sub.squad_id)}>Acessar solução contratada</a></div>}</td>
                          <td><span className="ds-badge ds-badge-info">{sub.status}</span></td>
                          <td>{sub.price_cents > 0 ? formatBrl(sub.price_cents) : 'Incluso'}</td>
                          <td>{formatDate(sub.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ── 5. FINANCEIRO E PAGAMENTOS ── */}
        {tab === 'billing' && (
          <div className="ac-stack">
            <div className="ac-kpi-grid-4">
              <div className="ac-kpi">
                <span className="ac-kpi-label">Total gasto</span>
                <strong className="ac-kpi-value">{financialUnavailable ? '—' : formatBrl(data.financial.totalInvestedCents)}</strong>
                <span className="ac-kpi-sub">Pagamentos confirmados</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Aprovados</span>
                <strong className="ac-kpi-value">{financialUnavailable ? '—' : data.financial.approvedCount}</strong>
                <span className="ac-kpi-sub">Transações pagas</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Pendentes</span>
                <strong className="ac-kpi-value">{financialUnavailable ? '—' : data.financial.pendingCount}</strong>
                <span className="ac-kpi-sub">Aguardando compensação</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Recusados</span>
                <strong className="ac-kpi-value">{financialUnavailable ? '—' : data.financial.failedCount}</strong>
                <span className="ac-kpi-sub">Falhas de cobrança</span>
              </div>
            </div>

            {/* Payment Methods (Stripe PCI-safe) */}
            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Métodos de pagamento</h3>
                  <p>Os meios de pagamento são processados pelo provedor — nunca armazenamos número completo ou CVV.</p>
                </div>
                {stripeAvailable && <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={openingPortal} onClick={() => void handleOpenStripePortal()}>
                  {openingPortal ? <LoaderCircle size={13} className="ms-spinner" /> : <CreditCard size={13} />}
                  Adicionar / Gerenciar cartões
                </button>}
              </div>
              {data.financial.paymentMethods.length === 0 ? (
                <p className="ac-muted">{stripeAvailable ? (financialUnavailable ? 'Consulta de cartões temporariamente indisponível.' : 'Nenhum cartão salvo no Stripe ainda.') : 'Pix e cartão são gerenciados pelo Mercado Pago no checkout.'}</p>
              ) : (
                <div className="ac-pm-grid">
                  {data.financial.paymentMethods.map((pm) => (
                    <div key={pm.id} className="ac-pm-card">
                      <CreditCard size={18} />
                      <div>
                        <strong>{pm.brand} •••• {pm.last4}</strong>
                        <span>Validade {String(pm.expMonth).padStart(2, '0')}/{pm.expYear}</span>
                      </div>
                      {pm.isDefault && <span className="ds-badge ds-badge-success">Padrão</span>}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Payments History Table */}
            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Histórico de pagamentos</h3>
                  <p>Pagamentos registrados pelos provedores de pagamento.</p>
                </div>
              </div>
              <div className="ac-filters-bar">
                <div className="ac-search-box">
                  <Search size={14} />
                  <input
                    className="ds-input"
                    placeholder="Buscar por ID, descrição ou método..."
                    value={paySearch}
                    onChange={(e) => { setPaySearch(e.target.value); setPayPage(1); }}
                  />
                </div>
                <select className="ds-select" style={{ width: 'auto' }} value={payStatus} onChange={(e) => { setPayStatus(e.target.value as typeof payStatus); setPayPage(1); }}>
                  <option value="all">Todos os status</option>
                  <option value="paid">Pago</option>
                  <option value="pending">Pendente</option>
                  <option value="failed">Recusado</option>
                  <option value="refunded">Reembolsado</option>
                </select>
              </div>
              {pagedPayments.length === 0 ? (
                <div className="ds-empty" style={{ padding: 32 }}>
                  <CreditCard size={24} />
                  <p>{financialUnavailable ? 'O histórico está temporariamente indisponível. Atualize os dados antes de consultar seus pagamentos.' : 'Nenhuma transação encontrada para sua conta.'}</p>
                </div>
              ) : (
                <>
                  <div className="ds-table-wrap">
                    <table className="ds-table">
                      <thead>
                        <tr><th>ID</th><th>Descrição</th><th>Data</th><th>Valor</th><th>Método</th><th>Status</th><th>Ações</th></tr>
                      </thead>
                      <tbody>
                        {pagedPayments.map((p) => (
                          <tr key={p.id}>
                            <td><code>{p.id.slice(-10)}</code></td>
                            <td><strong>{p.description}</strong></td>
                            <td>{formatDate(p.createdAt, true)}</td>
                            <td><strong>{formatBrl(p.amountCents)}</strong></td>
                            <td>{p.method}</td>
                            <td>
                              <span className={cn('ds-badge', p.status === 'paid' ? 'ds-badge-success' : p.status === 'failed' ? 'ds-badge-danger' : 'ds-badge-warning')}>
                                {PAYMENT_STATUS_LABEL[p.status]}
                              </span>
                            </td>
                            <td>
                              <div className="ac-inline-actions">
                                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setSelectedPayment(p)}>Detalhes</button>
                                {p.receiptUrl && (
                                  <a href={p.receiptUrl} target="_blank" rel="noopener noreferrer" className="ds-btn ds-btn-secondary ds-btn-sm">
                                    <Download size={12} /> Comprovante
                                  </a>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {totalPages > 1 && (
                    <div className="ac-pagination">
                      <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={payPage <= 1} onClick={() => setPayPage((p) => p - 1)}>Anterior</button>
                      <span>Página {payPage} de {totalPages}</span>
                      <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={payPage >= totalPages} onClick={() => setPayPage((p) => p + 1)}>Próxima</button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* ── 6. FATURAS E DOCUMENTOS ── */}
        {tab === 'invoices' && (
          <div className="ac-stack">
            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Faturas e comprovantes</h3>
                  <p>Baixe os documentos fiscais disponíveis para sua conta.</p>
                </div>
              </div>
              {data.financial.invoices.length === 0 ? (
                <div className="ds-empty" style={{ padding: 32 }}>
                  <Receipt size={24} />
                  <p>{financialUnavailable ? 'Não foi possível consultar as faturas agora.' : 'Nenhuma fatura disponível nesta consulta.'}</p>
                </div>
              ) : (
                <div className="ds-table-wrap">
                  <table className="ds-table">
                    <thead>
                      <tr><th>Fatura</th><th>Descrição</th><th>Data</th><th>Valor</th><th>Status</th><th>PDF</th></tr>
                    </thead>
                    <tbody>
                      {data.financial.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td><strong>#{inv.number}</strong></td>
                          <td>{inv.description}</td>
                          <td>{formatDate(inv.createdAt)}</td>
                          <td><strong>{formatBrl(inv.amountCents)}</strong></td>
                          <td><span className="ds-badge ds-badge-info">{inv.status}</span></td>
                          <td>
                            <div className="ac-inline-actions">
                              {inv.invoicePdf && (
                                <a href={inv.invoicePdf} target="_blank" rel="noopener noreferrer" className="ds-btn ds-btn-secondary ds-btn-sm">
                                  <Download size={12} /> PDF
                                </a>
                              )}
                              {inv.hostedInvoiceUrl && (
                                <a href={inv.hostedInvoiceUrl} target="_blank" rel="noopener noreferrer" className="ds-btn ds-btn-ghost ds-btn-sm">
                                  <ExternalLink size={12} /> Ver
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <form className="ms-account-section" onSubmit={(e) => void handleSaveProfile(e)}>
              <div className="ac-section-head">
                <div>
                  <h3>Dados fiscais de faturamento</h3>
                  <p>Informações usadas em recibos, faturas e notas fiscais.</p>
                </div>
                <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={savingProfile || detailsUnavailable}>
                  {savingProfile ? 'Salvando…' : 'Salvar dados fiscais'}
                </button>
              </div>
              <div className="ac-form-grid">
                <label className="ac-field">
                  <span>Razão social / Nome fiscal</span>
                  <input className="ds-input" value={form.billing_name} onChange={(e) => editProfile((c) => ({ ...c, billing_name: e.target.value }))} />
                </label>
                <label className="ac-field">
                  <span>CNPJ / CPF fiscal</span>
                  <input className="ds-input" value={form.billing_tax_id} onChange={(e) => editProfile((c) => ({ ...c, billing_tax_id: e.target.value }))} />
                </label>
                <label className="ac-field ac-field-span2">
                  <span>Endereço de faturamento</span>
                  <input className="ds-input" value={form.billing_address} onChange={(e) => editProfile((c) => ({ ...c, billing_address: e.target.value }))} />
                </label>
              </div>
            </form>
          </div>
        )}

        {/* ── 7. MEU CONSUMO ── */}
        {tab === 'usage' && (
          <div className="ac-stack">
            <div className="ac-kpi-grid-4">
              <div className="ac-kpi">
                <span className="ac-kpi-label">Tokens usados</span>
                <strong className="ac-kpi-value">{formatTokensFull(data.profile.tokens_used)}</strong>
                <span className="ac-kpi-sub">de {formatTokensFull(data.profile.tokens_limit)} ({tokenPercent}%)</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Saldo disponível</span>
                <strong className="ac-kpi-value">
                  {formatTokensFull(
                    Math.max(
                      0,
                      data.profile.tokens_limit -
                        data.profile.tokens_used -
                        (data.profile.tokens_reserved ?? 0),
                    ),
                  )}
                </strong>
                <span className="ac-kpi-sub">
                  {Math.floor(
                    Math.max(
                      0,
                      data.profile.tokens_limit -
                        data.profile.tokens_used -
                        (data.profile.tokens_reserved ?? 0),
                    ) / 50_000,
                  )}{' '}
                  fotos prontas para uso
                </span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Execuções de IA</span>
                <strong className="ac-kpi-value">{usageUnavailable ? '—' : data.usage.totalRuns}</strong>
                <span className="ac-kpi-sub">Registros reais de agentes e estúdio</span>
              </div>
              <div className="ac-kpi">
                <span className="ac-kpi-label">Vídeos gerados</span>
                <strong className="ac-kpi-value">{usageUnavailable ? '—' : data.usage.totalVideos}</strong>
                <span className="ac-kpi-sub">{usageUnavailable ? 'Histórico indisponível' : `${data.usage.videosCreditsSpent} crédito(s) consumido(s)`}</span>
              </div>
            </div>

            {tokenPercent >= 80 && (
              <div className="ms-chat-error" style={{ justifyContent: 'space-between' }}>
                <span><AlertCircle size={14} /> Você já consumiu {tokenPercent}% do seu limite de tokens.</span>
                <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => setTab('tokens')}>Recarregar agora</button>
              </div>
            )}

            {!usageUnavailable && <div className="ds-grid-2">
              <div className="ms-account-section">
                <h3>Consumo diário (últimos 14 dias)</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={data.usage.daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--scheme-border))" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                    <YAxis tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="tokens" name="Tokens" stroke="var(--signal)" fill="var(--signal-soft)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="ms-account-section">
                <h3>Comparativo mensal (últimos 6 meses)</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data.usage.monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--scheme-border))" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                    <YAxis tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
                    <Tooltip />
                    <Bar dataKey="runs" name="Execuções" fill="var(--signal)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>}
          </div>
        )}

        {/* ── 8. SEGURANÇA DA CONTA ── */}
        {tab === 'security' && (
          <div className="ac-stack">
            <form className="ms-account-section" onSubmit={(e) => void handleChangePassword(e)}>
              <div className="ac-section-head">
                <div>
                  <h3>Alterar senha</h3>
                  <p>Use uma senha forte de pelo menos 8 caracteres.</p>
                </div>
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => void handleSendPasswordReset()}>
                  Enviar recuperação por e-mail
                </button>
              </div>
              <div className="ac-form-grid">
                <label className="ac-field">
                  <span>Nova senha</span>
                  <input className="ds-input" type="password" minLength={8} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </label>
                <label className="ac-field">
                  <span>Confirmar nova senha</span>
                  <input className="ds-input" type="password" minLength={8} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                </label>
              </div>
              <div style={{ marginTop: 14 }}>
                <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={savingPassword}>
                  <KeyRound size={13} /> {savingPassword ? 'Atualizando…' : 'Atualizar senha'}
                </button>
              </div>
            </form>

            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Autenticação em dois fatores (2FA)</h3>
                  <p>Proteja sua conta com código temporário (Google Authenticator, Authy ou 1Password).</p>
                </div>
                {data.user.mfaEnabled ? (
                  <span className="ds-badge ds-badge-success"><ShieldCheck size={12} /> 2FA Ativo</span>
                ) : (
                  <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={mfaBusy || Boolean(mfaQr)} onClick={() => void handleStartMfa()}>
                    {mfaBusy ? 'Preparando…' : 'Ativar 2FA'}
                  </button>
                )}
              </div>
              {mfaQr && (
                <form className="ac-mfa-box" onSubmit={(e) => void handleVerifyMfa(e)}>
                  <img src={mfaQr.qrCode} alt="QR Code 2FA" width={160} height={160} />
                  <div className="ac-stack" style={{ flex: 1 }}>
                    <p>Escaneie o QR Code no seu aplicativo autenticador ou insira a chave: <code>{mfaQr.secret}</code></p>
                    <div className="ac-inline-row">
                      <input className="ds-input" placeholder="Código de 6 dígitos" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))} required />
                      <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={mfaBusy || mfaCode.length !== 6}>Confirmar 2FA</button>
                    </div>
                  </div>
                </form>
              )}
            </section>

            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Sessões e acessos</h3>
                  <p>Último login registrado em {formatDate(data.user.lastSignInAt, true)}.</p>
                </div>
                <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={revokingSessions} onClick={() => void handleRevokeAllSessions()}>
                  <LogOut size={13} /> {revokingSessions ? 'Encerrando…' : 'Encerrar todas as sessões'}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ── 9. NOTIFICAÇÕES E PREFERÊNCIAS ── */}
        {tab === 'preferences' && (
          <div className="ac-stack">
            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Preferências de notificações</h3>
                  <p>Escolha quais avisos importantes deseja receber.</p>
                </div>
                <div className="ac-inline-actions">
                  <span className="ac-muted">Tema:</span>
                  <ThemeToggle />
                </div>
              </div>
              <div className="ac-pref-list">
                {([
                  ['email_notifications', 'Notificações por e-mail', 'Receba resumos e confirmações importantes no seu e-mail.'],
                  ['in_app_notifications', 'Notificações internas', 'Alertas em tempo real dentro do painel Clauthor.'],
                  ['billing_alerts', 'Alertas de cobrança', 'Aviso antes de cada renovação ou recarga confirmada.'],
                  ['renewal_notices', 'Avisos de renovação', 'Lembrete antecipado da data de renovação do plano.'],
                  ['payment_failed_alerts', 'Pagamento recusado', 'Notificação imediata caso ocorra falha no cartão.'],
                  ['product_updates', 'Novidades da plataforma', 'Novos times de IA, modelos de vídeo e melhorias.'],
                  ['marketing_emails', 'Comunicados e ofertas', 'Cupons promocionais e campanhas especiais.'],
                ] as Array<[keyof AccountPreferences, string, string]>).map(([key, title, desc]) => (
                  <label key={key} className="ac-pref-row">
                    <div>
                      <strong>{title}</strong>
                      <span>{desc}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={prefs[key]}
                      disabled={detailsUnavailable || savingProfile}
                      onChange={(e) => {
                        const next = { ...prefs, [key]: e.target.checked };
                        profileEditVersion.current += 1;
                        setPrefs(next);
                        void handleSaveProfile(undefined, next);
                      }}
                    />
                  </label>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ── 10. BENEFÍCIOS E INDICAÇÕES ── */}
        {tab === 'benefits' && (
          <div className="ac-stack">
            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Programa de indicação</h3>
                  <p>Compartilhe seu código exclusivo com outros empreendedores e agências.</p>
                </div>
              </div>
              <div className="ac-ref-box">
                <div>
                  <span className="ac-kpi-label">Seu código de indicação</span>
                  <strong className="ac-ref-code">{data.details.referral_code}</strong>
                </div>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(`https://clauthor.com/?ref=${data.details.referral_code}`);
                    setCopiedRef(true);
                    setTimeout(() => setCopiedRef(false), 2500);
                  }}
                >
                  {copiedRef ? <><Check size={13} /> Link copiado!</> : <><Copy size={13} /> Copiar link de indicação</>}
                </button>
              </div>
            </section>

            <section className="ms-account-section">
              <h3>Descontos ativos nos pacotes</h3>
              {(() => {
                const baseToken = TOKEN_PACKS.find((p) => p.id === 'pack-1m');
                const pack5m = TOKEN_PACKS.find((p) => p.id === 'pack-5m');
                const pack10m = TOKEN_PACKS.find((p) => p.id === 'pack-10m');
                const baseVideo = VIDEO_CREDIT_PACKS.find((p) => p.id === 'credits-5');
                const video60 = VIDEO_CREDIT_PACKS.find((p) => p.id === 'credits-60');
                const disc5m =
                  baseToken && pack5m
                    ? Math.round((1 - pack5m.pricePerMillionBrl / baseToken.pricePerMillionBrl) * 100)
                    : 24;
                const disc10m =
                  baseToken && pack10m
                    ? Math.round((1 - pack10m.pricePerMillionBrl / baseToken.pricePerMillionBrl) * 100)
                    : 31;
                const baseVideoUnit = baseVideo ? baseVideo.priceBrl / baseVideo.credits : 11.8;
                const video60Unit = video60 ? video60.priceBrl / video60.credits : 7.98;
                const discVideo60 = Math.round((1 - video60Unit / baseVideoUnit) * 100);
                return (
                  <div className="ac-kpi-grid-4">
                    <div className="ac-kpi">
                      <span className="ac-kpi-label">Pacote 5M Tokens</span>
                      <strong className="ac-kpi-value">-{disc5m}%</strong>
                      <span className="ac-kpi-sub">
                        {pack5m ? `R$ ${pack5m.pricePerMillionBrl}/M · automático` : 'Aplicado automaticamente'}
                      </span>
                    </div>
                    <div className="ac-kpi">
                      <span className="ac-kpi-label">Pacote 10M Tokens</span>
                      <strong className="ac-kpi-value">-{disc10m}%</strong>
                      <span className="ac-kpi-sub">
                        {pack10m ? `R$ ${pack10m.pricePerMillionBrl}/M · melhor custo` : 'Melhor custo por milhão'}
                      </span>
                    </div>
                    <div className="ac-kpi">
                      <span className="ac-kpi-label">60 Créditos Vídeo</span>
                      <strong className="ac-kpi-value">-{discVideo60}%</strong>
                      <span className="ac-kpi-sub">
                        R$ {video60Unit.toFixed(2).replace('.', ',')} por crédito
                      </span>
                    </div>
                    <div className="ac-kpi">
                      <span className="ac-kpi-label">Plano Anual</span>
                      <strong className="ac-kpi-value">-20%</strong>
                      <span className="ac-kpi-sub">Na aba Minha Assinatura</span>
                    </div>
                  </div>
                );
              })()}
            </section>
          </div>
        )}

        {/* ── 11. LINHA DO TEMPO ── */}
        {tab === 'timeline' && (
          <section className="ms-account-section">
            <h3>Linha do tempo da conta</h3>
            {data.timeline.length === 0 ? (
              <p className="ac-muted">{unavailable.includes('timeline') ? 'Histórico temporariamente indisponível.' : 'Nenhum evento registrado ainda.'}</p>
            ) : (
              <div className="ac-timeline">
                {data.timeline.map((ev) => (
                  <div key={ev.id} className="ac-timeline-item">
                    <span className="ac-timeline-dot" />
                    <div className="ac-timeline-body">
                      <div className="ac-timeline-top">
                        <strong>{ev.title}</strong>
                        <small>{formatDate(ev.createdAt, true)}</small>
                      </div>
                      <p>{ev.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ── 12. PRIVACIDADE E LGPD ── */}
        {tab === 'privacy' && (
          <div className="ac-stack">
            <section className="ms-account-section">
              <div className="ac-section-head">
                <div>
                  <h3>Portabilidade e controle dos dados (LGPD)</h3>
                  <p>Exporte os dados principais, histórico recente de uso, Reels, vídeos e chamados. Para arquivos e projetos de outras ferramentas, solicite uma exportação complementar pelo Suporte.</p>
                </div>
                <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={exportingData} onClick={() => void handleExportLgpd()}>
                  {exportingData ? <LoaderCircle size={13} className="ms-spinner" /> : <Download size={13} />}
                  Exportar meus dados (JSON)
                </button>
              </div>
              <div className="ac-muted" style={{ marginTop: 12 }}>
                {unavailable.includes('legal') ? 'Não foi possível consultar os aceites legais agora.' : data.legalAcceptances.length ? (
                  <>Último aceite: {formatDate(data.legalAcceptances[0].accepted_at, true)} · Termos: {data.legalAcceptances[0].terms_version} · Privacidade: {data.legalAcceptances[0].privacy_version}</>
                ) : 'Nenhum aceite legal registrado nesta consulta.'}
              </div>
              <div className="ac-inline-actions" style={{ marginTop: 12 }}>
                <a href="/politica-privacidade" target="_blank" rel="noopener noreferrer" className="ds-btn ds-btn-ghost ds-btn-sm">
                  <FileText size={13} /> Política de Privacidade
                </a>
                <a href="/termos-uso" target="_blank" rel="noopener noreferrer" className="ds-btn ds-btn-ghost ds-btn-sm">
                  <FileText size={13} /> Termos de Uso
                </a>
              </div>
            </section>

            <form className="ms-account-section ac-danger-zone" onSubmit={(e) => void handleRequestDeletion(e)}>
              <h3>Solicitar exclusão definitiva da conta</h3>
              <p>Conforme a LGPD, você pode solicitar a exclusão definitiva dos seus dados. Digite <code>EXCLUIR MINHA CONTA</code> para confirmar.</p>
              <div className="ac-form-grid" style={{ marginTop: 12 }}>
                <label className="ac-field">
                  <span>Confirmação obrigatória *</span>
                  <input className="ds-input" placeholder="EXCLUIR MINHA CONTA" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} required />
                </label>
                <label className="ac-field">
                  <span>Motivo (opcional)</span>
                  <input className="ds-input" placeholder="Conte-nos como podemos melhorar" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
                </label>
              </div>
              <div style={{ marginTop: 14 }}>
                <button type="submit" className="ds-btn ds-btn-sm ms-account-btn-danger" disabled={requestingDelete || deleteConfirm !== 'EXCLUIR MINHA CONTA'}>
                  <Trash2 size={13} /> {requestingDelete ? 'Registrando…' : 'Solicitar exclusão da conta'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ── 13. SUPORTE E ATENDIMENTO ── */}
        {tab === 'support' && (
          <div className="ac-stack">
            <div className="ms-account-section" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 14 }}>Tour guiado — Conheça o Chat do ClauThor</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-2)' }}>
                  Reveja as 7 etapas do Chat, seletor de times, Time Publicitário, anexos e Biblioteca.
                </p>
              </div>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => window.dispatchEvent(new Event('clauthor:open-tour'))}
              >
                <Aperture size={13} /> Reabrir tour guiado
              </button>
            </div>
            <form className="ms-account-section" onSubmit={(e) => void handleCreateTicket(e)}>
              <div className="ac-section-head">
                <div>
                  <h3>Abrir chamado de suporte</h3>
                  <p>Sua solicitação vai direto para a central do Admin e você acompanha a resposta aqui.</p>
                </div>
              </div>
              <div className="ac-form-grid">
                <label className="ac-field">
                  <span>Categoria</span>
                  <select className="ds-select" value={ticketCategory} onChange={(e) => setTicketCategory(e.target.value)}>
                    <option value="Financeiro">Financeiro &amp; Faturas</option>
                    <option value="Assinatura">Assinatura &amp; Planos</option>
                    <option value="Técnico">Suporte Técnico</option>
                    <option value="Agentes">Times de IA &amp; Vídeos</option>
                    <option value="Privacidade">Privacidade &amp; LGPD</option>
                  </select>
                </label>
                <label className="ac-field">
                  <span>Prioridade</span>
                  <select className="ds-select" value={ticketPriority} onChange={(e) => setTicketPriority(e.target.value as 'low' | 'normal' | 'high')}>
                    <option value="low">Baixa</option>
                    <option value="normal">Normal</option>
                    <option value="high">Alta</option>
                  </select>
                </label>
                <label className="ac-field ac-field-span2">
                  <span>Assunto *</span>
                  <input className="ds-input" required placeholder="Resumo do pedido" value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} />
                </label>
                <label className="ac-field ac-field-span2">
                  <span>Descrição *</span>
                  <textarea className="ds-textarea" required rows={3} placeholder="Detalhe o que aconteceu ou o que você precisa..." value={ticketMessage} onChange={(e) => setTicketMessage(e.target.value)} />
                </label>
              </div>
              <div style={{ marginTop: 14 }}>
                <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={sendingTicket}>
                  <LifeBuoy size={13} /> {sendingTicket ? 'Enviando…' : 'Enviar chamado'}
                </button>
              </div>
            </form>

            <section className="ms-account-section">
              <h3>Meus chamados{unavailable.includes('support') ? '' : ` (${data.tickets.length})`}</h3>
              {data.tickets.length === 0 ? (
                <p className="ac-muted">{unavailable.includes('support') ? 'Não foi possível consultar os chamados agora.' : 'Você ainda não abriu nenhum chamado.'}</p>
              ) : (
                <div className="ac-stack">
                  {data.tickets.map((t) => (
                    <div key={t.id} className="ac-ticket-card">
                      <div className="ac-timeline-top">
                        <strong>{t.subject}</strong>
                        <span className={cn('ds-badge', t.status === 'resolved' || t.status === 'closed' ? 'ds-badge-success' : 'ds-badge-warning')}>
                          {t.status === 'open' ? 'Aberto' : t.status === 'in_progress' ? 'Em andamento' : t.status === 'resolved' ? 'Resolvido' : 'Fechado'}
                        </span>
                      </div>
                      <p>{t.message}</p>
                      <small className="ac-muted">Aberto em {formatDate(t.created_at, true)}</small>
                      {t.response && (
                        <div className="ac-ticket-reply">
                          <span><CheckCircle2 size={12} /> Resposta do suporte · {formatDate(t.responded_at, true)}</span>
                          <p>{t.response}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Payment Detail Modal */}
      {selectedPayment && (
        <div className="ms-overlay" role="dialog" aria-modal="true" onClick={() => setSelectedPayment(null)}>
          <div className="ms-modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="ms-modal-close" aria-label="Fechar" onClick={() => setSelectedPayment(null)}>
              <X size={18} />
            </button>
            <span className="ms-modal-label"><Receipt size={13} /> DETALHES DA TRANSAÇÃO</span>
            <h2>{formatBrl(selectedPayment.amountCents)}</h2>
            <div className="ms-hire-info">
              <div className="ms-hire-row"><span>Identificador</span><code>{selectedPayment.id}</code></div>
              <div className="ms-hire-row"><span>Descrição</span><strong>{selectedPayment.description}</strong></div>
              <div className="ms-hire-row"><span>Data</span><strong>{formatDate(selectedPayment.createdAt, true)}</strong></div>
              <div className="ms-hire-row"><span>Método</span><strong>{selectedPayment.method}</strong></div>
              <div className="ms-hire-row"><span>Status</span><strong>{PAYMENT_STATUS_LABEL[selectedPayment.status]}</strong></div>
            </div>
            {selectedPayment.receiptUrl && (
              <a href={selectedPayment.receiptUrl} target="_blank" rel="noopener noreferrer" className="ds-btn ds-btn-primary" style={{ marginTop: 14, width: '100%' }}>
                <Download size={14} /> Baixar comprovante oficial
              </a>
            )}
          </div>
        </div>
      )}
      <MercadoPagoPurchaseDialog request={mpRequest} onClose={() => setMpRequest(null)} onPaid={(title) => { setNotice({ type: 'success', text: `Pagamento confirmado: ${title}. Já está liberado na sua conta.` }); onProfileRefresh(); void loadOverview(); }} />
    </div>
  );
}

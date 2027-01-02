import { useServerFn } from "@tanstack/react-start";
import { invokeFunction } from "@/lib/backend/invoke";
import { useRouter, useSearchParams } from "@/lib/next-compat/navigation";
import { useCallback, useEffect, useMemo, useState, Suspense } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  LoaderCircle,
  Plug,
  Power,
  RefreshCw,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Ticket,
  X,
  Zap,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { teamDirectoryHref } from "@/lib/space/team-directory-links";
import { AppShell } from "@/components/app-shell";
import { useAuthGuard } from "@/lib/auth-guard";
import {
  integrationRegistry,
  CATEGORY_LABELS,
  STATUS_LABELS,
  type IntegrationDef,
  type IntegrationStatus,
} from "@/lib/integration-registry";
import { AdminAssistant } from "@/components/admin/admin-assistant";
import { TechnicalMonitoring } from "@/components/admin/technical-monitoring";
import { TokenReservePanel } from "@/components/admin/token-reserve-panel";
import { AdminCreditSoundMonitor } from "@/components/admin/admin-credit-sound-monitor";
import { AdminDashboardCockpit } from "@/components/admin/admin-dashboard-cockpit";
import { AdminProductionPanel } from "@/components/admin/admin-production-panel";
import { AdminClientsPanel } from "@/components/admin/admin-clients-panel";
import { AdminAlbumsPanel } from "@/components/admin/admin-albums-panel";
import { AdminBrandingStudioPanel } from "@/components/admin/admin-branding-studio-panel";
import { AdminReferenceLibraryPanel } from "@/components/admin/admin-reference-library-panel";
import { ConnectorHubPanel } from "@/components/connectors/connector-hub-panel";
import { McpUsagePanel } from "@/components/admin/mcp-usage-panel";
import { AdminPaymentsAlertsPanel } from "@/components/admin/admin-payments-alerts-panel";
import { AdminSocialLinksPanel } from "@/components/admin/admin-social-links-panel";
import { AdminPlansPanel } from "@/components/admin/admin-plans-panel";
import { AdminGrowthHub } from "@/components/admin/admin-growth-hub";
import { AdminModulesPanel } from "@/components/admin/admin-modules-panel";
import {
  adjustUserVideoCredits,
  generateAdminPasswordReset,
  getAdminCustomers,
  getAdminIntegrationsSafe,
  getAdminKpiSummary,
  removeAdminCustomerAccount,
  saveAdminCustomerProfile,
  toggleAdminCustomerSuspension,
  updateAdminUserRole,
} from "@/lib/admin/admin-dashboard.functions";
import type {
  AdminCustomerRow,
  AdminKpiSummary,
  SafeIntegrationRow,
} from "@/lib/admin/admin-dashboard.server";
import { grantUserTokens } from "@/lib/billing/stripe-tokens.functions";
import {
  computeAdminStats,
  computeRevenueTrend,
  resolveAdminTab,
  resolveTicketReplyStatus,
  type AdminTabKey,
  type PlanPriceOverrides,
} from "@/lib/admin/admin-metrics";
import { getPublicPricingCatalog } from "@/lib/billing/plans-store.functions";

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
  status: "open" | "in_progress" | "resolved" | "closed";
  priority: "low" | "normal" | "high";
  response: string | null;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
};

type CatalogAgent = { id: string; name: string; description: string };

const PLAN_LABEL: Record<string, string> = {
  essential: "Essencial",
  scale: "Escala",
  enterprise: "Enterprise",
};

const EVENT_LABEL: Record<string, string> = {
  plan_changed: "Plano alterado",
  admin_promoted: "Promovido a admin",
  admin_demoted: "Admin revogado",
  admin_token_grant: "Tokens distribuídos",
  admin_video_credits_adjusted: "Créditos de vídeo ajustados",
  token_reserve_updated: "Reserva global atualizada",
  stripe_token_purchase: "Compra de tokens (Stripe)",
  stripe_video_credits_purchase: "Créditos de vídeo (Stripe)",
  stripe_team_upgrade: "Upgrade de time (Stripe)",
  stripe_plan_upgrade: "Upgrade de plano (Stripe)",
  mercadopago_pix_album_paid: "Compra de álbum (Mercado Pago)",
};

const TAB_TITLES: Record<AdminTabKey, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Painel Executivo",
    subtitle: "KPIs em tempo real · receita, clientes, produção IA e saúde",
  },
  modules: { title: "Módulos", subtitle: "Escolha quais funcionalidades aparecem no painel dos clientes." },
  growth: {
    title: "Central Inteligente de Crescimento & Retenção",
    subtitle: "Radar de churn, 16 jornadas automáticas, campanhas, promoções, indicações e recuperação de pagamentos",
  },
  pricing: { title: "Preços e pagamentos", subtitle: "Configure valores, testes de checkout e acompanhe pagamentos." },
  accounts: {
    title: "Clientes",
    subtitle: "Contas, e-mails, planos, assinaturas, times, tokens e créditos 360º",
  },
  tokens: {
    title: "Tokens & Créditos",
    subtitle: "Reserva global, consumo diário e distribuição de tokens e vídeos",
  },
  production: {
    title: "Produção & Canais",
    subtitle: "Vídeos IA, instâncias WhatsApp, Reels 9:16 e execuções de times",
  },
  albums: {
    title: "Álbuns & Estúdio",
    subtitle: "Crie álbuns (Pets, Natal e temas), suba imagens com prompts prontos e publique no site e no chat",
  },
  branding_studio: {
    title: "Admin Branding Studio",
    subtitle: "Suba artes visuais, referências, vídeos, logos, templates de sites e HTML organizados por segmento",
  },
  references: {
    title: "Biblioteca de Referências & Grades",
    subtitle: "Suba grades multi-post (3×3, 3×4), recorte, revise, analise linguagem visual e publique referências por segmento",
  },
  times: {
    title: "Agentes & Times",
    subtitle: "Ative agentes, gerencie times disponíveis e crie squads personalizados",
  },
  site_settings: { title: "Configurações do site", subtitle: "Links oficiais exibidos no rodapé" },
  apis: { title: "APIs & Integrações", subtitle: "Credenciais ativas protegidas no servidor" },
  support: { title: "Suporte", subtitle: "Chamados abertos e histórico de atendimento" },
  monitoring: {
    title: "Monitoramento Técnico",
    subtitle: "Saúde dos serviços e eventos de erro do sistema",
  },
  audit: {
    title: "Auditoria",
    subtitle: "Rastreabilidade completa de ações administrativas e faturamento",
  },
  assistant: {
    title: "Assistente IA",
    subtitle: "Consulte métricas operacionais em linguagem natural",
  },
};

function AdminContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const auth = useAuthGuard("admin");

  const dispatchKpiSummary = useServerFn(getAdminKpiSummary);
  const dispatchCustomers = useServerFn(getAdminCustomers);
  const dispatchIntegrations = useServerFn(getAdminIntegrationsSafe);
  const dispatchGrantTokens = useServerFn(grantUserTokens);
  const dispatchAdjustCredits = useServerFn(adjustUserVideoCredits);
  const dispatchUpdateRole = useServerFn(updateAdminUserRole);
  const dispatchSaveProfile = useServerFn(saveAdminCustomerProfile);
  const dispatchToggleSuspension = useServerFn(toggleAdminCustomerSuspension);
  const dispatchPasswordReset = useServerFn(generateAdminPasswordReset);
  const dispatchDeleteAccount = useServerFn(removeAdminCustomerAccount);

  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [kpiSummary, setKpiSummary] = useState<AdminKpiSummary | null>(null);
  const [refreshingKpis, setRefreshingKpis] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actingId, setActingId] = useState("");
  const [view, setView] = useState<AdminTabKey>(() => resolveAdminTab(tabParam));
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [ticketFilter, setTicketFilter] = useState<string>("open");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [ticketStatuses, setTicketStatuses] = useState<Record<string, SupportTicket["status"]>>({});
  const [teamSettings, setTeamSettings] = useState<TeamSetting[]>([]);
  const [catalogAgents, setCatalogAgents] = useState<CatalogAgent[]>([]);
  const [timesSubTab, setTimesSubTab] = useState<"teams" | "agents" | "create">("teams");
  const [newTeam, setNewTeam] = useState({ name: "", description: "", objective: "" });
  const [newTeamAgents, setNewTeamAgents] = useState<string[]>([]);
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [actingPayment, setActingPayment] = useState("");
  const [userSubs, setUserSubs] = useState<
    Record<string, Array<{ squad_id: string; squad_name: string; status: string; plan: string }>>
  >({});
  const [actingSub, setActingSub] = useState("");
  const [apiKeys, setApiKeys] = useState<SafeIntegrationRow[]>([]);
  const [showUpcomingApis, setShowUpcomingApis] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const selectedUser = useMemo(
    () => (selectedUserId ? (customers.find((r) => r.id === selectedUserId) ?? null) : null),
    [customers, selectedUserId],
  );
  const setSelectedUser = useCallback((user: AdminCustomerRow | null) => {
    setSelectedUserId(user ? user.id : null);
  }, []);
  const [configIntegration, setConfigIntegration] = useState<IntegrationDef | null>(null);
  const [configValues, setConfigValues] = useState<Record<string, string>>({});
  const [configEnv, setConfigEnv] = useState<string>("");
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingIntegration, setTestingIntegration] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState("");
  const [selfId, setSelfId] = useState("");

  const navigateTab = useCallback(
    (next: AdminTabKey) => {
      setView(next);
      router.replace(next === "dashboard" ? "/admin" : `/admin?tab=${next}`);
    },
    [router],
  );

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setRefreshingKpis(true);
      setError("");
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        setLoading(false);
        setRefreshingKpis(false);
        router.replace("/login");
        return;
      }
      setSelfId(sessionData.session.user.id);

      const customersRes = await dispatchCustomers().catch(() => ({
        ok: false as const,
        error: "Não foi possível carregar o painel administrativo.",
      }));
      if (!customersRes.ok) {
        if (customersRes.error.includes("administradores")) {
          setAuthorized(false);
        } else {
          setError(customersRes.error);
        }
        setLoading(false);
        setRefreshingKpis(false);
        return;
      }

      setAuthorized(true);
      setCustomers(customersRes.customers);

      const [
        { data: eventData, error: eventError },
        { data: agentData, error: agentError },
        { data: ticketData, error: ticketError },
        { data: teamData, error: teamError },
        { data: catalogData, error: catalogError },
        { data: subsData, error: subsError },
        apiRes,
        kpiRes,
      ] = await Promise.all([
        supabase.rpc("get_admin_audit_events"),
        supabase
          .from("agent_instructions")
          .select("id, slug, name, description, is_active, license, created_at")
          .order("created_at", { ascending: false }),
        supabase.rpc("get_admin_support_tickets"),
        supabase
          .from("squad_settings")
          .select("id, squad_id, squad_name, is_active, sort_order")
          .order("sort_order", { ascending: true }),
        supabase
          .from("agent_catalog")
          .select("id, name, description")
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("user_squad_subscriptions")
          .select("user_id, squad_id, squad_name, status, plan"),
        dispatchIntegrations().catch(() => ({
          ok: false as const,
          error: "Falha ao carregar integrações.",
        })),
        dispatchKpiSummary().catch(() => ({ ok: false as const, error: "KPIs indisponíveis" })),
      ]);

      let resolvedEvents = (eventData as AuditEvent[] | null) ?? null;
      let resolvedEventError = eventError;
      if (eventError) {
        const fallbackAudit = await supabase
          .from("subscription_events")
          .select("id, profile_id, event, detail, actor_id, created_at")
          .order("created_at", { ascending: false })
          .limit(80);
        if (!fallbackAudit.error && Array.isArray(fallbackAudit.data)) {
          resolvedEvents = fallbackAudit.data as AuditEvent[];
          resolvedEventError = null;
        }
      }

      const failedSections = [
        agentError && "agentes",
        ticketError && "suporte",
        teamError && "times",
        catalogError && "catálogo",
        subsError && "assinaturas",
        !apiRes.ok && "integrações",
      ].filter(Boolean) as string[];

      if (!silent && failedSections.length > 0) {
        setError(`Algumas seções não puderam ser carregadas: ${failedSections.join(", ")}.`);
      }

      if (!resolvedEventError) setEvents(resolvedEvents ?? []);
      if (!agentError) setAgents((agentData as AgentRow[]) ?? []);
      if (!ticketError) setSupportTickets((ticketData as SupportTicket[]) ?? []);
      if (!teamError) setTeamSettings((teamData as TeamSetting[]) ?? []);
      if (!catalogError) setCatalogAgents((catalogData as CatalogAgent[]) ?? []);
      if (!subsError) {
        const map: Record<
          string,
          Array<{ squad_id: string; squad_name: string; status: string; plan: string }>
        > = {};
        (
          (subsData ?? []) as Array<{
            user_id: string;
            squad_id: string;
            squad_name: string;
            status: string;
            plan: string;
          }>
        ).forEach((s) => {
          if (!map[s.user_id]) map[s.user_id] = [];
          map[s.user_id].push({
            squad_id: s.squad_id,
            squad_name: s.squad_name,
            status: s.status,
            plan: s.plan,
          });
        });
        setUserSubs(map);
      }
      if (apiRes.ok) setApiKeys(apiRes.integrations);
      if (kpiRes.ok) setKpiSummary(kpiRes.data);
      setLoading(false);
      setRefreshingKpis(false);
    },
    [dispatchCustomers, dispatchIntegrations, dispatchKpiSummary, router],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setView(resolveAdminTab(tabParam));
  }, [tabParam]);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const changePlan = async (profileId: string, plan: "essential" | "scale" | "enterprise") => {
    setActingId(profileId);
    setError("");
    setNotice("");
    const { error: rpcError } = await supabase.rpc("set_account_plan", {
      p_profile: profileId,
      p_plan: plan,
    });
    setActingId("");
    if (rpcError) {
      setError(
        rpcError.message.includes("Not authorized")
          ? "Você não tem permissão para isso."
          : "Não foi possível alterar o plano.",
      );
      return;
    }
    setNotice(`Plano atualizado para ${PLAN_LABEL[plan]}.`);
    void load(true);
  };

  const promote = async (profileId: string) => {
    setActingId(profileId);
    setError("");
    setNotice("");
    const res = await dispatchUpdateRole({ data: { targetUserId: profileId, makeAdmin: true } });
    setActingId("");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice("Conta promovida a administrador.");
    void load(true);
  };

  const demote = async (profileId: string) => {
    setActingId(profileId);
    setError("");
    setNotice("");
    const res = await dispatchUpdateRole({ data: { targetUserId: profileId, makeAdmin: false } });
    setActingId("");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice("Permissão de admin revogada.");
    void load(true);
  };

  const handleUpdateCustomerProfile = async (
    profileId: string,
    payload: { fullName: string; companyName: string; companySegment: string },
  ) => {
    setActingId(`profile:${profileId}`);
    setError("");
    setNotice("");
    const res = await dispatchSaveProfile({
      data: { targetUserId: profileId, ...payload },
    });
    setActingId("");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice("Dados cadastrais do cliente atualizados.");
    void load(true);
  };

  const handleToggleCustomerSuspension = async (profileId: string, suspended: boolean) => {
    setActingId(`suspend:${profileId}`);
    setError("");
    setNotice("");
    const res = await dispatchToggleSuspension({
      data: { targetUserId: profileId, suspended },
    });
    setActingId("");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotice(suspended ? "Conta suspensa com sucesso." : "Conta reativada com sucesso.");
    void load(true);
  };

  const handleCustomerPasswordReset = async (profileId: string, email: string) => {
    setActingId(`reset:${profileId}`);
    setError("");
    setNotice("");
    const res = await dispatchPasswordReset({ data: { targetUserId: profileId, email } });
    setActingId("");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    try {
      await navigator.clipboard?.writeText(res.recoveryLink);
      setNotice(`Link de redefinição de senha gerado e copiado para a área de transferência (${email}).`);
    } catch {
      setNotice(`Link de redefinição gerado para ${email}: ${res.recoveryLink}`);
    }
  };

  const handleDeleteCustomerAccount = async (profileId: string) => {
    setActingId(`delete:${profileId}`);
    setError("");
    setNotice("");
    const res = await dispatchDeleteAccount({ data: { targetUserId: profileId } });
    setActingId("");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSelectedUserId(null);
    setNotice("Conta excluída permanentemente.");
    void load(true);
  };

  const toggleAgent = async (slug: string, active: boolean) => {
    setError("");
    const { error: rpcError } = await supabase.rpc("toggle_agent_active", {
      p_slug: slug,
      p_active: active,
    });
    if (rpcError) {
      setError("Não foi possível alterar o agente.");
      return;
    }
    void load(true);
  };

  const toggleTeam = async (teamId: string, active: boolean) => {
    setError("");
    const { error: rpcError } = await supabase.rpc("toggle_squad_active", {
      p_squad_id: teamId,
      p_active: active,
    });
    if (rpcError) {
      setError("Não foi possível alterar o time de agentes.");
      return;
    }
    void load(true);
  };

  const createTeam = async () => {
    setCreatingTeam(true);
    setError("");
    setNotice("");
    const { error: rpcError } = await supabase.rpc("create_custom_squad", {
      p_name: newTeam.name,
      p_description: newTeam.description,
      p_objective: newTeam.objective,
      p_agents: newTeamAgents,
    });
    setCreatingTeam(false);
    if (rpcError) {
      setError("Não foi possível criar o time. Confira nome, objetivo e agentes.");
      return;
    }
    setNewTeam({ name: "", description: "", objective: "" });
    setNewTeamAgents([]);
    setNotice("Time personalizado criado com sucesso.");
    setTimesSubTab("teams");
    void load(true);
  };

  const grantTeam = async (profileId: string, teamId: string, price: number) => {
    setActingSub(`${profileId}:${teamId}`);
    setError("");
    const { error: grantError } = await supabase.rpc("grant_squad", {
      p_profile: profileId,
      p_squad_id: teamId,
      p_plan: "essential",
      p_price_cents: price * 100,
    });
    setActingSub("");
    if (grantError) {
      setError("Não foi possível conceder acesso ao time.");
      return;
    }
    setNotice("Time concedido ao cliente.");
    void load(true);
  };

  const revokeTeam = async (profileId: string, teamId: string) => {
    setActingSub(`${profileId}:${teamId}`);
    setError("");
    const { error: revokeError } = await supabase.rpc("revoke_squad", {
      p_profile: profileId,
      p_squad_id: teamId,
    });
    setActingSub("");
    if (revokeError) {
      setError("Não foi possível revogar o time.");
      return;
    }
    setNotice("Time revogado.");
    void load(true);
  };

  const savePayment = async (profileId: string, provider: string, status: string) => {
    setActingPayment(profileId);
    setError("");
    setNotice("");
    const { error: rpcErr } = await supabase.rpc("set_payment_provider", {
      p_profile: profileId,
      p_provider: provider,
      p_subscription_status: status,
    });
    setActingPayment("");
    if (rpcErr) {
      setError("Não foi possível salvar a assinatura/pagamento.");
      return;
    }
    setNotice("Assinatura e gateway atualizados.");
    void load(true);
  };

  const handleGrantTokens = async (profileId: string, amount: number) => {
    setActingId(`tokens:${profileId}`);
    setError("");
    setNotice("");
    try {
      const res = await dispatchGrantTokens({
        data: { targetUserId: profileId, tokensAmount: amount },
      });
      if (!res.ok) setError(res.message);
      else {
        setNotice(`+${amount.toLocaleString("pt-BR")} tokens distribuídos.`);
        void load(true);
      }
    } catch {
      setError("Não foi possível distribuir os tokens.");
    } finally {
      setActingId("");
    }
  };

  const handleAdjustVideoCredits = async (profileId: string, delta: number) => {
    setActingId(`credits:${profileId}`);
    setError("");
    setNotice("");
    try {
      const res = await dispatchAdjustCredits({ data: { targetUserId: profileId, delta } });
      if (!res.ok) setError(res.error);
      else {
        setNotice(`Créditos de vídeo atualizados (novo saldo: ${res.newCredits}).`);
        void load(true);
      }
    } catch {
      setError("Não foi possível ajustar os créditos de vídeo.");
    } finally {
      setActingId("");
    }
  };

  const respondToTicket = async (ticket: SupportTicket) => {
    const response = replyDrafts[ticket.id]?.trim();
    if (!response) return;
    const status = resolveTicketReplyStatus(ticket, ticketStatuses);
    setActingId(`ticket:${ticket.id}`);
    setError("");
    setNotice("");
    const { error: rpcError } = await supabase.rpc("respond_support_ticket", {
      p_ticket: ticket.id,
      p_response: response,
      p_status: status,
    });
    setActingId("");
    if (rpcError) {
      setError("Não foi possível responder ao chamado.");
      return;
    }
    setReplyDrafts((current) => ({ ...current, [ticket.id]: "" }));
    setNotice("Resposta enviada ao chamado.");
    void load(true);
  };

  const fetchPublicPricing = useServerFn(getPublicPricingCatalog);
  const [priceOverrides, setPriceOverrides] = useState<PlanPriceOverrides | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void fetchPublicPricing()
      .then((res) => {
        if (!active || !res.ok) return;
        const planPrices: Record<string, number> = {};
        for (const p of res.plans) {
          if (Number.isFinite(p.monthlyPriceBrl)) planPrices[p.id] = p.monthlyPriceBrl;
        }
        setPriceOverrides({
          planPrices,
          singleAlbumPriceBrl: res.singleAlbumOffer.priceBrl,
        });
      })
      .catch(() => {
        // Keep defaults on error
      });
    return () => {
      active = false;
    };
  }, [fetchPublicPricing]);

  const stats = useMemo(
    () => computeAdminStats(customers, supportTickets, undefined, priceOverrides),
    [customers, supportTickets, priceOverrides],
  );
  const revenueTrend = useMemo(
    () => computeRevenueTrend(customers, undefined, priceOverrides),
    [customers, priceOverrides],
  );

  const filteredTickets = useMemo(() => {
    if (ticketFilter === "all") return supportTickets;
    if (ticketFilter === "open") {
      return supportTickets.filter((t) => t.status === "open" || t.status === "in_progress");
    }
    return supportTickets.filter((t) => t.status === "resolved" || t.status === "closed");
  }, [supportTickets, ticketFilter]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return events;
    return events.filter((ev) => {
      const target = customerMap.get(ev.profile_id);
      const actor = ev.actor_id ? customerMap.get(ev.actor_id) : undefined;
      const hay =
        `${EVENT_LABEL[ev.event] ?? ev.event} ${ev.detail ?? ""} ${target?.full_name ?? ""} ${target?.email ?? ""} ${actor?.full_name ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [events, auditSearch, customerMap]);

  if (loading || auth.state === "loading") {
    return (
      <div
        className="ds-empty"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <LoaderCircle size={24} className="ds-spinner" />
        <p>Carregando painel administrativo...</p>
      </div>
    );
  }

  if ((auth.state === "authenticated" && auth.role !== "admin") || !authorized) {
    return (
      <div className="app-content-narrow" style={{ paddingTop: 80 }}>
        <div className="ds-card ds-card-pad-lg" style={{ textAlign: "center" }}>
          <ShieldCheck
            size={32}
            style={{ margin: "0 auto 16px", color: "hsl(var(--scheme-muted-foreground))" }}
          />
          <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Acesso restrito</h2>
          <p
            style={{
              fontSize: 14,
              color: "hsl(var(--scheme-muted-foreground))",
              marginBottom: 24,
            }}
          >
            Este painel é disponível apenas para contas administrativas.
          </p>
          <button className="ds-btn ds-btn-primary" onClick={() => router.push("/space")}>
            Voltar ao meu espaço <ArrowRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  const headerMeta = TAB_TITLES[view];

  return (
    <div className="admin-viewport">
      {/* Compact Pinned Top Bar */}
      <div className="admin-topbar">
        <div className="admin-topbar-title">
          <h1>{headerMeta.title}</h1>
          <span className="admin-live-pill">
            <span className="admin-live-dot" /> Ao vivo
          </span>
          <span style={{ fontSize: 11.5, color: "var(--text-3)" }}>{headerMeta.subtitle}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {kpiSummary?.generatedAt && (
            <span style={{ fontSize: 11, color: "var(--text-3)" }}>
              {new Date(kpiSummary.generatedAt).toLocaleTimeString("pt-BR")}
            </span>
          )}
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            disabled={refreshingKpis}
            onClick={() => void load(true)}
          >
            <RefreshCw size={12} className={refreshingKpis ? "ds-spinner" : undefined} />
            {refreshingKpis ? "Atualizando..." : "Atualizar"}
          </button>
        </div>
      </div>

      <AdminCreditSoundMonitor onOpenReserve={() => router.push("/admin?tab=tokens")} />

      {error && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "9px 14px",
            borderRadius: 10,
            flexShrink: 0,
            background: "hsl(var(--scheme-destructive) / 0.08)",
            border: "1px solid hsl(var(--scheme-destructive) / 0.2)",
            color: "hsl(var(--scheme-destructive))",
            fontSize: 12.5,
          }}
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>
            <X size={14} />
          </button>
        </div>
      )}

      {notice && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "9px 14px",
            borderRadius: 10,
            flexShrink: 0,
            background: "rgba(16,185,129,0.1)",
            border: "1px solid rgba(16,185,129,0.28)",
            color: "#10B981",
            fontSize: 12.5,
          }}
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── 1. Dashboard Cockpit (Zero Scroll) ── */}
      {view === "dashboard" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div
            className="ds-card"
            style={{
              padding: "10px 14px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              borderColor: "rgba(16,185,129,0.28)",
            }}
          >
            <div style={{ fontSize: 12.5, color: "var(--text-2)" }}>
              <strong style={{ color: "var(--text)" }}>Central Inteligente de Crescimento & Retenção:</strong>{" "}
              radar de churn, 16 jornadas automáticas, campanhas A/B, promoções, indicações e recuperação de pagamentos.
            </div>
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() => navigateTab("growth")}
            >
              Abrir Central de Crescimento <ArrowRight size={13} />
            </button>
          </div>
          <AdminDashboardCockpit
            kpiSummary={kpiSummary}
            fallbackStats={{
              mrr: stats.mrr,
              arr: stats.arr,
              arpu: stats.arpu,
              activeSubs: stats.activeSubs,
              pastDueSubs: stats.pastDueSubs,
              canceledSubs: stats.canceledSubs,
              churnRate: stats.churnRate,
              totalUsers: customers.length,
              newThisWeek: stats.newThisWeek,
              newThisMonth: stats.newThisMonth,
              totalTokensUsed: stats.totalTokensUsed,
              totalTokensLimit: stats.totalTokensLimit,
              openTickets: stats.openTickets,
              essentialCount: stats.essentialCount,
              scaleCount: stats.scaleCount,
              enterpriseCount: stats.enterpriseCount,
            }}
            revenueTrend={revenueTrend}
            onNavigateTab={navigateTab}
            onSelectCustomerId={(id) => {
              setSelectedUserId(id);
              navigateTab("accounts");
            }}
          />
        </div>
      )}

      {/* ── 1b. Growth, Retention & Automation Hub ── */}
      {view === "growth" && <AdminGrowthHub />}
      {view === "modules" && <AdminModulesPanel />}

      {/* ── 2. Unified Clientes (Users + Subs + Payments + 360° Drawer) ── */}
      {view === "accounts" && (
        <div className="admin-pane">
          <div className="admin-scroll-area">

            <AdminClientsPanel
              customers={customers}
              userSubs={userSubs}
              teamSettings={teamSettings}
              selectedUser={selectedUser}
              onSelectUser={setSelectedUser}
              actingId={actingId}
              actingSub={actingSub}
              actingPayment={actingPayment}
              onChangePlan={changePlan}
              onPromote={promote}
              onDemote={demote}
              onGrantTeam={grantTeam}
              onRevokeTeam={revokeTeam}
              onSavePayment={savePayment}
              onGrantTokens={handleGrantTokens}
              onAdjustVideoCredits={handleAdjustVideoCredits}
              onUpdateProfile={handleUpdateCustomerProfile}
              onToggleSuspension={handleToggleCustomerSuspension}
              onPasswordReset={handleCustomerPasswordReset}
              onDeleteAccount={handleDeleteCustomerAccount}
            />
          </div>
        </div>
      )}

      {view === "pricing" && <div className="admin-pane"><div className="admin-scroll-area"><AdminPlansPanel /><AdminPaymentsAlertsPanel mode="payments" /></div></div>}

      {/* ── 3. Tokens & Créditos ── */}
      {view === "tokens" && <TokenReservePanel />}
      {view === "site_settings" && <div className="admin-pane"><div className="admin-scroll-area"><AdminSocialLinksPanel /></div></div>}

      {/* ── 4. Produção & Canais (Vídeos IA, WhatsApp, Reels, Squads) ── */}
      {view === "production" && <AdminProductionPanel />}

      {/* ── 4b. Álbuns & Estúdio (Pets, Natal e temas customizados) ── */}
      {view === "albums" && (
        <div className="admin-pane">
          <div className="admin-scroll-area">
            <AdminAlbumsPanel />
          </div>
        </div>
      )}

      {/* ── 4b2. Admin Branding Studio (Artes Visuais, Referências, Vídeos, Logos, Sites & HTML) ── */}
      {view === "branding_studio" && (
        <div className="admin-pane">
          <div className="admin-scroll-area">
            <AdminBrandingStudioPanel />
          </div>
        </div>
      )}

      {/* ── 4c. Biblioteca de Referências & Grades Multi-Post ── */}
      {view === "references" && (
        <div className="admin-pane">
          <div className="admin-scroll-area">
            <AdminReferenceLibraryPanel />
          </div>
        </div>
      )}

      {/* ── 5. Agentes & Times ── */}
      {view === "times" && (
        <div className="admin-pane">
          <div className="admin-pane-toolbar">
            <div className="admin-seg">
              <button
                type="button"
                className={timesSubTab === "teams" ? "is-active" : ""}
                onClick={() => setTimesSubTab("teams")}
              >
                Times ({teamSettings.length})
              </button>
              <button
                type="button"
                className={timesSubTab === "agents" ? "is-active" : ""}
                onClick={() => setTimesSubTab("agents")}
              >
                Agentes ({agents.length})
              </button>
              <button
                type="button"
                className={timesSubTab === "create" ? "is-active" : ""}
                onClick={() => setTimesSubTab("create")}
              >
                + Novo Time
              </button>
            </div>
          </div>

          <div className="admin-scroll-area">
            {timesSubTab === "teams" && (
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th>Time de agentes</th>
                      <th>ID</th>
                      <th>Ordem</th>
                      <th>Status</th>
                      <th>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamSettings.map((team) => (
                      <tr key={team.id}>
                        <td>
                          <strong>{team.squad_name}</strong>
                          {team.is_active && <a className="ds-btn ds-btn-ghost ds-btn-sm" href={teamDirectoryHref(team.squad_id)}>Ver no painel <ArrowRight size={12} /></a>}
                        </td>
                        <td>
                          <code
                            style={{
                              fontSize: 11,
                              background: "var(--surface-2)",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            {team.squad_id}
                          </code>
                        </td>
                        <td>{team.sort_order}</td>
                        <td>
                          <span className={`ds-badge ${team.is_active ? "ds-badge-success" : ""}`}>
                            {team.is_active ? "Ativo" : "Em breve"}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`ds-btn ds-btn-sm ${team.is_active ? "ds-btn-ghost" : "ds-btn-secondary"}`}
                            onClick={() => void toggleTeam(team.squad_id, !team.is_active)}
                          >
                            <Power size={12} /> {team.is_active ? "Desativar" : "Ativar"}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {teamSettings.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          style={{ textAlign: "center", padding: 36, color: "var(--text-3)" }}
                        >
                          Nenhum time configurado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {timesSubTab === "agents" && (
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th>Agente</th>
                      <th>Slug</th>
                      <th>Licença</th>
                      <th>Status</th>
                      <th>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agents.map((agent) => (
                      <tr key={agent.id}>
                        <td>
                          <strong>{agent.name}</strong>
                          <small style={{ display: "block", color: "var(--text-3)" }}>
                            {agent.description}
                          </small>
                        </td>
                        <td>
                          <code
                            style={{
                              fontSize: 11,
                              background: "var(--surface-2)",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            {agent.slug}
                          </code>
                        </td>
                        <td>
                          <span className="ds-badge">{agent.license}</span>
                        </td>
                        <td>
                          <span className={`ds-badge ${agent.is_active ? "ds-badge-success" : ""}`}>
                            {agent.is_active ? "Ativo" : "Inativo"}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`ds-btn ds-btn-sm ${agent.is_active ? "ds-btn-ghost" : "ds-btn-secondary"}`}
                            onClick={() => void toggleAgent(agent.slug, !agent.is_active)}
                          >
                            <Power size={12} /> {agent.is_active ? "Desativar" : "Ativar"}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {agents.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          style={{ textAlign: "center", padding: 36, color: "var(--text-3)" }}
                        >
                          Nenhum agente importado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {timesSubTab === "create" && (
              <div className="ds-card ds-card-pad-lg" style={{ maxWidth: 680 }}>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>
                  Criar time personalizado
                </h3>
                <p style={{ fontSize: 12, color: "var(--text-3)", marginBottom: 14 }}>
                  O coordenador e o revisor entram automaticamente. Selecione os agentes executores.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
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
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {catalogAgents
                      .filter((a) => a.id !== "coordinator" && a.id !== "reviewer")
                      .map((agent) => {
                        const selected = newTeamAgents.includes(agent.id);
                        return (
                          <button
                            key={agent.id}
                            type="button"
                            title={agent.description}
                            className={`ds-btn ds-btn-sm ${selected ? "ds-btn-primary" : "ds-btn-secondary"}`}
                            onClick={() =>
                              setNewTeamAgents((c) =>
                                selected ? c.filter((x) => x !== agent.id) : [...c, agent.id],
                              )
                            }
                          >
                            {agent.name}
                          </button>
                        );
                      })}
                  </div>
                  <div>
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary"
                      onClick={() => void createTeam()}
                      disabled={
                        creatingTeam ||
                        newTeam.name.trim().length < 3 ||
                        newTeam.objective.trim().length < 10 ||
                        newTeamAgents.length < 1
                      }
                    >
                      {creatingTeam ? "Criando..." : "Criar time"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 6. APIs (Real Active Integrations First + Collapsed Upcoming) ── */}
      {view === "apis" &&
        (() => {
          const apiMap = new Map(apiKeys.map((a) => [a.id, a]));
          const getIntStatus = (def: IntegrationDef): IntegrationStatus => {
            const db = apiMap.get(def.id);
            if (!db) return "not_configured";
            if (db.error_message) return "error";
            if (db.is_configured && db.has_secret) return "connected";
            if (db.is_configured && !db.has_secret) return "incomplete";
            return "not_configured";
          };
          const activeDefs = integrationRegistry.filter((d) => d.implemented);
          const upcomingDefs = integrationRegistry.filter((d) => !d.implemented);

          const renderCard = (def: IntegrationDef) => {
            const db = apiMap.get(def.id);
            const status = getIntStatus(def);
            return (
              <div
                key={def.id}
                className="ds-card ds-card-pad"
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                  }}
                >
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 9,
                        background: "var(--surface-2)",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Plug size={16} />
                    </div>
                    <div>
                      <strong style={{ fontSize: 13.5 }}>{def.name}</strong>
                      <div style={{ fontSize: 11, color: "var(--text-3)" }}>
                        {CATEGORY_LABELS[def.category]}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`ds-badge ${
                      status === "connected"
                        ? "ds-badge-success"
                        : status === "error"
                          ? "ds-badge-danger"
                          : status === "incomplete"
                            ? "ds-badge-warning"
                            : ""
                    }`}
                  >
                    {STATUS_LABELS[status]}
                  </span>
                </div>
                <p style={{ fontSize: 12, color: "var(--text-2)", margin: 0, lineHeight: 1.5 }}>
                  {def.description}
                </p>
                {def.id === "google_gemini" && (() => {
                  const configuredLimitRaw = Number(db?.config_data?.monthly_image_limit);
                  const photoLimit =
                    Number.isFinite(configuredLimitRaw) && configuredLimitRaw > 0
                      ? Math.round(configuredLimitRaw)
                      : 500;
                  const photosUsed = Math.round((stats.totalTokensUsed || 0) / 50_000);
                  const pct = Math.min(100, Math.round((photosUsed / photoLimit) * 100));
                  const remaining = Math.max(0, photoLimit - photosUsed);
                  const isCritical = pct >= 90;
                  const isWarning = pct >= 75 && pct < 90;
                  const barColor = isCritical
                    ? "#ef4444"
                    : isWarning
                      ? "#f59e0b"
                      : "#10b981";
                  const statusText = isCritical
                    ? "Limite atingido — faça upgrade agora!"
                    : isWarning
                      ? "Atenção: chegando ao limite (prepare o upgrade)"
                      : `Dentro do limite · restam ~${remaining.toLocaleString("pt-BR")} fotos`;

                  return (
                    <div
                      style={{
                        borderRadius: 12,
                        border: `1px solid ${isCritical ? "rgba(239,68,68,0.45)" : isWarning ? "rgba(245,158,11,0.4)" : "var(--border-1)"}`,
                        background: "var(--surface-2)",
                        padding: "10px 12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 11.5 }}>
                        <strong style={{ color: "var(--text-1)" }}>
                          Meta Interna de Fotos (Alerta Admin)
                        </strong>
                        <span style={{ fontFamily: "monospace", fontWeight: 700, color: barColor }}>
                          {photosUsed.toLocaleString("pt-BR")} / {photoLimit.toLocaleString("pt-BR")} ({pct}%)
                        </span>
                      </div>
                      <div
                        style={{
                          height: 6,
                          width: "100%",
                          borderRadius: 999,
                          background: "var(--border-1)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${pct}%`,
                            borderRadius: 999,
                            background: barColor,
                            transition: "width 0.3s ease",
                          }}
                        />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6, fontSize: 11 }}>
                        <span style={{ color: isCritical || isWarning ? barColor : "var(--text-2)", fontWeight: isCritical || isWarning ? 600 : 400 }}>
                          {statusText}
                        </span>
                        <a
                          href="https://aistudio.google.com/usage"
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "var(--accent, #e5484d)", textDecoration: "underline", fontWeight: 600 }}
                        >
                          Faturamento &amp; Cota Real no Google ↗
                        </a>
                      </div>
                      <div style={{ fontSize: 10.5, color: "var(--text-3)" }}>
                        Tokens usados vs distribuídos: {(stats.totalTokensUsed || 0).toLocaleString("pt-BR")} / {(stats.totalTokensLimit || 0).toLocaleString("pt-BR")} · Este medidor é apenas alerta interno; o saldo real de geração escala automaticamente com o Billing ativo no Google AI Studio.
                      </div>
                    </div>
                  );
                })()}
                {db?.last_tested_at && (
                  <div
                    style={{
                      fontSize: 11,
                      color:
                        db.last_test_status === "success"
                          ? "var(--text-2)"
                          : "hsl(var(--scheme-destructive))",
                      lineHeight: 1.45,
                    }}
                  >
                    Último teste: {new Date(db.last_tested_at).toLocaleString("pt-BR")}
                    {db.last_test_message
                      ? ` · ${db.last_test_message}`
                      : db.last_test_status === "success"
                        ? " · OK"
                        : ""}
                  </div>
                )}
                <div style={{ display: "flex", gap: 6, marginTop: "auto", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => {
                      setConfigIntegration(def);
                      setConfigValues(
                        db?.config_data
                          ? def.id === "google_gemini"
                            ? {
                                routing_mode: "primary",
                                image_model: "auto",
                                text_model: "auto",
                                monthly_image_limit: "500",
                                ...db.config_data,
                              }
                            : db.config_data
                          : def.id === "evolution_whatsapp"
                            ? {
                                api_url: "https://clauthor.com",
                                instance: "clauthor",
                                webhook_url:
                                  "https://clauthor.com/api/public/evolution/webhook?secret=",
                              }
                            : def.id === "google_gemini"
                              ? {
                                  routing_mode: "primary",
                                  image_model: "auto",
                                  text_model: "auto",
                                }
                              : {},
                      );
                      setConfigEnv(db?.environment ?? db?.config_data?.environment ?? "");
                    }}
                  >
                    <SettingsIcon size={12} /> Configurar
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    disabled={testingIntegration === def.id}
                    onClick={async () => {
                      setTestingIntegration(def.id);
                      setError("");
                      setNotice("");
                      const { data, error: invokeError } = await invokeFunction(
                        "manage-integration",
                        { body: { action: "test", integrationId: def.id } },
                      );
                      setTestingIntegration(null);
                      if (invokeError) {
                        setError(invokeError.message || "Não foi possível testar a conexão.");
                        return;
                      }
                      if (data?.error) {
                        setError(data.error);
                        return;
                      }
                      if (data?.success) {
                        setNotice(data.message ?? `${def.name}: conexão validada.`);
                      } else if (data?.message) {
                        setError(data.message);
                      }
                      void load(true);
                    }}
                  >
                    {testingIntegration === def.id ? (
                      <LoaderCircle size={12} className="ds-spinner" />
                    ) : (
                      <Zap size={12} />
                    )}{" "}
                    Testar
                  </button>
                  {db?.is_configured && (
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      style={{ color: "hsl(var(--scheme-destructive))" }}
                      onClick={async () => {
                        setError("");
                        setNotice("");
                        const { error: invokeError } = await invokeFunction("manage-integration", {
                          body: { action: "clear", integrationId: def.id },
                        });
                        if (invokeError) {
                          setError("Não foi possível remover a configuração.");
                          return;
                        }
                        setNotice(`Configuração de ${def.name} removida.`);
                        void load(true);
                      }}
                    >
                      <X size={12} /> Remover
                    </button>
                  )}
                </div>
              </div>
            );
          };

          return (
            <div className="admin-pane">
              <div className="admin-pane-toolbar" style={{ justifyContent: "space-between" }}>
                <span style={{ fontSize: 12, color: "var(--text-2)" }}>
                  <strong>{activeDefs.length}</strong> integrações ativas na plataforma · segredos
                  mascarados no servidor
                </span>
                <button
                  type="button"
                  className="ds-btn ds-btn-ghost ds-btn-sm"
                  onClick={() => setShowUpcomingApis((v) => !v)}
                >
                  {showUpcomingApis ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  {showUpcomingApis
                    ? "Ocultar futuras"
                    : `Mostrar integrações em breve (${upcomingDefs.length})`}
                </button>
              </div>
              <div
                className="admin-scroll-area"
                style={{ display: "flex", flexDirection: "column", gap: 16 }}
              >
                <McpUsagePanel />
                <div className="ds-grid-2" style={{ gap: 12 }}>
                  {activeDefs.map(renderCard)}
                </div>
                {showUpcomingApis && (
                  <>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "var(--text-3)",
                        textTransform: "uppercase",
                        letterSpacing: ".06em",
                      }}
                    >
                      Em breve (estrutura preparada)
                    </div>
                    <div className="ds-grid-2" style={{ gap: 12, opacity: 0.85 }}>
                      {upcomingDefs.map(renderCard)}
                    </div>
                  </>
                )}
                <div style={{ marginTop: 8 }}>
                  <ConnectorHubPanel compact />
                </div>
              </div>
            </div>
          );
        })()}

      {/* ── Integration Config Modal ── */}
      {configIntegration && (
        <>
          <div
            onClick={() => setConfigIntegration(null)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.55)",
              zIndex: 90,
              backdropFilter: "blur(4px)",
            }}
          />
          <div
            style={{
              position: "fixed",
              top: 0,
              right: 0,
              bottom: 0,
              width: "100%",
              maxWidth: 500,
              background: "var(--surface)",
              borderLeft: "1px solid var(--border-2)",
              zIndex: 100,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "16px 20px",
                borderBottom: "1px solid var(--border)",
              }}
            >
              <div>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{configIntegration.name}</div>
                <div style={{ fontSize: 11, color: "var(--text-3)" }}>
                  {CATEGORY_LABELS[configIntegration.category]}
                </div>
              </div>
              <button
                type="button"
                className="app-header-icon-btn"
                onClick={() => setConfigIntegration(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div
              className="admin-scroll-area"
              style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <p style={{ fontSize: 12.5, color: "var(--text-2)", margin: 0 }}>
                {configIntegration.description}
              </p>
              {configIntegration.notes && (
                <div
                  style={{
                    fontSize: 11.5,
                    padding: "9px 12px",
                    borderRadius: 8,
                    background: "var(--surface-2)",
                    color: "var(--text-2)",
                  }}
                >
                  {configIntegration.notes}
                </div>
              )}
              {configIntegration.fields.map((field) => (
                <div key={field.key}>
                  <label
                    style={{ fontSize: 11.5, fontWeight: 600, display: "block", marginBottom: 4 }}
                  >
                    {field.label}
                    {field.required && (
                      <span style={{ color: "hsl(var(--scheme-destructive))" }}> *</span>
                    )}
                  </label>
                  {field.helpText && (
                    <div style={{ fontSize: 10.5, color: "var(--text-3)", marginBottom: 4 }}>
                      {field.helpText}
                    </div>
                  )}
                  {field.type === "select" ? (
                    <select
                      className="ds-select"
                      value={configValues[field.key] ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setConfigValues((c) => ({ ...c, [field.key]: val }));
                        if (field.key === "environment") setConfigEnv(val);
                      }}
                    >
                      <option value="">{field.placeholder ?? "Selecione..."}</option>
                      {field.options?.map((opt) => {
                        const value = typeof opt === "string" ? opt : opt.value;
                        const label = typeof opt === "string" ? opt : opt.label;
                        return (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      className="ds-textarea"
                      rows={3}
                      value={configValues[field.key] ?? ""}
                      placeholder={field.placeholder}
                      onChange={(e) =>
                        setConfigValues((c) => ({ ...c, [field.key]: e.target.value }))
                      }
                    />
                  ) : (
                    <input
                      className="ds-input"
                      type={field.type === "password" ? "password" : "text"}
                      value={configValues[field.key] ?? ""}
                      placeholder={
                        field.isSecret && configValues[field.key]?.startsWith("••••")
                          ? "Chave protegida no servidor (deixe como está para manter)"
                          : field.placeholder
                      }
                      onChange={(e) =>
                        setConfigValues((c) => ({ ...c, [field.key]: e.target.value }))
                      }
                    />
                  )}
                  {field.isSecret && (
                    <div style={{ fontSize: 10, color: "var(--text-3)", marginTop: 3 }}>
                      {configValues[field.key]?.startsWith("••••")
                        ? `Salvo no servidor (${configValues[field.key]}). Digite um novo valor apenas para substituir.`
                        : "Armazenado de forma segura no backend."}
                    </div>
                  )}
                </div>
              ))}
              <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary"
                  disabled={savingConfig}
                  onClick={async () => {
                    setSavingConfig(true);
                    setError("");
                    setNotice("");
                    const secretFields = configIntegration.fields.filter((f) => f.isSecret);
                    const computedHasSecret =
                      secretFields.length === 0
                        ? true
                        : secretFields.some((f) => Boolean(configValues[f.key]?.trim()));
                    const { data, error: invokeError } = await invokeFunction(
                      "manage-integration",
                      {
                        body: {
                          action: "save",
                          integrationId: configIntegration.id,
                          configData: configValues,
                          environment: configValues["environment"] || configEnv || null,
                          hasSecret: computedHasSecret,
                        },
                      },
                    );
                    setSavingConfig(false);
                    if (invokeError) {
                      setError("Não foi possível salvar a configuração.");
                      return;
                    }
                    if (data?.error) {
                      setError(data.error);
                      return;
                    }
                    setNotice(`Configuração de ${configIntegration.name} salva.`);
                    setConfigIntegration(null);
                    void load(true);
                  }}
                >
                  {savingConfig ? (
                    <LoaderCircle size={14} className="ds-spinner" />
                  ) : (
                    <Check size={14} />
                  )}{" "}
                  Salvar
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-ghost"
                  onClick={() => setConfigIntegration(null)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── 7. Support ── */}
      {view === "support" && (
        <div className="admin-pane">
          <AdminPaymentsAlertsPanel
            mode="notifications"
            onOpenUser={(uid) => {
              const found = customers.find((c) => c.id === uid);
              if (found) setSelectedUser(found);
              router.replace("/admin?tab=accounts");
            }}
          />
          <div className="admin-pane-toolbar">
            <div className="admin-seg">
              <button
                type="button"
                className={ticketFilter === "open" ? "is-active" : ""}
                onClick={() => setTicketFilter("open")}
              >
                Pendentes ({stats.openTickets})
              </button>
              <button
                type="button"
                className={ticketFilter === "resolved" ? "is-active" : ""}
                onClick={() => setTicketFilter("resolved")}
              >
                Resolvidos ({stats.resolvedTickets})
              </button>
              <button
                type="button"
                className={ticketFilter === "all" ? "is-active" : ""}
                onClick={() => setTicketFilter("all")}
              >
                Todos ({supportTickets.length})
              </button>
            </div>
          </div>

          <div
            className="admin-scroll-area"
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            {filteredTickets.map((ticket) => {
              const status = resolveTicketReplyStatus(ticket, ticketStatuses);
              const customerEmail = customerMap.get(ticket.user_id)?.email;
              return (
                <div key={ticket.id} className="ds-card ds-card-pad">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: 8,
                    }}
                  >
                    <div>
                      <span
                        className={`ds-badge ${ticket.priority === "high" ? "ds-badge-danger" : ""}`}
                      >
                        {ticket.priority === "high"
                          ? "Prioridade alta"
                          : ticket.priority === "low"
                            ? "Prioridade baixa"
                            : "Prioridade normal"}
                      </span>
                      <h3 style={{ fontSize: 14, fontWeight: 600, margin: "6px 0 2px" }}>
                        {ticket.subject}
                      </h3>
                      <small style={{ color: "var(--text-3)", fontSize: 11.5 }}>
                        {ticket.full_name ?? "Sem nome"}
                        {customerEmail ? ` (${customerEmail})` : ""} · {ticket.company_name ?? "—"}{" "}
                        · {new Date(ticket.created_at).toLocaleString("pt-BR")}
                      </small>
                    </div>
                    <span
                      className={`ds-badge ${ticket.status === "resolved" || ticket.status === "closed" ? "ds-badge-success" : "ds-badge-warning"}`}
                    >
                      {ticket.status === "open"
                        ? "Aberto"
                        : ticket.status === "in_progress"
                          ? "Em andamento"
                          : ticket.status === "resolved"
                            ? "Resolvido"
                            : "Fechado"}
                    </span>
                  </div>
                  <p
                    style={{
                      fontSize: 12.5,
                      color: "var(--text-2)",
                      lineHeight: 1.55,
                      margin: "0 0 10px",
                    }}
                  >
                    {ticket.message}
                  </p>
                  {ticket.response && (
                    <div
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        background: "var(--surface-2)",
                        marginBottom: 10,
                      }}
                    >
                      <small
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          letterSpacing: ".08em",
                          color: "var(--text-3)",
                        }}
                      >
                        ÚLTIMA RESPOSTA
                      </small>
                      <p style={{ fontSize: 12.5, margin: "4px 0 0", color: "var(--text-2)" }}>
                        {ticket.response}
                      </p>
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      className="ds-input"
                      style={{ flex: "1 1 280px" }}
                      value={replyDrafts[ticket.id] ?? ""}
                      onChange={(e) =>
                        setReplyDrafts((c) => ({ ...c, [ticket.id]: e.target.value }))
                      }
                      placeholder="Escreva uma resposta..."
                    />
                    <select
                      className="ds-select"
                      style={{ width: "auto" }}
                      value={status}
                      onChange={(e) =>
                        setTicketStatuses((c) => ({
                          ...c,
                          [ticket.id]: e.target.value as SupportTicket["status"],
                        }))
                      }
                    >
                      <option value="in_progress">Em andamento</option>
                      <option value="resolved">Resolver</option>
                      <option value="closed">Fechar</option>
                    </select>
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      onClick={() => void respondToTicket(ticket)}
                      disabled={
                        actingId === `ticket:${ticket.id}` || !replyDrafts[ticket.id]?.trim()
                      }
                    >
                      <Send size={12} />{" "}
                      {actingId === `ticket:${ticket.id}` ? "Enviando..." : "Responder"}
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredTickets.length === 0 && (
              <div className="ds-card ds-empty">
                <Ticket size={28} />
                <p>Nenhum chamado neste filtro.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 8. Monitoring ── */}
      {view === "monitoring" && <TechnicalMonitoring />}

      {/* ── 9. Audit (with Target Client + Actor Admin + Search) ── */}
      {view === "audit" && (
        <div className="admin-pane">
          <div className="admin-pane-toolbar">
            <div style={{ position: "relative", flex: "1 1 260px", maxWidth: 400 }}>
              <Search
                size={14}
                style={{ position: "absolute", left: 12, top: 12, color: "var(--text-3)" }}
              />
              <input
                className="ds-input"
                style={{ paddingLeft: 36 }}
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filtrar por evento, cliente, admin ou detalhe..."
              />
            </div>
            <span style={{ fontSize: 11.5, color: "var(--text-3)", marginLeft: "auto" }}>
              {filteredAudit.length} registros
            </span>
          </div>

          <div className="admin-scroll-area">
            <div className="ds-table-wrap">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Evento</th>
                    <th>Cliente afetado</th>
                    <th>Responsável</th>
                    <th>Detalhe</th>
                    <th>Data</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAudit.map((event) => {
                    const target = customerMap.get(event.profile_id);
                    const actor = event.actor_id ? customerMap.get(event.actor_id) : undefined;
                    return (
                      <tr key={event.id}>
                        <td>
                          <span className="ds-badge ds-badge-info">
                            {EVENT_LABEL[event.event] ?? event.event}
                          </span>
                        </td>
                        <td>
                          <strong>{target?.full_name ?? event.profile_id.slice(0, 8)}</strong>
                          {target?.email && (
                            <small style={{ display: "block", color: "var(--text-3)" }}>
                              {target.email}
                            </small>
                          )}
                        </td>
                        <td>
                          {actor ? (
                            <span>{actor.full_name}</span>
                          ) : (
                            <small style={{ color: "var(--text-3)" }}>Sistema</small>
                          )}
                        </td>
                        <td>{event.detail ?? "—"}</td>
                        <td>
                          <small>{new Date(event.created_at).toLocaleString("pt-BR")}</small>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredAudit.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        style={{ textAlign: "center", padding: 36, color: "var(--text-3)" }}
                      >
                        Nenhum evento registrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── 10. AI Assistant ── */}
      {view === "assistant" && <AdminAssistant adminId={selfId} />}
    </div>
  );
}

export default function AdminPage() {
  return (
    <AppShell variant="admin">
      <Suspense
        fallback={
          <div className="ds-empty" style={{ flex: 1 }}>
            <LoaderCircle size={20} className="ds-spinner" />
            <p>Carregando...</p>
          </div>
        }
      >
        <AdminContent />
      </Suspense>
    </AppShell>
  );
}

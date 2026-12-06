import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Gift,
  GitBranch,
  LoaderCircle,
  Mail,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  Users,
  Workflow,
  X,
} from "lucide-react";
import {
  deleteAdminAutomationRule,
  deleteAdminSmartOffer,
  executeAdminRecommendedAction,
  getAdminGrowthHubSnapshot,
  recordAdminReferral,
  runAdminAutomationSweep,
  saveAdminAutomationRule,
  saveAdminGrowthJourney,
  saveAdminReferralConfig,
  saveAdminSmartOffer,
  sendAdminGrowthCampaign,
  setAdminFrequencyCap,
  toggleAdminGrowthPause,
  toggleAdminUserOptOut,
} from "@/lib/admin/growth-hub.functions";
import type { GrowthHubSnapshot } from "@/lib/admin/growth-hub.server";
import {
  ACTION_LABELS,
  SEGMENT_LABELS,
  TRIGGER_LABELS,
  filterUsersBySegment,
  personalizeTemplate,
  type AutomationActionType,
  type AutomationRule,
  type AutomationTriggerType,
  type BehaviorSegmentKey,
  type GrowthCampaign,
  type ReferralProgramConfig,
  type ReferralRecord,
  type RetentionJourney,
  type SmartOffer,
  type UserRetentionProfile,
} from "@/lib/admin/growth-engine";

type GrowthSubTab =
  | "overview"
  | "journeys"
  | "campaigns"
  | "offers"
  | "payments"
  | "referrals"
  | "automations"
  | "results";

const SUB_TABS: Array<{ id: GrowthSubTab; label: string; icon: typeof Activity }> = [
  { id: "overview", label: "Visão Geral & Radar", icon: Activity },
  { id: "journeys", label: "Jornadas (16)", icon: GitBranch },
  { id: "campaigns", label: "Comunicação & Campanhas", icon: Mail },
  { id: "offers", label: "Promoções", icon: Tag },
  { id: "payments", label: "Recuperação Pagamentos", icon: CreditCard },
  { id: "referrals", label: "Indicações", icon: Gift },
  { id: "automations", label: "Automações", icon: Workflow },
  { id: "results", label: "Resultados & A/B", icon: BarChart3 },
];

const EMAIL_TEMPLATES: Array<{ label: string; subject: string; body: string }> = [
  {
    label: "Reativação rápida",
    subject: "{{nome}}, novos cenários prontos esperando a {{empresa}}",
    body: "Olá {{nome}},\n\nPreparamos novos álbuns e formatos no Estúdio para acelerar suas campanhas nesta semana.\n\nVolte agora e gere sua próxima campanha em menos de 1 minuto.",
  },
  {
    label: "Recuperação de pagamento",
    subject: "Ação rápida: regularize o pagamento do plano {{plano}}",
    body: "Olá {{nome}},\n\nIdentificamos uma pendência no pagamento da sua assinatura {{plano}}. Atualize seu cartão para manter seus agentes e produções funcionando sem interrupção.",
  },
  {
    label: "Oferta de retorno (Win-back)",
    subject: "{{nome}}, liberamos 25% OFF + bônus para a {{empresa}} voltar",
    body: "Olá {{nome}},\n\nQueremos ter você de volta! Use o código VOLTE25 na sua reativação e ganhe 25% de desconto + 50.000 tokens bônus.",
  },
  {
    label: "Convite de Indicação",
    subject: "{{nome}}, compartilhe seu link e ganhe tokens bônus",
    body: "Olá {{nome}},\n\nCompartilhe seu link exclusivo {{link_indicacao}} (código {{codigo_indicacao}}) com amigos e ganhe recompensas a cada nova assinatura confirmada!",
  },
];

const RISK_STYLE: Record<
  UserRetentionProfile["riskLevel"],
  { bg: string; color: string; label: string }
> = {
  low: { bg: "rgba(16,185,129,0.14)", color: "#10B981", label: "Baixo" },
  medium: { bg: "rgba(245,158,11,0.15)", color: "#F59E0B", label: "Médio" },
  high: { bg: "rgba(249,115,22,0.16)", color: "#F97316", label: "Alto" },
  critical: { bg: "rgba(255,46,80,0.18)", color: "#FF2E50", label: "Crítico" },
};

const fmtBrl = (v: number) =>
  `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

export function AdminGrowthHub() {
  const fetchSnapshotFn = useServerFn(getAdminGrowthHubSnapshot);
  const togglePauseFn = useServerFn(toggleAdminGrowthPause);
  const setFreqCapFn = useServerFn(setAdminFrequencyCap);
  const saveJourneyFn = useServerFn(saveAdminGrowthJourney);
  const saveOfferFn = useServerFn(saveAdminSmartOffer);
  const deleteOfferFn = useServerFn(deleteAdminSmartOffer);
  const saveRefCfgFn = useServerFn(saveAdminReferralConfig);
  const recordRefFn = useServerFn(recordAdminReferral);
  const saveAutoFn = useServerFn(saveAdminAutomationRule);
  const deleteAutoFn = useServerFn(deleteAdminAutomationRule);
  const toggleOptOutFn = useServerFn(toggleAdminUserOptOut);
  const execActionFn = useServerFn(executeAdminRecommendedAction);
  const runSweepFn = useServerFn(runAdminAutomationSweep);
  const sendCampaignFn = useServerFn(sendAdminGrowthCampaign);

  const [snapshot, setSnapshot] = useState<GrowthHubSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [subTab, setSubTab] = useState<GrowthSubTab>("overview");

  // Overview filters
  const [segmentFilter, setSegmentFilter] = useState<BehaviorSegmentKey>("all");
  const [userSearch, setUserSearch] = useState("");

  // Journey editing
  const [editingJourney, setEditingJourney] = useState<RetentionJourney | null>(null);

  // Campaign composer
  const [campForm, setCampForm] = useState({
    name: "",
    mode: "manual" as GrowthCampaign["mode"],
    channel: "email" as GrowthCampaign["channel"],
    segment: "inactive_7d" as BehaviorSegmentKey,
    subject: EMAIL_TEMPLATES[0]!.subject,
    body: EMAIL_TEMPLATES[0]!.body,
    abTestEnabled: false,
    variantBSubject: "",
    variantBBody: "",
    controlGroupPct: 10,
    testEmail: "",
  });
  const [confirmBulkModal, setConfirmBulkModal] = useState(false);

  // Smart Offer form
  const [offerForm, setOfferForm] = useState({
    name: "",
    code: "",
    purpose: "inactive_recovery" as SmartOffer["purpose"],
    segment: "inactive_7d" as BehaviorSegmentKey,
    discountPct: 15,
    bonusTokens: 50000,
    bonusDays: 0,
    maxRedemptions: 100,
    validUntil: "2027-12-31",
    avoidUnnecessaryDiscount: true,
  });

  // Referral config & manual record
  const [refConfigDraft, setRefConfigDraft] = useState<ReferralProgramConfig | null>(null);
  const [newRefForm, setNewRefForm] = useState({
    referrerUserId: "",
    referredEmail: "",
    status: "paid" as ReferralRecord["status"],
  });
  const [copiedCode, setCopiedCode] = useState("");

  // Automation builder
  const [autoForm, setAutoForm] = useState({
    name: "",
    trigger: "inactive_7d" as AutomationTriggerType,
    segment: "inactive_7d" as BehaviorSegmentKey,
    minChurnScore: 40,
    minDaysInactive: 7,
    waitHours: 24,
    action: "send_email" as AutomationActionType,
    subject: "{{nome}}, volte para finalizar suas campanhas",
    body: "Olá {{nome}}, sentimos sua falta na plataforma! Entre no Estúdio para gerar novas criações.",
    rewardTokens: 25000,
    taskTitle: "Contato proativo de retenção",
    resultGoal: "Reativar cliente em até 7 dias",
  });

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchSnapshotFn();
      if (!res.ok) {
        setError(res.error);
      } else {
        setSnapshot(res.data);
        setRefConfigDraft(res.data.store.referralConfig);
        if (!newRefForm.referrerUserId && res.data.users[0]) {
          setNewRefForm((prev) => ({ ...prev, referrerUserId: res.data.users[0]!.id }));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar Central de Crescimento.");
    } finally {
      setLoading(false);
    }
  }, [fetchSnapshotFn]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const filteredUsers = useMemo(() => {
    if (!snapshot) return [];
    const bySeg = filterUsersBySegment(snapshot.users, segmentFilter);
    const q = userSearch.trim().toLowerCase();
    if (!q) return bySeg;
    return bySeg.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.companyName ?? "").toLowerCase().includes(q) ||
        u.referralCode.toLowerCase().includes(q),
    );
  }, [snapshot, segmentFilter, userSearch]);

  const campaignAudience = useMemo(() => {
    if (!snapshot) return [];
    return filterUsersBySegment(snapshot.users, campForm.segment);
  }, [snapshot, campForm.segment]);

  const previewUser = campaignAudience[0] ?? snapshot?.users[0] ?? {
    displayName: "Ana Paula",
    companyName: "Studio Exemplo",
    plan: "scale",
    referralCode: "ANAP-7F2A9B",
  };

  const handleToggleGlobalPause = async () => {
    if (!snapshot) return;
    setBusy("pause");
    setNotice("");
    setError("");
    const res = await togglePauseFn({ data: { paused: !snapshot.store.globalPaused } });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setNotice(
        res.globalPaused
          ? "Pausa global ativada: todas as automações e envios em massa estão suspensos."
          : "Automações retomadas com sucesso.",
      );
      await loadSnapshot();
    }
  };

  const handleFrequencyCapChange = async (hours: number) => {
    setBusy("freq");
    const res = await setFreqCapFn({ data: { frequencyCapHours: hours } });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setNotice(`Limite anti-spam atualizado para 1 contato a cada ${res.frequencyCapHours}h.`);
      await loadSnapshot();
    }
  };

  const handleExecuteUserAction = async (
    user: UserRetentionProfile,
    actionType = user.recommendedAction,
    markRecovered = false,
  ) => {
    setBusy(`user-${user.id}`);
    setError("");
    setNotice("");
    const res = await execActionFn({
      data: { targetUserId: user.id, actionType, markRecovered },
    });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setNotice(res.message);
      await loadSnapshot();
    }
  };

  const handleToggleOptOut = async (user: UserRetentionProfile) => {
    setBusy(`opt-${user.id}`);
    const res = await toggleOptOutFn({
      data: { targetUserId: user.id, optedOut: !user.optedOut },
    });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setNotice(
        res.optedOut
          ? `${user.displayName} bloqueado de comunicações (LGPD).`
          : `${user.displayName} reabilitado para comunicações.`,
      );
      await loadSnapshot();
    }
  };

  const handleToggleJourney = async (journey: RetentionJourney) => {
    setBusy(`journey-${journey.id}`);
    const res = await saveJourneyFn({ data: { ...journey, enabled: !journey.enabled } });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setNotice(`Jornada "${journey.name}" ${res.journey.enabled ? "ativada" : "pausada"}.`);
      await loadSnapshot();
    }
  };

  const handleSaveEditedJourney = async () => {
    if (!editingJourney) return;
    setBusy("save-journey");
    const res = await saveJourneyFn({ data: editingJourney });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setEditingJourney(null);
      setNotice(`Jornada "${res.journey.name}" salva.`);
      await loadSnapshot();
    }
  };

  const handleCampaignDispatch = async (dispatchMode: "draft" | "test" | "live") => {
    setBusy(`camp-${dispatchMode}`);
    setError("");
    setNotice("");
    const res = await sendCampaignFn({
      data: {
        name: campForm.name.trim() || `Campanha ${SEGMENT_LABELS[campForm.segment]}`,
        mode: campForm.mode,
        channel: campForm.channel,
        segment: campForm.segment,
        subject: campForm.subject,
        body: campForm.body,
        abTestEnabled: campForm.abTestEnabled,
        variantBSubject: campForm.variantBSubject || undefined,
        variantBBody: campForm.variantBBody || undefined,
        controlGroupPct: campForm.controlGroupPct,
        dispatchMode,
        testEmail: campForm.testEmail || undefined,
        confirmedBulk: dispatchMode === "live",
      },
    });
    setBusy("");
    setConfirmBulkModal(false);
    if (!res.ok) setError(res.error);
    else {
      setNotice(res.notice);
      await loadSnapshot();
    }
  };

  const handleCreateOffer = async () => {
    if (!offerForm.name.trim() || !offerForm.code.trim()) {
      setError("Informe nome e código da promoção.");
      return;
    }
    setBusy("save-offer");
    const res = await saveOfferFn({
      data: {
        id: "",
        name: offerForm.name.trim(),
        code: offerForm.code.trim().toUpperCase(),
        purpose: offerForm.purpose,
        segment: offerForm.segment,
        discountPct: offerForm.discountPct,
        bonusTokens: offerForm.bonusTokens,
        bonusDays: offerForm.bonusDays,
        eligiblePlans: ["essential", "scale", "enterprise"],
        maxRedemptions: offerForm.maxRedemptions,
        redemptions: 0,
        validUntil: offerForm.validUntil,
        avoidUnnecessaryDiscount: offerForm.avoidUnnecessaryDiscount,
        active: true,
        createdAt: new Date().toISOString(),
      },
    });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setOfferForm((p) => ({ ...p, name: "", code: "" }));
      setNotice(`Promoção "${res.offer.name}" (${res.offer.code}) criada.`);
      await loadSnapshot();
    }
  };

  const handleSaveReferralConfig = async () => {
    if (!refConfigDraft) return;
    setBusy("ref-cfg");
    const res = await saveRefCfgFn({ data: refConfigDraft });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setNotice("Configurações do Programa de Indicação atualizadas.");
      await loadSnapshot();
    }
  };

  const handleRecordReferral = async () => {
    if (!newRefForm.referrerUserId || !newRefForm.referredEmail.trim()) {
      setError("Selecione o indicador e informe o e-mail indicado.");
      return;
    }
    setBusy("ref-rec");
    setError("");
    const res = await recordRefFn({ data: newRefForm });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setNewRefForm((p) => ({ ...p, referredEmail: "" }));
      setNotice(res.warning ? `Antifraude: ${res.warning}` : "Indicação registrada com sucesso.");
      await loadSnapshot();
    }
  };

  const handleCreateAutomation = async () => {
    if (!autoForm.name.trim()) {
      setError("Dê um nome para a regra de automação.");
      return;
    }
    setBusy("save-auto");
    const res = await saveAutoFn({
      data: {
        id: "",
        name: autoForm.name.trim(),
        enabled: true,
        trigger: autoForm.trigger,
        condition: {
          segment: autoForm.segment,
          minChurnScore: autoForm.minChurnScore,
          plans: ["essential", "scale", "enterprise"],
          minDaysInactive: autoForm.minDaysInactive,
        },
        waitHours: autoForm.waitHours,
        action: autoForm.action,
        actionPayload: {
          subject: autoForm.subject,
          body: autoForm.body,
          rewardTokens: autoForm.rewardTokens,
          taskTitle: autoForm.taskTitle,
        },
        resultGoal: autoForm.resultGoal,
        stats: { executions: 0, skipped: 0, conversions: 0, lastRunAt: null },
      },
    });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setAutoForm((p) => ({ ...p, name: "" }));
      setNotice(`Automação "${res.rule.name}" salva.`);
      await loadSnapshot();
    }
  };

  const handleRunSweep = async (dryRun: boolean) => {
    setBusy(dryRun ? "sweep-dry" : "sweep-live");
    setError("");
    setNotice("");
    const res = await runSweepFn({ data: { dryRun } });
    setBusy("");
    if (!res.ok) setError(res.error);
    else {
      setNotice(res.summary.note);
      await loadSnapshot();
    }
  };

  if (loading && !snapshot) {
    return (
      <div
        className="ds-card ds-card-pad-lg"
        style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "center", padding: 48 }}
      >
        <LoaderCircle size={18} className="animate-spin" />
        <span style={{ fontSize: 13, color: "var(--text-2)" }}>
          Analisando comportamento real de usuários, assinaturas e risco de churn...
        </span>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="ds-card ds-card-pad-lg">
        <p style={{ color: "#FF2E50", fontSize: 13 }}>{error || "Falha ao carregar dados."}</p>
        <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => void loadSnapshot()}>
          Tentar novamente
        </button>
      </div>
    );
  }

  const { kpis, channelReadiness, store } = snapshot;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Global Control & Channel Readiness Bar */}
      <div
        className="ds-card"
        style={{
          padding: "14px 16px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          borderColor: store.globalPaused ? "rgba(255,46,80,0.45)" : undefined,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <span
            className="ds-badge"
            style={{
              background: channelReadiness.emailConfigured
                ? "rgba(16,185,129,0.14)"
                : "rgba(245,158,11,0.16)",
              color: channelReadiness.emailConfigured ? "#10B981" : "#F59E0B",
            }}
          >
            <Mail size={12} />{" "}
            {channelReadiness.emailConfigured
              ? "E-mail Real Ativo (Resend)"
              : "E-mail: Simulação segura (falta RESEND_API_KEY)"}
          </span>
          <span
            className="ds-badge"
            style={{
              background: channelReadiness.whatsappConfigured
                ? "rgba(16,185,129,0.14)"
                : "rgba(148,163,184,0.15)",
              color: channelReadiness.whatsappConfigured ? "#10B981" : "var(--text-3)",
            }}
          >
            WhatsApp Business: {channelReadiness.whatsappConfigured ? "Conectado" : "Arquitetura pronta"}
          </span>
          <span
            className="ds-badge"
            style={{
              background: channelReadiness.stripeConfigured
                ? "rgba(16,185,129,0.14)"
                : "rgba(245,158,11,0.16)",
              color: channelReadiness.stripeConfigured ? "#10B981" : "#F59E0B",
            }}
          >
            Stripe: {channelReadiness.stripeConfigured ? "Integrado" : "Verificar chave"}
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <label style={{ fontSize: 12, color: "var(--text-3)", display: "flex", alignItems: "center", gap: 6 }}>
            Anti-spam:
            <select
              className="ds-input"
              style={{ width: "auto", padding: "4px 8px", fontSize: 12, height: 30 }}
              value={store.frequencyCapHours}
              onChange={(e) => void handleFrequencyCapChange(Number(e.target.value))}
            >
              <option value={24}>1 msg / 24h</option>
              <option value={48}>1 msg / 48h</option>
              <option value={72}>1 msg / 72h</option>
              <option value={168}>1 msg / 7 dias</option>
            </select>
          </label>

          <button
            type="button"
            className={`ds-btn ds-btn-sm ${store.globalPaused ? "ds-btn-primary" : "ds-btn-secondary"}`}
            disabled={busy === "pause"}
            onClick={() => void handleToggleGlobalPause()}
          >
            {store.globalPaused ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
            {store.globalPaused ? "Retomar Automações" : "Pausar Tudo (Emergência)"}
          </button>

          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-sm"
            onClick={() => void loadSnapshot()}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Atualizar
          </button>
        </div>
      </div>

      {store.globalPaused && (
        <div
          className="ds-card"
          style={{
            padding: "10px 14px",
            background: "rgba(255,46,80,0.1)",
            borderColor: "rgba(255,46,80,0.35)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12.5,
            color: "#FF2E50",
          }}
        >
          <ShieldAlert size={16} />
          <strong>Pausa Global Ativa:</strong> Nenhuma jornada, automação ou campanha em massa será
          disparada até você clicar em "Retomar Automações".
        </div>
      )}

      {error && (
        <div
          className="ds-card"
          style={{
            padding: "10px 14px",
            background: "rgba(255,46,80,0.08)",
            borderColor: "rgba(255,46,80,0.3)",
            color: "#FF2E50",
            fontSize: 12.5,
          }}
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          className="ds-card"
          style={{
            padding: "10px 14px",
            background: "rgba(16,185,129,0.1)",
            borderColor: "rgba(16,185,129,0.35)",
            color: "#10B981",
            fontSize: 12.5,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span>{notice}</span>
          <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setNotice("")}>
            <X size={12} />
          </button>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`ds-btn ds-btn-sm ${active ? "ds-btn-primary" : "ds-btn-secondary"}`}
              onClick={() => setSubTab(t.id)}
            >
              <Icon size={13} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. OVERVIEW & CHURN RADAR */}
      {subTab === "overview" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))",
              gap: 10,
            }}
          >
            {[
              { label: "Usuários cadastrados", value: kpis.totalRegistered, tone: "var(--text)" },
              { label: "Usuários ativos (7d)", value: kpis.activeUsers, tone: "#10B981" },
              { label: "Inativos (+7d)", value: kpis.inactiveUsers, tone: "#F59E0B" },
              { label: "Nunca acessaram", value: kpis.neverAccessed, tone: "#F97316" },
              { label: "Acesso único", value: kpis.singleAccess, tone: "#F59E0B" },
              { label: "Redução de uso", value: kpis.decliningUsage, tone: "#F97316" },
              { label: "Risco de churn", value: kpis.churnRiskUsers, tone: "#FF2E50" },
              { label: "Assinaturas ativas", value: kpis.activeSubscriptions, tone: "#10B981" },
              { label: "Pagtos pendentes", value: kpis.pendingSubscriptions, tone: "#F59E0B" },
              { label: "Pagtos recusados", value: kpis.failedPayments, tone: "#FF2E50" },
              { label: "Assinaturas canceladas", value: kpis.canceledSubscriptions, tone: "#FF2E50" },
              { label: "Clientes recuperados", value: kpis.recoveredCustomers, tone: "#10B981" },
              { label: "MRR (Receita recorrente)", value: fmtBrl(kpis.mrrBrl), tone: "#10B981" },
              { label: "Taxa de Churn", value: `${kpis.churnRatePct}%`, tone: kpis.churnRatePct > 5 ? "#FF2E50" : "#10B981" },
              { label: "Campanhas enviadas", value: kpis.campaignsSent, tone: "#38BDF8" },
              { label: "Conversões", value: kpis.totalConversions, tone: "#10B981" },
              { label: "Receita recuperada", value: fmtBrl(kpis.recoveredRevenueBrl), tone: "#10B981" },
              { label: "Indicações (conv.)", value: `${kpis.referralsTotal} (${kpis.referralsConverted})`, tone: "#38BDF8" },
            ].map((kpi) => (
              <div key={kpi.label} className="ds-card" style={{ padding: "12px 14px" }}>
                <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 4 }}>
                  {kpi.label}
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, color: kpi.tone }}>{kpi.value}</div>
              </div>
            ))}
          </div>

          {/* Radar de Comportamento & Risco de Churn */}
          <div className="ds-card ds-card-pad">
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 600 }}>
                  Radar de Comportamento & Risco de Churn (Dados Reais)
                </h3>
                <p style={{ fontSize: 12, color: "var(--text-3)" }}>
                  Score explicável por usuário + ação recomendada executável em 1 clique.
                </p>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <select
                  className="ds-input"
                  style={{ width: 210, fontSize: 12.5, height: 34 }}
                  value={segmentFilter}
                  onChange={(e) => setSegmentFilter(e.target.value as BehaviorSegmentKey)}
                >
                  {(Object.keys(SEGMENT_LABELS) as BehaviorSegmentKey[]).map((key) => (
                    <option key={key} value={key}>
                      {SEGMENT_LABELS[key]}
                    </option>
                  ))}
                </select>
                <input
                  className="ds-input"
                  style={{ width: 210, fontSize: 12.5, height: 34 }}
                  placeholder="Buscar nome, e-mail, código..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="ds-table" style={{ width: "100%", fontSize: 12.5 }}>
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Plano / Status</th>
                    <th>Score Churn</th>
                    <th>Fatores Detectados</th>
                    <th>Ação Recomendada</th>
                    <th>LGPD</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.slice(0, 60).map((u) => {
                    const risk = RISK_STYLE[u.riskLevel];
                    return (
                      <tr key={u.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{u.displayName}</div>
                          <div style={{ fontSize: 11, color: "var(--text-3)" }}>{u.email}</div>
                        </td>
                        <td>
                          <div style={{ textTransform: "capitalize", fontWeight: 500 }}>
                            {u.plan}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--text-3)" }}>
                            {u.subscriptionStatus} · {u.totalRuns} exec.
                          </div>
                        </td>
                        <td>
                          <span
                            className="ds-badge"
                            style={{ background: risk.bg, color: risk.color, fontWeight: 700 }}
                          >
                            {u.churnScore}/100 · {risk.label}
                          </span>
                        </td>
                        <td style={{ maxWidth: 280 }}>
                          <div style={{ fontSize: 11.5, color: "var(--text-2)" }}>
                            {u.riskFactors.join(" • ")}
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="ds-btn ds-btn-primary ds-btn-sm"
                            disabled={busy === `user-${u.id}` || u.optedOut}
                            onClick={() => void handleExecuteUserAction(u)}
                          >
                            {busy === `user-${u.id}` ? (
                              <LoaderCircle size={12} className="animate-spin" />
                            ) : (
                              <Sparkles size={12} />
                            )}
                            {u.recommendedActionLabel}
                          </button>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="ds-btn ds-btn-ghost ds-btn-sm"
                            disabled={busy === `opt-${u.id}`}
                            onClick={() => void handleToggleOptOut(u)}
                            title="Alternar bloqueio de comunicações (LGPD)"
                          >
                            {u.optedOut ? "Bloqueado" : "Ativo"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: 28, color: "var(--text-3)" }}>
                        Nenhum usuário encontrado neste segmento.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. 16 AUTOMATED JOURNEYS */}
      {subTab === "journeys" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))",
              gap: 12,
            }}
          >
            {store.journeys.map((j) => {
              const liveCount = filterUsersBySegment(snapshot.users, j.targetSegment).length;
              return (
                <div
                  key={j.id}
                  className="ds-card"
                  style={{
                    padding: 14,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: 10,
                    opacity: j.enabled ? 1 : 0.72,
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        marginBottom: 6,
                      }}
                    >
                      <strong style={{ fontSize: 13.5 }}>{j.name}</strong>
                      <button
                        type="button"
                        className={`ds-btn ds-btn-sm ${j.enabled ? "ds-btn-primary" : "ds-btn-secondary"}`}
                        disabled={busy === `journey-${j.id}`}
                        onClick={() => void handleToggleJourney(j)}
                      >
                        {j.enabled ? "Ativa" : "Pausada"}
                      </button>
                    </div>
                    <p style={{ fontSize: 12, color: "var(--text-2)", marginBottom: 8 }}>
                      {j.description}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 11 }}>
                      <span className="ds-badge">{j.triggerLabel}</span>
                      <span className="ds-badge">Espera: {j.waitHours}h</span>
                      <span className="ds-badge">Cooldown: {j.cooldownHours}h</span>
                      <span className="ds-badge" style={{ color: "#38BDF8" }}>
                        {liveCount} elegíveis agora
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderTop: "1px solid var(--border)",
                      paddingTop: 8,
                      fontSize: 11.5,
                      color: "var(--text-3)",
                    }}
                  >
                    <span>
                      Enviados: <strong>{j.stats.sent}</strong> · Conv.:{" "}
                      <strong>{j.stats.conversions}</strong>
                    </span>
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      onClick={() => setEditingJourney({ ...j })}
                    >
                      Configurar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {editingJourney && (
            <div className="ds-card ds-card-pad-lg" style={{ borderColor: "var(--accent)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                <h4 style={{ fontSize: 14, fontWeight: 600 }}>
                  Editar Jornada: {editingJourney.name}
                </h4>
                <button
                  type="button"
                  className="ds-btn ds-btn-ghost ds-btn-sm"
                  onClick={() => setEditingJourney(null)}
                >
                  <X size={14} />
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10, marginBottom: 10 }}>
                <label style={{ fontSize: 12 }}>
                  Segmento alvo
                  <select
                    className="ds-input"
                    value={editingJourney.targetSegment}
                    onChange={(e) =>
                      setEditingJourney({
                        ...editingJourney,
                        targetSegment: e.target.value as BehaviorSegmentKey,
                      })
                    }
                  >
                    {(Object.keys(SEGMENT_LABELS) as BehaviorSegmentKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SEGMENT_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>
                  Espera antes do envio (horas)
                  <input
                    type="number"
                    className="ds-input"
                    value={editingJourney.waitHours}
                    onChange={(e) =>
                      setEditingJourney({ ...editingJourney, waitHours: Number(e.target.value) || 0 })
                    }
                  />
                </label>
                <label style={{ fontSize: 12 }}>
                  Cooldown anti-repetição (horas)
                  <input
                    type="number"
                    className="ds-input"
                    value={editingJourney.cooldownHours}
                    onChange={(e) =>
                      setEditingJourney({
                        ...editingJourney,
                        cooldownHours: Math.max(1, Number(e.target.value) || 24),
                      })
                    }
                  />
                </label>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <input
                  className="ds-input"
                  value={editingJourney.subject}
                  onChange={(e) => setEditingJourney({ ...editingJourney, subject: e.target.value })}
                  placeholder="Assunto do e-mail"
                />
                <textarea
                  className="ds-textarea"
                  rows={4}
                  value={editingJourney.body}
                  onChange={(e) => setEditingJourney({ ...editingJourney, body: e.target.value })}
                />
                <div>
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    disabled={busy === "save-journey"}
                    onClick={() => void handleSaveEditedJourney()}
                  >
                    <Check size={13} /> Salvar Jornada
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. COMMUNICATION & CAMPAIGNS */}
      {subTab === "campaigns" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: 14 }}>
          <div className="ds-card ds-card-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>Nova Campanha de Comunicação</h3>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {EMAIL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() =>
                    setCampForm((c) => ({ ...c, subject: tpl.subject, body: tpl.body }))
                  }
                >
                  Modelo: {tpl.label}
                </button>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input
                className="ds-input"
                placeholder="Nome da campanha"
                value={campForm.name}
                onChange={(e) => setCampForm((c) => ({ ...c, name: e.target.value }))}
              />
              <select
                className="ds-input"
                value={campForm.mode}
                onChange={(e) =>
                  setCampForm((c) => ({ ...c, mode: e.target.value as GrowthCampaign["mode"] }))
                }
              >
                <option value="manual">Manual</option>
                <option value="automatic">Automática</option>
                <option value="scheduled">Programada</option>
                <option value="recurring">Recorrente</option>
              </select>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 8 }}>
              <select
                className="ds-input"
                value={campForm.segment}
                onChange={(e) =>
                  setCampForm((c) => ({ ...c, segment: e.target.value as BehaviorSegmentKey }))
                }
              >
                {(Object.keys(SEGMENT_LABELS) as BehaviorSegmentKey[]).map((k) => (
                  <option key={k} value={k}>
                    {SEGMENT_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                className="ds-input"
                value={campForm.channel}
                onChange={(e) =>
                  setCampForm((c) => ({ ...c, channel: e.target.value as "email" | "whatsapp" }))
                }
              >
                <option value="email">Canal: E-mail</option>
                <option value="whatsapp">WhatsApp Business (em preparação)</option>
              </select>
            </div>

            <div style={{ fontSize: 12, color: "#38BDF8" }}>
              Público estimado neste segmento: <strong>{campaignAudience.length} usuário(s)</strong>
            </div>

            <input
              className="ds-input"
              placeholder="Assunto (Variante A)"
              value={campForm.subject}
              onChange={(e) => setCampForm((c) => ({ ...c, subject: e.target.value }))}
            />
            <textarea
              className="ds-textarea"
              rows={5}
              value={campForm.body}
              onChange={(e) => setCampForm((c) => ({ ...c, body: e.target.value }))}
            />

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 11 }}>
              {["{{nome}}", "{{empresa}}", "{{plano}}", "{{codigo_indicacao}}", "{{link_indicacao}}"].map(
                (v) => (
                  <button
                    key={v}
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    onClick={() => setCampForm((c) => ({ ...c, body: `${c.body} ${v}` }))}
                  >
                    + {v}
                  </button>
                ),
              )}
            </div>

            {/* A/B & Control Group */}
            <div
              style={{
                padding: 10,
                borderRadius: 8,
                border: "1px solid var(--border)",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={campForm.abTestEnabled}
                    onChange={(e) => setCampForm((c) => ({ ...c, abTestEnabled: e.target.checked }))}
                  />
                  Ativar Teste A/B
                </label>
                <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
                  Grupo de Controle (%):
                  <input
                    type="number"
                    min={0}
                    max={50}
                    className="ds-input"
                    style={{ width: 64, height: 28, fontSize: 12 }}
                    value={campForm.controlGroupPct}
                    onChange={(e) =>
                      setCampForm((c) => ({
                        ...c,
                        controlGroupPct: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                  />
                </label>
              </div>
              {campForm.abTestEnabled && (
                <>
                  <input
                    className="ds-input"
                    placeholder="Assunto Variante B"
                    value={campForm.variantBSubject}
                    onChange={(e) => setCampForm((c) => ({ ...c, variantBSubject: e.target.value }))}
                  />
                  <textarea
                    className="ds-textarea"
                    rows={3}
                    placeholder="Corpo Variante B"
                    value={campForm.variantBBody}
                    onChange={(e) => setCampForm((c) => ({ ...c, variantBBody: e.target.value }))}
                  />
                </>
              )}
            </div>

            {/* Test send & Dispatch */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <input
                className="ds-input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="E-mail para envio de teste"
                value={campForm.testEmail}
                onChange={(e) => setCampForm((c) => ({ ...c, testEmail: e.target.value }))}
              />
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                disabled={busy === "camp-test"}
                onClick={() => void handleCampaignDispatch("test")}
              >
                Enviar Teste
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-ghost ds-btn-sm"
                disabled={busy === "camp-draft"}
                onClick={() => void handleCampaignDispatch("draft")}
              >
                Salvar Rascunho
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={store.globalPaused || campaignAudience.length === 0}
                onClick={() => setConfirmBulkModal(true)}
              >
                <Send size={13} /> Disparar ({campaignAudience.length})
              </button>
            </div>
          </div>

          {/* Live Preview + History */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="ds-card ds-card-pad">
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: "var(--text-2)" }}>
                Pré-visualização em Tempo Real ({previewUser.displayName})
              </div>
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  fontSize: 12.5,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 8 }}>
                  Assunto: {personalizeTemplate(campForm.subject, previewUser)}
                </div>
                <div style={{ whiteSpace: "pre-wrap", color: "var(--text-2)", lineHeight: 1.55 }}>
                  {personalizeTemplate(campForm.body, previewUser)}
                </div>
              </div>
            </div>

            <div className="ds-card ds-card-pad">
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                Histórico de Campanhas ({store.campaigns.length})
              </div>
              {store.campaigns.length === 0 ? (
                <p style={{ fontSize: 12, color: "var(--text-3)" }}>
                  Nenhuma campanha registrada ainda. Crie sua primeira campanha ao lado.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {store.campaigns.slice(0, 10).map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        border: "1px solid var(--border)",
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
                        <span>{c.name}</span>
                        <span className="ds-badge">{c.status}</span>
                      </div>
                      <div style={{ color: "var(--text-3)", marginTop: 4 }}>
                        Alvo: {c.stats.targeted} · Enviados: {c.stats.sent} · Entregues:{" "}
                        {c.stats.delivered} · Controle: {c.stats.controlHeldOut} · Pulados:{" "}
                        {c.stats.skippedOptOut + c.stats.skippedFrequencyCap}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {confirmBulkModal && (
            <div
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,0.65)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 60,
                padding: 16,
              }}
            >
              <div className="ds-card ds-card-pad-lg" style={{ maxWidth: 460, width: "100%" }}>
                <h4 style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
                  Confirmar disparo em massa
                </h4>
                <p style={{ fontSize: 12.5, color: "var(--text-2)", marginBottom: 12 }}>
                  Você está prestes a processar a campanha{" "}
                  <strong>{campForm.name || SEGMENT_LABELS[campForm.segment]}</strong> para{" "}
                  <strong>{campaignAudience.length} usuário(s)</strong> (com{" "}
                  <strong>{campForm.controlGroupPct}%</strong> em grupo de controle e proteção
                  LGPD/anti-spam ativa).
                </p>
                {!channelReadiness.emailConfigured && (
                  <p style={{ fontSize: 12, color: "#F59E0B", marginBottom: 12 }}>
                    Atenção: <code>RESEND_API_KEY</code> não está configurado nos Secrets — o envio
                    será registrado em modo simulação segura sem entrega externa.
                  </p>
                )}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => setConfirmBulkModal(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    disabled={busy === "camp-live"}
                    onClick={() => void handleCampaignDispatch("live")}
                  >
                    {busy === "camp-live" ? "Processando..." : "Confirmar e Disparar"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. SMART OFFERS */}
      {subTab === "offers" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: 14 }}>
          <div className="ds-card ds-card-pad">
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>
              Ofertas Inteligentes Ativas ({store.offers.length})
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {store.offers.map((o) => (
                <div
                  key={o.id}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {o.name}{" "}
                      <span className="ds-badge" style={{ marginLeft: 6 }}>
                        {o.code}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-2)", marginTop: 4 }}>
                      Segmento: {SEGMENT_LABELS[o.segment]} ·{" "}
                      {o.discountPct > 0 ? `${o.discountPct}% OFF` : "Sem desconto financeiro"}
                      {o.bonusTokens > 0 ? ` · +${o.bonusTokens.toLocaleString("pt-BR")} tokens` : ""}
                      {o.bonusDays > 0 ? ` · +${o.bonusDays} dias` : ""}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 4 }}>
                      Usos: {o.redemptions}/{o.maxRedemptions} · Validade: {o.validUntil}
                      {o.avoidUnnecessaryDiscount
                        ? " · Proteção ativa: evita desconto para clientes saudáveis"
                        : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      onClick={async () => {
                        await deleteOfferFn({ data: { offerId: o.id } });
                        await loadSnapshot();
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ds-card ds-card-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>Criar Promoção Direcionada</h3>
            <input
              className="ds-input"
              placeholder="Nome da oferta"
              value={offerForm.name}
              onChange={(e) => setOfferForm((p) => ({ ...p, name: e.target.value }))}
            />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input
                className="ds-input"
                placeholder="Código (ex: RETORNO20)"
                value={offerForm.code}
                onChange={(e) => setOfferForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              />
              <select
                className="ds-input"
                value={offerForm.segment}
                onChange={(e) =>
                  setOfferForm((p) => ({ ...p, segment: e.target.value as BehaviorSegmentKey }))
                }
              >
                {(Object.keys(SEGMENT_LABELS) as BehaviorSegmentKey[]).map((k) => (
                  <option key={k} value={k}>
                    {SEGMENT_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
              <label style={{ fontSize: 11.5 }}>
                Desconto (%)
                <input
                  type="number"
                  className="ds-input"
                  value={offerForm.discountPct}
                  onChange={(e) =>
                    setOfferForm((p) => ({ ...p, discountPct: Number(e.target.value) || 0 }))
                  }
                />
              </label>
              <label style={{ fontSize: 11.5 }}>
                Tokens bônus
                <input
                  type="number"
                  className="ds-input"
                  value={offerForm.bonusTokens}
                  onChange={(e) =>
                    setOfferForm((p) => ({ ...p, bonusTokens: Number(e.target.value) || 0 }))
                  }
                />
              </label>
              <label style={{ fontSize: 11.5 }}>
                Dias bônus
                <input
                  type="number"
                  className="ds-input"
                  value={offerForm.bonusDays}
                  onChange={(e) =>
                    setOfferForm((p) => ({ ...p, bonusDays: Number(e.target.value) || 0 }))
                  }
                />
              </label>
            </div>
            <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
              <input
                type="checkbox"
                checked={offerForm.avoidUnnecessaryDiscount}
                onChange={(e) =>
                  setOfferForm((p) => ({ ...p, avoidUnnecessaryDiscount: e.target.checked }))
                }
              />
              Evitar desconto desnecessário para usuários saudáveis (baixo risco)
            </label>
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              disabled={busy === "save-offer"}
              onClick={() => void handleCreateOffer()}
            >
              <Plus size={13} /> Salvar Promoção
            </button>
          </div>
        </div>
      )}

      {/* 5. PAYMENT RECOVERY */}
      {subTab === "payments" && (
        <div className="ds-card ds-card-pad">
          <div style={{ marginBottom: 12 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>
              Inteligência de Recuperação de Pagamentos ({snapshot.paymentRecoveryQueue.length})
            </h3>
            <p style={{ fontSize: 12, color: "var(--text-3)" }}>
              Status real sincronizado com Stripe/Supabase. O sistema nunca marca cobranças como
              pagas sem confirmação oficial do provedor.
            </p>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="ds-table" style={{ width: "100%", fontSize: 12.5 }}>
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Plano</th>
                  <th>Status Cobrança</th>
                  <th>Valor Mensal</th>
                  <th>Ações de Recuperação</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.paymentRecoveryQueue.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{u.displayName}</div>
                      <div style={{ fontSize: 11, color: "var(--text-3)" }}>{u.email}</div>
                    </td>
                    <td style={{ textTransform: "capitalize" }}>{u.plan}</td>
                    <td>
                      <span
                        className="ds-badge"
                        style={{ background: "rgba(255,46,80,0.16)", color: "#FF2E50" }}
                      >
                        {u.subscriptionStatus}
                      </span>
                    </td>
                    <td>{fmtBrl(u.monthlyValueBrl || 120)}</td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        <button
                          type="button"
                          className="ds-btn ds-btn-primary ds-btn-sm"
                          disabled={busy === `user-${u.id}`}
                          onClick={() => void handleExecuteUserAction(u, "send_payment_recovery")}
                        >
                          <Mail size={12} /> Recuperar Pagamento
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary ds-btn-sm"
                          disabled={busy === `user-${u.id}`}
                          onClick={() => void handleExecuteUserAction(u, "apply_winback_offer")}
                        >
                          <Tag size={12} /> Oferta Retorno
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn-ghost ds-btn-sm"
                          disabled={busy === `user-${u.id}` || u.isRecovered}
                          onClick={() => void handleExecuteUserAction(u, "monitor", true)}
                        >
                          <CheckCircle2 size={12} /> {u.isRecovered ? "Recuperado" : "Registrar Recuperação"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {snapshot.paymentRecoveryQueue.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: 32, color: "#10B981" }}>
                      Nenhum pagamento pendente, recusado ou cancelado na fila agora.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. REFERRAL PROGRAM */}
      {subTab === "referrals" && refConfigDraft && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div className="ds-card ds-card-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600 }}>Regras & Antifraude de Indicações</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label style={{ fontSize: 12 }}>
                  Tipo de recompensa
                  <select
                    className="ds-input"
                    value={refConfigDraft.rewardType}
                    onChange={(e) =>
                      setRefConfigDraft({
                        ...refConfigDraft,
                        rewardType: e.target.value as ReferralProgramConfig["rewardType"],
                      })
                    }
                  >
                    <option value="tokens">Tokens bônus</option>
                    <option value="video_credits">Créditos de vídeo</option>
                    <option value="discount_pct">Desconto (%)</option>
                    <option value="bonus_days">Dias adicionais</option>
                  </select>
                </label>
                <label style={{ fontSize: 12 }}>
                  Recompensa indicador
                  <input
                    type="number"
                    className="ds-input"
                    value={refConfigDraft.referrerRewardAmount}
                    onChange={(e) =>
                      setRefConfigDraft({
                        ...refConfigDraft,
                        referrerRewardAmount: Number(e.target.value) || 0,
                      })
                    }
                  />
                </label>
              </div>
              <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={refConfigDraft.requirePaidConversion}
                  onChange={(e) =>
                    setRefConfigDraft({ ...refConfigDraft, requirePaidConversion: e.target.checked })
                  }
                />
                Exigir conversão em cliente pagante para liberar recompensa
              </label>
              <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={refConfigDraft.blockSelfReferral}
                  onChange={(e) =>
                    setRefConfigDraft({ ...refConfigDraft, blockSelfReferral: e.target.checked })
                  }
                />
                Antifraude: bloquear autoindicação e e-mails duplicados
              </label>
              <div>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={busy === "ref-cfg"}
                  onClick={() => void handleSaveReferralConfig()}
                >
                  Salvar Regras do Programa
                </button>
              </div>
            </div>

            <div className="ds-card ds-card-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600 }}>Registrar / Validar Indicação</h3>
              <select
                className="ds-input"
                value={newRefForm.referrerUserId}
                onChange={(e) => setNewRefForm((p) => ({ ...p, referrerUserId: e.target.value }))}
              >
                {snapshot.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName} ({u.referralCode})
                  </option>
                ))}
              </select>
              <input
                className="ds-input"
                placeholder="E-mail do indicado"
                value={newRefForm.referredEmail}
                onChange={(e) => setNewRefForm((p) => ({ ...p, referredEmail: e.target.value }))}
              />
              <select
                className="ds-input"
                value={newRefForm.status}
                onChange={(e) =>
                  setNewRefForm((p) => ({
                    ...p,
                    status: e.target.value as ReferralRecord["status"],
                  }))
                }
              >
                <option value="invited">Convite enviado</option>
                <option value="signed_up">Cadastrado</option>
                <option value="paid">Convertido (Pagante)</option>
                <option value="rewarded">Validar e Conceder Recompensa Real</option>
              </select>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={busy === "ref-rec"}
                onClick={() => void handleRecordReferral()}
              >
                Registrar Indicação (com Antifraude)
              </button>
            </div>
          </div>

          <div className="ds-card ds-card-pad">
            <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
              Códigos & Links Exclusivos por Usuário
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
              {snapshot.users.slice(0, 12).map((u) => (
                <div
                  key={u.id}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{u.displayName}</div>
                    <code style={{ fontSize: 11, color: "#38BDF8" }}>{u.referralCode}</code>
                  </div>
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    onClick={() => {
                      const url = `${window.location.origin}/login?ref=${u.referralCode}`;
                      void navigator.clipboard?.writeText(url);
                      setCopiedCode(u.referralCode);
                      setTimeout(() => setCopiedCode(""), 2000);
                    }}
                  >
                    {copiedCode === u.referralCode ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {store.referrals.length > 0 && (
            <div className="ds-card ds-card-pad">
              <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
                Histórico de Indicações ({store.referrals.length})
              </h4>
              <table className="ds-table" style={{ width: "100%", fontSize: 12 }}>
                <thead>
                  <tr>
                    <th>Indicador</th>
                    <th>Indicado</th>
                    <th>Status</th>
                    <th>Recompensa / Antifraude</th>
                  </tr>
                </thead>
                <tbody>
                  {store.referrals.map((r) => (
                    <tr key={r.id}>
                      <td>
                        {r.referrerName} (<code>{r.referrerCode}</code>)
                      </td>
                      <td>{r.referredEmail}</td>
                      <td>
                        <span className="ds-badge">{r.status}</span>
                      </td>
                      <td>{r.fraudReason || r.rewardGrantedLabel || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 7. VISUAL AUTOMATIONS BUILDER & AUDIT LOGS */}
      {subTab === "automations" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            className="ds-card"
            style={{
              padding: "12px 16px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div>
              <strong style={{ fontSize: 14 }}>Motor Unificado de Automações</strong>
              <div style={{ fontSize: 12, color: "var(--text-3)" }}>
                GATILHO → CONDIÇÃO → TEMPO DE ESPERA → AÇÃO → RESULTADO
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                disabled={busy === "sweep-dry" || store.globalPaused}
                onClick={() => void handleRunSweep(true)}
              >
                <ShieldCheck size={13} /> Simular Varredura (Dry-Run)
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={busy === "sweep-live" || store.globalPaused}
                onClick={() => void handleRunSweep(false)}
              >
                <Play size={13} /> Executar Varredura Agora
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {store.automations.map((rule) => (
              <div key={rule.id} className="ds-card" style={{ padding: 14 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <strong style={{ fontSize: 13.5 }}>{rule.name}</strong>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className={`ds-btn ds-btn-sm ${rule.enabled ? "ds-btn-primary" : "ds-btn-secondary"}`}
                      onClick={async () => {
                        await saveAutoFn({ data: { ...rule, enabled: !rule.enabled } });
                        await loadSnapshot();
                      }}
                    >
                      {rule.enabled ? "Ativa" : "Pausada"}
                    </button>
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      onClick={async () => {
                        await deleteAutoFn({ data: { ruleId: rule.id } });
                        await loadSnapshot();
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: 11.5 }}>
                  <span className="ds-badge">Gatilho: {TRIGGER_LABELS[rule.trigger]}</span>
                  <ArrowRight size={12} />
                  <span className="ds-badge">
                    Condição: {SEGMENT_LABELS[rule.condition.segment]} (score ≥ {rule.condition.minChurnScore})
                  </span>
                  <ArrowRight size={12} />
                  <span className="ds-badge">Espera: {rule.waitHours}h</span>
                  <ArrowRight size={12} />
                  <span className="ds-badge">Ação: {ACTION_LABELS[rule.action]}</span>
                  <ArrowRight size={12} />
                  <span className="ds-badge" style={{ color: "#10B981" }}>
                    Meta: {rule.resultGoal}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 8 }}>
                  Execuções: <strong>{rule.stats.executions}</strong> · Pulados (anti-spam/LGPD):{" "}
                  <strong>{rule.stats.skipped}</strong>
                </div>
              </div>
            ))}
          </div>

          {/* Visual Rule Builder */}
          <div className="ds-card ds-card-pad">
            <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>
              Criar Nova Automação Visual
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
              <input
                className="ds-input"
                placeholder="Nome da automação"
                value={autoForm.name}
                onChange={(e) => setAutoForm((p) => ({ ...p, name: e.target.value }))}
              />
              <select
                className="ds-input"
                value={autoForm.trigger}
                onChange={(e) =>
                  setAutoForm((p) => ({ ...p, trigger: e.target.value as AutomationTriggerType }))
                }
              >
                {(Object.keys(TRIGGER_LABELS) as AutomationTriggerType[]).map((k) => (
                  <option key={k} value={k}>
                    Gatilho: {TRIGGER_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                className="ds-input"
                value={autoForm.segment}
                onChange={(e) =>
                  setAutoForm((p) => ({ ...p, segment: e.target.value as BehaviorSegmentKey }))
                }
              >
                {(Object.keys(SEGMENT_LABELS) as BehaviorSegmentKey[]).map((k) => (
                  <option key={k} value={k}>
                    Condição: {SEGMENT_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                className="ds-input"
                value={autoForm.action}
                onChange={(e) =>
                  setAutoForm((p) => ({ ...p, action: e.target.value as AutomationActionType }))
                }
              >
                {(Object.keys(ACTION_LABELS) as AutomationActionType[]).map((k) => (
                  <option key={k} value={k}>
                    Ação: {ACTION_LABELS[k]}
                  </option>
                ))}
              </select>
              <input
                type="number"
                className="ds-input"
                placeholder="Espera (horas)"
                value={autoForm.waitHours}
                onChange={(e) => setAutoForm((p) => ({ ...p, waitHours: Number(e.target.value) || 0 }))}
              />
              <input
                className="ds-input"
                placeholder="Resultado esperado"
                value={autoForm.resultGoal}
                onChange={(e) => setAutoForm((p) => ({ ...p, resultGoal: e.target.value }))}
              />
            </div>
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={busy === "save-auto"}
                onClick={() => void handleCreateAutomation()}
              >
                <Plus size={13} /> Adicionar Regra ao Motor
              </button>
            </div>
          </div>

          {/* Execution Audit Logs */}
          <div className="ds-card ds-card-pad">
            <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
              Log Explicável de Execuções & Auditoria ({store.executionLogs.length})
            </h4>
            <div style={{ overflowX: "auto" }}>
              <table className="ds-table" style={{ width: "100%", fontSize: 12 }}>
                <thead>
                  <tr>
                    <th>Horário</th>
                    <th>Origem</th>
                    <th>Usuário</th>
                    <th>Resultado</th>
                    <th>Explicação</th>
                  </tr>
                </thead>
                <tbody>
                  {store.executionLogs.slice(0, 40).map((log) => (
                    <tr key={log.id}>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {new Date(log.timestamp).toLocaleString("pt-BR")}
                      </td>
                      <td>{log.sourceName}</td>
                      <td>{log.userEmail}</td>
                      <td>
                        <span className="ds-badge">
                          {log.outcome}
                          {log.variant ? ` (${log.variant})` : ""}
                        </span>
                      </td>
                      <td style={{ color: "var(--text-2)" }}>{log.reason}</td>
                    </tr>
                  ))}
                  {store.executionLogs.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", padding: 24, color: "var(--text-3)" }}>
                        Nenhuma execução registrada ainda. Clique em "Simular Varredura" ou execute
                        uma ação no Radar de Churn.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 8. RESULTS & A/B TESTING */}
      {subTab === "results" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
              gap: 10,
            }}
          >
            <div className="ds-card ds-card-pad">
              <div style={{ fontSize: 11.5, color: "var(--text-3)" }}>Receita Recuperada</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: "#10B981" }}>
                {fmtBrl(kpis.recoveredRevenueBrl)}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-3)" }}>
                {kpis.recoveredCustomers} cliente(s) recuperado(s)
              </div>
            </div>
            <div className="ds-card ds-card-pad">
              <div style={{ fontSize: 11.5, color: "var(--text-3)" }}>Taxa de Churn Atual</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{kpis.churnRatePct}%</div>
              <div style={{ fontSize: 11, color: "var(--text-3)" }}>
                {kpis.canceledSubscriptions} canceladas / {kpis.activeSubscriptions} ativas
              </div>
            </div>
            <div className="ds-card ds-card-pad">
              <div style={{ fontSize: 11.5, color: "var(--text-3)" }}>Proteção LGPD (Opt-outs)</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{kpis.optOutCount}</div>
              <div style={{ fontSize: 11, color: "var(--text-3)" }}>
                Respeitado em todas as jornadas e campanhas
              </div>
            </div>
            <div className="ds-card ds-card-pad">
              <div style={{ fontSize: 11.5, color: "var(--text-3)" }}>Indicações Convertidas</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: "#38BDF8" }}>
                {kpis.referralsConverted} / {kpis.referralsTotal}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-3)" }}>Com validação antifraude</div>
            </div>
          </div>

          <div className="ds-card ds-card-pad">
            <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
              Desempenho de Campanhas, A/B e Grupos de Controle
            </h4>
            {store.campaigns.length === 0 ? (
              <p style={{ fontSize: 12, color: "var(--text-3)" }}>
                Dispare ou simule campanhas na aba "Comunicação & Campanhas" para acompanhar
                comparativos de Variante A vs Variante B vs Grupo de Controle aqui.
              </p>
            ) : (
              <table className="ds-table" style={{ width: "100%", fontSize: 12 }}>
                <thead>
                  <tr>
                    <th>Campanha</th>
                    <th>Alvo</th>
                    <th>Variante A</th>
                    <th>Variante B</th>
                    <th>Controle</th>
                    <th>Entregues</th>
                    <th>Conversões</th>
                  </tr>
                </thead>
                <tbody>
                  {store.campaigns.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{c.stats.targeted}</td>
                      <td>{c.stats.variantASent}</td>
                      <td>{c.stats.variantBSent}</td>
                      <td>{c.stats.controlHeldOut}</td>
                      <td>{c.stats.delivered}</td>
                      <td>{c.stats.conversions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

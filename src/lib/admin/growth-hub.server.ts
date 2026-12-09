import { createServiceClient } from "@/lib/backend/clients.server";
import { storageProvider } from "@/lib/ai/providers.server";
import { PLAN_PRICE, isActivePayingAccount, resolveAccountRevenueBrl } from "./admin-metrics";
import {
  buildPlanPriceOverrides,
  readDynamicPricingCatalog,
} from "@/lib/billing/plans-store.server";
import {
  DEFAULT_JOURNEYS,
  assignAbBucket,
  canContactUser,
  createDefaultGrowthHubStore,
  evaluateUserBehaviorAndChurnRisk,
  filterUsersBySegment,
  personalizeTemplate,
  type AutomationExecutionLog,
  type AutomationRule,
  type BehaviorSegmentKey,
  type GrowthCampaign,
  type GrowthHubStore,
  type RawGrowthUserInput,
  type RecommendedActionType,
  type ReferralProgramConfig,
  type ReferralRecord,
  type RetentionJourney,
  type SmartOffer,
  type UserRetentionProfile,
} from "./growth-engine";

const GROWTH_STORE_PATH = "system/growth-hub/store.json";
const MAX_EXECUTION_LOGS = 250;

export type GrowthKpiSummary = {
  totalRegistered: number;
  activeUsers: number;
  inactiveUsers: number;
  neverAccessed: number;
  singleAccess: number;
  decliningUsage: number;
  churnRiskUsers: number;
  criticalRiskUsers: number;
  activeSubscriptions: number;
  pendingSubscriptions: number;
  failedPayments: number;
  canceledSubscriptions: number;
  recoveredCustomers: number;
  mrrBrl: number;
  churnRatePct: number;
  campaignsSent: number;
  totalConversions: number;
  recoveredRevenueBrl: number;
  referralsTotal: number;
  referralsConverted: number;
  optOutCount: number;
};

export type ChannelReadiness = {
  emailConfigured: boolean;
  emailProvider: "resend" | "smtp_configured" | "unconfigured";
  emailFrom: string;
  whatsappConfigured: boolean;
  stripeConfigured: boolean;
};

export type GrowthHubSnapshot = {
  generatedAt: string;
  kpis: GrowthKpiSummary;
  channelReadiness: ChannelReadiness;
  store: GrowthHubStore;
  users: UserRetentionProfile[];
  paymentRecoveryQueue: UserRetentionProfile[];
};

const toNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

async function requireAdminRole(userId: string): Promise<boolean> {
  const admin = createServiceClient();
  const { data, error } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  return !error && Boolean(data);
}

async function readGrowthStore(): Promise<GrowthHubStore> {
  const defaults = createDefaultGrowthHubStore();
  try {
    const raw = await storageProvider.readJson<Partial<GrowthHubStore>>(
      GROWTH_STORE_PATH,
      defaults,
    );
    const savedJourneys = Array.isArray(raw.journeys) ? raw.journeys : [];
    const savedById = new Map(savedJourneys.map((j) => [j.id, j]));
    const mergedJourneys: RetentionJourney[] = DEFAULT_JOURNEYS.map((def) => {
      const existing = savedById.get(def.id);
      return existing
        ? {
            ...def,
            ...existing,
            stats: { ...def.stats, ...(existing.stats ?? {}) },
          }
        : { ...def, stats: { ...def.stats } };
    });

    return {
      version: raw.version ?? 1,
      globalPaused: Boolean(raw.globalPaused),
      frequencyCapHours:
        typeof raw.frequencyCapHours === "number" && raw.frequencyCapHours >= 1
          ? raw.frequencyCapHours
          : 48,
      journeys: mergedJourneys,
      campaigns: Array.isArray(raw.campaigns) ? raw.campaigns : [],
      offers: Array.isArray(raw.offers) && raw.offers.length > 0 ? raw.offers : defaults.offers,
      referralConfig: { ...defaults.referralConfig, ...(raw.referralConfig ?? {}) },
      referrals: Array.isArray(raw.referrals) ? raw.referrals : [],
      automations:
        Array.isArray(raw.automations) && raw.automations.length > 0
          ? raw.automations
          : defaults.automations,
      executionLogs: Array.isArray(raw.executionLogs)
        ? raw.executionLogs.slice(0, MAX_EXECUTION_LOGS)
        : [],
      optOutUserIds: Array.isArray(raw.optOutUserIds) ? raw.optOutUserIds : [],
      lastContactByUser:
        raw.lastContactByUser && typeof raw.lastContactByUser === "object"
          ? raw.lastContactByUser
          : {},
      recoveredUserIds: Array.isArray(raw.recoveredUserIds) ? raw.recoveredUserIds : [],
      recoveredRevenueBrl: toNum(raw.recoveredRevenueBrl),
    };
  } catch {
    return defaults;
  }
}

async function writeGrowthStore(store: GrowthHubStore): Promise<void> {
  const trimmed: GrowthHubStore = {
    ...store,
    executionLogs: store.executionLogs.slice(0, MAX_EXECUTION_LOGS),
  };
  await storageProvider.writeJson(GROWTH_STORE_PATH, trimmed);
}

function appendLog(store: GrowthHubStore, entry: Omit<AutomationExecutionLog, "id" | "timestamp">) {
  store.executionLogs.unshift({
    ...entry,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  });
  if (store.executionLogs.length > MAX_EXECUTION_LOGS) {
    store.executionLogs = store.executionLogs.slice(0, MAX_EXECUTION_LOGS);
  }
}

async function detectChannelReadiness(): Promise<ChannelReadiness> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom =
    process.env.GROWTH_EMAIL_FROM?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "Clauthor <onboarding@resend.dev>";

  const admin = createServiceClient();
  const { data: integrations } = await admin
    .from("api_keys_config")
    .select("id, is_configured")
    .in("id", ["smtp", "evolution_whatsapp", "stripe"]);

  const configuredIds = new Set(
    (integrations ?? [])
      .filter((r: { is_configured?: boolean }) => Boolean(r.is_configured))
      .map((r: { id: string }) => r.id),
  );

  const emailProvider: ChannelReadiness["emailProvider"] = resendKey
    ? "resend"
    : configuredIds.has("smtp")
      ? "smtp_configured"
      : "unconfigured";

  return {
    emailConfigured: Boolean(resendKey),
    emailProvider,
    emailFrom,
    whatsappConfigured:
      Boolean(process.env.EVOLUTION_API_URL?.trim() && process.env.EVOLUTION_API_KEY?.trim()) ||
      configuredIds.has("evolution_whatsapp"),
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()) || configuredIds.has("stripe"),
  };
}

async function dispatchRealEmail(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ delivered: boolean; provider: string; detail: string }> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return {
      delivered: false,
      provider: "unconfigured",
      detail:
        "Envio registrado em modo simulação segura (adicione RESEND_API_KEY nos Secrets do servidor para disparo real de e-mails).",
    };
  }

  const from =
    process.env.GROWTH_EMAIL_FROM?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "Clauthor <onboarding@resend.dev>";

  try {
    const html = params.body
      .split("\n")
      .map((line) => (line.trim() ? `<p style="margin:0 0 12px;line-height:1.55;">${line}</p>` : ""))
      .join("");

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.body,
        html: `<div style="font-family:Inter,Arial,sans-serif;color:#111827;max-width:560px;margin:0 auto;padding:24px;">${html}</div>`,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        delivered: false,
        provider: "resend",
        detail: `Resend recusou envio (HTTP ${res.status}): ${errText.slice(0, 140)}`,
      };
    }

    return { delivered: true, provider: "resend", detail: "E-mail entregue via Resend API" };
  } catch (err) {
    return {
      delivered: false,
      provider: "resend",
      detail: `Erro de rede ao enviar e-mail: ${err instanceof Error ? err.message : "desconhecido"}`,
    };
  }
}

async function loadRealRetentionProfiles(store: GrowthHubStore): Promise<{
  profiles: UserRetentionProfile[];
  squadsMrr: number;
  planMrr: number;
}> {
  const admin = createServiceClient();
  const now = new Date();
  const d7AgoIso = new Date(now.getTime() - 7 * 86400_000).toISOString();
  const d14AgoIso = new Date(now.getTime() - 14 * 86400_000).toISOString();

  const [profilesRes, authUsersRes, agentRunsRes, squadRunsRes, subsRes, ticketsRes] =
    await Promise.all([
      admin
        .from("company_profiles")
        .select(
          "id, full_name, company_name, role, plan, subscription_status, payment_provider, tokens_used, tokens_limit, credits, onboarding_completed, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(1000),
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      admin
        .from("agent_runs")
        .select("user_id, created_at")
        .order("created_at", { ascending: false })
        .limit(3000),
      admin
        .from("squad_runs")
        .select("user_id, created_at")
        .order("created_at", { ascending: false })
        .limit(2000),
      admin
        .from("user_squad_subscriptions")
        .select("user_id, status, price_cents")
        .limit(2000),
      admin
        .from("support_tickets")
        .select("user_id, status")
        .in("status", ["open", "in_progress"])
        .limit(1000),
    ]);

  const authMap = new Map<
    string,
    { email: string; lastSignInAt: string | null; createdAt: string | null }
  >();
  for (const u of authUsersRes.data?.users ?? []) {
    authMap.set(u.id, {
      email: u.email ?? "",
      lastSignInAt: u.last_sign_in_at ?? null,
      createdAt: u.created_at ?? null,
    });
  }

  type RunAgg = {
    total: number;
    last7d: number;
    prev7d: number;
    lastActivityAt: string | null;
  };
  const runMap = new Map<string, RunAgg>();
  const ingestRun = (userId: string | null | undefined, createdAt: string | null | undefined) => {
    if (!userId || !createdAt) return;
    const agg = runMap.get(userId) ?? { total: 0, last7d: 0, prev7d: 0, lastActivityAt: null };
    agg.total += 1;
    if (createdAt >= d7AgoIso) agg.last7d += 1;
    else if (createdAt >= d14AgoIso) agg.prev7d += 1;
    if (!agg.lastActivityAt || createdAt > agg.lastActivityAt) agg.lastActivityAt = createdAt;
    runMap.set(userId, agg);
  };

  for (const r of agentRunsRes.data ?? []) {
    ingestRun((r as { user_id?: string }).user_id, (r as { created_at?: string }).created_at);
  }
  for (const r of squadRunsRes.data ?? []) {
    ingestRun((r as { user_id?: string }).user_id, (r as { created_at?: string }).created_at);
  }

  const openTicketsMap = new Map<string, number>();
  for (const t of ticketsRes.data ?? []) {
    const uid = (t as { user_id?: string }).user_id;
    if (!uid) continue;
    openTicketsMap.set(uid, (openTicketsMap.get(uid) ?? 0) + 1);
  }

  let squadsMrr = 0;
  const userSquadValue = new Map<string, number>();
  for (const s of subsRes.data ?? []) {
    const row = s as { user_id?: string; status?: string; price_cents?: unknown };
    if (row.status === "active" && row.user_id) {
      const val = Math.round(toNum(row.price_cents) / 100);
      squadsMrr += val;
      userSquadValue.set(row.user_id, (userSquadValue.get(row.user_id) ?? 0) + val);
    }
  }

  const dynamicPriceOverrides = buildPlanPriceOverrides(await readDynamicPricingCatalog());
  let planMrr = 0;
  const profiles: UserRetentionProfile[] = (profilesRes.data ?? []).map((p: Record<string, unknown>) => {
    const id = String(p.id);
    const auth = authMap.get(id);
    const runs = runMap.get(id) ?? { total: 0, last7d: 0, prev7d: 0, lastActivityAt: null };
    const plan = String(p.plan ?? "essential");
    const role = String(p.role ?? "member");
    const subscriptionStatus = String(p.subscription_status ?? "none");
    const paymentProvider = typeof p.payment_provider === "string" ? p.payment_provider : null;
    const planPrice = isActivePayingAccount({ role, plan, subscription_status: subscriptionStatus })
      ? resolveAccountRevenueBrl({ plan, payment_provider: paymentProvider }, dynamicPriceOverrides)
      : 0;
    if (role !== "admin") planMrr += planPrice;

    const rawInput: RawGrowthUserInput = {
      id,
      email: auth?.email || `usuario-${id.slice(0, 6)}@sem-email.local`,
      fullName: (p.full_name as string | null) ?? null,
      companyName: (p.company_name as string | null) ?? null,
      plan,
      role,
      subscriptionStatus,
      tokensUsed: toNum(p.tokens_used),
      tokensLimit: toNum(p.tokens_limit),
      videoCredits: toNum(p.credits),
      createdAt: String(p.created_at ?? auth?.createdAt ?? now.toISOString()),
      lastSignInAt: auth?.lastSignInAt ?? null,
      signInCountEstimate: auth?.lastSignInAt ? (runs.total > 1 ? runs.total : 1) : 0,
      runsLast7d: runs.last7d,
      runsPrev7d: runs.prev7d,
      totalRuns: runs.total,
      lastActivityAt: runs.lastActivityAt,
      openTickets: openTicketsMap.get(id) ?? 0,
      onboardingCompleted: Boolean(p.onboarding_completed),
      monthlyValueBrl: planPrice + (userSquadValue.get(id) ?? 0),
    };

    return evaluateUserBehaviorAndChurnRisk(rawInput, now, store);
  });

  return { profiles, squadsMrr, planMrr };
}

export async function fetchAdminGrowthHubSnapshot(
  callerUserId: string,
): Promise<{ ok: true; data: GrowthHubSnapshot } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const [store, channelReadiness] = await Promise.all([
    readGrowthStore(),
    detectChannelReadiness(),
  ]);
  const { profiles, squadsMrr, planMrr } = await loadRealRetentionProfiles(store);

  const members = profiles.filter((u) => u.role !== "admin");
  const activeUsers = members.filter(
    (u) => u.behaviorBucket === "healthy" || (u.daysSinceLastAccess !== null && u.daysSinceLastAccess < 7),
  ).length;
  const neverAccessed = members.filter((u) => u.behaviorBucket === "never_accessed").length;
  const singleAccess = members.filter((u) => u.behaviorBucket === "single_access").length;
  const inactiveUsers = members.filter(
    (u) => u.daysSinceLastAccess !== null && u.daysSinceLastAccess >= 7,
  ).length;
  const decliningUsage = members.filter((u) => u.behaviorBucket === "declining_usage").length;
  const churnRiskUsers = members.filter(
    (u) => u.riskLevel === "high" || u.riskLevel === "critical",
  ).length;
  const criticalRiskUsers = members.filter((u) => u.riskLevel === "critical").length;

  const activeSubscriptions = members.filter((u) =>
    isActivePayingAccount({
      role: u.role,
      plan: u.plan,
      subscription_status: u.subscriptionStatus,
    }),
  ).length;
  const pendingSubscriptions = members.filter(
    (u) => u.subscriptionStatus === "pending" || u.subscriptionStatus === "incomplete",
  ).length;
  const failedPayments = members.filter(
    (u) =>
      u.subscriptionStatus === "past_due" ||
      u.subscriptionStatus === "unpaid" ||
      u.subscriptionStatus === "incomplete_expired",
  ).length;
  const canceledSubscriptions = members.filter((u) => u.subscriptionStatus === "canceled").length;

  const mrrBrl = planMrr + squadsMrr;
  const denom = activeSubscriptions + canceledSubscriptions;
  const churnRatePct = denom > 0 ? Number(((canceledSubscriptions / denom) * 100).toFixed(1)) : 0;

  const campaignsSent = store.campaigns.reduce((s, c) => s + c.stats.sent, 0);
  const totalConversions =
    store.campaigns.reduce((s, c) => s + c.stats.conversions, 0) +
    store.journeys.reduce((s, j) => s + j.stats.conversions, 0);
  const referralsConverted = store.referrals.filter(
    (r) => r.status === "paid" || r.status === "rewarded",
  ).length;

  const paymentRecoveryQueue = members
    .filter(
      (u) =>
        u.subscriptionStatus === "past_due" ||
        u.subscriptionStatus === "unpaid" ||
        u.subscriptionStatus === "incomplete" ||
        u.subscriptionStatus === "pending" ||
        u.subscriptionStatus === "canceled",
    )
    .sort((a, b) => b.churnScore - a.churnScore);

  const sortedUsers = [...members].sort((a, b) => b.churnScore - a.churnScore);

  return {
    ok: true,
    data: {
      generatedAt: new Date().toISOString(),
      kpis: {
        totalRegistered: members.length,
        activeUsers,
        inactiveUsers,
        neverAccessed,
        singleAccess,
        decliningUsage,
        churnRiskUsers,
        criticalRiskUsers,
        activeSubscriptions,
        pendingSubscriptions,
        failedPayments,
        canceledSubscriptions,
        recoveredCustomers: store.recoveredUserIds.length,
        mrrBrl,
        churnRatePct,
        campaignsSent,
        totalConversions,
        recoveredRevenueBrl: store.recoveredRevenueBrl,
        referralsTotal: store.referrals.length,
        referralsConverted,
        optOutCount: store.optOutUserIds.length,
      },
      channelReadiness,
      store,
      users: sortedUsers,
      paymentRecoveryQueue,
    },
  };
}

export async function setGlobalGrowthPause(
  callerUserId: string,
  paused: boolean,
): Promise<{ ok: true; globalPaused: boolean } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  store.globalPaused = paused;
  appendLog(store, {
    sourceType: "manual_action",
    sourceId: "global-kill-switch",
    sourceName: "Pausa Global de Automações",
    userId: callerUserId,
    userEmail: "admin",
    action: paused ? "pause_all_automations" : "resume_all_automations",
    outcome: "executed",
    reason: paused
      ? "Administrador pausou todas as jornadas, campanhas e automações imediatamente."
      : "Administrador retomou a operação de jornadas e automações.",
  });
  await writeGrowthStore(store);

  const admin = createServiceClient();
  await admin.from("audit_logs").insert({
    profile_id: callerUserId,
    actor_id: callerUserId,
    event: paused ? "growth_automations_paused" : "growth_automations_resumed",
    detail: paused
      ? "Todas as automações de retenção e campanhas foram pausadas."
      : "Automações de retenção e campanhas retomadas.",
  });

  return { ok: true, globalPaused: paused };
}

export async function updateGrowthFrequencyCap(
  callerUserId: string,
  frequencyCapHours: number,
): Promise<{ ok: true; frequencyCapHours: number } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  store.frequencyCapHours = Math.max(1, Math.min(720, Math.round(frequencyCapHours)));
  await writeGrowthStore(store);
  return { ok: true, frequencyCapHours: store.frequencyCapHours };
}

export async function upsertGrowthJourney(
  callerUserId: string,
  journey: RetentionJourney,
): Promise<{ ok: true; journey: RetentionJourney } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  const idx = store.journeys.findIndex((j) => j.id === journey.id);
  if (idx >= 0) {
    store.journeys[idx] = { ...store.journeys[idx], ...journey };
  } else {
    store.journeys.push(journey);
  }
  await writeGrowthStore(store);
  return { ok: true, journey };
}

export async function upsertSmartOffer(
  callerUserId: string,
  offer: SmartOffer,
): Promise<{ ok: true; offer: SmartOffer } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  const idx = store.offers.findIndex((o) => o.id === offer.id);
  const normalized: SmartOffer = {
    ...offer,
    id: offer.id || `offer-${crypto.randomUUID().slice(0, 8)}`,
    code: offer.code.trim().toUpperCase(),
    createdAt: offer.createdAt || new Date().toISOString(),
  };
  if (idx >= 0) store.offers[idx] = normalized;
  else store.offers.unshift(normalized);
  await writeGrowthStore(store);
  return { ok: true, offer: normalized };
}

export async function removeSmartOffer(
  callerUserId: string,
  offerId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  store.offers = store.offers.filter((o) => o.id !== offerId);
  await writeGrowthStore(store);
  return { ok: true };
}

export async function updateReferralConfig(
  callerUserId: string,
  config: ReferralProgramConfig,
): Promise<{ ok: true; config: ReferralProgramConfig } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  store.referralConfig = config;
  await writeGrowthStore(store);
  return { ok: true, config };
}

export async function registerReferralConversion(
  callerUserId: string,
  input: {
    referrerUserId: string;
    referredEmail: string;
    status: ReferralRecord["status"];
  },
): Promise<{ ok: true; record: ReferralRecord; warning?: string } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  const { profiles } = await loadRealRetentionProfiles(store);
  const referrer = profiles.find((u) => u.id === input.referrerUserId);
  if (!referrer) {
    return { ok: false, error: "Usuário indicador não encontrado." };
  }

  const cleanEmail = input.referredEmail.trim().toLowerCase();
  const isSelfReferral =
    store.referralConfig.blockSelfReferral &&
    cleanEmail === referrer.email.trim().toLowerCase();
  const duplicateReferral = store.referrals.some(
    (r) => r.referredEmail.toLowerCase() === cleanEmail && r.status !== "blocked_fraud",
  );
  const referrerRewardsCount = store.referrals.filter(
    (r) => r.referrerUserId === referrer.id && r.status === "rewarded",
  ).length;

  let finalStatus = input.status;
  let fraudReason: string | undefined;
  if (isSelfReferral) {
    finalStatus = "blocked_fraud";
    fraudReason = "Autoindicação bloqueada pelo antifraude (mesmo e-mail do indicador).";
  } else if (duplicateReferral) {
    finalStatus = "blocked_fraud";
    fraudReason = "E-mail indicado já registrado anteriormente (duplicidade bloqueada).";
  } else if (
    finalStatus === "rewarded" &&
    referrerRewardsCount >= store.referralConfig.maxRewardsPerUser
  ) {
    finalStatus = "blocked_fraud";
    fraudReason = `Limite máximo de ${store.referralConfig.maxRewardsPerUser} recompensas por usuário atingido.`;
  }

  let rewardGrantedLabel: string | undefined;
  if (finalStatus === "rewarded") {
    const cfg = store.referralConfig;
    if (cfg.rewardType === "tokens") {
      const admin = createServiceClient();
      await admin
        .from("company_profiles")
        .update({ tokens_limit: referrer.tokensLimit + cfg.referrerRewardAmount })
        .eq("id", referrer.id);
      rewardGrantedLabel = `+${cfg.referrerRewardAmount.toLocaleString("pt-BR")} tokens`;
    } else if (cfg.rewardType === "video_credits") {
      const admin = createServiceClient();
      await admin
        .from("company_profiles")
        .update({ credits: referrer.videoCredits + cfg.referrerRewardAmount })
        .eq("id", referrer.id);
      rewardGrantedLabel = `+${cfg.referrerRewardAmount} créditos de vídeo`;
    } else if (cfg.rewardType === "discount_pct") {
      rewardGrantedLabel = `${cfg.referrerRewardAmount}% de desconto`;
    } else {
      rewardGrantedLabel = `+${cfg.referrerRewardAmount} dias bônus`;
    }
  }

  const record: ReferralRecord = {
    id: crypto.randomUUID(),
    referrerUserId: referrer.id,
    referrerName: referrer.displayName,
    referrerCode: referrer.referralCode,
    referredEmail: cleanEmail,
    status: finalStatus,
    fraudReason,
    rewardGrantedLabel,
    createdAt: new Date().toISOString(),
    convertedAt:
      finalStatus === "paid" || finalStatus === "rewarded" ? new Date().toISOString() : undefined,
  };

  store.referrals.unshift(record);
  appendLog(store, {
    sourceType: "manual_action",
    sourceId: record.id,
    sourceName: "Programa de Indicação",
    userId: referrer.id,
    userEmail: referrer.email,
    action: finalStatus === "blocked_fraud" ? "referral_fraud_blocked" : "referral_recorded",
    outcome: finalStatus === "blocked_fraud" ? "skipped" : "executed",
    reason:
      fraudReason ??
      `Indicação de ${cleanEmail} registrada (${finalStatus})${rewardGrantedLabel ? ` · Recompensa: ${rewardGrantedLabel}` : ""}.`,
  });
  await writeGrowthStore(store);

  return { ok: true, record, warning: fraudReason };
}

export async function upsertAutomationRule(
  callerUserId: string,
  rule: AutomationRule,
): Promise<{ ok: true; rule: AutomationRule } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  const normalized: AutomationRule = {
    ...rule,
    id: rule.id || `auto-${crypto.randomUUID().slice(0, 8)}`,
  };
  const idx = store.automations.findIndex((a) => a.id === normalized.id);
  if (idx >= 0) store.automations[idx] = normalized;
  else store.automations.unshift(normalized);
  await writeGrowthStore(store);
  return { ok: true, rule: normalized };
}

export async function removeAutomationRule(
  callerUserId: string,
  ruleId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  store.automations = store.automations.filter((a) => a.id !== ruleId);
  await writeGrowthStore(store);
  return { ok: true };
}

export async function setUserLgpdOptOut(
  callerUserId: string,
  targetUserId: string,
  optedOut: boolean,
): Promise<{ ok: true; optedOut: boolean } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const store = await readGrowthStore();
  const set = new Set(store.optOutUserIds);
  if (optedOut) set.add(targetUserId);
  else set.delete(targetUserId);
  store.optOutUserIds = Array.from(set);
  appendLog(store, {
    sourceType: "manual_action",
    sourceId: "lgpd-optout",
    sourceName: "Preferência LGPD",
    userId: targetUserId,
    userEmail: targetUserId.slice(0, 8),
    action: optedOut ? "opt_out_enabled" : "opt_out_removed",
    outcome: "executed",
    reason: optedOut
      ? "Usuário marcado como opt-out LGPD: bloqueado de todas as campanhas e automações."
      : "Usuário reabilitado para receber comunicações.",
  });
  await writeGrowthStore(store);
  return { ok: true, optedOut };
}

export async function executeRecommendedUserAction(
  callerUserId: string,
  input: {
    targetUserId: string;
    actionType: RecommendedActionType;
    customNote?: string;
    markRecovered?: boolean;
  },
): Promise<{ ok: true; message: string; delivered: boolean } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const store = await readGrowthStore();
  const { profiles } = await loadRealRetentionProfiles(store);
  const target = profiles.find((u) => u.id === input.targetUserId);
  if (!target) {
    return { ok: false, error: "Usuário não encontrado." };
  }

  const admin = createServiceClient();
  const now = new Date();
  let message = "";
  let delivered = false;

  if (input.markRecovered) {
    if (!store.recoveredUserIds.includes(target.id)) {
      store.recoveredUserIds.push(target.id);
      store.recoveredRevenueBrl += target.monthlyValueBrl || PLAN_PRICE[target.plan] || 120;
    }
  }

  if (input.actionType === "grant_bonus_tokens") {
    const bonus = 50_000;
    await admin
      .from("company_profiles")
      .update({ tokens_limit: target.tokensLimit + bonus })
      .eq("id", target.id);
    await admin.from("audit_logs").insert({
      profile_id: target.id,
      actor_id: callerUserId,
      event: "growth_retention_bonus_tokens",
      detail: `+${bonus.toLocaleString("pt-BR")} tokens de retenção concedidos para ${target.displayName}.`,
    });
    delivered = true;
    message = `+${bonus.toLocaleString("pt-BR")} tokens concedidos diretamente na conta de ${target.displayName}.`;
  } else if (input.actionType === "create_support_task") {
    await admin.from("support_tickets").insert({
      user_id: target.id,
      full_name: target.displayName,
      company_name: target.companyName,
      subject: `[Retenção Proativa] Acompanhamento — ${target.displayName}`,
      message:
        input.customNote?.trim() ||
        `Tarefa criada automaticamente pelo Radar de Churn (score ${target.churnScore}/100). Fatores: ${target.riskFactors.join("; ")}.`,
      status: "open",
      priority: target.riskLevel === "critical" ? "high" : "normal",
    });
    delivered = true;
    message = `Chamado proativo de retenção criado na fila de Suporte para ${target.displayName}.`;
  } else {
    const eligibility = canContactUser(target.id, now, store, 1);
    if (!eligibility.allowed && input.actionType !== "monitor") {
      appendLog(store, {
        sourceType: "manual_action",
        sourceId: input.actionType,
        sourceName: "Ação Recomendada (Radar de Churn)",
        userId: target.id,
        userEmail: target.email,
        action: input.actionType,
        outcome: "skipped",
        reason: eligibility.reason,
      });
      await writeGrowthStore(store);
      return { ok: false, error: eligibility.reason };
    }

    const templateByAction: Record<string, { subject: string; body: string }> = {
      send_welcome: {
        subject: "Bem-vindo(a), {{nome}}! Vamos criar sua 1ª arte em 1 minuto",
        body: "Olá {{nome}},\n\nSua conta no plano {{plano}} já está pronta. Entre no Estúdio, suba sua foto e veja a mágica acontecer.",
      },
      send_reactivation: {
        subject: "{{nome}}, novos álbuns prontos para a {{empresa}}",
        body: "Olá {{nome}},\n\nSentimos sua falta! Preparamos novos cenários no Estúdio para acelerar suas campanhas nesta semana.",
      },
      send_payment_recovery: {
        subject: "Regularize seu pagamento do plano {{plano}} sem perder seus projetos",
        body: "Olá {{nome}},\n\nIdentificamos uma pendência no pagamento da sua assinatura. Atualize seu método de pagamento para manter sua conta ativa.",
      },
      apply_winback_offer: {
        subject: "{{nome}}, liberamos uma condição especial de retorno (VOLTE25)",
        body: "Olá {{nome}},\n\nQueremos ter a {{empresa}} de volta! Use o código VOLTE25 para 25% OFF + 50.000 tokens bônus na reativação.",
      },
      invite_referral: {
        subject: "{{nome}}, indique um amigo e ganhe recompensas",
        body: "Olá {{nome}},\n\nCompartilhe seu link exclusivo {{link_indicacao}} (código {{codigo_indicacao}}) e ganhe bônus a cada nova assinatura!",
      },
      monitor: {
        subject: "Registro de acompanhamento — {{nome}}",
        body: "Conta acompanhada sem envio externo.",
      },
    };

    const tpl = templateByAction[input.actionType] ?? templateByAction.send_reactivation!;
    const subject = personalizeTemplate(tpl.subject, target);
    const body = personalizeTemplate(
      input.customNote?.trim() ? `${tpl.body}\n\n${input.customNote.trim()}` : tpl.body,
      target,
    );

    if (input.actionType === "monitor") {
      delivered = true;
      message = `Acompanhamento registrado para ${target.displayName}.`;
    } else {
      const result = await dispatchRealEmail({ to: target.email, subject, body });
      delivered = result.delivered;
      store.lastContactByUser[target.id] = now.toISOString();
      message = result.delivered
        ? `E-mail enviado para ${target.email} (${result.provider}).`
        : `${result.detail} (Destinatário: ${target.email})`;
    }
  }

  appendLog(store, {
    sourceType: "manual_action",
    sourceId: input.actionType,
    sourceName: "Ação Recomendada",
    userId: target.id,
    userEmail: target.email,
    action: input.actionType,
    outcome: delivered ? "executed" : "dry_run",
    reason: message,
  });

  await writeGrowthStore(store);
  return { ok: true, message, delivered };
}

export async function runGrowthAutomationSweep(
  callerUserId: string,
  dryRun: boolean,
): Promise<
  | {
      ok: true;
      summary: { evaluated: number; executed: number; skipped: number; dryRun: boolean; note: string };
    }
  | { ok: false; error: string }
> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const store = await readGrowthStore();
  if (store.globalPaused) {
    return {
      ok: false,
      error: "Automações pausadas globalmente. Retome o interruptor global antes de executar.",
    };
  }

  const { profiles } = await loadRealRetentionProfiles(store);
  const now = new Date();
  let evaluated = 0;
  let executed = 0;
  let skipped = 0;

  const admin = createServiceClient();

  for (const rule of store.automations) {
    if (!rule.enabled) continue;
    const segmentUsers = filterUsersBySegment(profiles, rule.condition.segment).filter(
      (u) =>
        u.churnScore >= rule.condition.minChurnScore &&
        (rule.condition.plans.length === 0 || rule.condition.plans.includes(u.plan)) &&
        (rule.condition.minDaysInactive === 0 ||
          (u.daysSinceLastAccess ?? u.daysSinceSignup) >= rule.condition.minDaysInactive),
    );

    for (const user of segmentUsers.slice(0, 50)) {
      evaluated += 1;
      const contactCheck = canContactUser(user.id, now, store);
      if (!contactCheck.allowed) {
        skipped += 1;
        rule.stats.skipped += 1;
        appendLog(store, {
          sourceType: "automation",
          sourceId: rule.id,
          sourceName: rule.name,
          userId: user.id,
          userEmail: user.email,
          action: rule.action,
          outcome: "skipped",
          reason: contactCheck.reason,
        });
        continue;
      }

      if (dryRun) {
        executed += 1;
        appendLog(store, {
          sourceType: "automation",
          sourceId: rule.id,
          sourceName: rule.name,
          userId: user.id,
          userEmail: user.email,
          action: rule.action,
          outcome: "dry_run",
          reason: `Simulação: elegível (score ${user.churnScore}, segmento ${rule.condition.segment}).`,
        });
        continue;
      }

      let outcome: AutomationExecutionLog["outcome"] = "executed";
      let reason = `Regra executada com sucesso para ${user.email}.`;

      if (rule.action === "send_email") {
        const subject = personalizeTemplate(
          rule.actionPayload.subject || `Mensagem importante para {{nome}}`,
          user,
        );
        const body = personalizeTemplate(
          rule.actionPayload.body || `Olá {{nome}}, estamos aqui para ajudar a {{empresa}}.`,
          user,
        );
        const res = await dispatchRealEmail({ to: user.email, subject, body });
        outcome = res.delivered ? "executed" : "dry_run";
        reason = res.detail;
        store.lastContactByUser[user.id] = now.toISOString();
      } else if (rule.action === "grant_reward") {
        const bonus = rule.actionPayload.rewardTokens || 25_000;
        await admin
          .from("company_profiles")
          .update({ tokens_limit: user.tokensLimit + bonus })
          .eq("id", user.id);
        store.lastContactByUser[user.id] = now.toISOString();
        reason = `+${bonus.toLocaleString("pt-BR")} tokens concedidos automaticamente.`;
      } else if (rule.action === "create_support_task") {
        await admin.from("support_tickets").insert({
          user_id: user.id,
          full_name: user.displayName,
          company_name: user.companyName,
          subject: rule.actionPayload.taskTitle || `[Automação] Retenção ${user.displayName}`,
          message: `Criado pela automação "${rule.name}". Fatores: ${user.riskFactors.join("; ")}.`,
          status: "open",
          priority: "high",
        });
        store.lastContactByUser[user.id] = now.toISOString();
        reason = "Tarefa de atendimento proativo criada na fila de Suporte.";
      } else {
        store.lastContactByUser[user.id] = now.toISOString();
        reason = `Ação "${rule.action}" registrada para ${user.displayName}.`;
      }

      executed += 1;
      rule.stats.executions += 1;
      rule.stats.lastRunAt = now.toISOString();
      appendLog(store, {
        sourceType: "automation",
        sourceId: rule.id,
        sourceName: rule.name,
        userId: user.id,
        userEmail: user.email,
        action: rule.action,
        outcome,
        reason,
      });
    }
  }

  await writeGrowthStore(store);

  return {
    ok: true,
    summary: {
      evaluated,
      executed,
      skipped,
      dryRun,
      note: dryRun
        ? `Simulação concluída: ${executed} elegível(is), ${skipped} protegido(s) por regras anti-spam/LGPD.`
        : `Varredura concluída: ${executed} ação(ões) executada(s), ${skipped} pulada(s) por proteção anti-spam/LGPD.`,
    },
  };
}

export async function dispatchGrowthCampaign(
  callerUserId: string,
  input: {
    id?: string;
    name: string;
    mode: GrowthCampaign["mode"];
    channel: GrowthCampaign["channel"];
    segment: BehaviorSegmentKey;
    subject: string;
    body: string;
    abTestEnabled: boolean;
    variantBSubject?: string;
    variantBBody?: string;
    controlGroupPct: number;
    dispatchMode: "draft" | "test" | "live";
    testEmail?: string;
    confirmedBulk?: boolean;
  },
): Promise<{ ok: true; campaign: GrowthCampaign; notice: string } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const store = await readGrowthStore();
  if (input.dispatchMode === "live" && store.globalPaused) {
    return {
      ok: false,
      error: "Envios em massa bloqueados enquanto a Pausa Global estiver ativa.",
    };
  }
  if (input.dispatchMode === "live" && !input.confirmedBulk) {
    return {
      ok: false,
      error: "Confirmação explícita obrigatória antes de disparar campanhas em massa.",
    };
  }

  const { profiles } = await loadRealRetentionProfiles(store);
  const audience = filterUsersBySegment(profiles, input.segment);
  const now = new Date();
  const campaignId = input.id || `camp-${crypto.randomUUID().slice(0, 8)}`;

  if (input.dispatchMode === "test") {
    const testTo = input.testEmail?.trim();
    if (!testTo) {
      return { ok: false, error: "Informe um e-mail de destino para o envio de teste." };
    }
    const sampleUser = audience[0] ?? profiles[0] ?? {
      displayName: "Cliente Exemplo",
      companyName: "Empresa Exemplo",
      plan: "scale",
      referralCode: "CLAU-TEST01",
    };
    const subject = `[TESTE] ${personalizeTemplate(input.subject, sampleUser)}`;
    const body = personalizeTemplate(input.body, sampleUser);
    const res = await dispatchRealEmail({ to: testTo, subject, body });
    appendLog(store, {
      sourceType: "campaign",
      sourceId: campaignId,
      sourceName: input.name,
      userId: callerUserId,
      userEmail: testTo,
      action: "send_test_email",
      outcome: res.delivered ? "executed" : "dry_run",
      reason: res.detail,
    });
    await writeGrowthStore(store);
    const draftCamp: GrowthCampaign = {
      id: campaignId,
      name: input.name,
      mode: input.mode,
      channel: input.channel,
      segment: input.segment,
      status: "draft",
      subject: input.subject,
      body: input.body,
      abTestEnabled: input.abTestEnabled,
      variantBSubject: input.variantBSubject,
      variantBBody: input.variantBBody,
      controlGroupPct: input.controlGroupPct,
      createdAt: now.toISOString(),
      lastSentAt: null,
      stats: {
        targeted: audience.length,
        sent: 0,
        delivered: 0,
        controlHeldOut: 0,
        skippedOptOut: 0,
        skippedFrequencyCap: 0,
        clicks: 0,
        conversions: 0,
        attributedRevenueBrl: 0,
        variantASent: 0,
        variantBSent: 0,
      },
    };
    return {
      ok: true,
      campaign: draftCamp,
      notice: res.delivered
        ? `E-mail de teste enviado para ${testTo}.`
        : `${res.detail}`,
    };
  }

  const campaign: GrowthCampaign = {
    id: campaignId,
    name: input.name.trim(),
    mode: input.mode,
    channel: input.channel,
    segment: input.segment,
    status: input.dispatchMode === "draft" ? "draft" : "completed",
    subject: input.subject,
    body: input.body,
    abTestEnabled: input.abTestEnabled,
    variantBSubject: input.variantBSubject,
    variantBBody: input.variantBBody,
    controlGroupPct: Math.min(50, Math.max(0, Math.round(input.controlGroupPct))),
    createdAt: now.toISOString(),
    lastSentAt: input.dispatchMode === "live" ? now.toISOString() : null,
    stats: {
      targeted: audience.length,
      sent: 0,
      delivered: 0,
      controlHeldOut: 0,
      skippedOptOut: 0,
      skippedFrequencyCap: 0,
      clicks: 0,
      conversions: 0,
      attributedRevenueBrl: 0,
      variantASent: 0,
      variantBSent: 0,
    },
  };

  if (input.dispatchMode === "live") {
    for (const user of audience) {
      if (store.optOutUserIds.includes(user.id)) {
        campaign.stats.skippedOptOut += 1;
        appendLog(store, {
          sourceType: "campaign",
          sourceId: campaign.id,
          sourceName: campaign.name,
          userId: user.id,
          userEmail: user.email,
          action: "campaign_send",
          outcome: "skipped",
          reason: "Usuário opt-out LGPD",
        });
        continue;
      }

      const cap = canContactUser(user.id, now, store);
      if (!cap.allowed) {
        campaign.stats.skippedFrequencyCap += 1;
        appendLog(store, {
          sourceType: "campaign",
          sourceId: campaign.id,
          sourceName: campaign.name,
          userId: user.id,
          userEmail: user.email,
          action: "campaign_send",
          outcome: "skipped",
          reason: cap.reason,
        });
        continue;
      }

      const variant = assignAbBucket(
        user.id,
        campaign.id,
        campaign.abTestEnabled,
        campaign.controlGroupPct,
      );
      if (variant === "control") {
        campaign.stats.controlHeldOut += 1;
        appendLog(store, {
          sourceType: "campaign",
          sourceId: campaign.id,
          sourceName: campaign.name,
          userId: user.id,
          userEmail: user.email,
          action: "campaign_holdout",
          outcome: "skipped",
          reason: "Reservado no grupo de controle para medição de impacto real.",
          variant: "control",
        });
        continue;
      }

      const useVariantB = variant === "B" && campaign.variantBSubject && campaign.variantBBody;
      const subject = personalizeTemplate(
        useVariantB ? campaign.variantBSubject! : campaign.subject,
        user,
      );
      const body = personalizeTemplate(useVariantB ? campaign.variantBBody! : campaign.body, user);

      const res = await dispatchRealEmail({ to: user.email, subject, body });
      campaign.stats.sent += 1;
      if (res.delivered) campaign.stats.delivered += 1;
      if (variant === "B") campaign.stats.variantBSent += 1;
      else campaign.stats.variantASent += 1;
      store.lastContactByUser[user.id] = now.toISOString();

      appendLog(store, {
        sourceType: "campaign",
        sourceId: campaign.id,
        sourceName: campaign.name,
        userId: user.id,
        userEmail: user.email,
        action: "campaign_send",
        outcome: res.delivered ? "executed" : "dry_run",
        reason: res.detail,
        variant,
      });
    }

    const admin = createServiceClient();
    await admin.from("audit_logs").insert({
      profile_id: callerUserId,
      actor_id: callerUserId,
      event: "growth_campaign_dispatched",
      detail: `Campanha "${campaign.name}" · alvo: ${campaign.stats.targeted}, enviados: ${campaign.stats.sent}, entregues: ${campaign.stats.delivered}, controle: ${campaign.stats.controlHeldOut}.`,
    });
  }

  const existingIdx = store.campaigns.findIndex((c) => c.id === campaign.id);
  if (existingIdx >= 0) store.campaigns[existingIdx] = campaign;
  else store.campaigns.unshift(campaign);
  await writeGrowthStore(store);

  const notice =
    input.dispatchMode === "draft"
      ? `Campanha "${campaign.name}" salva como rascunho.`
      : campaign.stats.delivered > 0
        ? `Campanha "${campaign.name}" disparada: ${campaign.stats.delivered}/${campaign.stats.sent} entregues (${campaign.stats.controlHeldOut} no grupo de controle).`
        : `Campanha "${campaign.name}" processada para ${campaign.stats.sent} destinatário(s) em modo simulação segura (configure RESEND_API_KEY nos Secrets para entrega real).`;

  return { ok: true, campaign, notice };
}

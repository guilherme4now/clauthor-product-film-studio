import { createServiceClient } from "@/lib/backend/clients.server";
import {
  aggregateDailyTokenUsage,
  computeAdminStats,
  safePercent,
  type DailyTokenPoint,
} from "./admin-metrics";

export type AdminTokenOverviewUser = {
  id: string;
  full_name: string | null;
  company_name: string | null;
  plan: string;
  tokens_used: number;
  tokens_limit: number;
  tokens_reserved: number;
  credits: number;
};

export type AdminTokenOverview = {
  reserve_total: number;
  reserve_updated_at: string | null;
  consumed_total: number;
  allocated_total: number;
  reserved_in_flight: number;
  available: number;
  user_count: number;
  total_video_credits: number;
  users: AdminTokenOverviewUser[];
};

export type AdminKpiSummary = {
  generatedAt: string;
  finance: {
    planMrr: number;
    squadsMrr: number;
    totalMrr: number;
    arr: number;
    arpu: number;
    payingAccounts: number;
    activeTeamSubs: number;
    trialAccounts: number;
    pastDueAccounts: number;
    canceledAccounts: number;
    conversionRate: number;
    churnRate: string;
  };
  users: {
    total: number;
    admins: number;
    members: number;
    newToday: number;
    newLast7d: number;
    newLast30d: number;
    activeUsers: number;
    inactiveUsers: number;
    onboardingCompleted: number;
    onboardingRate: number;
  };
  tokens: {
    reserveTotal: number;
    reserveAvailable: number;
    reserveUsedPct: number;
    consumedTotal: number;
    allocatedTotal: number;
    reservedInFlight: number;
    tokensLast30d: number;
  };
  production: {
    totalAiOperations: number;
    agentRunsTotal: number;
    agentRuns30d: number;
    agentSuccessRate: number;
    squadRunsTotal: number;
    squadRuns30d: number;
    squadSuccessRate: number;
    videosTotal: number;
    videosCompleted: number;
    videos30d: number;
    videoCreditsInCirculation: number;
    videoCreditsConsumed: number;
    influencerCampaignsTotal: number;
    reelsProjectsTotal: number;
    whatsappConnected: number;
    whatsappMessages30d: number;
  };
  supportAndHealth: {
    openTickets: number;
    highPriorityTickets: number;
    resolvedTickets: number;
    unresolvedErrors: number;
    unresolvedWarnings: number;
  };
  channelActivity: Array<{ name: string; count: number }>;
  dailyUsage30d: DailyTokenPoint[];
  topAccounts: Array<{
    id: string;
    fullName: string;
    companyName: string;
    plan: string;
    tokensUsed: number;
    tokensLimit: number;
    usagePct: number;
  }>;
  topAgents: Array<{ slug: string; runs: number; tokens: number }>;
  topTeams: Array<{ squadId: string; squadName: string; subscribers: number }>;
};

const toNum = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const ADMIN_ROLE_TTL_MS = 60_000;
const ADMIN_SNAPSHOT_TTL_MS = 20_000;

const adminRoleCache = new Map<string, { isAdmin: boolean; expiresAt: number }>();
let tokenOverviewCache: { data: AdminTokenOverview; expiresAt: number } | null = null;
let tokenOverviewInFlight: Promise<{ ok: true; data: AdminTokenOverview } | { ok: false; error: string }> | null = null;
let kpiSummaryCache: { data: AdminKpiSummary; expiresAt: number } | null = null;
let kpiSummaryInFlight: Promise<{ ok: true; data: AdminKpiSummary } | { ok: false; error: string }> | null = null;

/** Clears cached admin KPI/token snapshots (called automatically on admin mutations). */
export function invalidateAdminDashboardCache(opts?: { userId?: string }): void {
  tokenOverviewCache = null;
  kpiSummaryCache = null;
  if (opts?.userId) {
    adminRoleCache.delete(opts.userId);
  }
}

async function requireAdminRole(userId: string): Promise<boolean> {
  const cached = adminRoleCache.get(userId);
  if (cached && Date.now() < cached.expiresAt) return cached.isAdmin;

  const admin = createServiceClient();
  const { data, error } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  const isAdmin = !error && Boolean(data);
  if (adminRoleCache.size >= 256 && !adminRoleCache.has(userId)) {
    const oldest = adminRoleCache.keys().next().value;
    if (oldest) adminRoleCache.delete(oldest);
  }
  adminRoleCache.set(userId, { isAdmin, expiresAt: Date.now() + ADMIN_ROLE_TTL_MS });
  return isAdmin;
}

export async function fetchAdminTokenOverview(
  callerUserId: string,
): Promise<{ ok: true; data: AdminTokenOverview } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  if (tokenOverviewCache && Date.now() < tokenOverviewCache.expiresAt) {
    return { ok: true, data: tokenOverviewCache.data };
  }
  if (tokenOverviewInFlight) return tokenOverviewInFlight;

  const task = (async (): Promise<
    { ok: true; data: AdminTokenOverview } | { ok: false; error: string }
  > => {
    const admin = createServiceClient();
    const [reserveRes, profilesRes] = await Promise.all([
      admin
        .from("token_reserve")
        .select("id, total_tokens, updated_at")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("company_profiles")
        .select(
          "id, full_name, company_name, plan, tokens_used, tokens_limit, tokens_reserved, credits",
        )
        .order("tokens_used", { ascending: false })
        .limit(500),
    ]);

    if (profilesRes.error) {
      console.error("[admin-token-overview] profiles error:", profilesRes.error.message);
      return { ok: false, error: "Não foi possível consultar o consumo de tokens das contas." };
    }

    const reserveRow = reserveRes.data as {
      total_tokens?: unknown;
      updated_at?: string | null;
    } | null;
    const reserveTotal = toNum(reserveRow?.total_tokens);
    const reserveUpdatedAt = reserveRow?.updated_at ?? null;

    const users: AdminTokenOverviewUser[] = (
      (profilesRes.data ?? []) as Array<Record<string, unknown>>
    ).map((u) => ({
      id: String(u.id),
      full_name: typeof u.full_name === "string" ? u.full_name : null,
      company_name: typeof u.company_name === "string" ? u.company_name : null,
      plan: typeof u.plan === "string" ? u.plan : "essential",
      tokens_used: toNum(u.tokens_used),
      tokens_limit: toNum(u.tokens_limit),
      tokens_reserved: toNum(u.tokens_reserved),
      credits: toNum(u.credits),
    }));

    const consumedTotal = users.reduce((sum, u) => sum + u.tokens_used, 0);
    const allocatedTotal = users.reduce((sum, u) => sum + u.tokens_limit, 0);
    const reservedInFlight = users.reduce((sum, u) => sum + u.tokens_reserved, 0);
    const totalVideoCredits = users.reduce((sum, u) => sum + u.credits, 0);
    const available = Math.max(0, reserveTotal - consumedTotal - reservedInFlight);

    const data: AdminTokenOverview = {
      reserve_total: reserveTotal,
      reserve_updated_at: reserveUpdatedAt,
      consumed_total: consumedTotal,
      allocated_total: allocatedTotal,
      reserved_in_flight: reservedInFlight,
      available,
      user_count: users.length,
      total_video_credits: totalVideoCredits,
      users,
    };
    tokenOverviewCache = { data, expiresAt: Date.now() + ADMIN_SNAPSHOT_TTL_MS };
    return { ok: true, data };
  })().finally(() => {
    tokenOverviewInFlight = null;
  });

  tokenOverviewInFlight = task;
  return task;
}

export async function updateAdminTokenReserve(
  callerUserId: string,
  totalTokens: number,
): Promise<{ ok: true; totalTokens: number } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const admin = createServiceClient();
  const { data: existing, error: fetchErr } = await admin
    .from("token_reserve")
    .select("id")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchErr) {
    console.error("[admin-set-token-reserve] lookup error:", fetchErr.message);
    return { ok: false, error: "Não foi possível consultar a reserva atual." };
  }

  const nowIso = new Date().toISOString();
  const writeResult = existing?.id
    ? await admin
        .from("token_reserve")
        .update({ total_tokens: totalTokens, updated_by: callerUserId, updated_at: nowIso })
        .eq("id", existing.id)
    : await admin.from("token_reserve").insert({
        total_tokens: totalTokens,
        updated_by: callerUserId,
        updated_at: nowIso,
      });

  if (writeResult.error) {
    console.error("[admin-set-token-reserve] write error:", writeResult.error.message);
    return { ok: false, error: "Não foi possível salvar o tamanho da reserva." };
  }

  await admin.from("subscription_events").insert({
    profile_id: callerUserId,
    actor_id: callerUserId,
    event: "token_reserve_updated",
    detail: `Reserva global ajustada para ${totalTokens.toLocaleString("pt-BR")} tokens`,
  });

  invalidateAdminDashboardCache();
  return { ok: true, totalTokens };
}

export async function fetchAdminDailyTokenUsage(
  callerUserId: string,
  days = 30,
): Promise<{ ok: true; days: DailyTokenPoint[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const admin = createServiceClient();
  const safeDays = Math.max(1, Math.min(90, Math.floor(days)));
  const sinceIso = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000).toISOString();

  const [agentRunsRes, squadRunsRes, influencerRes, whatsappRes] = await Promise.all([
    admin
      .from("agent_runs")
      .select("tokens_used, created_at")
      .gte("created_at", sinceIso)
      .limit(5000),
    admin
      .from("squad_runs")
      .select("total_tokens, created_at")
      .gte("created_at", sinceIso)
      .limit(5000),
    admin
      .from("influencer_campaigns")
      .select("tokens_used, created_at")
      .gte("created_at", sinceIso)
      .limit(2000),
    admin
      .from("whatsapp_messages")
      .select("tokens_used, created_at")
      .gte("created_at", sinceIso)
      .limit(5000),
  ]);

  const events: Array<{ created_at: string; tokens: number }> = [
    ...((agentRunsRes.data ?? []) as Array<{ created_at: string; tokens_used: unknown }>).map(
      (r) => ({
        created_at: r.created_at,
        tokens: toNum(r.tokens_used),
      }),
    ),
    ...((squadRunsRes.data ?? []) as Array<{ created_at: string; total_tokens: unknown }>).map(
      (r) => ({
        created_at: r.created_at,
        tokens: toNum(r.total_tokens),
      }),
    ),
    ...((influencerRes.data ?? []) as Array<{ created_at: string; tokens_used: unknown }>).map(
      (r) => ({
        created_at: r.created_at,
        tokens: toNum(r.tokens_used),
      }),
    ),
    ...((whatsappRes.data ?? []) as Array<{ created_at: string; tokens_used: unknown }>).map(
      (r) => ({
        created_at: r.created_at,
        tokens: toNum(r.tokens_used),
      }),
    ),
  ];

  return { ok: true, days: aggregateDailyTokenUsage(events, safeDays) };
}

export async function fetchAdminKpiSummary(
  callerUserId: string,
): Promise<{ ok: true; data: AdminKpiSummary } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  if (kpiSummaryCache && Date.now() < kpiSummaryCache.expiresAt) {
    return { ok: true, data: kpiSummaryCache.data };
  }
  if (kpiSummaryInFlight) return kpiSummaryInFlight;

  const task = computeAdminKpiSummary().finally(() => {
    kpiSummaryInFlight = null;
  });
  kpiSummaryInFlight = task;
  return task;
}

async function computeAdminKpiSummary(): Promise<
  { ok: true; data: AdminKpiSummary } | { ok: false; error: string }
> {
  const admin = createServiceClient();
  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const since30dIso = new Date(now.getTime() - 30 * dayMs).toISOString();

  const [
    profilesRes,
    reserveRes,
    teamSubsRes,
    agentRunsRes,
    squadRunsRes,
    videosRes,
    influencerRes,
    reelsRes,
    waConnRes,
    waMsgs30dRes,
    ticketsRes,
    systemEventsRes,
  ] = await Promise.all([
    admin
      .from("company_profiles")
      .select(
        "id, full_name, company_name, role, plan, subscription_status, tokens_used, tokens_limit, tokens_reserved, credits, onboarding_completed, created_at",
      )
      .limit(2000),
    admin
      .from("token_reserve")
      .select("total_tokens, updated_at")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from("user_squad_subscriptions")
      .select("squad_id, squad_name, status, price_cents")
      .limit(2000),
    admin
      .from("agent_runs")
      .select("agent_slug, status, tokens_used, created_at")
      .order("created_at", { ascending: false })
      .limit(5000),
    admin
      .from("squad_runs")
      .select("status, total_tokens, created_at")
      .order("created_at", { ascending: false })
      .limit(5000),
    admin
      .from("video_generations")
      .select("status, credits_cost, created_at")
      .order("created_at", { ascending: false })
      .limit(3000),
    admin
      .from("influencer_campaigns")
      .select("status, tokens_used, created_at")
      .order("created_at", { ascending: false })
      .limit(2000),
    admin.from("reels_projects").select("id, status, created_at").limit(2000),
    admin.from("whatsapp_connections").select("id, status").limit(1000),
    admin
      .from("whatsapp_messages")
      .select("tokens_used, created_at")
      .gte("created_at", since30dIso)
      .limit(5000),
    admin.from("support_tickets").select("id, status, priority").limit(1000),
    admin.from("system_events").select("severity, resolved").eq("resolved", false).limit(1000),
  ]);

  if (profilesRes.error) {
    console.error("[admin-kpis] profiles error:", profilesRes.error.message);
    return { ok: false, error: "Não foi possível carregar os KPIs administrativos." };
  }

  const profiles = (profilesRes.data ?? []) as Array<{
    id: string;
    full_name: string;
    company_name: string;
    role: string;
    plan: string;
    subscription_status: string;
    tokens_used: number;
    tokens_limit: number;
    tokens_reserved: number;
    credits: number;
    onboarding_completed: boolean;
    created_at: string;
  }>;

  const tickets = (ticketsRes.data ?? []) as Array<{
    id: string;
    status: "open" | "in_progress" | "resolved" | "closed";
    priority: string;
  }>;

  const baseStats = computeAdminStats(profiles, tickets, now);

  const teamSubs = (teamSubsRes.data ?? []) as Array<{
    squad_id: string;
    squad_name: string;
    status: string;
    price_cents: number;
  }>;
  const activeTeamSubsList = teamSubs.filter((s) => s.status === "active");
  const squadsMrr = Math.round(
    activeTeamSubsList.reduce((sum, s) => sum + toNum(s.price_cents), 0) / 100,
  );
  const totalMrr = baseStats.mrr + squadsMrr;
  const nonAdminCount = profiles.filter((p) => p.role !== "admin").length;
  const trialAccounts = profiles.filter((p) => p.subscription_status === "trialing").length;

  const startOfTodayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const newToday = profiles.filter(
    (p) => new Date(p.created_at).getTime() >= startOfTodayUtc,
  ).length;
  const newLast30d = profiles.filter(
    (p) => now.getTime() - new Date(p.created_at).getTime() <= 30 * dayMs,
  ).length;
  const onboardingCompleted = profiles.filter((p) => p.onboarding_completed === true).length;

  const reserveTotal = toNum((reserveRes.data as { total_tokens?: unknown } | null)?.total_tokens);
  const reservedInFlight = profiles.reduce((sum, p) => sum + toNum(p.tokens_reserved), 0);
  const reserveAvailable = Math.max(0, reserveTotal - baseStats.totalTokensUsed - reservedInFlight);
  const reserveUsedPct = safePercent(baseStats.totalTokensUsed, reserveTotal);

  const agentRuns = (agentRunsRes.data ?? []) as Array<{
    agent_slug: string;
    status: string;
    tokens_used: number;
    created_at: string;
  }>;
  const squadRuns = (squadRunsRes.data ?? []) as Array<{
    status: string;
    total_tokens: number;
    created_at: string;
  }>;
  const videos = (videosRes.data ?? []) as Array<{
    status: string;
    credits_cost: number;
    created_at: string;
  }>;
  const influencerCampaigns = (influencerRes.data ?? []) as Array<{
    status: string;
    tokens_used: number;
    created_at: string;
  }>;
  const reelsProjects = (reelsRes.data ?? []) as Array<{
    id: string;
    status: string;
    created_at: string;
  }>;
  const waConnections = (waConnRes.data ?? []) as Array<{ id: string; status: string }>;
  const waMessages30d = (waMsgs30dRes.data ?? []) as Array<{
    tokens_used: number;
    created_at: string;
  }>;
  const unresolvedEvents = (systemEventsRes.data ?? []) as Array<{
    severity: string;
    resolved: boolean;
  }>;

  const agentRuns30dList = agentRuns.filter((r) => r.created_at >= since30dIso);
  const squadRuns30dList = squadRuns.filter((r) => r.created_at >= since30dIso);
  const videos30dList = videos.filter((v) => v.created_at >= since30dIso);

  const agentCompleted = agentRuns.filter((r) => r.status === "completed").length;
  const squadCompleted = squadRuns.filter((r) => r.status === "completed").length;
  const videosCompleted = videos.filter((v) => v.status === "completed").length;
  const videoCreditsInCirculation = profiles.reduce((sum, p) => sum + toNum(p.credits), 0);
  const videoCreditsConsumed = videos
    .filter((v) => v.status === "completed")
    .reduce((sum, v) => sum + toNum(v.credits_cost), 0);

  const whatsappConnected = waConnections.filter(
    (c) => c.status === "open" || c.status === "connected",
  ).length;

  const dailyEvents: Array<{ created_at: string; tokens: number }> = [
    ...agentRuns30dList.map((r) => ({ created_at: r.created_at, tokens: toNum(r.tokens_used) })),
    ...squadRuns30dList.map((r) => ({ created_at: r.created_at, tokens: toNum(r.total_tokens) })),
    ...influencerCampaigns
      .filter((c) => c.created_at >= since30dIso)
      .map((c) => ({ created_at: c.created_at, tokens: toNum(c.tokens_used) })),
    ...waMessages30d.map((m) => ({ created_at: m.created_at, tokens: toNum(m.tokens_used) })),
  ];
  const dailyUsage30d = aggregateDailyTokenUsage(dailyEvents, 30, now);
  const tokensLast30d = dailyUsage30d.reduce((sum, d) => sum + d.tokens, 0);

  const agentMap = new Map<string, { runs: number; tokens: number }>();
  for (const run of agentRuns) {
    const slug = run.agent_slug || "desconhecido";
    const entry = agentMap.get(slug) ?? { runs: 0, tokens: 0 };
    entry.runs += 1;
    entry.tokens += toNum(run.tokens_used);
    agentMap.set(slug, entry);
  }
  const topAgents = Array.from(agentMap.entries())
    .map(([slug, val]) => ({ slug, ...val }))
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 5);

  const teamMap = new Map<string, { squadName: string; subscribers: number }>();
  for (const sub of activeTeamSubsList) {
    const entry = teamMap.get(sub.squad_id) ?? {
      squadName: sub.squad_name || sub.squad_id,
      subscribers: 0,
    };
    entry.subscribers += 1;
    teamMap.set(sub.squad_id, entry);
  }
  const topTeams = Array.from(teamMap.entries())
    .map(([squadId, val]) => ({ squadId, ...val }))
    .sort((a, b) => b.subscribers - a.subscribers)
    .slice(0, 5);

  const topAccounts = [...profiles]
    .sort((a, b) => toNum(b.tokens_used) - toNum(a.tokens_used))
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      fullName: p.full_name || "Sem nome",
      companyName: p.company_name || "—",
      plan: p.plan,
      tokensUsed: toNum(p.tokens_used),
      tokensLimit: toNum(p.tokens_limit),
      usagePct: safePercent(toNum(p.tokens_used), toNum(p.tokens_limit)),
    }));

  const highPriorityTickets = tickets.filter(
    (t) => (t.status === "open" || t.status === "in_progress") && t.priority === "high",
  ).length;
  const unresolvedErrors = unresolvedEvents.filter(
    (e) => e.severity === "error" || e.severity === "critical",
  ).length;
  const unresolvedWarnings = unresolvedEvents.filter((e) => e.severity === "warning").length;

  const totalAiOperations =
    agentRuns.length +
    squadRuns.length +
    videos.length +
    influencerCampaigns.length +
    reelsProjects.length +
    waMessages30d.length;

  const data: AdminKpiSummary = {
    generatedAt: now.toISOString(),
    finance: {
      planMrr: baseStats.mrr,
      squadsMrr,
      totalMrr,
      arr: totalMrr * 12,
      arpu: baseStats.activeSubs > 0 ? Math.round(totalMrr / baseStats.activeSubs) : 0,
      payingAccounts: baseStats.activeSubs,
      activeTeamSubs: activeTeamSubsList.length,
      trialAccounts,
      pastDueAccounts: baseStats.pastDueSubs,
      canceledAccounts: baseStats.canceledSubs,
      conversionRate: safePercent(baseStats.activeSubs, nonAdminCount),
      churnRate: baseStats.churnRate,
    },
    users: {
      total: profiles.length,
      admins: baseStats.adminCount,
      members: nonAdminCount,
      newToday,
      newLast7d: baseStats.newThisWeek,
      newLast30d,
      activeUsers: baseStats.activeUsers,
      inactiveUsers: baseStats.inactiveUsers,
      onboardingCompleted,
      onboardingRate: safePercent(onboardingCompleted, profiles.length),
    },
    tokens: {
      reserveTotal,
      reserveAvailable,
      reserveUsedPct,
      consumedTotal: baseStats.totalTokensUsed,
      allocatedTotal: baseStats.totalTokensLimit,
      reservedInFlight,
      tokensLast30d,
    },
    production: {
      totalAiOperations,
      agentRunsTotal: agentRuns.length,
      agentRuns30d: agentRuns30dList.length,
      agentSuccessRate: safePercent(agentCompleted, agentRuns.length),
      squadRunsTotal: squadRuns.length,
      squadRuns30d: squadRuns30dList.length,
      squadSuccessRate: safePercent(squadCompleted, squadRuns.length),
      videosTotal: videos.length,
      videosCompleted,
      videos30d: videos30dList.length,
      videoCreditsInCirculation,
      videoCreditsConsumed,
      influencerCampaignsTotal: influencerCampaigns.length,
      reelsProjectsTotal: reelsProjects.length,
      whatsappConnected,
      whatsappMessages30d: waMessages30d.length,
    },
    supportAndHealth: {
      openTickets: baseStats.openTickets,
      highPriorityTickets,
      resolvedTickets: baseStats.resolvedTickets,
      unresolvedErrors,
      unresolvedWarnings,
    },
    channelActivity: [
      { name: "Agentes", count: agentRuns.length },
      { name: "Times IA", count: squadRuns.length },
      { name: "Vídeos IA", count: videos.length },
      { name: "Influencer", count: influencerCampaigns.length },
      { name: "Reels", count: reelsProjects.length },
      { name: "WhatsApp 30d", count: waMessages30d.length },
    ],
    dailyUsage30d,
    topAccounts,
    topAgents,
    topTeams,
  };
  kpiSummaryCache = { data, expiresAt: Date.now() + ADMIN_SNAPSHOT_TTL_MS };
  return { ok: true, data };
}

export type AdminCustomerRow = {
  id: string;
  email: string | null;
  full_name: string;
  company_name: string;
  company_segment: string;
  company_size: string;
  company_website: string | null;
  role: "member" | "admin";
  plan: "essential" | "scale" | "enterprise";
  tokens_used: number;
  tokens_limit: number;
  tokens_reserved: number;
  credits: number;
  onboarding_completed: boolean;
  created_at: string;
  payment_provider: string | null;
  payment_customer_id: string | null;
  subscription_status: string;
  whatsapp_status: string | null;
  whatsapp_phone: string | null;
  last_sign_in_at: string | null;
  is_banned: boolean;
};

export type AdminProductionFeed = {
  videos: Array<{
    id: string;
    user_id: string;
    user_name: string;
    status: string;
    duration_seconds: number;
    credits_cost: number;
    error_message: string | null;
    video_url: string | null;
    created_at: string;
  }>;
  whatsapp: Array<{
    id: string;
    user_id: string;
    user_name: string;
    instance_name: string;
    phone_number: string | null;
    status: string;
    reply_mode: string;
    last_error: string | null;
    last_checked_at: string | null;
    connected_at: string | null;
  }>;
  reels: Array<{
    id: string;
    user_id: string;
    user_name: string;
    title: string;
    status: string;
    duration_seconds: number;
    created_at: string;
  }>;
  squadRuns: Array<{
    id: string;
    user_id: string;
    user_name: string;
    status: string;
    total_tokens: number;
    request_text: string;
    error_message: string | null;
    created_at: string;
  }>;
};

export type SafeIntegrationRow = {
  id: string;
  display_name: string;
  description: string;
  provider: string;
  is_configured: boolean;
  category: string;
  config_data: Record<string, string>;
  has_secret: boolean;
  last_tested_at: string | null;
  last_test_status: string | null;
  last_test_message: string | null;
  last_sync_at: string | null;
  environment: string | null;
  error_message: string | null;
};

function maskServerSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}

export async function fetchAdminCustomers(
  callerUserId: string,
): Promise<{ ok: true; customers: AdminCustomerRow[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const admin = createServiceClient();
  const [profilesRes, authUsersRes, waRes] = await Promise.all([
    admin
      .from("company_profiles")
      .select(
        "id, full_name, company_name, company_segment, company_size, company_website, role, plan, tokens_used, tokens_limit, tokens_reserved, credits, onboarding_completed, created_at, payment_provider, payment_customer_id, subscription_status",
      )
      .order("created_at", { ascending: false })
      .limit(1000),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }).catch(() => ({ data: { users: [] } })),
    admin
      .from("whatsapp_connections")
      .select("user_id, status, phone_number")
      .order("updated_at", { ascending: false })
      .limit(1000),
  ]);

  if (profilesRes.error) {
    return { ok: false, error: "Não foi possível carregar os clientes." };
  }

  const authInfoById = new Map<
    string,
    { email: string | null; lastSignInAt: string | null; isBanned: boolean }
  >();
  const authList = (
    authUsersRes as {
      data?: {
        users?: Array<{
          id: string;
          email?: string;
          last_sign_in_at?: string | null;
          banned_until?: string | null;
        }>;
      };
    }
  ).data?.users;
  const nowMs = Date.now();
  for (const u of authList ?? []) {
    if (!u.id) continue;
    const bannedTs = u.banned_until ? Date.parse(u.banned_until) : NaN;
    authInfoById.set(u.id, {
      email: u.email ?? null,
      lastSignInAt: u.last_sign_in_at ?? null,
      isBanned: Number.isFinite(bannedTs) && bannedTs > nowMs,
    });
  }

  const waByUser = new Map<string, { status: string; phone: string | null }>();
  for (const w of (waRes.data ?? []) as Array<{
    user_id: string;
    status: string;
    phone_number: string | null;
  }>) {
    if (!waByUser.has(w.user_id)) {
      waByUser.set(w.user_id, { status: w.status, phone: w.phone_number });
    }
  }

  const customers: AdminCustomerRow[] = (
    (profilesRes.data ?? []) as Array<Record<string, unknown>>
  ).map((r) => {
    const id = String(r.id);
    const wa = waByUser.get(id);
    const authInfo = authInfoById.get(id);
    return {
      id,
      email: authInfo?.email ?? null,
      full_name: String(r.full_name ?? "Sem nome"),
      company_name: String(r.company_name ?? ""),
      company_segment: String(r.company_segment ?? ""),
      company_size: String(r.company_size ?? ""),
      company_website: typeof r.company_website === "string" ? r.company_website : null,
      role: r.role === "admin" ? "admin" : "member",
      plan:
        r.plan === "enterprise" || r.plan === "scale" || r.plan === "essential"
          ? r.plan
          : "essential",
      tokens_used: toNum(r.tokens_used),
      tokens_limit: toNum(r.tokens_limit),
      tokens_reserved: toNum(r.tokens_reserved),
      credits: toNum(r.credits),
      onboarding_completed: r.onboarding_completed === true,
      created_at: String(r.created_at ?? ""),
      payment_provider: typeof r.payment_provider === "string" ? r.payment_provider : null,
      payment_customer_id: typeof r.payment_customer_id === "string" ? r.payment_customer_id : null,
      subscription_status: String(r.subscription_status ?? "none"),
      whatsapp_status: wa?.status ?? null,
      whatsapp_phone: wa?.phone ?? null,
      last_sign_in_at: authInfo?.lastSignInAt ?? null,
      is_banned: authInfo?.isBanned ?? false,
    };
  });

  return { ok: true, customers };
}

export async function adjustAdminVideoCredits(
  callerUserId: string,
  targetUserId: string,
  delta: number,
): Promise<{ ok: true; newCredits: number } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const admin = createServiceClient();
  const { data: profile, error: lookupErr } = await admin
    .from("company_profiles")
    .select("credits")
    .eq("id", targetUserId)
    .single();

  if (lookupErr || !profile) {
    return { ok: false, error: "Conta não encontrada." };
  }

  const nextCredits = Math.max(0, toNum(profile.credits) + delta);
  const { error: updErr } = await admin
    .from("company_profiles")
    .update({ credits: nextCredits })
    .eq("id", targetUserId);

  if (updErr) {
    return { ok: false, error: "Não foi possível atualizar os créditos de vídeo." };
  }

  const sign = delta >= 0 ? `+${delta}` : String(delta);
  await admin.from("subscription_events").insert({
    profile_id: targetUserId,
    actor_id: callerUserId,
    event: "admin_video_credits_adjusted",
    detail: `${sign} créditos de vídeo ajustados pelo admin (saldo: ${nextCredits})`,
  });

  invalidateAdminDashboardCache();
  return { ok: true, newCredits: nextCredits };
}

export async function fetchAdminProductionFeed(
  callerUserId: string,
): Promise<{ ok: true; data: AdminProductionFeed } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const admin = createServiceClient();
  const [profilesRes, videosRes, waRes, reelsRes, squadRes] = await Promise.all([
    admin.from("company_profiles").select("id, full_name, company_name").limit(1000),
    admin
      .from("video_generations")
      .select(
        "id, user_id, status, duration_seconds, credits_cost, error_message, video_url, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("whatsapp_connections")
      .select(
        "id, user_id, instance_name, phone_number, status, reply_mode, last_error, last_checked_at, connected_at",
      )
      .order("updated_at", { ascending: false })
      .limit(50),
    admin
      .from("reels_projects")
      .select("id, user_id, title, status, duration_seconds, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("squad_runs")
      .select("id, user_id, status, total_tokens, request_text, error_message, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const nameByUser = new Map<string, string>();
  for (const p of (profilesRes.data ?? []) as Array<{
    id: string;
    full_name: string | null;
    company_name: string | null;
  }>) {
    nameByUser.set(p.id, p.full_name || p.company_name || "Cliente");
  }

  return {
    ok: true,
    data: {
      videos: ((videosRes.data ?? []) as Array<Record<string, unknown>>).map((v) => ({
        id: String(v.id),
        user_id: String(v.user_id),
        user_name: nameByUser.get(String(v.user_id)) ?? "Cliente",
        status: String(v.status ?? "unknown"),
        duration_seconds: toNum(v.duration_seconds),
        credits_cost: toNum(v.credits_cost),
        error_message: typeof v.error_message === "string" ? v.error_message : null,
        video_url: typeof v.video_url === "string" ? v.video_url : null,
        created_at: String(v.created_at ?? ""),
      })),
      whatsapp: ((waRes.data ?? []) as Array<Record<string, unknown>>).map((w) => ({
        id: String(w.id),
        user_id: String(w.user_id),
        user_name: nameByUser.get(String(w.user_id)) ?? "Cliente",
        instance_name: String(w.instance_name ?? ""),
        phone_number: typeof w.phone_number === "string" ? w.phone_number : null,
        status: String(w.status ?? "disconnected"),
        reply_mode: String(w.reply_mode ?? "manual"),
        last_error: typeof w.last_error === "string" ? w.last_error : null,
        last_checked_at: typeof w.last_checked_at === "string" ? w.last_checked_at : null,
        connected_at: typeof w.connected_at === "string" ? w.connected_at : null,
      })),
      reels: ((reelsRes.data ?? []) as Array<Record<string, unknown>>).map((r) => ({
        id: String(r.id),
        user_id: String(r.user_id),
        user_name: nameByUser.get(String(r.user_id)) ?? "Cliente",
        title: String(r.title ?? "Sem título"),
        status: String(r.status ?? "draft"),
        duration_seconds: toNum(r.duration_seconds),
        created_at: String(r.created_at ?? ""),
      })),
      squadRuns: ((squadRes.data ?? []) as Array<Record<string, unknown>>).map((s) => ({
        id: String(s.id),
        user_id: String(s.user_id),
        user_name: nameByUser.get(String(s.user_id)) ?? "Cliente",
        status: String(s.status ?? "unknown"),
        total_tokens: toNum(s.total_tokens),
        request_text: String(s.request_text ?? ""),
        error_message: typeof s.error_message === "string" ? s.error_message : null,
        created_at: String(s.created_at ?? ""),
      })),
    },
  };
}

/** Returns integration rows with all secret values masked server-side so raw keys never leave the backend. */
export async function fetchAdminIntegrationsSafe(
  callerUserId: string,
): Promise<{ ok: true; integrations: SafeIntegrationRow[] } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const admin = createServiceClient();
  const { data, error } = await admin
    .from("api_keys_config")
    .select(
      "id, display_name, description, provider, is_configured, category, config_data, has_secret, last_tested_at, last_test_status, last_test_message, last_sync_at, environment, error_message",
    );

  if (error) {
    return { ok: false, error: "Não foi possível carregar as integrações." };
  }

  const integrations: SafeIntegrationRow[] = ((data ?? []) as Array<Record<string, unknown>>).map(
    (row) => {
      const rawCfg =
        row.config_data && typeof row.config_data === "object" && !Array.isArray(row.config_data)
          ? (row.config_data as Record<string, unknown>)
          : {};
      const safeCfg: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawCfg)) {
        if (typeof v !== "string") continue;
        safeCfg[k] = /key|secret|token|password/i.test(k) ? maskServerSecret(v) : v;
      }
      return {
        id: String(row.id),
        display_name: String(row.display_name ?? ""),
        description: String(row.description ?? ""),
        provider: String(row.provider ?? ""),
        is_configured: Boolean(row.is_configured),
        category: String(row.category ?? ""),
        config_data: safeCfg,
        has_secret: Boolean(row.has_secret),
        last_tested_at: typeof row.last_tested_at === "string" ? row.last_tested_at : null,
        last_test_status: typeof row.last_test_status === "string" ? row.last_test_status : null,
        last_test_message: typeof row.last_test_message === "string" ? row.last_test_message : null,
        last_sync_at: typeof row.last_sync_at === "string" ? row.last_sync_at : null,
        environment: typeof row.environment === "string" ? row.environment : null,
        error_message: typeof row.error_message === "string" ? row.error_message : null,
      };
    },
  );

  return { ok: true, integrations };
}

/**
 * Admin-only: promotes or demotes a user via the protected `user_roles` table.
 * Prevents self-demotion and removing the last remaining admin.
 */
export async function setAdminUserRole(
  callerUserId: string,
  targetUserId: string,
  makeAdmin: boolean,
): Promise<{ ok: true; role: "admin" | "member" } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const admin = createServiceClient();

  if (!makeAdmin) {
    if (callerUserId === targetUserId) {
      return { ok: false, error: "Você não pode revogar seu próprio acesso de administrador." };
    }
    const { data: admins, error: countErr } = await admin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    if (countErr) return { ok: false, error: "Erro ao verificar administradores ativos." };
    const uniqueAdmins = new Set((admins ?? []).map((r: { user_id: string }) => r.user_id));
    if (uniqueAdmins.size <= 1 && uniqueAdmins.has(targetUserId)) {
      return { ok: false, error: "Não é possível revogar o único administrador restante." };
    }
    const { error: delErr } = await admin
      .from("user_roles")
      .delete()
      .eq("user_id", targetUserId)
      .eq("role", "admin");
    if (delErr) return { ok: false, error: "Não foi possível revogar a permissão de admin." };
  } else {
    const { error: insErr } = await admin
      .from("user_roles")
      .upsert({ user_id: targetUserId, role: "admin" }, { onConflict: "user_id,role" });
    if (insErr) return { ok: false, error: "Não foi possível promover a conta a admin." };
  }

  try {
    await admin.from("audit_logs").insert({
      profile_id: targetUserId,
      actor_id: callerUserId,
      event: makeAdmin ? "admin_promoted" : "admin_demoted",
      detail: makeAdmin
        ? "Conta promovida a administrador via user_roles."
        : "Permissão de administrador revogada via user_roles.",
    });
  } catch {
    // non-blocking audit log
  }

  invalidateAdminDashboardCache({ userId: targetUserId });
  return { ok: true, role: makeAdmin ? "admin" : "member" };
}

/** Admin-only: edits customer profile fields (name, company, segment) and logs audit trail. */
export async function updateAdminCustomerProfile(
  callerUserId: string,
  input: {
    targetUserId: string;
    fullName: string;
    companyName: string;
    companySegment: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const admin = createServiceClient();
  const { error } = await admin
    .from("company_profiles")
    .update({
      full_name: input.fullName.trim(),
      company_name: input.companyName.trim(),
      company_segment: input.companySegment.trim(),
    })
    .eq("id", input.targetUserId);
  if (error) return { ok: false, error: "Não foi possível atualizar os dados cadastrais." };

  try {
    await admin.from("audit_logs").insert({
      profile_id: input.targetUserId,
      actor_id: callerUserId,
      event: "admin_profile_updated",
      detail: `Dados atualizados: ${input.fullName.trim()} / ${input.companyName.trim() || "—"}.`,
    });
  } catch {
    // non-blocking audit log
  }
  invalidateAdminDashboardCache();
  return { ok: true };
}

/** Admin-only: suspends (bans) or reactivates a customer account in Supabase Auth. */
export async function setAdminCustomerSuspension(
  callerUserId: string,
  targetUserId: string,
  suspended: boolean,
): Promise<{ ok: true; suspended: boolean } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  if (callerUserId === targetUserId) {
    return { ok: false, error: "Você não pode suspender sua própria conta." };
  }
  if (suspended && (await requireAdminRole(targetUserId))) {
    return { ok: false, error: "Revogue o papel de administrador antes de suspender esta conta." };
  }

  const admin = createServiceClient();
  const { error } = await admin.auth.admin.updateUserById(targetUserId, {
    ban_duration: suspended ? "876000h" : "none",
  });
  if (error) {
    return { ok: false, error: `Falha ao atualizar status da conta: ${error.message}` };
  }

  try {
    await admin.from("audit_logs").insert({
      profile_id: targetUserId,
      actor_id: callerUserId,
      event: suspended ? "admin_account_suspended" : "admin_account_reactivated",
      detail: suspended
        ? "Conta suspensa (bloqueada no Auth) pelo administrador."
        : "Conta reativada (desbloqueada no Auth) pelo administrador.",
    });
  } catch {
    // non-blocking audit log
  }

  invalidateAdminDashboardCache();
  return { ok: true, suspended };
}

/** Admin-only: generates a secure Supabase password recovery link for the customer. */
export async function sendAdminCustomerPasswordReset(
  callerUserId: string,
  targetUserId: string,
  email: string,
): Promise<{ ok: true; recoveryLink: string } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  const admin = createServiceClient();
  const { data, error } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: email.trim(),
  });
  if (error || !data?.properties?.action_link) {
    return { ok: false, error: error?.message || "Não foi possível gerar link de redefinição." };
  }

  try {
    await admin.from("audit_logs").insert({
      profile_id: targetUserId,
      actor_id: callerUserId,
      event: "admin_password_reset_generated",
      detail: `Link de recuperação de senha gerado para ${email.trim()}.`,
    });
  } catch {
    // non-blocking audit log
  }

  return { ok: true, recoveryLink: data.properties.action_link };
}

/** Admin-only: permanently deletes a non-admin customer account from Supabase Auth. */
export async function deleteAdminCustomerAccount(
  callerUserId: string,
  targetUserId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }
  if (callerUserId === targetUserId) {
    return { ok: false, error: "Você não pode excluir sua própria conta." };
  }
  if (await requireAdminRole(targetUserId)) {
    return { ok: false, error: "Revogue o papel de administrador antes de excluir esta conta." };
  }

  const admin = createServiceClient();
  try {
    await admin.from("audit_logs").insert({
      profile_id: callerUserId,
      actor_id: callerUserId,
      event: "admin_account_deleted",
      detail: `Conta ${targetUserId} excluída permanentemente pelo administrador.`,
    });
  } catch {
    // non-blocking audit log
  }

  const { error } = await admin.auth.admin.deleteUser(targetUserId);
  if (error) {
    return { ok: false, error: `Falha ao excluir conta: ${error.message}` };
  }
  invalidateAdminDashboardCache({ userId: targetUserId });
  return { ok: true };
}


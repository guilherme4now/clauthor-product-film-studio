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

export async function fetchAdminTokenOverview(
  callerUserId: string,
): Promise<{ ok: true; data: AdminTokenOverview } | { ok: false; error: string }> {
  if (!(await requireAdminRole(callerUserId))) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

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

  return {
    ok: true,
    data: {
      reserve_total: reserveTotal,
      reserve_updated_at: reserveUpdatedAt,
      consumed_total: consumedTotal,
      allocated_total: allocatedTotal,
      reserved_in_flight: reservedInFlight,
      available,
      user_count: users.length,
      total_video_credits: totalVideoCredits,
      users,
    },
  };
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

  return {
    ok: true,
    data: {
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
    },
  };
}

export type AdminTabKey =
  | "dashboard"
  | "growth"
  | "modules"
  | "accounts"
  | "pricing"
  | "tokens"
  | "production"
  | "albums"
  | "branding_studio"
  | "references"
  | "times"
  | "site_settings"
  | "apis"
  | "support"
  | "monitoring"
  | "audit"
  | "assistant";

export const VALID_ADMIN_TABS: readonly AdminTabKey[] = [
  "dashboard",
  "growth",
  "modules",
  "accounts",
  "pricing",
  "tokens",
  "production",
  "albums",
  "branding_studio",
  "references",
  "times",
  "site_settings",
  "apis",
  "support",
  "monitoring",
  "audit",
  "assistant",
];

const LEGACY_TAB_MAP: Record<string, AdminTabKey> = {
  subs: "accounts",
  payments: "pricing",
  agents: "times",
};

export const PLAN_PRICE: Record<string, number> = {
  essential: 97,
  scale: 197,
  enterprise: 497,
};

export const SINGLE_ALBUM_PRICE_BRL = 50;

export type AdminAccountMetricRow = {
  id: string;
  role: "member" | "admin" | string;
  plan: string;
  tokens_used: number;
  tokens_limit: number;
  created_at: string;
  subscription_status: string;
  payment_provider?: string | null;
};

/**
 * Identifies customers who purchased a one-time R$ 50 album via Mercado Pago
 * (their base `plan` column remains `essential`, so they must never be billed as R$ 97/mo).
 */
export function isSingleAlbumPurchase(
  row: Pick<AdminAccountMetricRow, "plan" | "payment_provider">,
): boolean {
  return row.payment_provider === "mercadopago" && row.plan === "essential";
}

export type PlanPriceOverrides = {
  planPrices?: Record<string, number>;
  singleAlbumPriceBrl?: number;
};

/** Resolves the real BRL value for an active paying account (uses live Admin catalog prices when provided). */
export function resolveAccountRevenueBrl(
  row: Pick<AdminAccountMetricRow, "plan" | "payment_provider">,
  overrides?: PlanPriceOverrides,
): number {
  if (isSingleAlbumPurchase(row)) {
    return overrides?.singleAlbumPriceBrl ?? SINGLE_ALBUM_PRICE_BRL;
  }
  if (overrides?.planPrices && row.plan in overrides.planPrices) {
    return overrides.planPrices[row.plan] ?? 0;
  }
  return PLAN_PRICE[row.plan] || 0;
}

export type AdminSupportTicketStatus = "open" | "in_progress" | "resolved" | "closed";

export type AdminTicketMetricRow = {
  id: string;
  status: AdminSupportTicketStatus;
};

/** Resolves the active admin tab from URL `?tab=`, mapping legacy tabs cleanly. */
export function resolveAdminTab(tabParam: string | null | undefined): AdminTabKey {
  if (!tabParam) return "dashboard";
  if (tabParam in LEGACY_TAB_MAP) return LEGACY_TAB_MAP[tabParam]!;
  return VALID_ADMIN_TABS.includes(tabParam as AdminTabKey)
    ? (tabParam as AdminTabKey)
    : "dashboard";
}

/**
 * Single source of truth for whether an account counts as an active paying subscription.
 * Excludes admins, canceled/past_due accounts, and free/unsubscribed essential accounts.
 */
export function isActivePayingAccount(
  row: Pick<AdminAccountMetricRow, "role" | "plan" | "subscription_status">,
): boolean {
  if (row.role === "admin") return false;
  if (row.subscription_status === "active") return true;
  if (row.subscription_status === "none" && row.plan !== "essential") return true;
  return false;
}

export function computeAdminStats(
  rows: readonly AdminAccountMetricRow[],
  supportTickets: readonly AdminTicketMetricRow[],
  now: Date = new Date(),
  priceOverrides?: PlanPriceOverrides,
) {
  const count = (predicate: (r: AdminAccountMetricRow) => boolean) =>
    rows.reduce((n, r) => (predicate(r) ? n + 1 : n), 0);
  const ticketCount = (predicate: (t: AdminTicketMetricRow) => boolean) =>
    supportTickets.reduce((n, t) => (predicate(t) ? n + 1 : n), 0);

  const payingRows = rows.filter(isActivePayingAccount);
  const mrr = payingRows.reduce((sum, r) => sum + resolveAccountRevenueBrl(r, priceOverrides), 0);
  const canceledSubs = count((r) => r.subscription_status === "canceled");
  const sameMonth = (d: Date) =>
    d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();

  return {
    adminCount: count((r) => r.role === "admin"),
    enterpriseCount: count((r) => r.plan === "enterprise"),
    scaleCount: count((r) => r.plan === "scale"),
    essentialCount: count((r) => r.plan === "essential"),
    totalTokensUsed: rows.reduce((sum, r) => sum + r.tokens_used, 0),
    totalTokensLimit: rows.reduce((sum, r) => sum + r.tokens_limit, 0),
    mrr,
    arr: mrr * 12,
    arpu: payingRows.length > 0 ? Math.round(mrr / payingRows.length) : 0,
    churnRate: rows.length > 0 ? ((canceledSubs / rows.length) * 100).toFixed(1) : "0",
    openTickets: ticketCount((t) => t.status === "open" || t.status === "in_progress"),
    resolvedTickets: ticketCount((t) => t.status === "resolved" || t.status === "closed"),
    activeSubs: payingRows.length,
    canceledSubs,
    pastDueSubs: count((r) => r.subscription_status === "past_due"),
    newThisMonth: count((r) => sameMonth(new Date(r.created_at))),
    newThisWeek: count(
      (r) => (now.getTime() - new Date(r.created_at).getTime()) / (1000 * 60 * 60 * 24) <= 7,
    ),
    activeUsers: count((r) => r.tokens_used > 0),
    inactiveUsers: count((r) => r.tokens_used === 0),
  };
}

export function computeRevenueTrend(
  rows: readonly AdminAccountMetricRow[],
  now: Date = new Date(),
  priceOverrides?: PlanPriceOverrides,
): Array<{ month: string; mrr: number; users: number }> {
  const monthNames = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];
  const points: Array<{ month: string; mrr: number; users: number }> = [];

  for (let offset = 5; offset >= 0; offset--) {
    const target = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const endOfMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0, 23, 59, 59, 999);
    const upToMonth = rows.filter((r) => new Date(r.created_at) <= endOfMonth);
    const payingUpToMonth = upToMonth.filter(isActivePayingAccount);

    points.push({
      month: `${monthNames[target.getMonth()]}/${String(target.getFullYear()).slice(-2)}`,
      mrr: payingUpToMonth.reduce((sum, r) => sum + resolveAccountRevenueBrl(r, priceOverrides), 0),
      users: upToMonth.length,
    });
  }

  return points;
}

/**
 * Resolves the status that will both be displayed in the support dropdown and sent
 * when replying to a ticket, preventing resolved/closed tickets from reopening silently.
 */
export function resolveTicketReplyStatus(
  ticket: Pick<AdminTicketMetricRow, "id" | "status">,
  selectedStatuses: Record<string, AdminSupportTicketStatus>,
): AdminSupportTicketStatus {
  return selectedStatuses[ticket.id] ?? (ticket.status === "open" ? "in_progress" : ticket.status);
}

export function computeCampaignSegmentCounts(
  rows: ReadonlyArray<{ plan: string; subscription_status: string }>,
): Record<string, number> {
  return {
    all: rows.length,
    active: rows.filter((r) => r.subscription_status === "active").length,
    past_due: rows.filter((r) => r.subscription_status === "past_due").length,
    canceled: rows.filter((r) => r.subscription_status === "canceled").length,
    trial: rows.filter((r) => r.subscription_status === "trialing").length,
    essential: rows.filter((r) => r.plan === "essential").length,
    scale: rows.filter((r) => r.plan === "scale").length,
    enterprise: rows.filter((r) => r.plan === "enterprise").length,
  };
}

export type DailyTokenPoint = { day: string; tokens: number; runs: number };

/** Safely computes rounded percentage (0..100). */
export function safePercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((numerator / denominator) * 100)));
}

/** Builds a dense UTC day-by-day series of token usage and execution counts. */
export function aggregateDailyTokenUsage(
  events: ReadonlyArray<{ created_at: string; tokens: number }>,
  days = 30,
  now: Date = new Date(),
): DailyTokenPoint[] {
  const safeDays = Math.max(1, Math.min(90, Math.floor(days)));
  const buckets = new Map<string, { tokens: number; runs: number }>();

  for (let offset = safeDays - 1; offset >= 0; offset--) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset),
    );
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, { tokens: 0, runs: 0 });
  }

  for (const evt of events) {
    if (!evt.created_at) continue;
    const key = evt.created_at.slice(0, 10);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    const tokens = Number(evt.tokens) || 0;
    bucket.tokens += Math.max(0, tokens);
    bucket.runs += 1;
  }

  return Array.from(buckets.entries()).map(([day, val]) => ({
    day,
    tokens: val.tokens,
    runs: val.runs,
  }));
}

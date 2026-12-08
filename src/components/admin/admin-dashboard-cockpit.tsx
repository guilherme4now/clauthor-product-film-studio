import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CreditCard,
  DollarSign,
  Gauge,
  Sparkles,
  Ticket,
  TrendingUp,
  Users,
} from "lucide-react";
import type { AdminKpiSummary } from "@/lib/admin/admin-dashboard.server";
import type { AdminTabKey } from "@/lib/admin/admin-metrics";
import { tokensToWords } from "@/lib/token-display";

const EASE_TECH: [number, number, number, number] = [0.22, 1, 0.36, 1];

const PALETTE = {
  crimson: "#FF2E50",
  emerald: "#10B981",
  cyan: "#22D3EE",
  sky: "#38BDF8",
  amber: "#F59E0B",
  teal: "#14B8A6",
  slate: "#64748B",
};

const TOOLTIP_STYLE = {
  background: "rgba(9, 10, 15, 0.94)",
  border: "1px solid rgba(255, 255, 255, 0.14)",
  borderRadius: 12,
  fontSize: 11.5,
  color: "#F5F5F7",
  backdropFilter: "blur(16px)",
  boxShadow: "0 18px 40px rgba(0, 0, 0, 0.55)",
};

const formatDay = (isoDay: string) => {
  const [, month, day] = isoDay.split("-");
  return day && month ? `${day}/${month}` : isoDay;
};

/** Pure animated SVG mini-sparkline for executive KPI cards */
function MiniSparkline({
  values,
  color,
  reducedMotion,
}: {
  values: number[];
  color: string;
  reducedMotion: boolean | null;
}) {
  const safe = values.length >= 2 ? values : [0, 1, 0.6, 1.2, 1.1, 1.5];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const range = Math.max(1, max - min);
  const w = 88;
  const h = 24;
  const points = safe.map((v, i) => {
    const x = (i / (safe.length - 1)) * w;
    const y = h - 3 - ((v - min) / range) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const d = `M ${points.join(" L ")}`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible opacity-90" aria-hidden="true">
      <motion.path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reducedMotion ? false : { pathLength: 0, opacity: 0.2 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.95, ease: EASE_TECH }}
      />
    </svg>
  );
}

/** Pure animated SVG Radial Telemetry Ring */
function RadialTelemetryGauge({
  label,
  pct,
  sublabel,
  color,
  reducedMotion,
}: {
  label: string;
  pct: number;
  sublabel: string;
  color: string;
  reducedMotion: boolean | null;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const r = 24;
  const c = 2 * Math.PI * r;
  const targetOffset = c - (clamped / 100) * c;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
      <div className="relative h-14 w-14 shrink-0">
        <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
          <circle cx="30" cy="30" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
          <motion.circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={c}
            initial={reducedMotion ? false : { strokeDashoffset: c }}
            animate={{ strokeDashoffset: targetOffset }}
            transition={{ duration: 1.05, ease: EASE_TECH }}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-bold text-white tabular-nums">
          {clamped}%
        </span>
      </div>
      <div className="min-w-0">
        <span className="block text-[11px] font-semibold text-white">{label}</span>
        <span className="mt-0.5 block truncate text-[10.5px] text-zinc-400">{sublabel}</span>
      </div>
    </div>
  );
}

type Props = {
  kpiSummary: AdminKpiSummary | null;
  fallbackStats: {
    mrr: number;
    arr: number;
    arpu: number;
    activeSubs: number;
    pastDueSubs: number;
    canceledSubs: number;
    churnRate: string;
    totalUsers: number;
    newThisWeek: number;
    newThisMonth: number;
    totalTokensUsed: number;
    totalTokensLimit: number;
    openTickets: number;
    essentialCount: number;
    scaleCount: number;
    enterpriseCount: number;
  };
  revenueTrend: Array<{ month: string; mrr: number; users: number }>;
  onNavigateTab: (tab: AdminTabKey) => void;
  onSelectCustomerId: (id: string) => void;
};

export function AdminDashboardCockpit({
  kpiSummary,
  fallbackStats,
  revenueTrend,
  onNavigateTab,
  onSelectCustomerId,
}: Props) {
  const prefersReducedMotion = useReducedMotion();
  const [leftTab, setLeftTab] = useState<"mrr" | "tokens" | "users">("mrr");
  const [rightTab, setRightTab] = useState<"mix" | "accounts" | "agents">("mix");

  const totalMrr = kpiSummary?.finance.totalMrr ?? fallbackStats.mrr;
  const planMrr = kpiSummary?.finance.planMrr ?? fallbackStats.mrr;
  const squadsMrr = kpiSummary?.finance.squadsMrr ?? 0;
  const totalArr = kpiSummary?.finance.arr ?? fallbackStats.arr;
  const displayArpu = kpiSummary?.finance.arpu ?? fallbackStats.arpu;
  const activeSubs = kpiSummary?.finance.payingAccounts ?? fallbackStats.activeSubs;
  const activeTeamSubs = kpiSummary?.finance.activeTeamSubs ?? 0;
  const conversionRate = kpiSummary?.finance.conversionRate ?? 0;
  const churnRate = kpiSummary?.finance.churnRate ?? fallbackStats.churnRate;

  const totalUsers = kpiSummary?.users.total ?? fallbackStats.totalUsers;
  const newToday = kpiSummary?.users.newToday ?? 0;
  const new7d = kpiSummary?.users.newLast7d ?? fallbackStats.newThisWeek;
  const onboardingRate = kpiSummary?.users.onboardingRate ?? 0;

  const reserveTotal = kpiSummary?.tokens.reserveTotal ?? 0;
  const reserveAvailable = kpiSummary?.tokens.reserveAvailable ?? 0;
  const reserveUsedPct = kpiSummary?.tokens.reserveUsedPct ?? 0;
  const tokensLast30d = kpiSummary?.tokens.tokensLast30d ?? 0;

  const prod = kpiSummary?.production;
  const health = kpiSummary?.supportAndHealth;
  const openTickets = health?.openTickets ?? fallbackStats.openTickets;
  const unresolvedErrors = health?.unresolvedErrors ?? 0;

  const planDistribution = [
    { name: "Essencial", value: fallbackStats.essentialCount, fill: PALETTE.sky },
    { name: "Escala", value: fallbackStats.scaleCount, fill: PALETTE.emerald },
    { name: "Enterprise", value: fallbackStats.enterpriseCount, fill: PALETTE.crimson },
  ];

  const channelActivity = kpiSummary?.channelActivity ?? [];
  const maxChannel = Math.max(1, ...channelActivity.map((c) => c.count));
  const dailyUsage = kpiSummary?.dailyUsage30d ?? [];

  const mrrSpark = revenueTrend.map((r) => r.mrr);
  const usersSpark = revenueTrend.map((r) => r.users);
  const tokenSpark = dailyUsage.slice(-10).map((d) => d.tokens);

  const kpiCards = [
    {
      key: "mrr",
      label: "MRR Total",
      value: `R$ ${totalMrr.toLocaleString("pt-BR")}`,
      sub: `ARR R$ ${totalArr.toLocaleString("pt-BR")} · Times R$ ${squadsMrr.toLocaleString("pt-BR")}`,
      accent: PALETTE.crimson,
      icon: DollarSign,
      spark: mrrSpark,
      highlight: true,
      onClick: () => onNavigateTab("accounts"),
    },
    {
      key: "users",
      label: "Clientes",
      value: totalUsers.toLocaleString("pt-BR"),
      sub: `+${newToday} hoje · +${new7d} (7d) · ${onboardingRate}% ativados`,
      accent: PALETTE.cyan,
      icon: Users,
      spark: usersSpark,
      onClick: () => onNavigateTab("accounts"),
    },
    {
      key: "subs",
      label: "Assinaturas Ativas",
      value: String(activeSubs),
      sub: `${activeTeamSubs} times · conv. ${conversionRate}% · churn ${churnRate}%`,
      accent: PALETTE.emerald,
      icon: CreditCard,
      spark: [Math.max(0, activeSubs - 3), Math.max(0, activeSubs - 2), Math.max(0, activeSubs - 1), activeSubs],
      onClick: () => onNavigateTab("accounts"),
    },
    {
      key: "ai",
      label: "Operações de IA",
      value: (prod?.totalAiOperations ?? 0).toLocaleString("pt-BR"),
      sub: `${prod?.agentRunsTotal ?? 0} agentes · ${prod?.squadRunsTotal ?? 0} times · ${prod?.videosTotal ?? 0} vídeos`,
      accent: PALETTE.amber,
      icon: Sparkles,
      spark: tokenSpark,
      onClick: () => onNavigateTab("production"),
    },
    {
      key: "tokens",
      label: "Reserva de Tokens",
      value:
        reserveTotal > 0
          ? reserveAvailable.toLocaleString("pt-BR")
          : tokensToWords(fallbackStats.totalTokensUsed),
      sub:
        reserveTotal > 0
          ? `${reserveUsedPct}% usados · 30d: ${tokensLast30d.toLocaleString("pt-BR")}`
          : "palavras · configurar teto global",
      accent: PALETTE.teal,
      icon: Gauge,
      spark: tokenSpark,
      onClick: () => onNavigateTab("tokens"),
    },
    {
      key: "health",
      label: "Suporte & Saúde",
      value: `${openTickets} / ${unresolvedErrors}`,
      sub: `${openTickets} chamados · ${unresolvedErrors} erros · ${health?.unresolvedWarnings ?? 0} avisos`,
      accent: unresolvedErrors > 0 ? PALETTE.crimson : PALETTE.emerald,
      icon: unresolvedErrors > 0 ? AlertTriangle : Ticket,
      spark: [0, unresolvedErrors, openTickets, Math.max(0, openTickets - 1)],
      onClick: () => onNavigateTab(unresolvedErrors > 0 ? "monitoring" : "support"),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Live Command Center Telemetry Header */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EASE_TECH }}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#08090D] px-4 py-3 text-xs text-zinc-300 shadow-[0_12px_40px_rgba(0,0,0,0.35)]"
      >
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                unresolvedErrors > 0 ? "bg-rose-500" : "bg-emerald-400"
              }`}
            />
            <span
              className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                unresolvedErrors > 0 ? "bg-rose-500" : "bg-emerald-400"
              }`}
            />
          </span>
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
            Telemetria ao vivo
          </span>
          <span className="hidden text-zinc-600 sm:inline">·</span>
          <span className="hidden text-[11px] text-zinc-400 sm:inline">
            {unresolvedErrors > 0
              ? `${unresolvedErrors} incidente(s) requerem atenção`
              : "Todos os motores e pipelines operacionais"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-zinc-200">
            <Activity className="h-3 w-3 text-cyan-400" />
            ARPU R$ {displayArpu.toLocaleString("pt-BR")}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-zinc-200">
            <TrendingUp className="h-3 w-3 text-emerald-400" />
            Conv. {conversionRate}%
          </span>
        </div>
      </motion.div>

      {/* Row 1: 6 Animated Obsidian Glass KPI Cards with Sparklines */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.button
              key={card.key}
              type="button"
              onClick={card.onClick}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: idx * 0.045, ease: EASE_TECH }}
              whileHover={prefersReducedMotion ? undefined : { y: -2 }}
              className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition-colors ${
                card.highlight
                  ? "border-rose-500/30 bg-gradient-to-b from-[#13090E] to-[#08090D]"
                  : "border-white/[0.08] bg-[#08090D] hover:border-white/20"
              }`}
            >
              {/* Subtle top specular hairline */}
              <span
                className="pointer-events-none absolute inset-x-4 top-0 h-[1px] opacity-65 transition-opacity group-hover:opacity-100"
                style={{
                  background: `linear-gradient(90deg, transparent, ${card.accent}, transparent)`,
                }}
              />

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  {card.label}
                </span>
                <span
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg"
                  style={{ background: `${card.accent}22`, color: card.accent }}
                >
                  <Icon size={13} />
                </span>
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <strong className="font-[family-name:var(--font-sora)] text-xl font-semibold tracking-[-0.03em] text-white tabular-nums">
                  {card.value}
                </strong>
                <MiniSparkline
                  values={card.spark}
                  color={card.accent}
                  reducedMotion={prefersReducedMotion}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-1 text-[10.5px] text-zinc-400">
                <span className="truncate">{card.sub}</span>
                <ArrowUpRight className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Row 2: Main Interactive Telemetry Charts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left Main Chart Panel */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15, ease: EASE_TECH }}
          className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#08090D] p-5 xl:col-span-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div>
              <h2 className="font-[family-name:var(--font-sora)] text-base font-semibold tracking-[-0.02em] text-white">
                {leftTab === "mrr"
                  ? "Evolução da Receita Recorrente (MRR)"
                  : leftTab === "tokens"
                    ? "Consumo Diário de Tokens (30 dias)"
                    : "Crescimento de Clientes (6 meses)"}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {leftTab === "mrr"
                  ? `Planos ativos R$ ${planMrr.toLocaleString("pt-BR")}/mês · Times R$ ${squadsMrr.toLocaleString("pt-BR")}/mês`
                  : leftTab === "tokens"
                    ? `${tokensLast30d.toLocaleString("pt-BR")} tokens consumidos nos últimos 30 dias`
                    : `${totalUsers.toLocaleString("pt-BR")} contas acumuladas na plataforma`}
              </p>
            </div>

            {/* Spring-animated segmented switcher */}
            <div
              className="inline-flex rounded-full border border-white/10 bg-black/50 p-1"
              role="tablist"
              aria-label="Selecionar gráfico principal"
            >
              {(
                [
                  { id: "mrr", label: "Receita MRR" },
                  { id: "tokens", label: "Tokens 30d" },
                  { id: "users", label: "Clientes 6m" },
                ] as const
              ).map((tab) => {
                const active = leftTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setLeftTab(tab.id)}
                    className={`relative rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      active ? "text-[#050507]" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="admin-left-chart-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-white"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 h-[265px] w-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={leftTab}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
                className="h-full w-full"
              >
                {leftTab === "mrr" && (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="cockpitMrrFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={PALETTE.crimson} stopOpacity={0.42} />
                          <stop offset="65%" stopColor={PALETTE.crimson} stopOpacity={0.08} />
                          <stop offset="100%" stopColor={PALETTE.crimson} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(255,255,255,0.06)" />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11, fill: "#71717A" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#71717A" }}
                        axisLine={false}
                        tickLine={false}
                        width={62}
                        tickFormatter={(v) => `R$${v}`}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(v) => [`R$ ${Number(v).toLocaleString("pt-BR")}`, "MRR Planos"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="mrr"
                        stroke={PALETTE.crimson}
                        strokeWidth={2.6}
                        fill="url(#cockpitMrrFill)"
                        animationDuration={850}
                        dot={{ r: 3.5, fill: PALETTE.crimson, strokeWidth: 0 }}
                        activeDot={{ r: 6, fill: PALETTE.crimson, stroke: "#fff", strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}

                {leftTab === "tokens" && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyUsage} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="cockpitTokensBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={PALETTE.cyan} stopOpacity={0.95} />
                          <stop offset="100%" stopColor={PALETTE.teal} stopOpacity={0.35} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(255,255,255,0.06)" />
                      <XAxis
                        dataKey="day"
                        tickFormatter={formatDay}
                        tick={{ fontSize: 10.5, fill: "#71717A" }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={18}
                      />
                      <YAxis
                        tick={{ fontSize: 10.5, fill: "#71717A" }}
                        axisLine={false}
                        tickLine={false}
                        width={60}
                        tickFormatter={(v: number) =>
                          v >= 1_000_000
                            ? `${(v / 1_000_000).toFixed(1)}M`
                            : v >= 1_000
                              ? `${(v / 1_000).toFixed(0)}k`
                              : String(v)
                        }
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(34,211,238,0.08)" }}
                        contentStyle={TOOLTIP_STYLE}
                        labelFormatter={(label) => formatDay(String(label))}
                        formatter={(v) => [Number(v).toLocaleString("pt-BR"), "Tokens"]}
                      />
                      <Bar
                        dataKey="tokens"
                        fill="url(#cockpitTokensBar)"
                        radius={[6, 6, 0, 0]}
                        animationDuration={800}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}

                {leftTab === "users" && (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="cockpitUsersFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={PALETTE.cyan} stopOpacity={0.4} />
                          <stop offset="100%" stopColor={PALETTE.cyan} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(255,255,255,0.06)" />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11, fill: "#71717A" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#71717A" }}
                        axisLine={false}
                        tickLine={false}
                        width={42}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(v) => [Number(v).toLocaleString("pt-BR"), "Contas"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="users"
                        stroke={PALETTE.cyan}
                        strokeWidth={2.6}
                        fill="url(#cockpitUsersFill)"
                        animationDuration={850}
                        dot={{ r: 3.5, fill: PALETTE.cyan, strokeWidth: 0 }}
                        activeDot={{ r: 6, fill: PALETTE.cyan, stroke: "#fff", strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.section>

        {/* Right Telemetry Gauges, Breakdown & Rankings Panel */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.22, ease: EASE_TECH }}
          className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#08090D] p-5 xl:col-span-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div>
              <h2 className="font-[family-name:var(--font-sora)] text-base font-semibold tracking-[-0.02em] text-white">
                {rightTab === "mix"
                  ? "Radar de Planos & Módulos"
                  : rightTab === "accounts"
                    ? "Top 5 Clientes (Consumo)"
                    : "Top Agentes & Times"}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {rightTab === "mix"
                  ? "Medidores ao vivo + distribuição real"
                  : rightTab === "accounts"
                    ? "Clique em um cliente para perfil 360º"
                    : "Mais executados e mais assinados"}
              </p>
            </div>

            <div
              className="inline-flex rounded-full border border-white/10 bg-black/50 p-1"
              role="tablist"
              aria-label="Selecionar painel lateral"
            >
              {(
                [
                  { id: "mix", label: "Mix" },
                  { id: "accounts", label: "Clientes" },
                  { id: "agents", label: "Agentes" },
                ] as const
              ).map((tab) => {
                const active = rightTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRightTab(tab.id)}
                    className={`relative rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      active ? "text-[#050507]" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="admin-right-chart-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-white"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
            {rightTab === "mix" && (
              <>
                {/* Dual Animated Radial Gauges */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <RadialTelemetryGauge
                    label="Uso da Reserva"
                    pct={reserveUsedPct}
                    sublabel={reserveTotal > 0 ? `${reserveAvailable.toLocaleString("pt-BR")} disp.` : "Teto livre"}
                    color={reserveUsedPct > 80 ? PALETTE.amber : PALETTE.cyan}
                    reducedMotion={prefersReducedMotion}
                  />
                  <RadialTelemetryGauge
                    label="Onboarding Ativo"
                    pct={onboardingRate}
                    sublabel={`Conversão ${conversionRate}%`}
                    color={PALETTE.emerald}
                    reducedMotion={prefersReducedMotion}
                  />
                </div>

                {/* Plan Distribution Donut + Legend */}
                <div className="flex items-center gap-4 rounded-xl border border-white/[0.06] bg-white/[0.015] p-3">
                  <div className="relative h-24 w-24 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={planDistribution}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={30}
                          outerRadius={44}
                          paddingAngle={3}
                          stroke="none"
                          animationDuration={850}
                        >
                          {planDistribution.map((entry) => (
                            <Cell key={entry.name} fill={entry.fill} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-[family-name:var(--font-sora)] text-sm font-bold text-white tabular-nums">
                        {totalUsers}
                      </span>
                      <span className="text-[9px] text-zinc-500">contas</span>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col gap-2">
                    {planDistribution.map((p) => (
                      <div key={p.name} className="flex items-center gap-2 text-xs">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: p.fill }}
                        />
                        <span className="text-zinc-300">{p.name}</span>
                        <strong className="ml-auto font-mono text-white tabular-nums">
                          {p.value}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Animated Channel Telemetry Bars */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    Volume por módulo
                  </div>
                  {channelActivity.map((ch, idx) => {
                    const colors = [
                      PALETTE.crimson,
                      PALETTE.cyan,
                      PALETTE.amber,
                      PALETTE.teal,
                      PALETTE.emerald,
                      PALETTE.slate,
                    ];
                    const pct = ch.count > 0 ? Math.max(5, Math.round((ch.count / maxChannel) * 100)) : 0;
                    return (
                      <div
                        key={ch.name}
                        className="grid grid-cols-[96px_1fr_42px] items-center gap-2.5 text-[11px]"
                      >
                        <span className="truncate text-zinc-300">{ch.name}</span>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                          <motion.div
                            initial={prefersReducedMotion ? false : { width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.7, delay: idx * 0.06, ease: EASE_TECH }}
                            className="h-full rounded-full"
                            style={{ background: colors[idx % colors.length] }}
                          />
                        </div>
                        <strong className="text-right font-mono text-white tabular-nums">
                          {ch.count}
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {rightTab === "accounts" && (
              <div className="space-y-2.5">
                {(kpiSummary?.topAccounts ?? []).map((acc, idx) => (
                  <motion.button
                    key={acc.id}
                    type="button"
                    onClick={() => onSelectCustomerId(acc.id)}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3, delay: idx * 0.04 }}
                    className="flex w-full flex-col gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-left transition-colors hover:border-white/25 hover:bg-white/[0.04]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <strong className="truncate text-white">{acc.fullName}</strong>
                      <span className="shrink-0 font-mono text-[11px] text-zinc-300 tabular-nums">
                        {acc.tokensUsed.toLocaleString("pt-BR")} ({acc.usagePct}%)
                      </span>
                    </div>
                    <div className="text-[10.5px] text-zinc-400">{acc.companyName}</div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${acc.usagePct}%`,
                          background: acc.usagePct > 80 ? PALETTE.amber : PALETTE.emerald,
                        }}
                      />
                    </div>
                  </motion.button>
                ))}
                {(!kpiSummary || kpiSummary.topAccounts.length === 0) && (
                  <p className="text-xs text-zinc-500">Sem consumo registrado ainda.</p>
                )}
              </div>
            )}

            {rightTab === "agents" && (
              <div className="space-y-4">
                <div>
                  <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    Agentes mais usados
                  </div>
                  {(kpiSummary?.topAgents ?? []).length > 0 ? (
                    <div className="space-y-2">
                      {kpiSummary!.topAgents.map((a) => (
                        <div key={a.slug} className="flex items-center justify-between text-xs">
                          <code className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                            {a.slug}
                          </code>
                          <span className="font-mono text-zinc-300 tabular-nums">
                            <strong className="text-white">{a.runs}</strong> · {a.tokens.toLocaleString("pt-BR")} tok
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500">Nenhuma execução de agente ainda.</p>
                  )}
                </div>

                <div className="border-t border-white/[0.07] pt-3">
                  <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    Times mais assinados
                  </div>
                  {(kpiSummary?.topTeams ?? []).length > 0 ? (
                    <div className="space-y-2">
                      {kpiSummary!.topTeams.map((t) => (
                        <div key={t.squadId} className="flex items-center justify-between text-xs">
                          <strong className="text-white">{t.squadName}</strong>
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-emerald-300">
                            {t.subscribers} ativas
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500">Nenhuma assinatura de time ativa ainda.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </motion.section>
      </div>

      {/* Row 3: 5-Column Live Operational Telemetry Strip */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {[
          {
            dot: PALETTE.crimson,
            k: "Vídeos & Influencer IA",
            v: `${prod?.videosCompleted ?? 0}/${prod?.videosTotal ?? 0} vídeos · ${prod?.videoCreditsInCirculation ?? 0} créd.`,
            tab: "production" as const,
          },
          {
            dot: PALETTE.amber,
            k: "Reels Studio 9:16",
            v: `${prod?.reelsProjectsTotal ?? 0} projetos · ${prod?.influencerCampaignsTotal ?? 0} camp.`,
            tab: "production" as const,
          },
          {
            dot: PALETTE.emerald,
            k: "WhatsApp IA",
            v: `${prod?.whatsappConnected ?? 0} ativas · ${(prod?.whatsappMessages30d ?? 0).toLocaleString("pt-BR")} msgs/30d`,
            tab: "production" as const,
          },
          {
            dot: PALETTE.cyan,
            k: "Taxa de Sucesso IA",
            v: `Agentes ${prod?.agentSuccessRate ?? 0}% · Times ${prod?.squadSuccessRate ?? 0}%`,
            tab: "times" as const,
          },
          {
            dot: PALETTE.teal,
            k: "Ticket Médio (ARPU)",
            v: `R$ ${displayArpu.toLocaleString("pt-BR")}/pagante · ${fallbackStats.pastDueSubs} atras.`,
            tab: "accounts" as const,
          },
        ].map((item) => (
          <button
            key={item.k}
            type="button"
            onClick={() => onNavigateTab(item.tab)}
            className="group flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#08090D] px-4 py-3 text-left transition-colors hover:border-white/25 hover:bg-white/[0.03]"
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: item.dot, boxShadow: `0 0 10px ${item.dot}` }}
            />
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                {item.k}
              </div>
              <div className="mt-0.5 truncate text-xs font-semibold text-white tabular-nums">
                {item.v}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

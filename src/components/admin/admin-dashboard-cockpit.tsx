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
  ArrowDownRight,
  ArrowUpRight,
  CreditCard,
  DollarSign,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { AdminKpiSummary } from "@/lib/admin/admin-dashboard.server";
import type { AdminTabKey } from "@/lib/admin/admin-metrics";

const EASE_NEXUS: [number, number, number, number] = [0.22, 1, 0.36, 1];

const NEXUS_COLORS = {
  cyan: "#22D3EE",
  emerald: "#10B981",
  crimson: "#F43F5E",
  amber: "#F59E0B",
  silver: "#A1A1AA",
  white: "#F5F5F7",
};

const TOOLTIP_STYLE = {
  background: "#09090C",
  border: "1px solid rgba(255, 255, 255, 0.12)",
  borderRadius: 12,
  fontSize: 11.5,
  color: "#F5F5F7",
  boxShadow: "0 20px 50px rgba(0, 0, 0, 0.85)",
};

const formatDay = (isoDay: string) => {
  const [, month, day] = isoDay.split("-");
  return day && month ? `${day}/${month}` : isoDay;
};

/** Smooth glowing SVG Sparkline (Nexus pure-black style) */
function NexusSparkline({
  values,
  color,
  reducedMotion,
}: {
  values: number[];
  color: string;
  reducedMotion: boolean | null;
}) {
  if (values.length < 2) return null;
  const safe = values;
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const range = Math.max(1, max - min);
  const w = 104;
  const h = 38;

  const pts = safe.map((v, i) => ({
    x: (i / (safe.length - 1)) * w,
    y: h - 5 - ((v - min) / range) * (h - 10),
  }));

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible" aria-hidden="true">
      <motion.path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        style={{ filter: `drop-shadow(0 0 8px ${color}66)` }}
        initial={reducedMotion ? false : { pathLength: 0, opacity: 0.25 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.95, ease: EASE_NEXUS }}
      />
    </svg>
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
  const [chartView, setChartView] = useState<"dual" | "tokens">("dual");

  const totalMrr = kpiSummary?.finance.totalMrr ?? fallbackStats.mrr;
  const displayArpu = kpiSummary?.finance.arpu ?? fallbackStats.arpu;
  const activeSubs = kpiSummary?.finance.payingAccounts ?? fallbackStats.activeSubs;
  const conversionRate = kpiSummary?.finance.conversionRate ?? 0;
  const churnRate = kpiSummary?.finance.churnRate ?? fallbackStats.churnRate;

  const totalUsers = kpiSummary?.users.total ?? fallbackStats.totalUsers;
  const new7d = kpiSummary?.users.newLast7d ?? fallbackStats.newThisWeek;
  const onboardingRate = kpiSummary?.users.onboardingRate ?? 0;
  const tokensLast30d = kpiSummary?.tokens.tokensLast30d ?? 0;

  const prod = kpiSummary?.production;
  const health = kpiSummary?.supportAndHealth;
  const unresolvedErrors = health?.unresolvedErrors ?? 0;

  const planTotal = Math.max(
    1,
    fallbackStats.essentialCount + fallbackStats.scaleCount + fallbackStats.enterpriseCount,
  );
  const planDistribution = [
    {
      name: "Essencial",
      value: fallbackStats.essentialCount,
      pct: Math.round((fallbackStats.essentialCount / planTotal) * 100),
      fill: NEXUS_COLORS.cyan,
    },
    {
      name: "Escala",
      value: fallbackStats.scaleCount,
      pct: Math.round((fallbackStats.scaleCount / planTotal) * 100),
      fill: NEXUS_COLORS.emerald,
    },
    {
      name: "Enterprise",
      value: fallbackStats.enterpriseCount,
      pct: Math.round((fallbackStats.enterpriseCount / planTotal) * 100),
      fill: NEXUS_COLORS.crimson,
    },
  ];

  const dailyUsage = kpiSummary?.dailyUsage30d ?? [];
  const channelActivity = (kpiSummary?.channelActivity ?? []).slice(0, 5);
  const totalChannelOps = Math.max(
    1,
    channelActivity.reduce((acc, c) => acc + c.count, 0),
  );
  const topChannelPct =
    channelActivity.length > 0
      ? Math.round((Math.max(...channelActivity.map((c) => c.count)) / totalChannelOps) * 100)
      : 0;

  // Dual-wave dataset: scale users nicely so both waves read harmoniously
  const confirmed = kpiSummary?.finance.confirmedRevenue;
  const revenueStatus = kpiSummary?.finance.revenueStatus;
  const partial = revenueStatus?.complete === false;
  const actual = confirmed?.months ?? [];
  const maxMrr = Math.max(100, ...actual.map((r) => r.received));
  const maxUsers = Math.max(1, ...revenueTrend.map((r) => r.users));
  const dualSeriesData = actual.map((r,i) => ({month:r.month,mrr:r.received,users:revenueTrend[i]?.users??0,usersScaled:Math.round(((revenueTrend[i]?.users??0)/maxUsers)*maxMrr*0.78)}));

  const mrrSpark = actual.map(r=>r.received);
  const usersSpark = revenueTrend.map((r) => r.users);

  const kpis = [
    {
      id: "mrr",
      label: partial ? "Receita confirmada parcial (mês)" : "Receita bruta confirmada (mês)",
      value: confirmed && (!partial || (actual.at(-1)?.transactions ?? 0) > 0) ? `R$ ${(actual.at(-1)?.received??0).toLocaleString("pt-BR",{minimumFractionDigits:2})}` : "A conferir",
      delta: `MRR estimado R$ ${totalMrr.toLocaleString("pt-BR")}`,
      sub: revenueStatus?.message ?? (confirmed ? `${confirmed.excluded} registros históricos sem confirmação` : "Histórico não carregado"),
      positive: true,
      color: NEXUS_COLORS.emerald,
      icon: DollarSign,
      spark: mrrSpark,
      onClick: () => onNavigateTab("accounts"),
    },
    {
      id: "users",
      label: "Clientes na Plataforma",
      value: totalUsers.toLocaleString("pt-BR"),
      delta: `+${new7d} (7d)`,
      sub: `${onboardingRate}% ativados`,
      positive: true,
      color: NEXUS_COLORS.cyan,
      icon: Users,
      spark: usersSpark,
      onClick: () => onNavigateTab("accounts"),
    },
    {
      id: "churn",
      label: "Churn & Saúde",
      value: `${churnRate}%`,
      delta: unresolvedErrors > 0 ? `${unresolvedErrors} erros` : "Operacional",
      sub: `${activeSubs} assinaturas ativas`,
      positive: unresolvedErrors === 0,
      color: NEXUS_COLORS.crimson,
      icon: ShieldCheck,
      spark: [Number.parseFloat(String(churnRate)) || 0],
      onClick: () => onNavigateTab(unresolvedErrors > 0 ? "monitoring" : "accounts"),
    },
    {
      id: "arpu",
      label: "Ticket Médio estimado (ARPU)",
      value: `R$ ${displayArpu.toLocaleString("pt-BR")}`,
      delta: `Conv. ${conversionRate}%`,
      sub: `${(prod?.totalAiOperations ?? 0).toLocaleString("pt-BR")} ops IA`,
      positive: true,
      color: NEXUS_COLORS.amber,
      icon: CreditCard,
      spark: [displayArpu],
      onClick: () => onNavigateTab("production"),
    },
  ];

  const topAccounts = (kpiSummary?.topAccounts ?? []).slice(0, 5);

  return (
    <div className="space-y-4 rounded-2xl bg-[#000000] p-1 sm:p-2">
      {/* Row 1: 4 Pure-Black Nexus Minimalist KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <motion.button
              key={kpi.id}
              type="button"
              onClick={kpi.onClick}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: idx * 0.05, ease: EASE_NEXUS }}
              whileHover={prefersReducedMotion ? undefined : { y: -2 }}
              className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#070709] p-5 text-left transition-colors hover:border-white/20"
            >
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <span
                  className="inline-flex h-6 w-6 items-center justify-center rounded-lg"
                  style={{ background: `${kpi.color}1A`, color: kpi.color }}
                >
                  <Icon size={13} />
                </span>
                <span className="font-medium text-zinc-300">{kpi.label}</span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3">
                <strong className="font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-[-0.03em] text-white tabular-nums sm:text-[1.7rem]">
                  {kpi.value}
                </strong>
                <NexusSparkline
                  values={kpi.spark}
                  color={kpi.color}
                  reducedMotion={prefersReducedMotion}
                />
              </div>

              <div className="mt-3.5 flex items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono font-semibold ${
                    kpi.positive
                      ? "bg-emerald-500/15 text-emerald-400"
                      : "bg-rose-500/15 text-rose-400"
                  }`}
                >
                  {kpi.positive ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                  {kpi.delta}
                </span>
                <span className="truncate text-zinc-500">{kpi.sub}</span>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Row 2: 8/4 Nexus Hero Dual-Wave Chart + Minimalist Ring Donut */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Dual-Wave Revenue vs Volume Chart */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.14, ease: EASE_NEXUS }}
          className="rounded-2xl border border-white/[0.08] bg-[#070709] p-5 sm:p-6 xl:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-[family-name:var(--font-sora)] text-[15px] font-semibold tracking-[-0.02em] text-white">
                {chartView === "dual" ? "Receita bruta confirmada vs. Clientes" : "Consumo Diário de Tokens (30d)"}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                {chartView === "dual"
                  ? partial ? "Consulta parcial do histórico. Não representa a receita total; confira a tabela financeira." : confirmed ? "Valores brutos de pedidos pagos; não representam repasse líquido. Histórico antigo não confirmado é excluído." : "Histórico de pagamentos indisponível"
                  : `${tokensLast30d.toLocaleString("pt-BR")} tokens processados nos últimos 30 dias`}
              </p>
            </div>

            <div className="inline-flex rounded-full border border-white/10 bg-[#000000] p-1">
              {(
                [
                  { id: "dual", label: "Receita & Clientes" },
                  { id: "tokens", label: "Tokens 30d" },
                ] as const
              ).map((tab) => {
                const active = chartView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setChartView(tab.id)}
                    className={`relative rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      active ? "text-black" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="nexus-chart-toggle"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-white"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 h-[270px] w-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={chartView}
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="h-full w-full"
              >
                {chartView === "dual" ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dualSeriesData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="nexusCyanWave" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={NEXUS_COLORS.cyan} stopOpacity={0.28} />
                          <stop offset="100%" stopColor={NEXUS_COLORS.cyan} stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="nexusSubWave" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={NEXUS_COLORS.crimson} stopOpacity={0.18} />
                          <stop offset="100%" stopColor={NEXUS_COLORS.crimson} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="rgba(255,255,255,0.05)" />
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
                        width={58}
                        tickFormatter={(v) => `R$${v}`}
                      />
                      <Tooltip
                        cursor={{ stroke: "rgba(255,255,255,0.22)", strokeDasharray: "4 4" }}
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(value, name, item) => {
                          if (name === "mrr") {
                            return [`R$ ${Number(value).toLocaleString("pt-BR")}`, "Receita bruta confirmada"];
                          }
                          const realUsers = (item?.payload as { users?: number } | undefined)?.users ?? 0;
                          return [`${realUsers.toLocaleString("pt-BR")} contas`, "Clientes"];
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="mrr"
                        stroke={NEXUS_COLORS.cyan}
                        strokeWidth={2.5}
                        fill="url(#nexusCyanWave)"
                        animationDuration={900}
                        dot={{ r: 3.5, fill: "#000000", stroke: NEXUS_COLORS.cyan, strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: NEXUS_COLORS.cyan, stroke: "#fff", strokeWidth: 2 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="usersScaled"
                        stroke={NEXUS_COLORS.crimson}
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        fill="url(#nexusSubWave)"
                        animationDuration={1000}
                        dot={false}
                        activeDot={{ r: 4.5, fill: NEXUS_COLORS.crimson, stroke: "#fff", strokeWidth: 1.5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyUsage} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="nexusTokensWave" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={NEXUS_COLORS.emerald} stopOpacity={0.32} />
                          <stop offset="100%" stopColor={NEXUS_COLORS.emerald} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="rgba(255,255,255,0.05)" />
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
                        width={56}
                        tickFormatter={(v: number) =>
                          v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1_000 ? `${(v / 1_000).toFixed(0)}k` : String(v)
                        }
                      />
                      <Tooltip
                        cursor={{ stroke: "rgba(255,255,255,0.22)", strokeDasharray: "4 4" }}
                        contentStyle={TOOLTIP_STYLE}
                        labelFormatter={(label) => formatDay(String(label))}
                        formatter={(v) => [Number(v).toLocaleString("pt-BR"), "Tokens"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="tokens"
                        stroke={NEXUS_COLORS.emerald}
                        strokeWidth={2.4}
                        fill="url(#nexusTokensWave)"
                        animationDuration={850}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.section>

        {/* Right: Clean Minimalist Segmented Ring Donut */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2, ease: EASE_NEXUS }}
          className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#070709] p-5 sm:p-6 xl:col-span-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-[family-name:var(--font-sora)] text-[15px] font-semibold tracking-[-0.02em] text-white">
              Distribuição de Planos
            </h2>
            <span className="font-mono text-[11px] text-zinc-500">Live</span>
          </div>

          <div className="relative mx-auto my-3 h-[190px] w-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={planDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={84}
                  paddingAngle={4}
                  stroke="#070709"
                  strokeWidth={2}
                  animationDuration={900}
                >
                  {planDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[11px] text-zinc-400">Total Contas</span>
              <strong className="font-[family-name:var(--font-sora)] text-2xl font-bold text-white tabular-nums">
                {totalUsers.toLocaleString("pt-BR")}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-white/[0.07] pt-4">
            {planDistribution.map((p) => (
              <div key={p.name} className="text-center">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <span className="h-2 w-2 rounded-full" style={{ background: p.fill }} />
                  {p.name}
                </div>
                <strong className="mt-0.5 block font-mono text-xs font-semibold text-white tabular-nums">
                  {p.pct}% ({p.value})
                </strong>
              </div>
            ))}
          </div>
        </motion.section>
      </div>

      {/* Row 3: 8/4 Clean Enterprise Table + Vertical Bar Chart (Nexus bottom row) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Top Customers Table */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.26, ease: EASE_NEXUS }}
          className="rounded-2xl border border-white/[0.08] bg-[#070709] p-5 sm:p-6 xl:col-span-8"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-[family-name:var(--font-sora)] text-[15px] font-semibold tracking-[-0.02em] text-white">
              Principais Contas &amp; Consumo
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab("accounts")}
              className="rounded-lg border border-white/12 bg-white/[0.03] px-3 py-1.5 text-[11px] font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:text-white"
            >
              Ver todos
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  <th className="pb-2.5 font-medium">Cliente / Empresa</th>
                  <th className="pb-2.5 font-medium">Tokens Usados</th>
                  <th className="pb-2.5 font-medium">Status Cota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {topAccounts.map((acc) => {
                  const initials = (acc.fullName || acc.companyName || "CL")
                    .slice(0, 2)
                    .toUpperCase();
                  const statusTone =
                    acc.usagePct >= 90
                      ? "bg-rose-500/15 text-rose-300"
                      : acc.usagePct >= 70
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-emerald-500/15 text-emerald-300";
                  const statusLabel =
                    acc.usagePct >= 90 ? "Crítico" : acc.usagePct >= 70 ? "Atenção" : "Saudável";

                  return (
                    <tr
                      key={acc.id}
                      onClick={() => onSelectCustomerId(acc.id)}
                      className="cursor-pointer transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] font-mono text-[11px] font-bold text-cyan-300">
                            {initials}
                          </span>
                          <div className="min-w-0">
                            <strong className="block truncate text-xs font-semibold text-white">
                              {acc.fullName}
                            </strong>
                            <span className="block truncate text-[11px] text-zinc-500">
                              {acc.companyName}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-white tabular-nums">
                        {acc.tokensUsed.toLocaleString("pt-BR")}
                      </td>
                      <td className="py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${statusTone}`}>
                          {statusLabel} · {acc.usagePct}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {topAccounts.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-xs text-zinc-500">
                      Nenhum consumo registrado ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </motion.section>

        {/* Right: Minimalist Vertical Column Chart (Module Performance) */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3, ease: EASE_NEXUS }}
          className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#070709] p-5 sm:p-6 xl:col-span-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-sora)] text-[15px] font-semibold tracking-[-0.02em] text-white">
              Performance por Módulo
            </h2>
            {topChannelPct > 0 && (
              <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-cyan-300">
                Top {topChannelPct}%
              </span>
            )}
          </div>

          <div className="mt-4 h-[195px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelActivity} margin={{ top: 10, right: 4, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="nexusBarFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={NEXUS_COLORS.cyan} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={NEXUS_COLORS.cyan} stopOpacity={0.35} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "#71717A" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => String(v).slice(0, 7)}
                />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(v) => [Number(v).toLocaleString("pt-BR"), "Execuções"]}
                />
                <Bar
                  dataKey="count"
                  fill="url(#nexusBarFill)"
                  radius={[6, 6, 2, 2]}
                  barSize={26}
                  animationDuration={850}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-3 font-mono text-[11px] text-zinc-500">
            <span>WhatsApp: {prod?.whatsappConnected ?? 0} ativas</span>
            <button
              type="button"
              onClick={() => onNavigateTab("production")}
              className="text-zinc-300 hover:text-white"
            >
              Detalhes →
            </button>
          </div>
        </motion.section>
      </div>
    </div>
  );
}

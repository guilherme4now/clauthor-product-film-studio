import { useState } from "react";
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
  AlertTriangle,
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

const PALETTE = {
  crimson: "#FF2E50",
  emerald: "#10B981",
  sky: "#38BDF8",
  amber: "#F59E0B",
  teal: "#14B8A6",
  slate: "#64748B",
};

const TOOLTIP_STYLE = {
  background: "color-mix(in srgb, var(--surface-2) 92%, transparent)",
  border: "1px solid var(--border-2)",
  borderRadius: 10,
  fontSize: 11.5,
  color: "var(--text)",
  backdropFilter: "blur(12px)",
  boxShadow: "0 12px 32px rgba(0,0,0,0.35)",
};

const formatDay = (isoDay: string) => {
  const [, month, day] = isoDay.split("-");
  return day && month ? `${day}/${month}` : isoDay;
};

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

  return (
    <div className="admin-cockpit">
      {/* Row 1: 6 Executive KPI Cards */}
      <div className="admin-kpi-strip">
        <div
          className="admin-kpi-card is-primary"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("accounts")}
        >
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">MRR Total</span>
            <span
              className="admin-kpi-icon"
              style={{ background: "rgba(255,46,80,0.16)", color: PALETTE.crimson }}
            >
              <DollarSign size={14} />
            </span>
          </div>
          <div className="admin-kpi-val">R$ {totalMrr.toLocaleString("pt-BR")}</div>
          <div className="admin-kpi-sub" style={{ color: PALETTE.emerald }}>
            <TrendingUp size={11} /> ARR R$ {totalArr.toLocaleString("pt-BR")} · Times R${" "}
            {squadsMrr.toLocaleString("pt-BR")}
          </div>
        </div>

        <div
          className="admin-kpi-card"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("accounts")}
        >
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Clientes</span>
            <span
              className="admin-kpi-icon"
              style={{ background: "rgba(56,189,248,0.14)", color: PALETTE.sky }}
            >
              <Users size={14} />
            </span>
          </div>
          <div className="admin-kpi-val">{totalUsers.toLocaleString("pt-BR")}</div>
          <div className="admin-kpi-sub">
            +{newToday} hoje · +{new7d} (7d) · {onboardingRate}% ativados
          </div>
        </div>

        <div
          className="admin-kpi-card"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("accounts")}
        >
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Assinaturas Ativas</span>
            <span
              className="admin-kpi-icon"
              style={{ background: "rgba(16,185,129,0.14)", color: PALETTE.emerald }}
            >
              <CreditCard size={14} />
            </span>
          </div>
          <div className="admin-kpi-val">{activeSubs}</div>
          <div className="admin-kpi-sub">
            {activeTeamSubs} times · conv. {conversionRate}% · churn {churnRate}%
          </div>
        </div>

        <div
          className="admin-kpi-card"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("production")}
        >
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Operações de IA</span>
            <span
              className="admin-kpi-icon"
              style={{ background: "rgba(245,158,11,0.14)", color: PALETTE.amber }}
            >
              <Sparkles size={14} />
            </span>
          </div>
          <div className="admin-kpi-val">
            {(prod?.totalAiOperations ?? 0).toLocaleString("pt-BR")}
          </div>
          <div className="admin-kpi-sub">
            {prod?.agentRunsTotal ?? 0} agentes · {prod?.squadRunsTotal ?? 0} times ·{" "}
            {prod?.videosTotal ?? 0} vídeos
          </div>
        </div>

        <div
          className="admin-kpi-card"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("tokens")}
        >
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Reserva de Tokens</span>
            <span
              className="admin-kpi-icon"
              style={{ background: "rgba(20,184,166,0.14)", color: PALETTE.teal }}
            >
              <Gauge size={14} />
            </span>
          </div>
          <div className="admin-kpi-val">
            {reserveTotal > 0
              ? reserveAvailable.toLocaleString("pt-BR")
              : tokensToWords(fallbackStats.totalTokensUsed)}
          </div>
          <div className="admin-kpi-sub">
            {reserveTotal > 0
              ? `${reserveUsedPct}% usados · 30d: ${tokensLast30d.toLocaleString("pt-BR")}`
              : "palavras · configurar teto global"}
          </div>
        </div>

        <div
          className="admin-kpi-card"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab(unresolvedErrors > 0 ? "monitoring" : "support")}
        >
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Suporte & Saúde</span>
            <span
              className="admin-kpi-icon"
              style={{
                background: unresolvedErrors > 0 ? "rgba(255,46,80,0.15)" : "rgba(16,185,129,0.14)",
                color: unresolvedErrors > 0 ? PALETTE.crimson : PALETTE.emerald,
              }}
            >
              {unresolvedErrors > 0 ? <AlertTriangle size={14} /> : <Ticket size={14} />}
            </span>
          </div>
          <div className="admin-kpi-val">
            {openTickets}{" "}
            <span style={{ fontSize: 13, color: "var(--text-3)" }}>/ {unresolvedErrors}</span>
          </div>
          <div
            className="admin-kpi-sub"
            style={{ color: unresolvedErrors > 0 ? PALETTE.crimson : undefined }}
          >
            {openTickets} chamados · {unresolvedErrors} erros · {health?.unresolvedWarnings ?? 0}{" "}
            avisos
          </div>
        </div>
      </div>

      {/* Row 2: Main Modern Interactive Charts (fills available height, zero page scroll) */}
      <div className="admin-chart-grid">
        {/* Left Main Chart Panel */}
        <section className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <h2 className="admin-panel-title">
                {leftTab === "mrr"
                  ? "Evolução da Receita Recorrente (MRR)"
                  : leftTab === "tokens"
                    ? "Consumo Diário de Tokens (30 dias)"
                    : "Crescimento de Clientes (6 meses)"}
              </h2>
              <p className="admin-panel-sub">
                {leftTab === "mrr"
                  ? `Planos ativos R$ ${planMrr.toLocaleString("pt-BR")}/mês · Times R$ ${squadsMrr.toLocaleString("pt-BR")}/mês`
                  : leftTab === "tokens"
                    ? `${tokensLast30d.toLocaleString("pt-BR")} tokens consumidos nos últimos 30 dias`
                    : `${totalUsers.toLocaleString("pt-BR")} contas acumuladas na plataforma`}
              </p>
            </div>
            <div className="admin-seg" role="tablist" aria-label="Selecionar gráfico principal">
              <button
                type="button"
                className={leftTab === "mrr" ? "is-active" : ""}
                onClick={() => setLeftTab("mrr")}
              >
                Receita MRR
              </button>
              <button
                type="button"
                className={leftTab === "tokens" ? "is-active" : ""}
                onClick={() => setLeftTab("tokens")}
              >
                Tokens 30d
              </button>
              <button
                type="button"
                className={leftTab === "users" ? "is-active" : ""}
                onClick={() => setLeftTab("users")}
              >
                Clientes 6m
              </button>
            </div>
          </div>

          <div className="admin-panel-body" style={{ minHeight: 220 }}>
            {leftTab === "mrr" && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cockpitMrrFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PALETTE.crimson} stopOpacity={0.34} />
                      <stop offset="65%" stopColor={PALETTE.crimson} stopOpacity={0.07} />
                      <stop offset="100%" stopColor={PALETTE.crimson} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: "var(--text-3)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--text-3)" }}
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
                    strokeWidth={2.5}
                    fill="url(#cockpitMrrFill)"
                    dot={{ r: 3, fill: PALETTE.crimson, strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: PALETTE.crimson, stroke: "#fff", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}

            {leftTab === "tokens" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyUsage} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cockpitTokensBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PALETTE.teal} stopOpacity={0.95} />
                      <stop offset="100%" stopColor={PALETTE.sky} stopOpacity={0.6} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="day"
                    tickFormatter={formatDay}
                    tick={{ fontSize: 10.5, fill: "var(--text-3)" }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={18}
                  />
                  <YAxis
                    tick={{ fontSize: 10.5, fill: "var(--text-3)" }}
                    axisLine={false}
                    tickLine={false}
                    width={64}
                    tickFormatter={(v: number) =>
                      v >= 1_000_000
                        ? `${(v / 1_000_000).toFixed(1)}M`
                        : v >= 1_000
                          ? `${(v / 1_000).toFixed(0)}k`
                          : String(v)
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(56,189,248,0.08)" }}
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(label) => formatDay(String(label))}
                    formatter={(v) => [Number(v).toLocaleString("pt-BR"), "Tokens"]}
                  />
                  <Bar dataKey="tokens" fill="url(#cockpitTokensBar)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {leftTab === "users" && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cockpitUsersFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PALETTE.sky} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={PALETTE.sky} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: "var(--text-3)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--text-3)" }}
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
                    stroke={PALETTE.sky}
                    strokeWidth={2.5}
                    fill="url(#cockpitUsersFill)"
                    dot={{ r: 3, fill: PALETTE.sky, strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: PALETTE.sky, stroke: "#fff", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Right Breakdown & Rankings Panel */}
        <section className="admin-panel">
          <div className="admin-panel-head">
            <div>
              <h2 className="admin-panel-title">
                {rightTab === "mix"
                  ? "Planos & Módulos IA"
                  : rightTab === "accounts"
                    ? "Top 5 Clientes (Consumo)"
                    : "Top Agentes & Times"}
              </h2>
              <p className="admin-panel-sub">
                {rightTab === "mix"
                  ? "Distribuição de assinaturas e uso real"
                  : rightTab === "accounts"
                    ? "Clique em um cliente para abrir o perfil 360º"
                    : "Mais executados e mais assinados"}
              </p>
            </div>
            <div className="admin-seg" role="tablist" aria-label="Selecionar painel lateral">
              <button
                type="button"
                className={rightTab === "mix" ? "is-active" : ""}
                onClick={() => setRightTab("mix")}
              >
                Mix
              </button>
              <button
                type="button"
                className={rightTab === "accounts" ? "is-active" : ""}
                onClick={() => setRightTab("accounts")}
              >
                Top Clientes
              </button>
              <button
                type="button"
                className={rightTab === "agents" ? "is-active" : ""}
                onClick={() => setRightTab("agents")}
              >
                Agentes
              </button>
            </div>
          </div>

          <div className="admin-panel-body" style={{ overflowY: "auto", gap: 12 }}>
            {rightTab === "mix" && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                  height: "100%",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <div style={{ position: "relative", width: 126, height: 126, flexShrink: 0 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={planDistribution}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={38}
                          outerRadius={56}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {planDistribution.map((entry) => (
                            <Cell key={entry.name} fill={entry.fill} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                      }}
                    >
                      <span
                        style={{ fontSize: 16, fontWeight: 700, fontFamily: "var(--font-sora)" }}
                      >
                        {totalUsers}
                      </span>
                      <span style={{ fontSize: 9, color: "var(--text-3)" }}>contas</span>
                    </div>
                  </div>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 7 }}>
                    {planDistribution.map((p) => (
                      <div
                        key={p.name}
                        style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}
                      >
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 99,
                            background: p.fill,
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ color: "var(--text-2)" }}>{p.name}</span>
                        <strong style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>
                          {p.value}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div
                  style={{
                    borderTop: "1px solid var(--border)",
                    paddingTop: 10,
                    display: "flex",
                    flexDirection: "column",
                    gap: 7,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      color: "var(--text-3)",
                      textTransform: "uppercase",
                      letterSpacing: ".06em",
                    }}
                  >
                    Volume por módulo
                  </div>
                  {channelActivity.map((ch, idx) => {
                    const colors = [
                      PALETTE.crimson,
                      PALETTE.sky,
                      PALETTE.amber,
                      PALETTE.teal,
                      PALETTE.emerald,
                      PALETTE.slate,
                    ];
                    const pct = Math.max(4, Math.round((ch.count / maxChannel) * 100));
                    return (
                      <div
                        key={ch.name}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "92px 1fr 42px",
                          alignItems: "center",
                          gap: 8,
                          fontSize: 11,
                        }}
                      >
                        <span
                          style={{
                            color: "var(--text-2)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {ch.name}
                        </span>
                        <div className="ds-progress" style={{ height: 6 }}>
                          <div
                            style={{
                              height: "100%",
                              width: `${ch.count > 0 ? pct : 0}%`,
                              borderRadius: 99,
                              background: colors[idx % colors.length],
                            }}
                          />
                        </div>
                        <strong style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                          {ch.count}
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {rightTab === "accounts" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {(kpiSummary?.topAccounts ?? []).map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => onSelectCustomerId(acc.id)}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 5,
                      padding: "8px 10px",
                      borderRadius: 10,
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                        fontSize: 12,
                      }}
                    >
                      <strong
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {acc.fullName}
                      </strong>
                      <span
                        style={{
                          fontVariantNumeric: "tabular-nums",
                          color: "var(--text-2)",
                          flexShrink: 0,
                        }}
                      >
                        {acc.tokensUsed.toLocaleString("pt-BR")} ({acc.usagePct}%)
                      </span>
                    </div>
                    <div style={{ fontSize: 10.5, color: "var(--text-3)" }}>{acc.companyName}</div>
                    <div className="ds-progress" style={{ height: 5 }}>
                      <div
                        style={{
                          height: "100%",
                          width: `${acc.usagePct}%`,
                          borderRadius: 99,
                          background: acc.usagePct > 80 ? PALETTE.amber : PALETTE.emerald,
                        }}
                      />
                    </div>
                  </button>
                ))}
                {(!kpiSummary || kpiSummary.topAccounts.length === 0) && (
                  <p style={{ fontSize: 12, color: "var(--text-3)" }}>
                    Sem consumo registrado ainda.
                  </p>
                )}
              </div>
            )}

            {rightTab === "agents" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      color: "var(--text-3)",
                      textTransform: "uppercase",
                      letterSpacing: ".06em",
                      marginBottom: 8,
                    }}
                  >
                    Agentes mais usados
                  </div>
                  {(kpiSummary?.topAgents ?? []).length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                      {kpiSummary!.topAgents.map((a) => (
                        <div
                          key={a.slug}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            fontSize: 12,
                          }}
                        >
                          <code
                            style={{
                              fontSize: 11,
                              background: "var(--surface-2)",
                              padding: "2px 7px",
                              borderRadius: 5,
                            }}
                          >
                            {a.slug}
                          </code>
                          <span
                            style={{ color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}
                          >
                            <strong>{a.runs}</strong> · {a.tokens.toLocaleString("pt-BR")} tok
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: 12, color: "var(--text-3)" }}>
                      Nenhuma execução de agente ainda.
                    </p>
                  )}
                </div>

                <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      color: "var(--text-3)",
                      textTransform: "uppercase",
                      letterSpacing: ".06em",
                      marginBottom: 8,
                    }}
                  >
                    Times mais assinados
                  </div>
                  {(kpiSummary?.topTeams ?? []).length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                      {kpiSummary!.topTeams.map((t) => (
                        <div
                          key={t.squadId}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            fontSize: 12,
                          }}
                        >
                          <strong>{t.squadName}</strong>
                          <span className="ds-badge ds-badge-success">{t.subscribers} ativas</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: 12, color: "var(--text-3)" }}>
                      Nenhuma assinatura de time ativa ainda.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 3: Compact 5-column Live Operational Telemetry Strip */}
      <div className="admin-telemetry-strip">
        <div
          className="admin-telemetry-item"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("production")}
        >
          <span className="admin-telemetry-dot" style={{ background: PALETTE.crimson }} />
          <div className="admin-telemetry-meta">
            <div className="admin-telemetry-k">Vídeos & Influencer IA</div>
            <div className="admin-telemetry-v">
              {prod?.videosCompleted ?? 0}/{prod?.videosTotal ?? 0} vídeos ·{" "}
              {prod?.videoCreditsInCirculation ?? 0} créd.
            </div>
          </div>
        </div>
        <div
          className="admin-telemetry-item"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("production")}
        >
          <span className="admin-telemetry-dot" style={{ background: PALETTE.amber }} />
          <div className="admin-telemetry-meta">
            <div className="admin-telemetry-k">Reels Studio 9:16</div>
            <div className="admin-telemetry-v">
              {prod?.reelsProjectsTotal ?? 0} projetos · {prod?.influencerCampaignsTotal ?? 0} camp.
            </div>
          </div>
        </div>
        <div
          className="admin-telemetry-item"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("production")}
        >
          <span className="admin-telemetry-dot" style={{ background: PALETTE.emerald }} />
          <div className="admin-telemetry-meta">
            <div className="admin-telemetry-k">WhatsApp IA</div>
            <div className="admin-telemetry-v">
              {prod?.whatsappConnected ?? 0} ativas ·{" "}
              {(prod?.whatsappMessages30d ?? 0).toLocaleString("pt-BR")} msgs/30d
            </div>
          </div>
        </div>
        <div
          className="admin-telemetry-item"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("times")}
        >
          <span className="admin-telemetry-dot" style={{ background: PALETTE.sky }} />
          <div className="admin-telemetry-meta">
            <div className="admin-telemetry-k">Taxa de Sucesso IA</div>
            <div className="admin-telemetry-v">
              Agentes {prod?.agentSuccessRate ?? 0}% · Times {prod?.squadSuccessRate ?? 0}%
            </div>
          </div>
        </div>
        <div
          className="admin-telemetry-item"
          style={{ cursor: "pointer" }}
          onClick={() => onNavigateTab("accounts")}
        >
          <span className="admin-telemetry-dot" style={{ background: PALETTE.teal }} />
          <div className="admin-telemetry-meta">
            <div className="admin-telemetry-k">Ticket Médio (ARPU)</div>
            <div className="admin-telemetry-v">
              R$ {displayArpu.toLocaleString("pt-BR")}/pagante · {fallbackStats.pastDueSubs} atras.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

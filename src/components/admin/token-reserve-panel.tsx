import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Film, LoaderCircle, Plus, RefreshCw, Save } from "lucide-react";
import { TokenUsageChart } from "@/components/admin/token-usage-chart";
import { grantUserTokens } from "@/lib/billing/stripe-tokens.functions";
import {
  adjustUserVideoCredits,
  getAdminTokenOverview,
  setAdminTokenReserve,
} from "@/lib/admin/admin-dashboard.functions";
import type { AdminTokenOverview } from "@/lib/admin/admin-dashboard.server";
import { tokensToWords } from "@/lib/token-display";

const PLAN_LABEL: Record<string, string> = {
  essential: "Essencial",
  scale: "Escala",
  enterprise: "Enterprise",
};

const formatNumber = (value: number) => value.toLocaleString("pt-BR");

export function TokenReservePanel() {
  const [overview, setOverview] = useState<AdminTokenOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [actingKey, setActingKey] = useState<string | null>(null);
  const [grantMsg, setGrantMsg] = useState("");
  const [subView, setSubView] = useState<"accounts" | "chart">("accounts");

  const dispatchOverview = useServerFn(getAdminTokenOverview);
  const dispatchSaveReserve = useServerFn(setAdminTokenReserve);
  const dispatchGrant = useServerFn(grantUserTokens);
  const dispatchAdjustCredits = useServerFn(adjustUserVideoCredits);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setRefreshing(true);
      setError("");
      try {
        const res = await dispatchOverview();
        if (!res.ok) {
          setError(res.error || "Não foi possível carregar a reserva de tokens.");
          setLoading(false);
          setRefreshing(false);
          return;
        }
        setOverview(res.data);
        setDraft(String(res.data.reserve_total));
      } catch {
        setError("Não foi possível carregar a reserva de tokens.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dispatchOverview],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    const value = Number(draft);
    if (!Number.isInteger(value) || value < 0) {
      setError("Informe um número inteiro de tokens, igual ou maior que zero.");
      return;
    }
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const res = await dispatchSaveReserve({ data: { totalTokens: value } });
      if (!res.ok) {
        setError(res.error || "Não foi possível salvar a reserva.");
        setSaving(false);
        return;
      }
      setSaved(true);
      await load(true);
    } catch {
      setError("Não foi possível salvar a reserva.");
    } finally {
      setSaving(false);
    }
  };

  const handleGrantTokens = async (userId: string, amount: number) => {
    setActingKey(`tok:${userId}`);
    setError("");
    setGrantMsg("");
    try {
      const res = await dispatchGrant({ data: { targetUserId: userId, tokensAmount: amount } });
      if (!res.ok) {
        setError(res.message);
      } else {
        setGrantMsg(`+${formatNumber(amount)} tokens distribuídos com sucesso.`);
        await load(true);
      }
    } catch {
      setError("Não foi possível distribuir os tokens.");
    } finally {
      setActingKey(null);
    }
  };

  const handleAdjustCredits = async (userId: string, delta: number) => {
    setActingKey(`vid:${userId}`);
    setError("");
    setGrantMsg("");
    try {
      const res = await dispatchAdjustCredits({ data: { targetUserId: userId, delta } });
      if (!res.ok) {
        setError(res.error);
      } else {
        setGrantMsg(
          `${delta >= 0 ? `+${delta}` : delta} créditos de vídeo aplicados (novo saldo: ${res.newCredits}).`,
        );
        await load(true);
      }
    } catch {
      setError("Não foi possível ajustar os créditos de vídeo.");
    } finally {
      setActingKey(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="ds-empty" style={{ flex: 1 }}>
        <LoaderCircle size={18} className="ds-spinner" />
        <p>Carregando reserva de tokens e créditos...</p>
      </div>
    );
  }

  if (!overview) {
    return (
      <div
        className="ds-card ds-card-pad-lg"
        style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}
      >
        <div style={{ color: "hsl(var(--scheme-destructive))", fontSize: 13 }}>
          {error || "Não foi possível carregar a reserva de tokens."}
        </div>
        <button
          type="button"
          className="ds-btn ds-btn-secondary ds-btn-sm"
          onClick={() => void load()}
        >
          <RefreshCw size={13} /> Tentar novamente
        </button>
      </div>
    );
  }

  const usedPct =
    overview.reserve_total > 0
      ? Math.min(100, (overview.consumed_total / overview.reserve_total) * 100)
      : 0;
  const isDepleted = overview.reserve_total > 0 && overview.available === 0;

  return (
    <div className="admin-pane">
      {error && (
        <div
          style={{
            fontSize: 12.5,
            color: "hsl(var(--scheme-destructive))",
            padding: "9px 14px",
            borderRadius: 10,
            background: "hsl(var(--scheme-destructive) / 0.08)",
            flexShrink: 0,
          }}
        >
          {error}
        </div>
      )}

      {/* Compact Pinned Reserve Summary & Control Bar */}
      <div
        className="admin-kpi-strip"
        style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", flexShrink: 0 }}
      >
        <div className="admin-kpi-card is-primary">
          <div className="admin-kpi-top">
            <span className="admin-kpi-label">Reserva Disponível</span>
            {isDepleted && <span className="ds-badge ds-badge-danger">Esgotada</span>}
          </div>
          <div className="admin-kpi-val">{formatNumber(overview.available)}</div>
          <div className="admin-kpi-sub">
            de {formatNumber(overview.reserve_total)} ({usedPct.toFixed(1)}% usado)
          </div>
          <div className="ds-progress" style={{ height: 4, marginTop: 2 }}>
            <div
              className="ds-progress-bar"
              style={{ width: `${usedPct}%`, background: usedPct > 80 ? "#F59E0B" : "#10B981" }}
            />
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Consumido Total</div>
          <div className="admin-kpi-val">{formatNumber(overview.consumed_total)}</div>
          <div className="admin-kpi-sub">
            ~{tokensToWords(overview.consumed_total)} palavras · em voo:{" "}
            {formatNumber(overview.reserved_in_flight)}
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Limites Alocados</div>
          <div className="admin-kpi-val">{formatNumber(overview.allocated_total)}</div>
          <div className="admin-kpi-sub">
            {formatNumber(overview.user_count)} contas cadastradas
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Créditos de Vídeo</div>
          <div className="admin-kpi-val">{formatNumber(overview.total_video_credits)}</div>
          <div className="admin-kpi-sub">saldo total em circulação</div>
        </div>
      </div>

      {/* Pinned Reserve Edit + Sub-View Switcher */}
      <div className="admin-pane-toolbar" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <input
            className="ds-input"
            inputMode="numeric"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value.replace(/[^0-9]/g, ""));
              setSaved(false);
            }}
            placeholder="Teto global de tokens"
            style={{ width: 190 }}
          />
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => void handleSave()}
            disabled={saving || draft === "" || draft === String(overview.reserve_total)}
          >
            {saving ? <LoaderCircle size={13} className="ds-spinner" /> : <Save size={13} />} Salvar
            teto
          </button>
          {saved && <span style={{ fontSize: 11.5, color: "#10B981" }}>Salvo!</span>}
          {grantMsg && <span style={{ fontSize: 11.5, color: "#10B981" }}>{grantMsg}</span>}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="admin-seg">
            <button
              type="button"
              className={subView === "accounts" ? "is-active" : ""}
              onClick={() => setSubView("accounts")}
            >
              Contas & Créditos
            </button>
            <button
              type="button"
              className={subView === "chart" ? "is-active" : ""}
              onClick={() => setSubView("chart")}
            >
              Gráfico 30d
            </button>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-sm"
            disabled={refreshing}
            onClick={() => void load(true)}
          >
            <RefreshCw size={12} className={refreshing ? "ds-spinner" : undefined} />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="admin-scroll-area">
        {subView === "chart" ? (
          <TokenUsageChart />
        ) : (
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Conta</th>
                  <th>Plano</th>
                  <th>Consumo de Tokens</th>
                  <th>Distribuir Tokens</th>
                  <th>Créditos Vídeo</th>
                  <th>Ajustar Vídeo</th>
                </tr>
              </thead>
              <tbody>
                {overview.users.map((u) => {
                  const pct =
                    u.tokens_limit > 0 ? Math.min(100, (u.tokens_used / u.tokens_limit) * 100) : 0;
                  const tokBusy = actingKey === `tok:${u.id}`;
                  const vidBusy = actingKey === `vid:${u.id}`;
                  return (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.full_name || "Sem nome"}</strong>
                        <small style={{ display: "block", color: "var(--text-3)" }}>
                          {u.company_name || "—"}
                        </small>
                      </td>
                      <td>
                        <span className="ds-badge">{PLAN_LABEL[u.plan] ?? u.plan}</span>
                      </td>
                      <td>
                        <div style={{ fontVariantNumeric: "tabular-nums" }}>
                          {formatNumber(u.tokens_used)}{" "}
                          <small>
                            / {formatNumber(u.tokens_limit)} ({pct.toFixed(0)}%)
                          </small>
                        </div>
                        <div className="ds-progress" style={{ marginTop: 4, width: 120 }}>
                          <div
                            className="ds-progress-bar"
                            style={{
                              width: `${pct}%`,
                              background: pct > 80 ? "#F59E0B" : "#10B981",
                            }}
                          />
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4 }}>
                          {[
                            { label: "+1M", amount: 1_000_000 },
                            { label: "+5M", amount: 5_000_000 },
                            { label: "+10M", amount: 10_000_000 },
                          ].map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              className="ds-btn ds-btn-secondary ds-btn-sm"
                              disabled={tokBusy}
                              onClick={() => void handleGrantTokens(u.id, opt.amount)}
                            >
                              {tokBusy ? (
                                <LoaderCircle size={11} className="ds-spinner" />
                              ) : (
                                <Plus size={11} />
                              )}
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td style={{ fontVariantNumeric: "tabular-nums" }}>
                        <strong>{formatNumber(u.credits)}</strong> <small>créd.</small>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4 }}>
                          {[
                            { label: "+5", delta: 5 },
                            { label: "+15", delta: 15 },
                            { label: "-5", delta: -5 },
                          ].map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              className={`ds-btn ds-btn-sm ${opt.delta < 0 ? "ds-btn-ghost" : "ds-btn-secondary"}`}
                              disabled={vidBusy}
                              onClick={() => void handleAdjustCredits(u.id, opt.delta)}
                            >
                              {vidBusy ? (
                                <LoaderCircle size={11} className="ds-spinner" />
                              ) : (
                                <Film size={11} />
                              )}
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {overview.users.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      style={{ textAlign: "center", padding: 36, color: "var(--text-3)" }}
                    >
                      Nenhuma conta encontrada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

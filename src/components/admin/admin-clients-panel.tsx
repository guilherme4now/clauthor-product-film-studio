import { useMemo, useState } from "react";
import {
  CreditCard,
  Crown,
  Download,
  Film,
  LoaderCircle,
  MessageCircle,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { AdminCustomerRow } from "@/lib/admin/admin-dashboard.server";
import { productSquads } from "@/lib/product-squads-data";
import { SINGLE_ALBUM_OFFER } from "@/lib/billing/pricing-catalog";

const PLAN_LABEL: Record<string, string> = {
  essential: "Essencial",
  scale: "Escala",
  enterprise: "Enterprise",
};

const SUB_LABEL: Record<string, string> = {
  active: "Ativa",
  past_due: "Pagamento atrasado",
  canceled: "Cancelada",
  trialing: "Em trial",
  none: "Sem assinatura",
};

type TeamSetting = {
  id: string;
  squad_id: string;
  squad_name: string;
  is_active: boolean;
  sort_order: number;
};

type Props = {
  customers: AdminCustomerRow[];
  userSubs: Record<
    string,
    Array<{ squad_id: string; squad_name: string; status: string; plan: string }>
  >;
  teamSettings: TeamSetting[];
  selectedUser: AdminCustomerRow | null;
  onSelectUser: (user: AdminCustomerRow | null) => void;
  actingId: string;
  actingSub: string;
  actingPayment: string;
  onChangePlan: (profileId: string, plan: "essential" | "scale" | "enterprise") => Promise<void>;
  onPromote: (profileId: string) => Promise<void>;
  onDemote: (profileId: string) => Promise<void>;
  onGrantTeam: (profileId: string, teamId: string, price: number) => Promise<void>;
  onRevokeTeam: (profileId: string, teamId: string) => Promise<void>;
  onSavePayment: (profileId: string, provider: string, status: string) => Promise<void>;
  onGrantTokens: (profileId: string, amount: number) => Promise<void>;
  onAdjustVideoCredits: (profileId: string, delta: number) => Promise<void>;
  onUpdateProfile?: (
    profileId: string,
    payload: { fullName: string; companyName: string; companySegment: string },
  ) => Promise<void>;
  onToggleSuspension?: (profileId: string, suspended: boolean) => Promise<void>;
  onPasswordReset?: (profileId: string, email: string) => Promise<void>;
  onDeleteAccount?: (profileId: string) => Promise<void>;
};

export function AdminClientsPanel({
  customers,
  userSubs,
  teamSettings,
  selectedUser,
  onSelectUser,
  actingId,
  actingSub,
  actingPayment,
  onChangePlan,
  onPromote,
  onDemote,
  onGrantTeam,
  onRevokeTeam,
  onSavePayment,
  onGrantTokens,
  onAdjustVideoCredits,
  onUpdateProfile,
  onToggleSuspension,
  onPasswordReset,
  onDeleteAccount,
}: Props) {
  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [drawerProvider, setDrawerProvider] = useState<Record<string, string>>({});
  const [drawerStatus, setDrawerStatus] = useState<Record<string, string>>({});
  const [profileDraft, setProfileDraft] = useState<
    Record<string, { fullName: string; companyName: string; companySegment: string }>
  >({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (planFilter !== "all" && c.plan !== planFilter) return false;
      if (statusFilter !== "all" && c.subscription_status !== statusFilter) return false;
      if (q) {
        const hay =
          `${c.full_name} ${c.email ?? ""} ${c.company_name} ${c.company_segment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customers, search, planFilter, statusFilter]);

  const exportCsv = () => {
    const headers = [
      "Nome",
      "Email",
      "Empresa",
      "Plano",
      "Status Assinatura",
      "Gateway",
      "Tokens Usados",
      "Limite Tokens",
      "Creditos Video",
      "Papel",
      "Criado em",
    ];
    const escape = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      headers.join(","),
      ...filtered.map((c) =>
        [
          c.full_name,
          c.email ?? "",
          c.company_name,
          c.plan,
          c.subscription_status,
          c.payment_provider ?? "",
          c.tokens_used,
          c.tokens_limit,
          c.credits,
          c.role,
          c.created_at,
        ]
          .map(escape)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clauthor-clientes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="admin-pane">
      {/* Pinned Filters & CSV Toolbar */}
      <div className="admin-pane-toolbar">
        <div style={{ position: "relative", flex: "1 1 260px", maxWidth: 400 }}>
          <Search
            size={14}
            style={{ position: "absolute", left: 12, top: 12, color: "var(--text-3)" }}
          />
          <input
            className="ds-input"
            style={{ paddingLeft: 36 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, e-mail, empresa ou segmento..."
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              style={{ position: "absolute", right: 10, top: 11, color: "var(--text-3)" }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <select
          className="ds-select"
          style={{ width: "auto" }}
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value)}
        >
          <option value="all">Todos os planos</option>
          <option value="essential">Essencial</option>
          <option value="scale">Escala</option>
          <option value="enterprise">Enterprise</option>
        </select>

        <select
          className="ds-select"
          style={{ width: "auto" }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">Todos os status</option>
          {Object.entries(SUB_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>

        <span style={{ fontSize: 11.5, color: "var(--text-3)", marginLeft: "auto" }}>
          {filtered.length} de {customers.length} clientes
        </span>

        <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={exportCsv}>
          <Download size={12} /> Exportar CSV
        </button>
      </div>

      {/* Scrollable Unified Clients Table */}
      <div className="admin-scroll-area">
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead>
              <tr>
                <th>Cliente & E-mail</th>
                <th>Empresa</th>
                <th>Plano & Assinatura</th>
                <th>Tokens</th>
                <th>Vídeos</th>
                <th>Times</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const subs = userSubs[row.id] ?? [];
                const pct =
                  row.tokens_limit > 0
                    ? Math.min(100, Math.round((row.tokens_used / row.tokens_limit) * 100))
                    : 0;
                return (
                  <tr key={row.id} onClick={() => onSelectUser(row)} style={{ cursor: "pointer" }}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <strong>{row.full_name}</strong>
                        {row.role === "admin" && (
                          <span className="ds-badge ds-badge-info" style={{ fontSize: 9 }}>
                            Admin
                          </span>
                        )}
                      </div>
                      <small style={{ display: "block", color: "var(--text-3)" }}>
                        {row.email ?? "Sem e-mail"} ·{" "}
                        {new Date(row.created_at).toLocaleDateString("pt-BR")}
                      </small>
                    </td>
                    <td>
                      {row.company_name || "—"}
                      <small style={{ display: "block", color: "var(--text-3)" }}>
                        {row.company_segment || "—"}
                      </small>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 5, alignItems: "center", flexWrap: "wrap" }}>
                        <span className="ds-badge ds-badge-info">
                          {row.payment_provider === "mercadopago" && row.plan === "essential"
                            ? `Álbum Avulso · R$ ${SINGLE_ALBUM_OFFER.priceBrl}`
                            : PLAN_LABEL[row.plan]}
                        </span>
                        <span
                          className={`ds-badge ${
                            row.subscription_status === "active"
                              ? "ds-badge-success"
                              : row.subscription_status === "past_due" ||
                                  row.subscription_status === "canceled"
                                ? "ds-badge-danger"
                                : ""
                          }`}
                        >
                          {SUB_LABEL[row.subscription_status] ?? row.subscription_status}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontVariantNumeric: "tabular-nums", marginBottom: 4 }}>
                        {row.tokens_used.toLocaleString("pt-BR")}{" "}
                        <small>/ {row.tokens_limit.toLocaleString("pt-BR")}</small>
                      </div>
                      <div className="ds-progress" style={{ width: 110 }}>
                        <div
                          className="ds-progress-bar"
                          style={{
                            width: `${pct}%`,
                            background: pct > 80 ? "#F59E0B" : "#10B981",
                          }}
                        />
                      </div>
                    </td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>
                      <strong>{row.credits}</strong> <small>créd.</small>
                    </td>
                    <td>
                      {subs.length > 0 ? (
                        <span className="ds-badge ds-badge-success">{subs.length} ativos</span>
                      ) : (
                        <small style={{ color: "var(--text-3)" }}>0</small>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => onSelectUser(row)}
                      >
                        Gerenciar 360º
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    style={{ textAlign: "center", padding: 40, color: "var(--text-3)" }}
                  >
                    Nenhum cliente encontrado com os filtros atuais.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 360° Customer Management Drawer */}
      {selectedUser &&
        (() => {
          const subs = userSubs[selectedUser.id] ?? [];
          const subIds = new Set(subs.map((s) => s.squad_id));
          const availableToGrant = teamSettings.filter(
            (t) => t.is_active && !subIds.has(t.squad_id),
          );
          const curProvider =
            drawerProvider[selectedUser.id] ?? selectedUser.payment_provider ?? "";
          const curStatus =
            drawerStatus[selectedUser.id] ?? selectedUser.subscription_status ?? "none";
          const paymentChanged =
            curProvider !== (selectedUser.payment_provider ?? "") ||
            curStatus !== (selectedUser.subscription_status ?? "none");
          const tokenPct =
            selectedUser.tokens_limit > 0
              ? Math.min(
                  100,
                  Math.round((selectedUser.tokens_used / selectedUser.tokens_limit) * 100),
                )
              : 0;

          return (
            <>
              <div
                onClick={() => onSelectUser(null)}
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
                  animation: "slide-in-right 0.22s ease-out",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "16px 20px",
                    borderBottom: "1px solid var(--border)",
                    flexShrink: 0,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                    <div
                      className="app-header-avatar"
                      style={{ width: 38, height: 38, fontSize: 14 }}
                    >
                      {selectedUser.full_name.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14.5,
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {selectedUser.full_name}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: "var(--text-3)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {selectedUser.email ?? "Sem e-mail"} · {selectedUser.company_name || "—"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="app-header-icon-btn"
                    onClick={() => onSelectUser(null)}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div
                  className="admin-scroll-area"
                  style={{ padding: 20, display: "flex", flexDirection: "column", gap: 18 }}
                >
                  {/* Metadata */}
                  <div
                    className="ds-grid-2"
                    style={{
                      gap: 10,
                      padding: 12,
                      borderRadius: 12,
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    <div>
                      <div className="ds-stat-label">Segmento / Porte</div>
                      <div style={{ fontSize: 12.5, marginTop: 3 }}>
                        {selectedUser.company_segment || "—"} · {selectedUser.company_size || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="ds-stat-label">Onboarding & WhatsApp</div>
                      <div
                        style={{
                          fontSize: 12.5,
                          marginTop: 3,
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <span
                          className={`ds-badge ${selectedUser.onboarding_completed ? "ds-badge-success" : ""}`}
                        >
                          {selectedUser.onboarding_completed ? "Ativado" : "Pendente"}
                        </span>
                        {selectedUser.whatsapp_status && (
                          <span
                            className={`ds-badge ${selectedUser.whatsapp_status === "open" ? "ds-badge-success" : ""}`}
                          >
                            <MessageCircle size={10} /> {selectedUser.whatsapp_status}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Plan & Role */}
                  <div>
                    <div className="ds-stat-label" style={{ marginBottom: 8 }}>
                      Plano & Permissão
                    </div>
                    <div
                      style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}
                    >
                      {(["essential", "scale", "enterprise"] as const).map((plan) => (
                        <button
                          key={plan}
                          type="button"
                          className={`ds-btn ds-btn-sm ${selectedUser.plan === plan ? "ds-btn-primary" : "ds-btn-secondary"}`}
                          onClick={() => void onChangePlan(selectedUser.id, plan)}
                          disabled={actingId === selectedUser.id}
                        >
                          {PLAN_LABEL[plan]}
                        </button>
                      ))}
                      <div style={{ marginLeft: "auto" }}>
                        {selectedUser.role !== "admin" ? (
                          <button
                            type="button"
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            onClick={() => void onPromote(selectedUser.id)}
                            disabled={actingId === selectedUser.id}
                          >
                            <Crown size={12} /> Promover
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="ds-btn ds-btn-ghost ds-btn-sm"
                            onClick={() => void onDemote(selectedUser.id)}
                            disabled={actingId === selectedUser.id}
                          >
                            Revogar Admin
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Billing & Payment */}
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                    }}
                  >
                    <div className="ds-stat-label" style={{ marginBottom: 10 }}>
                      Assinatura & Pagamento
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr auto",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <select
                        className="ds-select"
                        value={curProvider}
                        onChange={(e) =>
                          setDrawerProvider((p) => ({ ...p, [selectedUser.id]: e.target.value }))
                        }
                      >
                        <option value="">Sem gateway</option>
                        <option value="stripe">Stripe</option>
                      </select>
                      <select
                        className="ds-select"
                        value={curStatus}
                        onChange={(e) =>
                          setDrawerStatus((p) => ({ ...p, [selectedUser.id]: e.target.value }))
                        }
                      >
                        {Object.entries(SUB_LABEL).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="ds-btn ds-btn-primary ds-btn-sm"
                        disabled={actingPayment === selectedUser.id || !paymentChanged}
                        onClick={() => void onSavePayment(selectedUser.id, curProvider, curStatus)}
                      >
                        <CreditCard size={12} />{" "}
                        {actingPayment === selectedUser.id ? "..." : "Salvar"}
                      </button>
                    </div>
                  </div>

                  {/* Tokens & Direct Grant */}
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 6,
                      }}
                    >
                      <span className="ds-stat-label">Tokens IA</span>
                      <strong style={{ fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
                        {selectedUser.tokens_used.toLocaleString("pt-BR")} /{" "}
                        {selectedUser.tokens_limit.toLocaleString("pt-BR")} ({tokenPct}%)
                      </strong>
                    </div>
                    <div className="ds-progress" style={{ marginBottom: 10 }}>
                      <div
                        className="ds-progress-bar"
                        style={{
                          width: `${tokenPct}%`,
                          background: tokenPct > 80 ? "#F59E0B" : "#10B981",
                        }}
                      />
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {[
                        { label: "+1M", amount: 1_000_000 },
                        { label: "+5M", amount: 5_000_000 },
                        { label: "+10M", amount: 10_000_000 },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          className="ds-btn ds-btn-secondary ds-btn-sm"
                          disabled={actingId === `tokens:${selectedUser.id}`}
                          onClick={() => void onGrantTokens(selectedUser.id, opt.amount)}
                        >
                          {actingId === `tokens:${selectedUser.id}` ? (
                            <LoaderCircle size={11} className="ds-spinner" />
                          ) : (
                            <Plus size={11} />
                          )}{" "}
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Video Credits Management */}
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 10,
                      }}
                    >
                      <span
                        className="ds-stat-label"
                        style={{ display: "flex", alignItems: "center", gap: 6 }}
                      >
                        <Film size={12} /> Créditos de Vídeo (Influencer IA)
                      </span>
                      <strong style={{ fontSize: 15, fontVariantNumeric: "tabular-nums" }}>
                        {selectedUser.credits} créditos
                      </strong>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {[
                        { label: "+5", delta: 5 },
                        { label: "+15", delta: 15 },
                        { label: "+30", delta: 30 },
                        { label: "-5", delta: -5 },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          className={`ds-btn ds-btn-sm ${opt.delta < 0 ? "ds-btn-ghost" : "ds-btn-secondary"}`}
                          disabled={actingId === `credits:${selectedUser.id}`}
                          onClick={() => void onAdjustVideoCredits(selectedUser.id, opt.delta)}
                        >
                          {opt.label} créd.
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Teams Grant / Revoke */}
                  <div>
                    <div className="ds-stat-label" style={{ marginBottom: 8 }}>
                      Times de Agentes
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                      {subs.map((sub) => (
                        <span
                          key={sub.squad_id}
                          className="ds-badge ds-badge-info"
                          style={{ gap: 6 }}
                        >
                          {sub.squad_name}
                          <button
                            type="button"
                            onClick={() => void onRevokeTeam(selectedUser.id, sub.squad_id)}
                            disabled={actingSub === `${selectedUser.id}:${sub.squad_id}`}
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                      {subs.length === 0 && (
                        <small style={{ color: "var(--text-3)" }}>Nenhum time concedido.</small>
                      )}
                    </div>
                    {availableToGrant.length > 0 && (
                      <select
                        className="ds-select"
                        value=""
                        onChange={(e) => {
                          const teamId = e.target.value;
                          const team = teamSettings.find((s) => s.squad_id === teamId);
                          const tpl = productSquads.find((p) => p.id === teamId);
                          if (team)
                            void onGrantTeam(selectedUser.id, team.squad_id, tpl?.price ?? 0);
                        }}
                      >
                        <option value="">Conceder novo time...</option>
                        {availableToGrant.map((t) => (
                          <option key={t.squad_id} value={t.squad_id}>
                            {t.squad_name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Gestão de Conta & Segurança */}
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 6,
                      }}
                    >
                      <span className="ds-stat-label">Gestão de Conta & Segurança</span>
                      <span style={{ fontSize: 11, color: "var(--text-3)" }}>
                        Último acesso:{" "}
                        <strong>
                          {selectedUser.last_sign_in_at
                            ? new Date(selectedUser.last_sign_in_at).toLocaleString("pt-BR")
                            : "Nunca acessou"}
                        </strong>
                        {selectedUser.is_banned && (
                          <span
                            className="ds-badge"
                            style={{
                              marginLeft: 6,
                              background: "rgba(255,46,80,0.16)",
                              color: "#FF2E50",
                            }}
                          >
                            Suspensa
                          </span>
                        )}
                      </span>
                    </div>

                    {onUpdateProfile && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {(() => {
                          const draft = profileDraft[selectedUser.id] ?? {
                            fullName: selectedUser.full_name,
                            companyName: selectedUser.company_name,
                            companySegment: selectedUser.company_segment,
                          };
                          return (
                            <>
                              <input
                                className="ds-input"
                                placeholder="Nome completo"
                                value={draft.fullName}
                                onChange={(e) =>
                                  setProfileDraft((prev) => ({
                                    ...prev,
                                    [selectedUser.id]: { ...draft, fullName: e.target.value },
                                  }))
                                }
                              />
                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                                <input
                                  className="ds-input"
                                  placeholder="Empresa"
                                  value={draft.companyName}
                                  onChange={(e) =>
                                    setProfileDraft((prev) => ({
                                      ...prev,
                                      [selectedUser.id]: { ...draft, companyName: e.target.value },
                                    }))
                                  }
                                />
                                <input
                                  className="ds-input"
                                  placeholder="Segmento"
                                  value={draft.companySegment}
                                  onChange={(e) =>
                                    setProfileDraft((prev) => ({
                                      ...prev,
                                      [selectedUser.id]: {
                                        ...draft,
                                        companySegment: e.target.value,
                                      },
                                    }))
                                  }
                                />
                              </div>
                              <div>
                                <button
                                  type="button"
                                  className="ds-btn ds-btn-secondary ds-btn-sm"
                                  disabled={
                                    actingId === `profile:${selectedUser.id}` ||
                                    !draft.fullName.trim()
                                  }
                                  onClick={() => void onUpdateProfile(selectedUser.id, draft)}
                                >
                                  Salvar dados cadastrais
                                </button>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    )}

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 6,
                        paddingTop: 8,
                        borderTop: "1px solid var(--border)",
                      }}
                    >
                      {onPasswordReset && selectedUser.email && (
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary ds-btn-sm"
                          disabled={actingId === `reset:${selectedUser.id}`}
                          onClick={() =>
                            void onPasswordReset(selectedUser.id, selectedUser.email!)
                          }
                        >
                          Gerar link de senha
                        </button>
                      )}
                      {onToggleSuspension && selectedUser.role !== "admin" && (
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary ds-btn-sm"
                          disabled={actingId === `suspend:${selectedUser.id}`}
                          onClick={() => {
                            const next = !selectedUser.is_banned;
                            const ok = window.confirm(
                              next
                                ? `Suspender a conta de ${selectedUser.full_name}? O usuário não conseguirá fazer login até ser reativado.`
                                : `Reativar a conta de ${selectedUser.full_name}?`,
                            );
                            if (ok) void onToggleSuspension(selectedUser.id, next);
                          }}
                        >
                          {selectedUser.is_banned ? "Reativar conta" : "Suspender conta"}
                        </button>
                      )}
                      {onDeleteAccount && selectedUser.role !== "admin" && (
                        <button
                          type="button"
                          className="ds-btn ds-btn-ghost ds-btn-sm"
                          style={{ color: "#FF2E50" }}
                          disabled={actingId === `delete:${selectedUser.id}`}
                          onClick={() => {
                            const ok = window.confirm(
                              `ATENÇÃO: excluir permanentemente a conta de ${selectedUser.full_name} (${selectedUser.email ?? selectedUser.id})? Esta ação não pode ser desfeita.`,
                            );
                            if (ok) void onDeleteAccount(selectedUser.id);
                          }}
                        >
                          Excluir conta
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          );
        })()}
    </div>
  );
}

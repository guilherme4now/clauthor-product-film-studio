import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Bot,
  Clapperboard,
  ExternalLink,
  Film,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
} from "lucide-react";
import { getAdminProductionFeed } from "@/lib/admin/admin-dashboard.functions";
import type { AdminProductionFeed } from "@/lib/admin/admin-dashboard.server";

type SubView = "videos" | "whatsapp" | "reels" | "squads";

function statusBadgeClass(status: string): string {
  if (
    status === "completed" ||
    status === "open" ||
    status === "connected" ||
    status === "exported"
  ) {
    return "ds-badge ds-badge-success";
  }
  if (
    status === "failed" ||
    status === "error" ||
    status === "close" ||
    status === "disconnected"
  ) {
    return "ds-badge ds-badge-danger";
  }
  if (status === "processing" || status === "running" || status === "pending") {
    return "ds-badge ds-badge-warning";
  }
  return "ds-badge";
}

export function AdminProductionPanel() {
  const [subView, setSubView] = useState<SubView>("videos");
  const [feed, setFeed] = useState<AdminProductionFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const dispatchFeed = useServerFn(getAdminProductionFeed);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setRefreshing(true);
      setError("");
      try {
        const res = await dispatchFeed();
        if (!res.ok) {
          setError(res.error);
        } else {
          setFeed(res.data);
        }
      } catch {
        setError("Não foi possível carregar o feed de produção.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dispatchFeed],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !feed) {
    return (
      <div className="ds-empty" style={{ flex: 1 }}>
        <LoaderCircle size={20} className="ds-spinner" />
        <p>Carregando produção e canais...</p>
      </div>
    );
  }

  return (
    <div className="admin-pane">
      {error && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            background: "hsl(var(--scheme-destructive) / 0.08)",
            color: "hsl(var(--scheme-destructive))",
            fontSize: 12.5,
          }}
        >
          {error}
        </div>
      )}

      <div className="admin-pane-toolbar" style={{ justifyContent: "space-between" }}>
        <div className="admin-seg" role="tablist">
          <button
            type="button"
            className={subView === "videos" ? "is-active" : ""}
            onClick={() => setSubView("videos")}
          >
            <Film size={12} style={{ display: "inline", marginRight: 5 }} />
            Vídeos IA ({feed?.videos.length ?? 0})
          </button>
          <button
            type="button"
            className={subView === "whatsapp" ? "is-active" : ""}
            onClick={() => setSubView("whatsapp")}
          >
            <MessageCircle size={12} style={{ display: "inline", marginRight: 5 }} />
            WhatsApp ({feed?.whatsapp.length ?? 0})
          </button>
          <button
            type="button"
            className={subView === "reels" ? "is-active" : ""}
            onClick={() => setSubView("reels")}
          >
            <Clapperboard size={12} style={{ display: "inline", marginRight: 5 }} />
            Reels 9:16 ({feed?.reels.length ?? 0})
          </button>
          <button
            type="button"
            className={subView === "squads" ? "is-active" : ""}
            onClick={() => setSubView("squads")}
          >
            <Bot size={12} style={{ display: "inline", marginRight: 5 }} />
            Times IA ({feed?.squadRuns.length ?? 0})
          </button>
        </div>

        <button
          type="button"
          className="ds-btn ds-btn-ghost ds-btn-sm"
          disabled={refreshing}
          onClick={() => void load(true)}
        >
          <RefreshCw size={12} className={refreshing ? "ds-spinner" : undefined} /> Atualizar
        </button>
      </div>

      <div className="admin-scroll-area">
        {subView === "videos" && (
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Status</th>
                  <th>Duração</th>
                  <th>Créditos</th>
                  <th>Detalhe / Link</th>
                  <th>Data</th>
                </tr>
              </thead>
              <tbody>
                {(feed?.videos ?? []).map((v) => (
                  <tr key={v.id}>
                    <td>
                      <strong>{v.user_name}</strong>
                    </td>
                    <td>
                      <span className={statusBadgeClass(v.status)}>{v.status}</span>
                    </td>
                    <td>{v.duration_seconds}s</td>
                    <td>{v.credits_cost} créd.</td>
                    <td style={{ maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {v.error_message ? (
                        <span style={{ color: "hsl(var(--scheme-destructive))", fontSize: 11 }}>
                          {v.error_message}
                        </span>
                      ) : v.video_url ? (
                        <a
                          href={v.video_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            color: "#38BDF8",
                          }}
                        >
                          Abrir vídeo <ExternalLink size={11} />
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <small>{new Date(v.created_at).toLocaleString("pt-BR")}</small>
                    </td>
                  </tr>
                ))}
                {(feed?.videos.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: 36 }}>
                      Nenhuma geração de vídeo registrada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {subView === "whatsapp" && (
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Instância</th>
                  <th>Número</th>
                  <th>Status</th>
                  <th>Modo</th>
                  <th>Último erro</th>
                </tr>
              </thead>
              <tbody>
                {(feed?.whatsapp ?? []).map((w) => (
                  <tr key={w.id}>
                    <td>
                      <strong>{w.user_name}</strong>
                    </td>
                    <td>
                      <code>{w.instance_name}</code>
                    </td>
                    <td>{w.phone_number ?? "—"}</td>
                    <td>
                      <span className={statusBadgeClass(w.status)}>{w.status}</span>
                    </td>
                    <td>
                      <span className="ds-badge">{w.reply_mode}</span>
                    </td>
                    <td
                      style={{
                        maxWidth: 260,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        color: w.last_error ? "hsl(var(--scheme-destructive))" : undefined,
                      }}
                    >
                      {w.last_error ?? "—"}
                    </td>
                  </tr>
                ))}
                {(feed?.whatsapp.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: 36 }}>
                      Nenhuma conexão WhatsApp encontrada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {subView === "reels" && (
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Projeto</th>
                  <th>Status</th>
                  <th>Duração</th>
                  <th>Criado em</th>
                </tr>
              </thead>
              <tbody>
                {(feed?.reels ?? []).map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.user_name}</strong>
                    </td>
                    <td>{r.title}</td>
                    <td>
                      <span className={statusBadgeClass(r.status)}>{r.status}</span>
                    </td>
                    <td>{r.duration_seconds}s</td>
                    <td>
                      <small>{new Date(r.created_at).toLocaleString("pt-BR")}</small>
                    </td>
                  </tr>
                ))}
                {(feed?.reels.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: 36 }}>
                      Nenhum projeto Reels encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {subView === "squads" && (
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Status</th>
                  <th>Tokens</th>
                  <th>Pedido / Erro</th>
                  <th>Data</th>
                </tr>
              </thead>
              <tbody>
                {(feed?.squadRuns ?? []).map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.user_name}</strong>
                    </td>
                    <td>
                      <span className={statusBadgeClass(s.status)}>{s.status}</span>
                    </td>
                    <td>{s.total_tokens.toLocaleString("pt-BR")}</td>
                    <td style={{ maxWidth: 340, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {s.error_message ? (
                        <span style={{ color: "hsl(var(--scheme-destructive))" }}>
                          {s.error_message}
                        </span>
                      ) : (
                        s.request_text.slice(0, 90)
                      )}
                    </td>
                    <td>
                      <small>{new Date(s.created_at).toLocaleString("pt-BR")}</small>
                    </td>
                  </tr>
                ))}
                {(feed?.squadRuns.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: 36 }}>
                      Nenhuma execução de time encontrada.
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

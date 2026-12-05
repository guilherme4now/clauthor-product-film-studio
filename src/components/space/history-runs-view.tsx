import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  LoaderCircle,
  MessageSquare,
  Search,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { TeamTemplate } from "@/lib/product-squads-data";
import type { NeedConfig } from "@/lib/need-config";
import { ChatMessageBody } from "@/components/space/chat-message-renderer";
import { cn } from "@/lib/utils";

export type HistoryRun = {
  id: string;
  source: "squad" | "agent";
  agent_slug: string;
  status: string;
  created_at: string;
  input_preview?: string | null;
  output_text?: string | null;
  error_message?: string | null;
  tokens_used?: number | null;
};

export type SquadRunRow = {
  id: string;
  squad_config_id: string | null;
  status: string;
  created_at: string;
  request_text: string;
  final_output: string | null;
  error_message: string | null;
  total_tokens: number;
};

export type AgentRunRow = {
  id: string;
  agent_slug: string;
  status: string;
  created_at: string;
  input_preview: string | null;
  output_text: string | null;
  tokens_used: number;
};

type SquadTaskDetail = {
  id: string;
  agent_name: string | null;
  description: string | null;
  status: string;
  output_data: unknown;
  step_order: number;
};

type StatusFilter = "all" | "done" | "pending" | "error";

function extractTaskOutput(outputData: unknown): string {
  if (!outputData) return "";
  if (typeof outputData === "string") return outputData;
  if (typeof outputData === "object") {
    const record = outputData as Record<string, unknown>;
    if (typeof record.text === "string") return record.text;
    if (typeof record.output === "string") return record.output;
    if (typeof record.content === "string") return record.content;
    try {
      return JSON.stringify(outputData, null, 2);
    } catch {
      return "";
    }
  }
  return "";
}

export function mergeHistoryRuns(squadRuns: SquadRunRow[], agentRuns: AgentRunRow[]): HistoryRun[] {
  const fromSquads: HistoryRun[] = squadRuns.map((row) => ({
    id: row.id,
    source: "squad",
    agent_slug: row.squad_config_id ?? "squad",
    status: row.status,
    created_at: row.created_at,
    input_preview: row.request_text,
    output_text: row.final_output,
    error_message: row.error_message,
    tokens_used: row.total_tokens,
  }));

  const fromAgents: HistoryRun[] = agentRuns
    .filter((agentRow) => {
      if (agentRow.agent_slug !== "squad") return true;
      const agentTime = new Date(agentRow.created_at).getTime();
      const agentPrefix = (agentRow.input_preview ?? "").trim().slice(0, 60);
      const hasMatchingSquad = squadRuns.some((sRow) => {
        const squadTime = new Date(sRow.created_at).getTime();
        const closeInTime = Math.abs(agentTime - squadTime) < 10 * 60 * 1000;
        const sameText = !agentPrefix || sRow.request_text.trim().slice(0, 60) === agentPrefix;
        return closeInTime && sameText;
      });
      return !hasMatchingSquad;
    })
    .map((row) => ({
      id: row.id,
      source: "agent",
      agent_slug: row.agent_slug,
      status: row.status,
      created_at: row.created_at,
      input_preview: row.input_preview,
      output_text: row.output_text,
      tokens_used: row.tokens_used,
    }));

  return [...fromSquads, ...fromAgents].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

function getStatusInfo(status: string): { label: string; tone: "done" | "error" | "pending" } {
  if (status === "completed") return { label: "Concluído", tone: "done" };
  if (status === "failed" || status === "error" || status === "timed_out") {
    return { label: "Aviso", tone: "error" };
  }
  if (status === "waiting_approval") return { label: "Aprovação", tone: "pending" };
  if (status === "running" || status === "pending") return { label: "Rodando", tone: "pending" };
  if (status === "cancelled") return { label: "Cancelado", tone: "error" };
  return { label: status, tone: "pending" };
}

function formatRelative(iso: string): string {
  const d = new Date(iso);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `${diffMin}min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD}d`;
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(d);
}

function getDateBucket(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 6 * 86_400_000;
  const ts = date.getTime();
  if (ts >= startOfToday) return "Hoje";
  if (ts >= startOfYesterday) return "Ontem";
  if (ts >= startOfWeek) return "Últimos 7 dias";
  return "Anteriores";
}

interface HistoryRunsViewProps {
  runs: HistoryRun[];
  search: string;
  onSearchChange: (value: string) => void;
  allTeams: TeamTemplate[];
  needs: NeedConfig[];
  subscribedTeamIds: Set<string>;
  onOpenTeam: (team: TeamTemplate) => void;
  onSelectNeed: (need: NeedConfig) => void;
  onGoToChat: () => void;
}

export function HistoryRunsView({
  runs,
  search,
  onSearchChange,
  allTeams,
  needs,
  subscribedTeamIds,
  onOpenTeam,
  onSelectNeed,
  onGoToChat,
}: HistoryRunsViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedRun, setSelectedRun] = useState<HistoryRun | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [tasks, setTasks] = useState<SquadTaskDetail[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [copied, setCopied] = useState(false);

  const resolveRunMeta = (run: HistoryRun) => {
    const team = allTeams.find((t) => t.id === run.agent_slug);
    const need = needs.find((n) => n.squadId === run.agent_slug);
    const title =
      team?.name ??
      need?.title ??
      (run.agent_slug === "squad" ? "Execução de Time" : run.agent_slug);
    return { team, need, title };
  };

  const counts = useMemo(() => {
    let done = 0;
    let pending = 0;
    let error = 0;
    for (const r of runs) {
      const t = getStatusInfo(r.status).tone;
      if (t === "done") done += 1;
      else if (t === "pending") pending += 1;
      else error += 1;
    }
    return { all: runs.length, done, pending, error };
  }, [runs]);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runs.filter((r) => {
      if (statusFilter !== "all" && getStatusInfo(r.status).tone !== statusFilter) return false;
      if (!q) return true;
      const { team, need, title } = resolveRunMeta(r);
      return `${title} ${team?.name ?? ""} ${need?.title ?? ""} ${r.input_preview ?? ""} ${r.output_text ?? ""}`
        .toLowerCase()
        .includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, search, statusFilter, allTeams, needs]);

  const groupedRuns = useMemo(() => {
    const groups: Array<{ label: string; items: HistoryRun[] }> = [];
    const map = new Map<string, HistoryRun[]>();
    for (const run of filteredRuns) {
      const bucket = getDateBucket(run.created_at);
      const list = map.get(bucket);
      if (list) list.push(run);
      else {
        const next = [run];
        map.set(bucket, next);
        groups.push({ label: bucket, items: next });
      }
    }
    return groups;
  }, [filteredRuns]);

  const activeRun = useMemo(() => {
    if (
      selectedRun &&
      filteredRuns.some((r) => r.id === selectedRun.id && r.source === selectedRun.source)
    ) {
      return selectedRun;
    }
    return filteredRuns[0] ?? null;
  }, [selectedRun, filteredRuns]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  useEffect(() => {
    setTasks([]);
    setShowSteps(false);
    setCopied(false);
    if (!activeRun || activeRun.source !== "squad") return;
    let active = true;
    setLoadingTasks(true);
    supabase
      .from("squad_tasks")
      .select("id, agent_name, description, status, output_data, step_order")
      .eq("execution_id", activeRun.id)
      .order("step_order", { ascending: true })
      .then(({ data }) => {
        if (!active) return;
        setTasks((data as SquadTaskDetail[] | null) ?? []);
        setLoadingTasks(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRun?.id, activeRun?.source]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const handleDownloadTxt = (title: string, prompt: string | null | undefined, output: string) => {
    const content = [`# ${title}`, "", prompt ? `Pedido:\n${prompt}\n` : "", "Entrega:", output]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clauthor-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderReader = (run: HistoryRun, closable?: boolean) => {
    const meta = resolveRunMeta(run);
    const status = getStatusInfo(run.status);
    const primaryOutput = (run.output_text ?? "").trim();
    const canReopenTeam = Boolean(
      meta.team && (subscribedTeamIds.has(meta.team.id) || meta.team.usesReelsStudio),
    );

    return (
      <div className="min-reader">
        <div className="min-reader-head">
          <div className="min-reader-title">
            <h3>{meta.title}</h3>
            <span>
              <em className={cn("min-status-dot", `is-${status.tone}`)} />
              {status.label} ·{" "}
              {new Date(run.created_at).toLocaleString("pt-BR", {
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>

          <div className="min-reader-actions">
            {primaryOutput && (
              <>
                <button
                  type="button"
                  className="min-icon-pill"
                  onClick={() => void handleCopy(primaryOutput)}
                  title="Copiar resultado"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? "Copiado" : "Copiar"}</span>
                </button>
                <button
                  type="button"
                  className="min-icon-pill"
                  onClick={() => handleDownloadTxt(meta.title, run.input_preview, primaryOutput)}
                  title="Baixar .TXT"
                >
                  <Download size={13} />
                </button>
              </>
            )}
            {closable && (
              <button
                type="button"
                className="min-icon-btn"
                aria-label="Fechar"
                onClick={() => setMobileOpen(false)}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="min-reader-body">
          {run.input_preview && (
            <div className="min-reader-prompt">
              <span className="min-section-label">Pedido</span>
              <p>{run.input_preview}</p>
            </div>
          )}

          {run.error_message && (
            <div className="min-reader-error" role="alert">
              {run.error_message}
            </div>
          )}

          <div className="min-reader-output">
            <span className="min-section-label">Resultado</span>
            {primaryOutput ? (
              <div className="min-reader-prose">
                <ChatMessageBody text={primaryOutput} role="assistant" />
              </div>
            ) : (
              <p className="min-muted">
                {status.tone === "pending"
                  ? "Execução em andamento."
                  : "Nenhum texto registrado para esta execução."}
              </p>
            )}
          </div>

          {run.source === "squad" && (
            <div className="min-reader-steps">
              <button
                type="button"
                className="min-collapse-btn"
                aria-expanded={showSteps}
                onClick={() => setShowSteps((v) => !v)}
              >
                <span>Etapas dos agentes ({loadingTasks ? "…" : tasks.length})</span>
                <ChevronDown size={14} className={cn("min-chevron", showSteps && "is-open")} />
              </button>

              {showSteps && (
                <div className="min-steps-stack">
                  {loadingTasks ? (
                    <div
                      className="min-muted"
                      style={{ display: "inline-flex", gap: 6, alignItems: "center" }}
                    >
                      <LoaderCircle size={13} className="ms-spinner" /> Carregando…
                    </div>
                  ) : tasks.length === 0 ? (
                    <p className="min-muted">Sem etapas registradas.</p>
                  ) : (
                    tasks.map((task, idx) => {
                      const out = extractTaskOutput(task.output_data);
                      return (
                        <div key={task.id} className="min-step-row">
                          <div className="min-step-head">
                            <span className="min-agent-num">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <strong>{task.agent_name || `Agente ${idx + 1}`}</strong>
                          </div>
                          {task.description && <p className="min-muted">{task.description}</p>}
                          {out && (
                            <div className="min-step-prose">
                              <ChatMessageBody text={out} role="assistant" />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="min-reader-foot">
          {canReopenTeam && meta.team ? (
            <button
              type="button"
              className="min-primary-btn"
              onClick={() => {
                setMobileOpen(false);
                onOpenTeam(meta.team!);
              }}
            >
              Abrir {meta.team.name} <ArrowUpRight size={14} />
            </button>
          ) : meta.need ? (
            <button
              type="button"
              className="min-primary-btn"
              onClick={() => {
                setMobileOpen(false);
                onSelectNeed(meta.need!);
              }}
            >
              Executar novamente <ArrowUpRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              className="min-primary-btn"
              onClick={() => {
                setMobileOpen(false);
                onGoToChat();
              }}
            >
              Ir para o chat <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-page hm-page">
      <header className="min-header">
        <div className="min-header-title">
          <h2>Histórico</h2>
          <span>{runs.length} registros</span>
        </div>

        <div className="min-search">
          <Search size={14} strokeWidth={1.75} className="min-search-icon" aria-hidden="true" />
          <input
            type="text"
            aria-label="Buscar conversas"
            placeholder="Buscar no histórico…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="min-search-clear"
              aria-label="Limpar busca"
              onClick={() => onSearchChange("")}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </header>

      <nav className="min-tabs" role="tablist" aria-label="Filtrar histórico">
        {(
          [
            { id: "all", label: "Todas", count: counts.all },
            { id: "done", label: "Concluídas", count: counts.done },
            { id: "pending", label: "Em andamento", count: counts.pending },
            { id: "error", label: "Avisos", count: counts.error },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.id}
            className={cn("min-tab", statusFilter === tab.id && "is-active")}
            onClick={() => setStatusFilter(tab.id)}
          >
            {tab.label}
            <span>{tab.count}</span>
          </button>
        ))}
      </nav>

      {runs.length === 0 ? (
        <div className="min-empty">
          <MessageSquare size={20} strokeWidth={1.5} />
          <p>Nenhuma execução registrada ainda.</p>
          <button type="button" className="min-primary-btn" onClick={onGoToChat}>
            Ir para o chat <ArrowUpRight size={14} />
          </button>
        </div>
      ) : filteredRuns.length === 0 ? (
        <div className="min-empty">
          <p>Nenhum resultado para este filtro.</p>
          <button
            type="button"
            className="min-text-btn"
            onClick={() => {
              onSearchChange("");
              setStatusFilter("all");
            }}
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="min-split">
          <div className="min-list-col">
            {groupedRuns.map((group) => (
              <div key={group.label} className="min-group">
                <div className="min-section-label">{group.label}</div>
                <div className="min-rows">
                  {group.items.map((run) => {
                    const meta = resolveRunMeta(run);
                    const statusInfo = getStatusInfo(run.status);
                    const isSelected = activeRun?.id === run.id && activeRun?.source === run.source;
                    const prompt = (run.input_preview ?? "").trim() || "Solicitação sem resumo";

                    return (
                      <button
                        key={`${run.source}-${run.id}`}
                        type="button"
                        className={cn("min-row", isSelected && "is-selected")}
                        onClick={() => {
                          setSelectedRun(run);
                          setMobileOpen(true);
                        }}
                      >
                        <div className="min-row-top">
                          <span className="min-row-title">
                            <em className={cn("min-status-dot", `is-${statusInfo.tone}`)} />
                            {meta.title}
                          </span>
                          <span className="min-row-time">{formatRelative(run.created_at)}</span>
                        </div>
                        <p className="min-row-prompt">{prompt}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <aside className="min-reader-col" aria-label="Leitor de entrega">
            {activeRun ? renderReader(activeRun, false) : null}
          </aside>
        </div>
      )}

      {mobileOpen && activeRun && (
        <div
          className="min-drawer-backdrop is-mobile-only"
          role="dialog"
          aria-modal="true"
          aria-label="Detalhes da execução"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="min-drawer is-wide">{renderReader(activeRun, true)}</div>
        </div>
      )}
    </div>
  );
}

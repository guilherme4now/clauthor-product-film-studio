import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  LayoutGrid,
  Layers,
  LoaderCircle,
  MessageSquare,
  PanelLeft,
  RefreshCw,
  Search,
  Sparkles,
  X,
  Zap,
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

/**
 * Merges `squad_runs` (rich team executions with real squad_config_id + full output)
 * and `agent_runs` (single-agent or legacy summary rows) into one deduplicated timeline.
 */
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
    return { label: "Erro", tone: "error" };
  }
  if (status === "waiting_approval") return { label: "Aguardando aprovação", tone: "pending" };
  if (status === "running" || status === "pending")
    return { label: "Em andamento", tone: "pending" };
  if (status === "cancelled") return { label: "Cancelado", tone: "error" };
  return { label: status, tone: "pending" };
}

function formatRelative(iso: string): string {
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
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

function formatTokensCompact(tokens?: number | null): string | null {
  if (!tokens || tokens <= 0) return null;
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}k`;
  return String(tokens);
}

function stripMarkdownPreview(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[#*_`>[\]()]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);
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
  const [layoutMode, setLayoutMode] = useState<"split" | "grid">("split");
  const [selectedRun, setSelectedRun] = useState<HistoryRun | null>(null);
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [tasks, setTasks] = useState<SquadTaskDetail[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleDownloadTxt = (title: string, prompt: string | null | undefined, output: string) => {
    const content = [
      `# ${title}`,
      "",
      prompt ? `Solicitação:\n${prompt}\n` : "",
      "Entrega:",
      output,
    ]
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

  const resolveRunMeta = (run: HistoryRun) => {
    const team = allTeams.find((t) => t.id === run.agent_slug);
    const need = needs.find((n) => n.squadId === run.agent_slug);
    const title =
      team?.name ??
      need?.title ??
      (run.agent_slug === "squad" ? "Execução de Time" : run.agent_slug);
    const accent = team?.accent ?? "#e5484d";
    return { team, need, title, accent };
  };

  const stats = useMemo(() => {
    let done = 0;
    let pending = 0;
    let error = 0;
    for (const r of runs) {
      const t = getStatusInfo(r.status).tone;
      if (t === "done") done += 1;
      else if (t === "pending") pending += 1;
      else error += 1;
    }
    return { total: runs.length, done, pending, error };
  }, [runs]);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runs.filter((r) => {
      if (statusFilter !== "all" && getStatusInfo(r.status).tone !== statusFilter) return false;
      if (!q) return true;
      const { team, need, title } = resolveRunMeta(r);
      const haystack =
        `${title} ${team?.name ?? ""} ${need?.title ?? ""} ${r.input_preview ?? ""} ${r.output_text ?? ""}`.toLowerCase();
      return haystack.includes(q);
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

  // Keep desktop inspector populated with the first visible item automatically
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
    if (!mobileModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileModalOpen]);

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
  }, [activeRun?.id, activeRun?.source]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const renderDetailContent = (run: HistoryRun, showClose?: boolean) => {
    const meta = resolveRunMeta(run);
    const status = getStatusInfo(run.status);
    const Icon = meta.team?.icon ?? MessageSquare;
    const tokenLabel = formatTokensCompact(run.tokens_used);
    const canReopenTeam = Boolean(
      meta.team && (subscribedTeamIds.has(meta.team.id) || meta.team.usesReelsStudio),
    );
    const primaryOutput = (run.output_text ?? "").trim();

    return (
      <div className="hm-detail-card" style={{ "--hm-accent": meta.accent } as React.CSSProperties}>
        <div className="hm-detail-head">
          <div className="hm-detail-identity">
            <span className="hm-icon-badge is-lg" aria-hidden="true">
              <Icon size={18} strokeWidth={1.75} />
            </span>
            <div>
              <h3>{meta.title}</h3>
              <div className="hm-detail-meta-row">
                <span className={cn("hm-status-pill", `is-${status.tone}`)}>
                  <i aria-hidden="true" />
                  {status.label}
                </span>
                <span>
                  <Clock size={11} aria-hidden="true" />{" "}
                  {new Date(run.created_at).toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                {tokenLabel && (
                  <span className="hm-token-chip">
                    <Zap size={10} aria-hidden="true" /> {tokenLabel} tokens
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="hm-detail-head-actions">
            {primaryOutput && (
              <>
                <button
                  type="button"
                  className="hm-action-pill"
                  onClick={() => void handleCopy(primaryOutput)}
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? "Copiado" : "Copiar"}
                </button>
                <button
                  type="button"
                  className="hm-action-pill"
                  onClick={() => handleDownloadTxt(meta.title, run.input_preview, primaryOutput)}
                  title="Baixar entrega em .TXT"
                >
                  <Download size={13} />
                  .TXT
                </button>
              </>
            )}
            {showClose && (
              <button
                type="button"
                className="hm-close-btn"
                aria-label="Fechar detalhes"
                onClick={() => setMobileModalOpen(false)}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="hm-detail-scroll">
          {run.source === "squad" && tasks.length > 0 && (
            <div className="hm-pipeline-bar" aria-label="Fluxo de agentes executados">
              {tasks.map((task, idx) => (
                <div key={task.id} className="hm-pipeline-node">
                  <span className="hm-pipeline-dot">{idx + 1}</span>
                  <span>{task.agent_name || `Agente ${idx + 1}`}</span>
                  {idx < tasks.length - 1 && (
                    <i className="hm-pipeline-arrow" aria-hidden="true">
                      →
                    </i>
                  )}
                </div>
              ))}
            </div>
          )}

          {run.input_preview && (
            <div className="hm-prompt-box">
              <span className="hm-section-label">SUA SOLICITAÇÃO</span>
              <p>{run.input_preview}</p>
            </div>
          )}

          {run.error_message && (
            <div className="hm-error-box" role="alert">
              <strong>Ocorreu um aviso durante a execução</strong>
              <p>{run.error_message}</p>
            </div>
          )}

          <div className="hm-output-section">
            <div className="hm-output-head">
              <span className="hm-section-label">
                <Sparkles size={11} aria-hidden="true" /> ENTREGA FINAL
              </span>
            </div>
            {primaryOutput ? (
              <div className="hm-output-body">
                <ChatMessageBody text={primaryOutput} role="assistant" />
              </div>
            ) : (
              <p className="hm-output-empty">
                {status.tone === "pending"
                  ? "Esta execução ainda está sendo finalizada pelos agentes."
                  : "Nenhum texto final foi registrado para esta execução."}
              </p>
            )}
          </div>

          {run.source === "squad" && (
            <div className="hm-steps-section">
              <button
                type="button"
                className="hm-steps-toggle"
                aria-expanded={showSteps}
                onClick={() => setShowSteps((v) => !v)}
              >
                <span className="hm-steps-toggle-left">
                  <Layers size={13} aria-hidden="true" />
                  Bastidores dos agentes ({loadingTasks ? "…" : tasks.length})
                </span>
                <ChevronDown size={14} className={cn("hm-chevron", showSteps && "is-open")} />
              </button>

              {showSteps && (
                <div className="hm-steps-list">
                  {loadingTasks ? (
                    <div className="hm-steps-loading">
                      <LoaderCircle size={14} className="ms-spinner" /> Carregando etapas…
                    </div>
                  ) : tasks.length === 0 ? (
                    <p className="hm-output-empty">Nenhuma etapa detalhada registrada.</p>
                  ) : (
                    tasks.map((task, idx) => {
                      const out = extractTaskOutput(task.output_data);
                      return (
                        <div key={task.id} className="hm-step-item">
                          <div className="hm-step-head">
                            <span className="hm-step-num">{idx + 1}</span>
                            <strong>{task.agent_name || `Agente ${idx + 1}`}</strong>
                            <span className="hm-step-status">
                              {getStatusInfo(task.status).label}
                            </span>
                          </div>
                          {task.description && <p className="hm-step-desc">{task.description}</p>}
                          {out && (
                            <div className="hm-step-output">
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

        <div className="hm-detail-footer">
          {canReopenTeam && meta.team ? (
            <button
              type="button"
              className="hm-primary-btn"
              onClick={() => {
                setMobileModalOpen(false);
                onOpenTeam(meta.team!);
              }}
            >
              <RefreshCw size={13} /> Abrir {meta.team.name} no chat
              <ArrowRight size={13} />
            </button>
          ) : meta.need ? (
            <button
              type="button"
              className="hm-primary-btn"
              onClick={() => {
                setMobileModalOpen(false);
                onSelectNeed(meta.need!);
              }}
            >
              <RefreshCw size={13} /> Executar novamente
              <ArrowRight size={13} />
            </button>
          ) : (
            <button
              type="button"
              className="hm-primary-btn"
              onClick={() => {
                setMobileModalOpen(false);
                onGoToChat();
              }}
            >
              Ir para o chat <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="hm-page">
      {/* Top KPI Strip */}
      <div className="hm-kpi-strip">
        <div className="hm-kpi-card">
          <span className="hm-kpi-icon">
            <Activity size={14} />
          </span>
          <div>
            <strong>{stats.total}</strong>
            <span>Execuções salvas</span>
          </div>
        </div>
        <div className="hm-kpi-card">
          <span className="hm-kpi-icon is-done">
            <CheckCircle2 size={14} />
          </span>
          <div>
            <strong>{stats.done}</strong>
            <span>Entregas concluídas</span>
          </div>
        </div>
        <div className="hm-kpi-card">
          <span className="hm-kpi-icon is-live">
            <Clock size={14} />
          </span>
          <div>
            <strong>{runs[0] ? formatRelative(runs[0].created_at) : "—"}</strong>
            <span>Última atividade</span>
          </div>
        </div>
      </div>

      {/* Modern Search + Status Filter Bar */}
      <div className="hm-toolbar">
        <div className="hm-search">
          <Search size={15} strokeWidth={1.75} className="hm-search-icon" aria-hidden="true" />
          <input
            type="text"
            aria-label="Buscar conversas"
            placeholder="Buscar por assunto, entrega ou time…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="hm-search-clear"
              aria-label="Limpar busca"
              onClick={() => onSearchChange("")}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="hm-toolbar-right">
          <div className="hm-filter-pills" role="tablist" aria-label="Filtrar por status">
            {(
              [
                { id: "all", label: "Todas", count: stats.total },
                { id: "done", label: "Concluídas", count: stats.done },
                { id: "pending", label: "Em andamento", count: stats.pending },
                { id: "error", label: "Avisos", count: stats.error },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === pill.id}
                className={cn("hm-filter-pill", statusFilter === pill.id && "is-active")}
                onClick={() => setStatusFilter(pill.id)}
              >
                <span>{pill.label}</span>
                <em>{pill.count}</em>
              </button>
            ))}
          </div>

          <div className="hm-view-toggle" role="tablist" aria-label="Modo de exibição">
            <button
              type="button"
              role="tab"
              aria-selected={layoutMode === "split"}
              className={cn("hm-view-btn", layoutMode === "split" && "is-active")}
              onClick={() => setLayoutMode("split")}
              title="Leitor lado a lado"
            >
              <PanelLeft size={14} />
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={layoutMode === "grid"}
              className={cn("hm-view-btn", layoutMode === "grid" && "is-active")}
              onClick={() => setLayoutMode("grid")}
              title="Grade visual"
            >
              <LayoutGrid size={14} />
            </button>
          </div>
        </div>
      </div>

      {runs.length === 0 ? (
        <div className="hm-empty">
          <span className="hm-empty-orb" aria-hidden="true">
            <MessageSquare size={22} />
          </span>
          <h3>Seu histórico criativo começa aqui</h3>
          <p>
            Envie sua primeira solicitação no chat central ou rode um time de IA para acompanhar
            todas as entregas em alta fidelidade por aqui.
          </p>
          <button type="button" className="hm-primary-btn" onClick={onGoToChat}>
            Ir para o chat <ArrowRight size={14} />
          </button>
        </div>
      ) : filteredRuns.length === 0 ? (
        <div className="hm-empty">
          <h3>Nenhum resultado encontrado</h3>
          <p>Não encontramos execuções para os filtros atuais.</p>
          <button
            type="button"
            className="hm-action-pill"
            onClick={() => {
              onSearchChange("");
              setStatusFilter("all");
            }}
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className={cn("hm-split-layout", layoutMode === "grid" && "is-grid-mode")}>
          {/* Left: Grouped Timeline */}
          <div className="hm-timeline-col">
            {groupedRuns.map((group) => (
              <div key={group.label} className="hm-group">
                <div className="hm-group-label">
                  <span>{group.label}</span>
                  <em>{group.items.length}</em>
                </div>
                <div className={cn("hm-group-list", layoutMode === "grid" && "is-grid")}>
                  {group.items.map((run) => {
                    const meta = resolveRunMeta(run);
                    const Icon = meta.team?.icon ?? MessageSquare;
                    const statusInfo = getStatusInfo(run.status);
                    const promptPreview =
                      (run.input_preview ?? "").trim() || "Solicitação sem resumo";
                    const outputExcerpt = stripMarkdownPreview(run.output_text);
                    const isSelected = activeRun?.id === run.id && activeRun?.source === run.source;

                    return (
                      <article
                        key={`${run.source}-${run.id}`}
                        className={cn("hm-run-card", isSelected && "is-selected")}
                        style={{ "--hm-accent": meta.accent } as React.CSSProperties}
                        onClick={() => {
                          setSelectedRun(run);
                          setMobileModalOpen(true);
                        }}
                      >
                        <div className="hm-run-card-top">
                          <span className="hm-icon-badge" aria-hidden="true">
                            <Icon size={15} strokeWidth={1.8} />
                          </span>
                          <div className="hm-run-card-title-wrap">
                            <strong>{meta.title}</strong>
                            <span className="hm-run-time">{formatRelative(run.created_at)}</span>
                          </div>
                          <span className={cn("hm-status-pill", `is-${statusInfo.tone}`)}>
                            <i aria-hidden="true" />
                            {statusInfo.label}
                          </span>
                        </div>

                        <p className="hm-run-prompt">{promptPreview}</p>
                        {outputExcerpt && <p className="hm-run-excerpt">{outputExcerpt}</p>}
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Right: Live Spatial Inspector (Desktop Split Mode) */}
          {layoutMode === "split" && (
            <aside className="hm-inspector-col" aria-label="Leitor de entrega">
              <AnimatePresence mode="wait">
                {activeRun ? (
                  <motion.div
                    key={`${activeRun.source}-${activeRun.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                  >
                    {renderDetailContent(activeRun, false)}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </aside>
          )}
        </div>
      )}

      {/* Mobile / Grid Fullscreen Sheet */}
      {mobileModalOpen && activeRun && (
        <div
          className={cn("hm-mobile-overlay", layoutMode === "grid" && "is-always-visible")}
          role="dialog"
          aria-modal="true"
          aria-label="Detalhes da execução"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileModalOpen(false);
          }}
        >
          <div className="hm-mobile-sheet">{renderDetailContent(activeRun, true)}</div>
        </div>
      )}
    </div>
  );
}

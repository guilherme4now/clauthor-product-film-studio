import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  FileText,
  LoaderCircle,
  Maximize2,
  MessageSquare,
  Minimize2,
  Paperclip,
  Search,
  Bookmark,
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

type StatusFilter = "all" | "starred" | "done" | "pending" | "error";

const STARRED_KEY = "clauthor_history_starred_v1";

function loadStarredIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(STARRED_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveStarredIds(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STARRED_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    /* ignore */
  }
}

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
 * Parses raw concatenated Q&A prompts (e.g. "Qual é o objetivo? ... Anexar o documento foo.pdf")
 * into clean structured briefing pairs, detected attachment filenames, and a smart human title.
 */
function parseStructuredRequest(raw?: string | null): {
  smartTitle: string;
  pairs: Array<{ label: string; value: string }>;
  attachments: string[];
  plainFallback: string;
} {
  const text = (raw ?? "").trim();
  if (!text) {
    return { smartTitle: "", pairs: [], attachments: [], plainFallback: "" };
  }

  // Extract attached filenames (pdf, docx, xlsx, png, jpg, etc.)
  const attachments: string[] = [];
  const fileMatches = text.match(/[\w.-]+\.(?:pdf|docx?|xlsx?|csv|txt|png|jpe?g|webp|mp4)/gi);
  if (fileMatches) {
    for (const f of fileMatches) {
      if (!attachments.includes(f)) attachments.push(f);
    }
  }

  // Remove trailing "Anexar o documento <filename>" from Q&A parsing
  const cleanedForQa = text.replace(/Anexar\s+o\s+documento\s+[\w.-]+\.[a-z0-9]+/gi, "").trim();

  // Detect repeated "Question? Answer" segments
  const pairs: Array<{ label: string; value: string }> = [];
  const qaRegex = /([^?]{4,90}\?)\s*([^?]+?)(?=(?:[A-ZÁÉÍÓÚÂÊÔÃÕ][^?]{3,90}\?)|$)/g;
  let match: RegExpExecArray | null;
  while ((match = qaRegex.exec(cleanedForQa)) !== null) {
    const q = match[1].trim();
    const a = match[2].trim();
    if (q && a) {
      pairs.push({ label: q, value: a });
    }
  }

  // Build smart, human-readable title
  let smartTitle = "";
  if (pairs.length > 0) {
    const firstVal = pairs[0].value;
    const normalized =
      firstVal === firstVal.toUpperCase() && firstVal.length > 4
        ? firstVal.charAt(0).toUpperCase() + firstVal.slice(1).toLowerCase()
        : firstVal;
    smartTitle = normalized.slice(0, 68) + (normalized.length > 68 ? "…" : "");
  } else {
    const firstLine = cleanedForQa.split("\n")[0]?.trim() ?? text;
    smartTitle = firstLine.slice(0, 68) + (firstLine.length > 68 ? "…" : "");
  }

  return {
    smartTitle,
    pairs,
    attachments,
    plainFallback: cleanedForQa || text,
  };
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
  const [starredIds, setStarredIds] = useState<Set<string>>(() => loadStarredIds());
  const [selectedRun, setSelectedRun] = useState<HistoryRun | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedReader, setExpandedReader] = useState(false);
  const [showBriefing, setShowBriefing] = useState(false);
  const [tasks, setTasks] = useState<SquadTaskDetail[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  const toggleStar = (runKey: string) => {
    setStarredIds((prev) => {
      const next = new Set(prev);
      if (next.has(runKey)) next.delete(runKey);
      else next.add(runKey);
      saveStarredIds(next);
      return next;
    });
  };

  const resolveRunMeta = (run: HistoryRun) => {
    const team = allTeams.find((t) => t.id === run.agent_slug);
    const need = needs.find((n) => n.squadId === run.agent_slug);
    const parsed = parseStructuredRequest(run.input_preview);
    const teamLabel = team?.name ?? need?.title ?? "Time de Especialistas";
    const displayTitle =
      parsed.smartTitle ||
      (parsed.attachments[0] ? `Análise · ${parsed.attachments[0]}` : teamLabel);
    return { team, need, teamLabel, displayTitle, parsed };
  };

  const counts = useMemo(() => {
    let done = 0;
    let pending = 0;
    let error = 0;
    let starred = 0;
    for (const r of runs) {
      const key = `${r.source}-${r.id}`;
      if (starredIds.has(key)) starred += 1;
      const t = getStatusInfo(r.status).tone;
      if (t === "done") done += 1;
      else if (t === "pending") pending += 1;
      else error += 1;
    }
    return { all: runs.length, starred, done, pending, error };
  }, [runs, starredIds]);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runs.filter((r) => {
      const key = `${r.source}-${r.id}`;
      if (statusFilter === "starred" && !starredIds.has(key)) return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "starred" &&
        getStatusInfo(r.status).tone !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const { team, need, teamLabel, displayTitle } = resolveRunMeta(r);
      return `${displayTitle} ${teamLabel} ${team?.name ?? ""} ${need?.title ?? ""} ${r.input_preview ?? ""} ${r.output_text ?? ""}`
        .toLowerCase()
        .includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, search, statusFilter, starredIds, allTeams, needs]);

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
    if (!mobileOpen && !expandedReader) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setExpandedReader(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, expandedReader]);

  useEffect(() => {
    setTasks([]);
    setShowSteps(false);
    setShowBriefing(false);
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

  const renderReader = (run: HistoryRun, closable?: boolean, isExpanded?: boolean) => {
    const runKey = `${run.source}-${run.id}`;
    const isStarred = starredIds.has(runKey);
    const meta = resolveRunMeta(run);
    const status = getStatusInfo(run.status);
    const primaryOutput = (run.output_text ?? "").trim();
    const canReopenTeam = Boolean(
      meta.team && (subscribedTeamIds.has(meta.team.id) || meta.team.usesReelsStudio),
    );
    const hasStructuredBriefing = meta.parsed.pairs.length > 0;

    return (
      <div className={cn("min-reader", isExpanded && "is-expanded")}>
        <div className="min-reader-head">
          <div className="min-reader-title">
            <h3>{meta.displayTitle}</h3>
            <span>
              <em className={cn("min-status-dot", `is-${status.tone}`)} />
              {meta.teamLabel} · {status.label} ·{" "}
              {new Date(run.created_at).toLocaleString("pt-BR", {
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>

          <div className="min-reader-actions">
            <button
              type="button"
              className={cn("min-icon-btn", isStarred && "is-starred")}
              onClick={() => toggleStar(runKey)}
              aria-label={isStarred ? "Remover dos favoritos" : "Favoritar registro"}
              title={isStarred ? "Favoritado" : "Favoritar"}
            >
              <Bookmark size={14} fill={isStarred ? "currentColor" : "none"} />
            </button>
            {!closable && (
              <button
                type="button"
                className="min-icon-btn"
                onClick={() => setExpandedReader((v) => !v)}
                aria-label={isExpanded ? "Sair da tela cheia" : "Expandir leitura"}
                title={isExpanded ? "Reduzir" : "Ler em tela cheia"}
              >
                {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            )}
            {closable && (
              <button
                type="button"
                className="min-icon-btn"
                aria-label="Fechar"
                onClick={() => {
                  setMobileOpen(false);
                  setExpandedReader(false);
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="min-reader-body">
          {/* Attachments strip if any */}
          {meta.parsed.attachments.length > 0 && (
            <div className="min-attachments">
              {meta.parsed.attachments.map((file) => (
                <span key={file} className="min-attachment-chip">
                  <Paperclip size={11} aria-hidden="true" />
                  {file}
                </span>
              ))}
            </div>
          )}

          {/* Clean collapsible Briefing (instead of a raw wall of Q&A text) */}
          {run.input_preview && (
            <div className="min-briefing-box">
              <button
                type="button"
                className="min-briefing-toggle"
                aria-expanded={showBriefing}
                onClick={() => setShowBriefing((v) => !v)}
              >
                <span className="min-section-label">
                  <FileText size={11} aria-hidden="true" /> Briefing enviado
                  {hasStructuredBriefing ? ` (${meta.parsed.pairs.length} respostas)` : ""}
                </span>
                <ChevronDown size={13} className={cn("min-chevron", showBriefing && "is-open")} />
              </button>

              {showBriefing && (
                <div className="min-briefing-content">
                  {hasStructuredBriefing ? (
                    <dl className="min-qa-list">
                      {meta.parsed.pairs.map((pair) => (
                        <div key={pair.label} className="min-qa-item">
                          <dt>{pair.label}</dt>
                          <dd>{pair.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p>{meta.parsed.plainFallback}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {run.error_message && (
            <div className="min-reader-error" role="alert">
              {run.error_message}
            </div>
          )}

          <div className="min-reader-output">
            <span className="min-section-label">Entrega final</span>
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
                setExpandedReader(false);
                onOpenTeam(meta.team!);
              }}
            >
              Continuar com {meta.team.name} <ArrowUpRight size={14} />
            </button>
          ) : meta.need ? (
            <button
              type="button"
              className="min-primary-btn"
              onClick={() => {
                setMobileOpen(false);
                setExpandedReader(false);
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
                setExpandedReader(false);
                onGoToChat();
              }}
            >
              Continuar no chat <ArrowUpRight size={14} />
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
          <span>
            {runs.length} {runs.length === 1 ? "registro" : "registros"}
          </span>
        </div>

        <div className="min-search">
          <Search size={14} strokeWidth={1.75} className="min-search-icon" aria-hidden="true" />
          <input
            type="text"
            aria-label="Buscar conversas"
            placeholder="Buscar por assunto, arquivo ou time…"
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
            { id: "starred", label: "Favoritos", count: counts.starred },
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
          <p>
            {statusFilter === "starred"
              ? "Nenhum registro favoritado ainda. Use o botão de favorito para fixar entregas importantes."
              : "Nenhum resultado para este filtro."}
          </p>
          <button
            type="button"
            className="min-text-btn"
            onClick={() => {
              onSearchChange("");
              setStatusFilter("all");
            }}
          >
            Mostrar tudo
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
                    const runKey = `${run.source}-${run.id}`;
                    const meta = resolveRunMeta(run);
                    const statusInfo = getStatusInfo(run.status);
                    const isSelected = activeRun?.id === run.id && activeRun?.source === run.source;
                    const isStarred = starredIds.has(runKey);

                    return (
                      <button
                        key={runKey}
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
                            {meta.displayTitle}
                          </span>
                          <span className="min-row-time">
                            {isStarred && (
                              <Bookmark
                                size={10}
                                fill="currentColor"
                                style={{ color: "#fbbf24", marginRight: 4, display: "inline" }}
                              />
                            )}
                            {formatRelative(run.created_at)}
                          </span>
                        </div>
                        <p className="min-row-prompt">
                          {meta.parsed.attachments[0]
                            ? `${meta.teamLabel} · ${meta.parsed.attachments[0]}`
                            : meta.teamLabel}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <aside className="min-reader-col" aria-label="Leitor de entrega">
            {activeRun ? renderReader(activeRun, false, false) : null}
          </aside>
        </div>
      )}

      {/* Expanded Fullscreen Reader (Desktop) */}
      {expandedReader && activeRun && (
        <div
          className="min-drawer-backdrop is-center"
          role="dialog"
          aria-modal="true"
          aria-label="Leitura em tela cheia"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpandedReader(false);
          }}
        >
          <div className="min-expanded-modal">{renderReader(activeRun, true, true)}</div>
        </div>
      )}

      {/* Mobile Fullscreen Drawer */}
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
          <div className="min-drawer is-wide">{renderReader(activeRun, true, false)}</div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  LoaderCircle,
  MessageSquare,
  RefreshCw,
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
      // Avoid duplicate summary rows written by run-squad into agent_runs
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
  const [selectedRun, setSelectedRun] = useState<HistoryRun | null>(null);
  const [tasks, setTasks] = useState<SquadTaskDetail[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!selectedRun) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedRun(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedRun]);

  useEffect(() => {
    setTasks([]);
    setShowSteps(false);
    setCopied(false);
    if (!selectedRun || selectedRun.source !== "squad") return;
    let active = true;
    setLoadingTasks(true);
    supabase
      .from("squad_tasks")
      .select("id, agent_name, description, status, output_data, step_order")
      .eq("execution_id", selectedRun.id)
      .order("step_order", { ascending: true })
      .then(({ data }) => {
        if (!active) return;
        setTasks((data as SquadTaskDetail[] | null) ?? []);
        setLoadingTasks(false);
      });
    return () => {
      active = false;
    };
  }, [selectedRun]);

  const resolveRunMeta = (run: HistoryRun) => {
    const team = allTeams.find((t) => t.id === run.agent_slug);
    const need = needs.find((n) => n.squadId === run.agent_slug);
    const title =
      team?.name ??
      need?.title ??
      (run.agent_slug === "squad" ? "Execução de Time" : run.agent_slug);
    return { team, need, title };
  };

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter((r) => {
      const { team, need, title } = resolveRunMeta(r);
      const haystack =
        `${title} ${team?.name ?? ""} ${need?.title ?? ""} ${r.input_preview ?? ""} ${r.output_text ?? ""}`.toLowerCase();
      return haystack.includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, search, allTeams, needs]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const selectedMeta = selectedRun ? resolveRunMeta(selectedRun) : null;
  const selectedStatus = selectedRun ? getStatusInfo(selectedRun.status) : null;

  return (
    <div className="hist-runs">
      <div className="teams-dir-search" style={{ maxWidth: 420 }}>
        <Search size={15} strokeWidth={1.75} className="teams-dir-search-icon" aria-hidden="true" />
        <input
          type="text"
          aria-label="Buscar conversas"
          placeholder="Buscar por assunto, resultado ou time..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {search && (
          <button
            type="button"
            className="teams-dir-search-clear"
            aria-label="Limpar busca"
            onClick={() => onSearchChange("")}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {runs.length === 0 ? (
        <div className="teams-dir-empty">
          <MessageSquare size={22} />
          <p className="teams-dir-empty-title">Nenhuma conversa ainda</p>
          <p className="teams-dir-empty-sub">
            Volte ao chat e envie sua primeira solicitação para acompanhar tudo por aqui.
          </p>
          <button type="button" className="teams-dir-cta is-outline" onClick={onGoToChat}>
            Ir para o chat
          </button>
        </div>
      ) : filteredRuns.length === 0 ? (
        <div className="teams-dir-empty">
          <p className="teams-dir-empty-title">Nenhum resultado encontrado</p>
          <p className="teams-dir-empty-sub">Não encontramos conversas para “{search.trim()}”.</p>
          <button
            type="button"
            className="teams-dir-cta is-outline"
            onClick={() => onSearchChange("")}
          >
            Limpar busca
          </button>
        </div>
      ) : (
        <div className="hist-runs-list">
          {filteredRuns.map((run) => {
            const { team, title } = resolveRunMeta(run);
            const Icon = team?.icon ?? MessageSquare;
            const statusInfo = getStatusInfo(run.status);
            const preview = (run.input_preview ?? "").trim() || "Solicitação sem resumo";

            return (
              <article
                key={`${run.source}-${run.id}`}
                className="hist-run-card"
                onClick={() => setSelectedRun(run)}
              >
                <span className="teams-dir-icon" aria-hidden="true">
                  <Icon size={16} strokeWidth={1.7} />
                </span>

                <div className="hist-run-body">
                  <div className="hist-run-top">
                    <strong>{title}</strong>
                    <span className={cn("hist-run-status", `is-${statusInfo.tone}`)}>
                      <i aria-hidden="true" />
                      {statusInfo.label}
                    </span>
                  </div>
                  <p className="hist-run-preview">{preview}</p>
                  <span className="hist-run-time">
                    {formatRelative(run.created_at)} ·{" "}
                    {new Date(run.created_at).toLocaleDateString("pt-BR")}
                  </span>
                </div>

                <div className="hist-run-actions">
                  <button
                    type="button"
                    className="teams-dir-cta is-outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedRun(run);
                    }}
                  >
                    Ver resultado <ArrowRight size={13} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedRun && selectedMeta && selectedStatus && (
        <div
          className="ms-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Resultado de ${selectedMeta.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedRun(null);
          }}
        >
          <div className="hist-run-modal">
            <button
              type="button"
              className="teams-dir-modal-close"
              aria-label="Fechar"
              onClick={() => setSelectedRun(null)}
            >
              <X size={16} />
            </button>

            <div className="teams-dir-modal-head">
              <span className="teams-dir-icon is-lg" aria-hidden="true">
                {(() => {
                  const Icon = selectedMeta.team?.icon ?? MessageSquare;
                  return <Icon size={19} strokeWidth={1.7} />;
                })()}
              </span>
              <div>
                <div className="hist-run-modal-meta">
                  <span className={cn("hist-run-status", `is-${selectedStatus.tone}`)}>
                    <i aria-hidden="true" />
                    {selectedStatus.label}
                  </span>
                  <span>·</span>
                  <span>
                    {new Date(selectedRun.created_at).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <h3>{selectedMeta.title}</h3>
              </div>
            </div>

            {selectedRun.input_preview && (
              <div className="hist-run-section">
                <span className="teams-dir-modal-label">O que você pediu</span>
                <div className="hist-run-prompt">{selectedRun.input_preview}</div>
              </div>
            )}

            <div className="hist-run-section">
              <span className="teams-dir-modal-label">Resultado entregue</span>
              {selectedRun.output_text ? (
                <div className="hist-run-output">
                  <ChatMessageBody text={selectedRun.output_text} role="assistant" />
                </div>
              ) : selectedRun.error_message ? (
                <div className="ms-chat-error">{selectedRun.error_message}</div>
              ) : (
                <div className="hist-run-empty-output">
                  Esta execução não salvou texto de saída completo.
                </div>
              )}
            </div>

            {selectedRun.source === "squad" && (loadingTasks || tasks.length > 0) && (
              <div className="hist-run-section">
                <button
                  type="button"
                  className="teams-dir-soon-toggle"
                  aria-expanded={showSteps}
                  onClick={() => setShowSteps((prev) => !prev)}
                >
                  <span className="teams-dir-soon-toggle-label">
                    {loadingTasks ? (
                      <>
                        <LoaderCircle size={13} className="ms-spinner" /> Carregando etapas...
                      </>
                    ) : (
                      <>
                        Etapas dos especialistas
                        <span className="teams-dir-soon-count">{tasks.length}</span>
                      </>
                    )}
                  </span>
                  <ChevronDown
                    size={14}
                    className={cn("teams-dir-soon-chevron", showSteps && "is-open")}
                    aria-hidden="true"
                  />
                </button>

                {showSteps && tasks.length > 0 && (
                  <div className="hist-run-steps">
                    {tasks.map((task, idx) => {
                      const out = extractTaskOutput(task.output_data);
                      return (
                        <div key={task.id} className="hist-run-step">
                          <div className="hist-run-step-head">
                            <strong>
                              {idx + 1}. {task.agent_name || "Especialista"}
                            </strong>
                            {task.description && <span>{task.description}</span>}
                          </div>
                          {out && (
                            <div className="hist-run-step-body">
                              <ChatMessageBody text={out} role="assistant" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="teams-dir-modal-footer">
              {selectedRun.output_text ? (
                <button
                  type="button"
                  className="teams-dir-cta is-outline is-lg"
                  onClick={() => handleCopy(selectedRun.output_text!)}
                >
                  {copied ? (
                    <>
                      <Check size={14} /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy size={14} /> Copiar resultado
                    </>
                  )}
                </button>
              ) : (
                <span />
              )}

              {selectedMeta.team && subscribedTeamIds.has(selectedMeta.team.id) ? (
                <button
                  type="button"
                  className="teams-dir-cta is-primary is-lg"
                  onClick={() => {
                    const targetTeam = selectedMeta.team!;
                    setSelectedRun(null);
                    onOpenTeam(targetTeam);
                  }}
                >
                  <RefreshCw size={13} /> Novo pedido com este time
                </button>
              ) : selectedMeta.need && subscribedTeamIds.has(selectedMeta.need.squadId) ? (
                <button
                  type="button"
                  className="teams-dir-cta is-primary is-lg"
                  onClick={() => {
                    const targetNeed = selectedMeta.need!;
                    setSelectedRun(null);
                    onSelectNeed(targetNeed);
                  }}
                >
                  <RefreshCw size={13} /> Novo pedido
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

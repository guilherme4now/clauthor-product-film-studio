
import { useEffect, useRef, useState } from 'react';
import { Check, LoaderCircle, Zap, Play, Clock, AlertCircle, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { tokensToWordsFull, TOKEN_TOOLTIP } from '@/lib/token-display';
import { startAdaptivePoll } from '@/lib/utils/adaptive-poll';
import type { TeamTemplate } from '@/lib/product-squads-data';

export type LiveRun = {
  id: string;
  status: string;
  current_step: string | null;
  plan: { summary?: string; tasks?: Array<{ agent_id: string; description: string }> } | null;
  total_tokens: number | null;
  final_output: string | null;
  error_message: string | null;
  squad_config_id: string | null;
};

export type LiveTask = {
  id: string;
  agent_id: string;
  agent_name: string;
  task_type: string;
  description: string;
  status: string;
  output_data: string | null;
  tokens_used: number | null;
  step_order: number;
  started_at: string | null;
  completed_at: string | null;
  error: string | null;
};

type ActivityEntry = {
  id: string;
  agentName: string;
  agentRole: string;
  taskType: string;
  description: string;
  output: string;
  status: string;
  tokensUsed: number;
  timestamp: string;
};

const STATUS_FLOW: Record<string, string> = {
  planning: 'Planejando estratégia',
  running: 'Executando tarefas',
  completed: 'Concluído',
  failed: 'Falhou',
  waiting_approval: 'Aguardando aprovação',
  cancelled: 'Cancelado',
  idle: 'Pronto',
};

const TASK_STATUS_LABEL: Record<string, string> = {
  pending: 'Na fila',
  running: 'Trabalhando',
  completed: 'Concluído',
  failed: 'Erro',
  skipped: 'Pulado',
  blocked: 'Bloqueado',
};

function normalizeAgentKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findTaskForAgent(
  tasks: LiveTask[],
  agentName: string,
  agentRole: string,
  index: number,
  totalAgents: number,
): LiveTask | undefined {
  if (tasks.length === 0) return undefined;
  const slug = agentName.toLowerCase().replace(/\s+/g, '-');
  const exact = tasks.find((t) => t.agent_name === agentName || t.agent_id === slug);
  if (exact) return exact;

  const normName = normalizeAgentKey(agentName);
  const normRole = normalizeAgentKey(agentRole);
  const fuzzy = tasks.find((t) => {
    const tName = normalizeAgentKey(t.agent_name || '');
    const tId = normalizeAgentKey(t.agent_id || '');
    return (
      tName === normName ||
      tId === normName ||
      (normName.length >= 4 && (tName.includes(normName) || normName.includes(tName))) ||
      (normRole.length >= 4 && (tName.includes(normRole) || tId.includes(normRole)))
    );
  });
  if (fuzzy) return fuzzy;

  if (tasks.length === totalAgents && tasks[index]) {
    return tasks[index];
  }
  return undefined;
}

function stripMarkdownPreview(raw: string, maxLength = 110): string {
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength).trimEnd()}…` : cleaned;
}

function cleanTaskDescription(description: string | null | undefined, maxLength = 80): string {
  if (!description) return '';
  const trimmed = description.trim();
  if (!trimmed || /^execute sua fun[cç][aã]o como\b/i.test(trimmed)) return '';
  return stripMarkdownPreview(trimmed, maxLength);
}

export function AgentLivePanel({
  executionId,
  team,
  tokenPercent,
  tokensRemaining,
  isExecuting,
  onCompleted,
  embedded = false,
  onCloseDrawer,
}: {
  executionId: string | null;
  team: TeamTemplate;
  tokenPercent: number;
  tokensRemaining: number;
  isExecuting: boolean;
  onCompleted?: (run: LiveRun, tasks: LiveTask[]) => void;
  embedded?: boolean;
  onCloseDrawer?: () => void;
}) {
  const [run, setRun] = useState<LiveRun | null>(null);
  const [tasks, setTasks] = useState<LiveTask[]>([]);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const seenTaskIds = useRef<Set<string>>(new Set());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const completedRef = useRef(false);
  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;

  useEffect(() => {
    if (!executionId) return;
    completedRef.current = false;
    seenTaskIds.current = new Set();
    setRun(null);
    setTasks([]);
    setActivities([]);
    setElapsed(0);

    const startTime = Date.now();
    timerRef.current = setInterval(() => setElapsed(Math.floor((Date.now() - startTime) / 1000)), 1000);

    const stopPoll = startAdaptivePoll(async () => {
      const [runRes, tasksRes] = await Promise.all([
        supabase.from('squad_runs').select('id, status, current_step, plan, total_tokens, final_output, error_message, squad_config_id').eq('id', executionId).maybeSingle(),
        supabase.from('squad_tasks').select('id, agent_id, agent_name, task_type, description, status, output_data, tokens_used, step_order, started_at, completed_at, error').eq('execution_id', executionId).order('step_order', { ascending: true }),
      ]);

      let isTerminal = false;
      if (runRes.data) {
        const newRun = runRes.data as LiveRun;
        setRun(newRun);

        const terminalStatuses = ['completed', 'failed', 'cancelled', 'timed_out'];
        if (terminalStatuses.includes(newRun.status)) {
          isTerminal = true;
          if (!completedRef.current) {
            completedRef.current = true;
            if (timerRef.current) clearInterval(timerRef.current);
            const finalTasks = (tasksRes.data as LiveTask[]) ?? [];
            onCompletedRef.current?.(newRun, finalTasks);
          }
        }
      }

      if (tasksRes.data) {
        const newTasks = tasksRes.data as LiveTask[];
        setTasks(newTasks);

        for (const t of newTasks) {
          if (t.status === 'completed' && !seenTaskIds.current.has(t.id)) {
            seenTaskIds.current.add(t.id);
            const agent = team.agents.find((a) => normalizeAgentKey(a.name) === normalizeAgentKey(t.agent_name));
            setActivities((prev) => [...prev, {
              id: t.id,
              agentName: t.agent_name,
              agentRole: agent?.role ?? t.task_type,
              taskType: t.task_type,
              description: t.description,
              output: t.output_data ?? '',
              status: t.status,
              tokensUsed: t.tokens_used ?? 0,
              timestamp: t.completed_at ?? new Date().toISOString(),
            }]);
          } else if (t.status === 'failed' && !seenTaskIds.current.has(t.id)) {
            seenTaskIds.current.add(t.id);
            const agent = team.agents.find((a) => normalizeAgentKey(a.name) === normalizeAgentKey(t.agent_name));
            setActivities((prev) => [...prev, {
              id: t.id,
              agentName: t.agent_name,
              agentRole: agent?.role ?? t.task_type,
              taskType: t.task_type,
              description: t.description,
              output: t.error ?? 'Erro ao executar tarefa',
              status: t.status,
              tokensUsed: t.tokens_used ?? 0,
              timestamp: t.completed_at ?? new Date().toISOString(),
            }]);
          }
        }
      }

      return isTerminal;
    });

    return () => {
      stopPoll();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [executionId, team.id, team.agents]);

  const runStatus = run?.status ?? (isExecuting ? 'running' : 'idle');
  const isLive = isExecuting && !['completed', 'failed', 'cancelled', 'timed_out'].includes(runStatus);
  const isCompletedRun = runStatus === 'completed';
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const totalCount = tasks.length || team.agents.length;
  const overallProgress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className={cn(!embedded && 'ms-panel', 'ms-live-panel', embedded && 'is-embedded')}>
      <div className="ms-live-header">
        <div className="ms-live-header-top">
          <span className={cn('ms-live-pulse', isLive && 'is-active', isCompletedRun && 'is-completed')} />
          <h3>{isLive ? 'Agentes trabalhando' : 'Execução'}</h3>
          <span className="ms-live-timer"><Clock size={11} /> {formatTime(elapsed)}</span>
          {onCloseDrawer && (
            <button
              type="button"
              className="bw-live-close-drawer"
              aria-label="Fechar painel de execução"
              onClick={onCloseDrawer}
            >
              <X size={14} />
            </button>
          )}
        </div>
        <p className="ms-live-status">{STATUS_FLOW[runStatus] ?? runStatus}</p>
        <div className="ms-live-progress">
          <div className="ms-live-progress-bar"><i style={{ width: `${overallProgress}%`, background: team.accent }} /></div>
          <span className="ms-live-progress-text">{completedCount}/{totalCount} tarefas</span>
        </div>
      </div>

      <div className="ms-live-body">
        <div className="ms-live-section-label">Agentes do time</div>
        <div className="ms-live-agents">
          {team.agents.map((agent, index) => {
            const task = findTaskForAgent(tasks, agent.name, agent.role, index, team.agents.length);
            const taskStatus = task?.status ?? (isCompletedRun ? 'completed' : 'pending');
            const isActive = taskStatus === 'running';
            const isDone = taskStatus === 'completed';
            const isFailed = taskStatus === 'failed';
            const cleanDesc = cleanTaskDescription(task?.description);
            const cleanOutput = task?.output_data ? stripMarkdownPreview(task.output_data, 108) : '';

            return (
              <div key={agent.name} className={cn('ms-live-agent', isDone && 'is-done', isActive && 'is-active', isFailed && 'is-failed')} style={{ ['--agent-accent' as string]: team.accent }}>
                <div className="ms-live-agent-top">
                  <span className="ms-live-agent-idx">
                    {isDone ? <Check size={11} /> : isActive ? <LoaderCircle size={11} className="ms-spinner" /> : isFailed ? <AlertCircle size={11} /> : index + 1}
                  </span>
                  <div className="ms-live-agent-meta">
                    <strong>{agent.name}</strong>
                    <span>{agent.role}</span>
                  </div>
                  <span className={cn('ms-live-agent-badge', taskStatus)}>
                    {TASK_STATUS_LABEL[taskStatus] ?? taskStatus}
                  </span>
                </div>
                {cleanDesc && (
                  <p className="ms-live-agent-task">{cleanDesc}</p>
                )}
                {isActive && (
                  <div className="ms-live-agent-working">
                    <div className="ms-live-agent-dots">
                      <span /><span /><span />
                    </div>
                    <span>Processando…</span>
                  </div>
                )}
                {isDone && cleanOutput && (
                  <p className="ms-live-agent-output">{cleanOutput}</p>
                )}
                {isFailed && task?.error && (
                  <p className="ms-live-agent-error">{task.error}</p>
                )}
              </div>
            );
          })}
        </div>

        <div className="ms-live-section-label" style={{ marginTop: 16 }}>
          Atividade em tempo real
        </div>
        <div className="ms-live-activity">
          {activities.length === 0 ? (
            <div className="ms-live-activity-empty">
              {isLive ? <LoaderCircle size={14} className="ms-spinner" /> : <Play size={12} />}
              <span>{isLive ? 'Aguardando primeiros resultados…' : 'A execução aparecerá aqui'}</span>
            </div>
          ) : (
            activities.map((entry) => {
              const cleanDesc = cleanTaskDescription(entry.description, 72);
              const cleanOutput = entry.output ? stripMarkdownPreview(entry.output, 96) : '';
              return (
                <div key={entry.id} className="ms-live-activity-item">
                  <span className="ms-live-activity-dot" style={{ background: entry.status === 'completed' ? team.accent : '#f87171' }} />
                  <div className="ms-live-activity-body">
                    <div className="ms-live-activity-head">
                      <strong>{entry.agentName}</strong>
                      <span className="ms-live-activity-role">{entry.agentRole}</span>
                    </div>
                    {cleanDesc && <p className="ms-live-activity-desc">{cleanDesc}</p>}
                    {cleanOutput && <p className="ms-live-activity-output">{cleanOutput}</p>}
                    <div className="ms-live-activity-meta">
                      <span><Zap size={9} /> {tokensToWordsFull(entry.tokensUsed)} palavras</span>
                      <span><Clock size={9} /> {new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className={cn('ms-live-token', tokenPercent >= 80 && 'is-warning', tokenPercent >= 95 && 'is-critical')}>
        <div className="ms-live-token-head">
          <span className="ms-live-token-label" title={TOKEN_TOOLTIP}><Zap size={11} /> Palavras processadas</span>
          <span className="ms-live-token-pct">{tokenPercent}%</span>
        </div>
        <div className="ms-live-token-bar"><i style={{ width: `${tokenPercent}%` }} /></div>
        <div className="ms-live-token-detail">
          <span>{tokensToWordsFull(tokensRemaining)} restantes</span>
        </div>
      </div>
    </div>
  );
}


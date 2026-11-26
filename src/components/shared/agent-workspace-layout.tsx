import { useState, type ReactNode } from 'react';
import { Check, CheckCircle2, LoaderCircle, PanelLeftClose, PanelLeftOpen, Radio, X } from 'lucide-react';
import { AgentGlyph } from '@/components/landing/agent-glyph';
import { agents as defaultAgents, workflowFlow } from '@/lib/orchestration-data';
import { cn } from '@/lib/utils';
import workspaceLiveImage from '@/assets/clauthor-agent-mascots.png.asset.json';

export type AgentSceneState = 'idle' | 'working' | 'done';

export type AgentSceneAgent = {
  id: string;
  name: string;
  role: string;
  activity: string;
  color?: string;
};

const DEFAULT_ROSTER: AgentSceneAgent[] = workflowFlow.map((id) => {
  const agent = defaultAgents[id];
  return {
    id,
    name: agent.name,
    role: agent.role,
    activity: agent.activities[1] ?? agent.activities[0] ?? 'Trabalhando',
    color: agent.color,
  };
});

function AgentStatusIcon({ status }: { status: 'ready' | 'queued' | 'working' | 'done' }) {
  if (status === 'working') return <LoaderCircle size={12} className="aw-spin" aria-hidden="true" />;
  if (status === 'done') return <Check size={12} aria-hidden="true" />;
  return <span className="aw-status-dot" aria-hidden="true" />;
}

export function AgentWorkspaceLayout({
  children,
  state,
  activeStep = 0,
  request,
  roster = DEFAULT_ROSTER,
  className,
  liveContent,
  chatOnly = false,
  liveMode = 'panel',
  teamName = 'Time ativo',
  headerActions,
}: {
  children: ReactNode;
  state: AgentSceneState;
  activeStep?: number;
  request?: string;
  roster?: AgentSceneAgent[];
  className?: string;
  liveContent?: ReactNode;
  chatOnly?: boolean;
  /** 'popover' keeps the conversation as the only column; Live action opens from a pill. */
  liveMode?: 'panel' | 'popover';
  teamName?: string;
  headerActions?: ReactNode;
}) {
  const [liveOpen, setLiveOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  if (chatOnly) {
    return <div className={cn('aw-layout', 'is-chat-only', className)}><div className="aw-main">{children}</div></div>;
  }

  const currentIndex = Math.max(0, Math.min(activeStep, roster.length - 1));
  const currentAgent = roster[currentIndex] ?? roster[0];
  const stateLabel = state === 'working' ? 'AO VIVO' : state === 'done' ? 'CONCLUÍDO' : 'PRONTO';

  const getStatus = (index: number): 'ready' | 'queued' | 'working' | 'done' => {
    if (state === 'done') return 'done';
    if (state === 'idle') return 'ready';
    if (index < currentIndex) return 'done';
    if (index === currentIndex) return 'working';
    return 'queued';
  };

  const statusLabel = (status: ReturnType<typeof getStatus>) => {
    if (status === 'working') return 'Trabalhando';
    if (status === 'done') return 'Concluído';
    if (status === 'queued') return 'Na fila';
    return 'Pronto';
  };

  const availabilityText =
    state === 'working'
      ? `${currentAgent?.name ?? 'Agente'} em execução`
      : state === 'done'
        ? `${roster.length} concluídos`
        : `${roster.length} disponíveis`;

  return (
    <div
      className={cn(
        'aw-layout',
        liveMode === 'popover' && 'is-live-popover',
        liveOpen && 'is-live-open',
        sidebarCollapsed && 'is-sidebar-collapsed',
        mobileSidebarOpen && 'is-mobile-sidebar-open',
        className,
      )}
    >
      {mobileSidebarOpen && (
        <button
          type="button"
          className="aw-mobile-backdrop"
          aria-label="Fechar lista de agentes"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      <aside className="aw-agents" aria-label="Agentes do time">
        <div className="aw-panel-heading">
          <div className="aw-panel-heading-title">
            <span className="aw-eyebrow">SEU TIME</span>
            <h3>Agentes</h3>
          </div>
          <div className="aw-panel-heading-actions">
            <span className="aw-count">{roster.length}</span>
            <button
              type="button"
              className="aw-sidebar-close-mobile"
              aria-label="Fechar barra lateral"
              onClick={() => setMobileSidebarOpen(false)}
            >
              <X size={15} />
            </button>
          </div>
        </div>
        <div className="aw-agent-list">
          {roster.map((agent, index) => {
            const status = getStatus(index);
            return (
              <div key={agent.id} className={cn('aw-agent', `is-${status}`)}>
                <AgentGlyph color={agent.color ?? 'var(--signal)'} active={status === 'working'} size="sm" />
                <div className="aw-agent-copy">
                  <div className="aw-agent-head-row">
                    <strong>{agent.name}</strong>
                    {(status === 'working' || status === 'done') && (
                      <span className={cn('aw-agent-status-pill', `is-${status}`)}>
                        {status === 'working' ? 'Ativo' : 'Concluído'}
                      </span>
                    )}
                  </div>
                  <span>{agent.role}</span>
                  {status === 'working' && <small>{agent.activity}</small>}
                </div>
                <span className={cn('aw-agent-state', `is-${status}`)} title={statusLabel(status)}>
                  <AgentStatusIcon status={status} />
                </span>
              </div>
            );
          })}
        </div>
        <div className="aw-orchestrator-note">
          <Radio size={13} aria-hidden="true" />
          <span>Coordenador ativo distribuindo tarefas em tempo real.</span>
        </div>
      </aside>

      <div className="aw-main">
        {liveMode === 'popover' && (
          <header className="aw-live-pillbar" aria-label="Cabeçalho do chat">
            <div className="aw-header-left">
              <button
                type="button"
                className="aw-sidebar-toggle is-desktop"
                aria-label={sidebarCollapsed ? 'Expandir barra de agentes' : 'Recolher barra de agentes'}
                aria-expanded={!sidebarCollapsed}
                onClick={() => setSidebarCollapsed((v) => !v)}
                title={sidebarCollapsed ? 'Mostrar agentes' : 'Recolher agentes'}
              >
                {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
              </button>
              <button
                type="button"
                className="aw-sidebar-toggle is-mobile"
                aria-label="Abrir lista de agentes"
                aria-expanded={mobileSidebarOpen}
                onClick={() => setMobileSidebarOpen((v) => !v)}
              >
                <PanelLeftOpen size={15} />
                <span>Agentes ({roster.length})</span>
              </button>
              <div className="aw-header-identity">
                <span className="aw-header-team">{teamName}</span>
                <span className="aw-header-sep" aria-hidden="true">·</span>
                <span className="aw-header-availability">
                  <span className={cn('aw-availability-dot', `is-${state}`)} aria-hidden="true" />
                  {availabilityText}
                </span>
              </div>
            </div>
            <div className="aw-header-right">
              {headerActions && <div className="aw-header-actions">{headerActions}</div>}
              <span className={cn('aw-live-badge', `is-${state}`)}>{stateLabel}</span>
              <button type="button" className="aw-live-pill" aria-expanded={liveOpen} onClick={() => setLiveOpen((v) => !v)}>
                <span className={cn('aw-live-dot', state === 'working' && 'is-active')} />
                Live action
              </button>
            </div>
          </header>
        )}
        {children}
      </div>

      <aside className="aw-live" aria-label="Live action: produção dos agentes" hidden={liveMode === 'popover' && !liveOpen}>
        <div className="aw-live-heading">
          <div className="aw-live-title">
            <span className={cn('aw-live-dot', state === 'working' && 'is-active')} />
            <h3>Live action</h3>
          </div>
          <span className={cn('aw-live-badge', `is-${state}`)}>{stateLabel}</span>
          {liveMode === 'popover' && (
            <button type="button" className="aw-live-close" aria-label="Fechar Live action" onClick={() => setLiveOpen(false)}><X size={14} /></button>
          )}
        </div>

        {liveContent ?? (
          <>
            <div className="aw-live-visual">
              <img src={workspaceLiveImage.url} alt="ClAuthor e seus quatro agentes em vermelho, preto e branco" />
              <div className="aw-live-shade" />
              <div className="aw-live-request">
                <span>{state === 'idle' ? 'SEU PRÓXIMO DESAFIO' : 'EM PRODUÇÃO'}</span>
                <p>{request?.trim() || 'Envie um pedido e acompanhe cada etapa do trabalho aqui.'}</p>
              </div>
            </div>

            {currentAgent ? (
              <div className="aw-live-current" aria-live="polite">
                <AgentGlyph color={currentAgent.color ?? 'var(--signal)'} active={state === 'working'} size="sm" />
                <div>
                  <span>{state === 'done' ? 'Entrega revisada' : state === 'idle' ? 'Time pronto para começar' : currentAgent.activity}</span>
                  <strong>{state === 'done' ? 'Tudo pronto para sua aprovação' : state === 'idle' ? 'Você revisa antes da entrega' : `${currentAgent.name} · ${currentAgent.role}`}</strong>
                </div>
                {state === 'done' ? <CheckCircle2 size={17} className="aw-live-check" /> : (
                  <span className={cn('aw-wave', state === 'working' && 'is-active')} aria-hidden="true"><i /><i /><i /><i /></span>
                )}
              </div>
            ) : null}

            <div className="aw-timeline">
              <span className="aw-eyebrow">ACOMPANHE A PRODUÇÃO</span>
              {roster.map((agent, index) => {
                const status = getStatus(index);
                return (
                  <div key={agent.id} className={cn('aw-timeline-row', `is-${status}`)}>
                    <span className="aw-timeline-icon"><AgentStatusIcon status={status} /></span>
                    <div>
                      <strong>{agent.activity}</strong>
                      <span>{agent.name} · {statusLabel(status)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

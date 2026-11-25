import type { ReactNode } from 'react';
import { Check, CheckCircle2, LoaderCircle, Radio } from 'lucide-react';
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
}: {
  children: ReactNode;
  state: AgentSceneState;
  activeStep?: number;
  request?: string;
  roster?: AgentSceneAgent[];
  className?: string;
  liveContent?: ReactNode;
  chatOnly?: boolean;
}) {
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

  return (
    <div className={cn('aw-layout', className)}>
      <aside className="aw-agents" aria-label="Agentes do time">
        <div className="aw-panel-heading">
          <div>
            <span className="aw-eyebrow">SEU TIME</span>
            <h3>Agentes</h3>
          </div>
          <span className="aw-count">{roster.length}</span>
        </div>
        <div className="aw-agent-list">
          {roster.map((agent, index) => {
            const status = getStatus(index);
            return (
              <div key={agent.id} className={cn('aw-agent', `is-${status}`)}>
                <AgentGlyph color={agent.color ?? 'var(--signal)'} active={status === 'working'} size="sm" />
                <div className="aw-agent-copy">
                  <strong>{agent.name}</strong>
                  <span>{agent.role}</span>
                  <small>{status === 'working' ? agent.activity : statusLabel(status)}</small>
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
          <span>Um coordenador distribui o trabalho e mantém você no controle.</span>
        </div>
      </aside>

      <div className="aw-main">{children}</div>

      <aside className="aw-live" aria-label="Live action: produção dos agentes">
        <div className="aw-live-heading">
          <div className="aw-live-title">
            <span className={cn('aw-live-dot', state === 'working' && 'is-active')} />
            <h3>Live action</h3>
          </div>
          <span className={cn('aw-live-badge', `is-${state}`)}>{stateLabel}</span>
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

import { useState, type ReactNode } from 'react';
import {
  Check,
  CheckCircle2,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import {
  IconBalanceBars,
  IconDialogue,
  IconDirectorMark,
  IconFrame,
  IconGrowthVector,
  IconOrchestStack,
  IconPrecisionStar,
  IconQualitySeal,
  IconScriptLine,
  IconSystemNode,
} from '@/components/studio/studio-icons';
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

function getAgentMeta(agent: AgentSceneAgent): {
  badge: string;
  cleanName: string;
  shortRole: string;
  kind: 'director' | 'creative' | 'marketing' | 'finance' | 'tech' | 'data' | 'copy' | 'plan' | 'context' | 'reply' | 'review';
} {
  const combined = `${agent.name} ${agent.role}`.toLowerCase();
  const cleanName = agent.name.replace(/\s*\((CEO|CDO|CMO|CFO|CTO|CIO)\)\s*/gi, '').trim();
  const shortRole = agent.role.replace(/^(CEO|CDO|CMO|CFO|CTO|CIO)\s*[·•-]\s*/i, '').trim();

  if (/\bceo\b|diretor geral|direção estratégica/.test(combined)) {
    return { badge: 'DIREÇÃO', cleanName: cleanName === 'Clauthor' ? 'Diretor Geral' : cleanName || 'Diretor Geral', shortRole, kind: 'director' };
  }
  if (/\bcdo\b|diretor criativo|direção criativa|design|estética|criadora|visual|storyboard|vídeo|veo/.test(combined)) {
    return { badge: 'CRIAÇÃO', cleanName, shortRole, kind: 'creative' };
  }
  if (/\bcmo\b|marketing|tráfego|oferta|público|growth|marca/.test(combined)) {
    return { badge: 'MARKETING', cleanName, shortRole, kind: 'marketing' };
  }
  if (/\bcfo\b|finanç|financeir|lucro|margem|precific/.test(combined)) {
    return { badge: 'FINANÇAS', cleanName, shortRole, kind: 'finance' };
  }
  if (/\bcto\b|especialista em ia|tech|automaç/.test(combined)) {
    return { badge: 'TECNOLOGIA', cleanName, shortRole, kind: 'tech' };
  }
  if (/\bcio\b|analista de dados|jurídic|compliance/.test(combined)) {
    return { badge: 'DADOS', cleanName, shortRole, kind: 'data' };
  }
  if (/copy|roteir|gancho|áudio|voz/.test(combined)) {
    return { badge: 'ROTEIRO', cleanName, shortRole, kind: 'copy' };
  }
  if (/planej|estratég/.test(combined)) {
    return { badge: 'ESTRATÉGIA', cleanName, shortRole, kind: 'plan' };
  }
  if (/contexto|pesquis|extraç/.test(combined)) {
    return { badge: 'CONTEXTO', cleanName, shortRole, kind: 'context' };
  }
  if (/respost|atend|conversa/.test(combined)) {
    return { badge: 'ATENDIMENTO', cleanName, shortRole, kind: 'reply' };
  }
  if (/revis|qualidade|qa/.test(combined)) {
    return { badge: 'QUALIDADE', cleanName, shortRole, kind: 'review' };
  }
  return { badge: 'ESPECIALISTA', cleanName, shortRole, kind: 'plan' };
}

function MinimalistRoleIcon({ kind, active }: { kind: ReturnType<typeof getAgentMeta>['kind']; active: boolean }) {
  const size = 15;
  const strokeWidth = 1.45;
  switch (kind) {
    case 'director':
      return <IconDirectorMark size={size} strokeWidth={strokeWidth} className={active ? 'animate-pulse' : ''} />;
    case 'creative':
      return <IconFrame size={size} strokeWidth={strokeWidth} className={active ? 'animate-pulse' : ''} />;
    case 'marketing':
      return <IconGrowthVector size={size} strokeWidth={strokeWidth} />;
    case 'finance':
      return <IconBalanceBars size={size} strokeWidth={strokeWidth} />;
    case 'tech':
      return <IconSystemNode size={size} strokeWidth={strokeWidth} />;
    case 'copy':
      return <IconScriptLine size={size} strokeWidth={strokeWidth} />;
    case 'plan':
      return <IconPrecisionStar size={size} strokeWidth={strokeWidth} />;
    case 'context':
      return <IconOrchestStack size={size} strokeWidth={strokeWidth} />;
    case 'reply':
      return <IconDialogue size={size} strokeWidth={strokeWidth} />;
    case 'data':
    case 'review':
      return <IconQualitySeal size={size} strokeWidth={strokeWidth} />;
  }
}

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
  headerLeft,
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
  headerLeft?: ReactNode;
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
      ? `${currentAgent?.name ?? 'Especialista'} em execução`
      : state === 'done'
        ? `${roster.length} concluídos`
        : `${roster.length} disponíveis`;

  const uniqueDisciplines = Array.from(
    new Set(roster.map((agent) => getAgentMeta(agent).badge)),
  ).slice(0, 4);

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
          aria-label="Fechar lista do time"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      <aside className="aw-agents" aria-label="Especialistas do time" data-tour="agents-rail">
        <div className="aw-panel-heading">
          <div className="aw-panel-heading-title">
            <span className="aw-eyebrow">{teamName.toUpperCase()}</span>
            <h3>Seu time</h3>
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

        {/* Clean, balanced team disciplines summary (no corporate acronym clutter) */}
        {uniqueDisciplines.length > 0 && (
          <div className="aw-team-disciplines" aria-label="Áreas ativas do time">
            {uniqueDisciplines.map((area) => (
              <span key={area}>{area}</span>
            ))}
          </div>
        )}

        <div className="aw-agent-list">
          {roster.map((agent, index) => {
            const status = getStatus(index);
            const meta = getAgentMeta(agent);
            const isLead = meta.kind === 'director' || meta.kind === 'creative' && index === 0;
            return (
              <div
                key={agent.id}
                className={cn('aw-agent', `is-${status}`, isLead && 'is-executive')}
                title={`${meta.cleanName} — ${meta.shortRole}`}
              >
                <span className={cn('aw-role-icon', isLead && 'is-exec', status === 'working' && 'is-working')}>
                  <MinimalistRoleIcon kind={meta.kind} active={status === 'working'} />
                </span>
                <div className="aw-agent-copy">
                  <div className="aw-agent-kicker-row">
                    <span className={cn('aw-agent-kicker', isLead && 'is-exec')}>{meta.badge}</span>
                    {(status === 'working' || status === 'done') && (
                      <span className={cn('aw-agent-status-pill', `is-${status}`)}>
                        {status === 'working' ? 'Ativo' : 'Pronto'}
                      </span>
                    )}
                  </div>
                  <strong>{meta.cleanName}</strong>
                  <span>{meta.shortRole}</span>
                  {status === 'working' && <small>{agent.activity}</small>}
                </div>
                <span className={cn('aw-agent-state', `is-${status}`)} title={statusLabel(status)}>
                  <AgentStatusIcon status={status} />
                </span>
              </div>
            );
          })}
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
              {headerLeft ?? (
                <div className="aw-header-identity">
                  <span className="aw-header-team">{teamName}</span>
                  <span className="aw-header-sep" aria-hidden="true">·</span>
                  <span className="aw-header-availability">
                    <span className={cn('aw-availability-dot', `is-${state}`)} aria-hidden="true" />
                    {availabilityText}
                  </span>
                </div>
              )}
            </div>
            <div className="aw-header-right">
              {headerActions && <div className="aw-header-actions">{headerActions}</div>}
              <button type="button" className="aw-live-pill" aria-expanded={liveOpen} onClick={() => setLiveOpen((v) => !v)} title="Acompanhar agentes ao vivo">
                <span className={cn('aw-live-dot', state === 'working' && 'is-active')} />
                {state === 'working' ? 'Ao vivo' : 'Atividade'}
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
              <img src={workspaceLiveImage.url} alt="Clauthor e seus quatro agentes em vermelho, preto e branco" />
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

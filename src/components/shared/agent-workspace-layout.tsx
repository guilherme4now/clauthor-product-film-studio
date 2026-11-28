import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  Cpu,
  Crown,
  LoaderCircle,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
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

const CSUITE_EXECUTIVES = [
  { code: 'CEO', title: 'CEO · Estratégia', tip: 'Coordena o time, define prioridades e valida a estratégia geral.' },
  { code: 'CMO', title: 'CMO · Growth', tip: 'Cria campanhas, posicionamento, copy persuasiva e funil de vendas.' },
  { code: 'CFO', title: 'CFO · Finanças', tip: 'Analisa ROI, precificação, margens e eficiência de orçamento.' },
  { code: 'CTO', title: 'CTO · Tech & IA', tip: 'Orquestra automações, integrações WhatsApp e agentes de IA.' },
  { code: 'ART', title: 'Dir. Arte · Visual', tip: 'Dirige estética, roteiros visuais, Reels e cenas de produto.' },
] as const;

function MinimalistAgentFace({ code, active, done }: { code: string; active: boolean; done: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {/* Signature minimalist crown / antenna accent per executive */}
      {code === 'CEO' && <path d="M8.5 4.2 12 2.2l3.5 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />}
      {code === 'CTO' && <path d="M12 2v2.4M8 3.2h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />}
      {code === 'ART' && <circle cx="12" cy="2.6" r="1.2" fill="currentColor" />}
      <rect
        x="3.5"
        y="4.8"
        width="17"
        height="15.2"
        rx="6.8"
        stroke="currentColor"
        strokeWidth="1.65"
        className={active ? 'opacity-100' : 'opacity-80'}
      />
      <circle cx="9.2" cy="11.6" r={active ? '1.65' : '1.3'} fill="currentColor" className={active ? 'animate-pulse' : ''} />
      <circle cx="14.8" cy="11.6" r={active ? '1.65' : '1.3'} fill="currentColor" className={active ? 'animate-pulse' : ''} />
      {done ? (
        <path d="M9 15.6c1 .9 2 .9 3 .9s2 0 3-.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      ) : active ? (
        <path d="M9.5 15.6h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      ) : (
        <path d="M10 15.6c.7.5 1.3.7 2 .7s1.3-.2 2-.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      )}
    </svg>
  );
}

function getAgentMeta(agent: AgentSceneAgent): { badge: string; cleanName: string; shortRole: string; kind: 'ceo' | 'cdo' | 'cmo' | 'cfo' | 'cto' | 'cio' | 'copy' | 'analyst' | 'review' } {
  const combined = `${agent.name} ${agent.role}`.toLowerCase();
  const cleanName = agent.name.replace(/\s*\((CEO|CDO|CMO|CFO|CTO|CIO)\)\s*/gi, '').trim();
  const shortRole = agent.role.replace(/^(CEO|CDO|CMO|CFO|CTO|CIO)\s*[·•-]\s*/i, '').trim();

  if (/\bceo\b/.test(combined)) return { badge: 'CEO', cleanName: cleanName || 'Clauthor', shortRole, kind: 'ceo' };
  if (/\bcdo\b|design|estética|criadora|visual/.test(combined)) return { badge: /\bcdo\b/.test(combined) ? 'CDO' : 'DESIGN', cleanName, shortRole, kind: 'cdo' };
  if (/\bcmo\b|marca|marketing|tráfego|oferta/.test(combined)) return { badge: /\bcmo\b/.test(combined) ? 'CMO' : 'GROWTH', cleanName, shortRole, kind: 'cmo' };
  if (/\bcfo\b|finanç|lucro|analista/.test(combined)) return { badge: /\bcfo\b/.test(combined) ? 'CFO' : 'DADOS', cleanName, shortRole, kind: 'cfo' };
  if (/\bcto\b|tech|automaç/.test(combined)) return { badge: 'CTO', cleanName, shortRole, kind: 'cto' };
  if (/\bcio\b|jurídic|compliance|revisor/.test(combined)) return { badge: /\bcio\b/.test(combined) ? 'CIO' : 'QA', cleanName, shortRole, kind: 'review' };
  if (/copy|roteir/.test(combined)) return { badge: 'COPY', cleanName, shortRole, kind: 'copy' };
  return { badge: 'AGENTE', cleanName, shortRole, kind: 'analyst' };
}

function MinimalistRoleIcon({ kind, active }: { kind: ReturnType<typeof getAgentMeta>['kind']; active: boolean }) {
  const size = 14;
  const strokeWidth = 1.75;
  switch (kind) {
    case 'ceo':
      return <Crown size={size} strokeWidth={strokeWidth} className={active ? 'animate-pulse' : ''} aria-hidden="true" />;
    case 'cdo':
      return <Sparkles size={size} strokeWidth={strokeWidth} className={active ? 'animate-pulse' : ''} aria-hidden="true" />;
    case 'cmo':
      return <Megaphone size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'cfo':
    case 'analyst':
      return <BarChart3 size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'cto':
      return <Cpu size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'copy':
      return <PenTool size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'cio':
    case 'review':
      return <ShieldCheck size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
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
            <span className="aw-eyebrow">C-SUITE · SEU TIME</span>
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

        {/* Ultra-minimalist C-Suite ribbon ABOVE the agent roster */}
        <div className="aw-csuite-ribbon" title="Diretoria C-Suite ativa orquestrando as entregas">
          <span className={cn('aw-csuite-pulse', state === 'working' && 'is-working')} aria-hidden="true" />
          <div className="aw-csuite-codes">
            <span>CEO</span>
            <span>CDO</span>
            <span>CMO</span>
            <span>CFO</span>
            <span>CTO</span>
          </div>
        </div>

        <div className="aw-agent-list">
          {roster.map((agent, index) => {
            const status = getStatus(index);
            const meta = getAgentMeta(agent);
            const isExec = ['CEO', 'CDO', 'CMO', 'CFO', 'CTO', 'CIO'].includes(meta.badge);
            return (
              <div
                key={agent.id}
                className={cn('aw-agent', `is-${status}`, isExec && 'is-executive')}
                title={`${agent.name} — ${agent.role}`}
              >
                <span className={cn('aw-role-icon', isExec && 'is-exec', status === 'working' && 'is-working')}>
                  <MinimalistRoleIcon kind={meta.kind} active={status === 'working'} />
                </span>
                <div className="aw-agent-copy">
                  <div className="aw-agent-kicker-row">
                    <span className={cn('aw-agent-kicker', isExec && 'is-exec')}>{meta.badge}</span>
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

        {/* Minimalist Animated C-Suite Executive Corner Dock directly ABOVE the chat */}
        <div
          className="flex items-center justify-between gap-2 overflow-x-auto border-b border-white/8 bg-white/[0.02] px-4 py-2"
          aria-label="Diretoria de agentes C-Suite"
        >
          <span className="hidden sm:inline-flex shrink-0 items-center gap-1.5 text-[10px] font-medium text-zinc-400">
            <span className={cn('h-1.5 w-1.5 rounded-full', state === 'working' ? 'bg-[#ff1a3a] animate-pulse' : 'bg-emerald-400')} />
            {state === 'working' ? 'C-Suite colaborando agora…' : 'Diretoria C-Suite pronta'}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            {CSUITE_EXECUTIVES.map((exec, idx) => {
              const isActive = state === 'working' && idx === currentIndex % CSUITE_EXECUTIVES.length;
              const isDone = state === 'done' || (state === 'working' && idx < currentIndex % CSUITE_EXECUTIVES.length);
              return (
                <div
                  key={exec.code}
                  title={`${exec.title} — ${exec.tip}`}
                  className={cn(
                    'group relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all duration-200 hover:-translate-y-0.5',
                    isActive
                      ? 'border-[#ff1a3a]/70 bg-[#ff1a3a]/15 text-white shadow-[0_0_16px_rgba(255,26,58,0.28)]'
                      : isDone
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white',
                  )}
                >
                  <span className={cn('relative flex items-center justify-center', isActive && 'text-[#ff4d67]')}>
                    <MinimalistAgentFace code={exec.code} active={isActive} done={isDone} />
                    {isActive && (
                      <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#ff1a3a] animate-ping" />
                    )}
                  </span>
                  <span className="font-semibold tracking-tight">{exec.code}</span>
                </div>
              );
            })}
          </div>
        </div>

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

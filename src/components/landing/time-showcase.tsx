
import { lazy, Suspense, useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Clock, Play } from 'lucide-react';
import { IconOrchestStack } from '@/components/studio/studio-icons';
import { buildTeamTemplates, type TeamCopy, type TeamTemplate } from '@/lib/product-squads-data';
import { useI18n } from '@/lib/i18n/provider';

const TimeDetailModal = lazy(() =>
  import('./time-detail-modal').then((m) => ({ default: m.TimeDetailModal })),
);
const TimeExecutionModal = lazy(() =>
  import('./time-execution-modal').then((m) => ({ default: m.TimeExecutionModal })),
);
const InfluencerWizard = lazy(() =>
  import('./influencer-wizard').then((m) => ({ default: m.InfluencerWizard })),
);

const COMING_SOON_ACCENT = '#b91c1c';

type ShowcaseStep = { title: string; text: string };

export function TimeShowcase() {
  const { t, raw } = useI18n();
  const [detailTeam, setDetailTeam] = useState<TeamTemplate | null>(null);
  const [executionTeam, setExecutionTeam] = useState<TeamTemplate | null>(null);
  const [wizardTeam, setWizardTeam] = useState<TeamTemplate | null>(null);

  const openTeam = (team: TeamTemplate) => {
    if (team.usesReelsStudio) { window.location.assign('/space?view=reels'); return; }
    if (team.usesWizard) setWizardTeam(team);
    else setExecutionTeam(team);
  };

  const teams = useMemo(() => buildTeamTemplates(raw<Record<string, TeamCopy>>('teams')), [raw]);
  const steps = raw<ShowcaseStep[]>('showcase.steps');
  const formatTokens = (budget: number) =>
    budget >= 1_000_000 ? t('showcase.millionWords', { count: budget / 1_000_000 }) : t('showcase.words', { count: budget });

  const activeTeams = teams;

  return (
    <section className="section public-dark-section" id="times-showcase" style={{ background: 'var(--bg)' }}>
      <div className="showcase-layout">
        <div className="showcase-intro">
          <p className="section-eyebrow">{t('showcase.eyebrow')}</p>
          <h2 className="section-title">{t('showcase.title')}</h2>
          <p className="section-sub">{t('showcase.sub')}</p>
          <p className="time-showcase-hint">{t('showcase.hint')}</p>

          <div className="showcase-intro-ctas">
            <a href="#times-cards" className="btn-primary">
              {t('showcase.explore')} <ArrowRight size={15} />
            </a>
            <a href="#times-cards" className="btn-ghost">
              <IconOrchestStack size={15} /> {t('showcase.createOwn')}
            </a>
          </div>

          <div className="showcase-steps-compact">
            {steps.map((step, index) => (
              <div key={step.title} className="showcase-step-compact">
                <span className="showcase-step-num">{index + 1}</span>
                <div>
                  <strong>{step.title}</strong>
                  <span>{step.text}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="showcase-cards" id="times-cards">
          {activeTeams.map((team) => {
            const Icon = team.icon;
            const soon = Boolean(team.comingSoon);
            return (
              <div
                key={team.id}
                className={`time-card time-product-card${soon ? ' time-card-coming' : ''}`}
                style={{ ['--time-accent' as string]: team.accent }}
              >
                <div className="time-card-top">
                  <div
                    className="time-product-icon"
                    style={{ color: soon ? COMING_SOON_ACCENT : team.accent, opacity: 1 }}
                  >
                    <Icon size={22} />
                  </div>
                  {soon && <span className="time-custom-badge">{t('showcase.comingBadge')}</span>}
                </div>
                <h3>{team.name}</h3>
                <p>{team.description}</p>
                <div className="time-agents-preview">
                  {team.agents.slice(0, 4).map((agent, i) => (
                    <span key={i} className="time-agent-chip">{agent.name}</span>
                  ))}
                  {team.agents.length > 4 && <span className="time-agent-chip">+{team.agents.length - 4}</span>}
                </div>
                <div className="time-card-pricing">
                  <div className="time-price-info">
                    {team.usesReelsStudio ? (
                      <><span className="time-price-label">NOVO · DISPONÍVEL PARA TESTE</span><div className="time-price-value"><strong>10</strong><small>agentes</small></div><span className="time-price-tokens">5 templates · Exportação 9:16</span></>
                    ) : (
                      <><span className="time-price-label">{t('showcase.from')}</span><div className="time-price-value"><small>R$</small><strong>{team.price}</strong><small>{t('showcase.perMonth')}</small></div><span className="time-price-tokens">{team.tokenBudget ? formatTokens(team.tokenBudget) : t('showcase.creditsApart')}</span></>
                    )}
                  </div>
                </div>
                <div className="time-card-actions">
                  {team.landingPath ? (
                    <a className="time-card-btn" href={team.landingPath}>
                      {t('showcase.learnMore')} <ChevronRight size={14} />
                    </a>
                  ) : (
                    <button className="time-card-btn" onClick={() => setDetailTeam(team)}>
                      {t('showcase.learnMore')} <ChevronRight size={14} />
                    </button>
                  )}
                  {soon ? (
                    <span className="time-card-btn-primary time-card-btn-soon" aria-disabled="true">
                      <span className="time-card-btn-icon"><Clock size={12} /></span>
                      {t('showcase.comingText')}
                    </span>
                  ) : (
                    <button className="time-card-btn-primary" onClick={() => openTeam(team)}>
                      <span className="time-card-btn-icon"><Play size={12} fill="currentColor" /></span>
                      {t('showcase.useTeam')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <div
            className="time-card time-product-card time-card-coming"
            style={{ ['--time-accent' as string]: COMING_SOON_ACCENT }}
          >
            <div className="time-card-top">
              <div className="time-product-icon" style={{ color: COMING_SOON_ACCENT, opacity: 1 }}>
                <Clock size={22} />
              </div>
              <span className="time-custom-badge">{t('showcase.comingBadge')}</span>
            </div>
            <h3>{t('showcase.coming.name')}</h3>
            <p>{t('showcase.coming.description')}</p>
            <div className="time-card-actions">
              <span className="time-coming-soon-text">{t('showcase.comingText')}</span>
            </div>
          </div>
        </div>
      </div>

      {detailTeam && (
        <Suspense fallback={null}>
          <TimeDetailModal
            team={detailTeam}
            onClose={() => setDetailTeam(null)}
            onUseTeam={(s) => {
              setDetailTeam(null);
              openTeam(s);
            }}
          />
        </Suspense>
      )}

      {executionTeam && (
        <Suspense fallback={null}>
          <TimeExecutionModal
            team={executionTeam}
            onClose={() => setExecutionTeam(null)}
          />
        </Suspense>
      )}

      {wizardTeam && (
        <Suspense fallback={null}>
          <InfluencerWizard
            team={wizardTeam}
            onClose={() => setWizardTeam(null)}
          />
        </Suspense>
      )}
    </section>
  );
}

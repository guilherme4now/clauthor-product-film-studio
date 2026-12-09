import '@/styles/workspace.css';
import { lazy, Suspense, useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Play } from 'lucide-react';
import { buildTeamTemplates, type TeamCopy, type TeamTemplate } from '@/lib/product-squads-data';
import { useI18n } from '@/lib/i18n/provider';
import { TimeDetailModal } from './time-detail-modal';
import { TimeExecutionModal } from './time-execution-modal';

const InfluencerWizard = lazy(() =>
  import('./influencer-wizard').then((m) => ({ default: m.InfluencerWizard })),
);

const CLAUTHOR_RED = '#E5484D';

type SolutionTab = 'featured' | 'visual' | 'sales' | 'business' | 'all';

const FEATURED_IDS = new Set([
  'squad-seasonal-studio',
  'squad-reels-ia',
  'squad-influencer-ia',
  'squad-carrossel-viral',
  'squad-war-room-ads',
  'squad-closer-dm',
]);

const VISUAL_IDS = new Set([
  'squad-seasonal-studio',
  'squad-reels-ia',
  'squad-influencer-ia',
  'squad-carrossel-viral',
  'squad-hooks-3s',
]);

const SALES_IDS = new Set([
  'squad-marketing',
  'squad-war-room-ads',
  'squad-spy-concorrentes',
  'squad-oferta-irresistivel',
  'squad-closer-dm',
  'squad-seo-organico',
]);

const BUSINESS_IDS = new Set([
  'squad-atendimento-vip',
  'squad-cfo-lucro',
  'squad-juridico',
]);

/** Turns "Time de X" / "Time X" into direct solution-oriented titles for the minimalist Home. */
function toSolutionTitle(rawName: string): string {
  return rawName
    .replace(/^Time de\s+/i, '')
    .replace(/^Time\s+/i, '')
    .replace(/^Equipo de\s+/i, '')
    .replace(/^Equipo\s+/i, '')
    .replace(/\s+Team$/i, '')
    .trim();
}

export function TimeShowcase() {
  const { locale, t, raw } = useI18n();
  const [activeTab, setActiveTab] = useState<SolutionTab>('featured');
  const [detailTeam, setDetailTeam] = useState<TeamTemplate | null>(null);
  const [executionTeam, setExecutionTeam] = useState<TeamTemplate | null>(null);
  const [wizardTeam, setWizardTeam] = useState<TeamTemplate | null>(null);

  const openSolution = (team: TeamTemplate) => {
    if (team.id === 'squad-seasonal-studio') {
      window.location.assign('/estudio');
      return;
    }
    if (team.id === 'squad-carrossel-viral') {
      window.location.assign('/space?view=creatives');
      return;
    }
    if (team.usesReelsStudio) {
      window.location.assign('/space?view=reels');
      return;
    }
    if (team.usesWizard) {
      setWizardTeam(team);
      return;
    }
    setExecutionTeam(team);
  };

  const allReadySolutions = useMemo(() => {
    const built = buildTeamTemplates(raw<Record<string, TeamCopy>>('teams'));
    return built.filter((item) => !item.comingSoon);
  }, [raw]);

  const visibleSolutions = useMemo(() => {
    if (activeTab === 'featured') {
      const featured = allReadySolutions.filter((s) => FEATURED_IDS.has(s.id));
      const order = Array.from(FEATURED_IDS);
      return featured.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    }
    if (activeTab === 'visual') return allReadySolutions.filter((s) => VISUAL_IDS.has(s.id));
    if (activeTab === 'sales') return allReadySolutions.filter((s) => SALES_IDS.has(s.id));
    if (activeTab === 'business') return allReadySolutions.filter((s) => BUSINESS_IDS.has(s.id));
    return allReadySolutions;
  }, [activeTab, allReadySolutions]);

  const copy = useMemo(() => {
    if (locale === 'en') {
      return {
        eyebrow: 'READY SOLUTIONS',
        title: 'What do you want to create or solve today?',
        sub: 'Pick a ready solution below. Our AI agents handle strategy, creation, and review — you simply approve.',
        tabs: [
          { id: 'featured' as const, label: 'Highlights (6)' },
          { id: 'visual' as const, label: 'Visual & Video' },
          { id: 'sales' as const, label: 'Sales & Ads' },
          { id: 'business' as const, label: 'Operations & Legal' },
          { id: 'all' as const, label: `All ready (${allReadySolutions.length})` },
        ],
        ctaUse: 'Use solution',
        ctaDetails: 'Details',
        includedNote: 'Included in plans · Instant start',
      };
    }
    if (locale === 'es') {
      return {
        eyebrow: 'SOLUCIONES LISTAS',
        title: '¿Qué quieres crear o resolver hoy?',
        sub: 'Elige una solución lista abajo. Nuestros agentes se encargan de crear y revisar — tú solo apruebas.',
        tabs: [
          { id: 'featured' as const, label: 'Destacados (6)' },
          { id: 'visual' as const, label: 'Visual y Video' },
          { id: 'sales' as const, label: 'Ventas y Ads' },
          { id: 'business' as const, label: 'Gestión y Legal' },
          { id: 'all' as const, label: `Todas listas (${allReadySolutions.length})` },
        ],
        ctaUse: 'Usar solución',
        ctaDetails: 'Detalles',
        includedNote: 'Incluido en los planes · Inicio inmediato',
      };
    }
    return {
      eyebrow: 'SOLUÇÕES PRONTAS',
      title: 'O que você quer criar ou resolver hoje?',
      sub: 'Escolha a solução pronta abaixo. Nossos agentes cuidam da criação, revisão e entrega — você só aprova em 1 clique.',
      tabs: [
        { id: 'featured' as const, label: 'Principais (6)' },
        { id: 'visual' as const, label: 'Visual & Vídeo' },
        { id: 'sales' as const, label: 'Vendas & Anúncios' },
        { id: 'business' as const, label: 'Gestão & Jurídico' },
        { id: 'all' as const, label: `Todas prontas (${allReadySolutions.length})` },
      ],
      ctaUse: 'Usar solução',
      ctaDetails: 'Detalhes',
      includedNote: 'Pronta para usar agora',
    };
  }, [locale, allReadySolutions.length]);

  return (
    <section className="section public-dark-section" id="times-showcase" style={{ background: 'var(--bg)' }}>
      <div className="section-inner">
        <div className="solutions-header-minimal">
          <div>
            <p className="section-eyebrow">{copy.eyebrow}</p>
            <h2 className="section-title">{copy.title}</h2>
            <p className="section-sub">{copy.sub}</p>
          </div>
          <div className="solutions-filter-tabs" role="tablist" aria-label={copy.eyebrow}>
            {copy.tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`solutions-filter-tab ${activeTab === tab.id ? 'is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="solutions-minimal-grid" id="times-cards">
          {visibleSolutions.map((team) => {
            const Icon = team.icon;
            const solutionTitle = toSolutionTitle(team.name);
            const isHeroProduct =
              team.id === 'squad-seasonal-studio' ||
              team.id === 'squad-reels-ia' ||
              team.id === 'squad-influencer-ia' ||
              team.id === 'squad-carrossel-viral';

            return (
              <article
                key={team.id}
                className={`solution-minimal-card ${isHeroProduct ? 'is-featured' : ''}`}
              >
                <div className="solution-minimal-top">
                  <div className="solution-minimal-icon" style={{ color: CLAUTHOR_RED }}>
                    <Icon size={20} />
                  </div>
                  <span className="solution-minimal-pill">
                    {isHeroProduct ? 'Destaque' : copy.includedNote}
                  </span>
                </div>

                <h3>{solutionTitle}</h3>
                <p>{team.description}</p>

                <div className="solution-minimal-footer">
                  {team.landingPath ? (
                    <a className="time-card-btn" href={team.landingPath}>
                      {copy.ctaDetails} <ChevronRight size={14} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="time-card-btn"
                      onClick={() => setDetailTeam(team)}
                    >
                      {copy.ctaDetails} <ChevronRight size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="time-card-btn-primary"
                    onClick={() => openSolution(team)}
                  >
                    <Play size={12} fill="currentColor" />
                    {copy.ctaUse}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {activeTab === 'featured' && allReadySolutions.length > 6 && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setActiveTab('all')}
            >
              {t('showcase.explore')} ({allReadySolutions.length}) <ArrowRight size={15} />
            </button>
          </div>
        )}
      </div>

      {detailTeam && (
        <Suspense fallback={null}>
          <TimeDetailModal
            team={detailTeam}
            onClose={() => setDetailTeam(null)}
            onUseTeam={(s) => {
              setDetailTeam(null);
              openSolution(s);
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

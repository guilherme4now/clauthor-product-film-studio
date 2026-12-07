import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Loader2,
  X,
} from 'lucide-react';
import {
  IconBalanceBars,
  IconBlueprintNode,
  IconCommerceArc,
  IconCompassTarget,
  IconFrame,
  IconGridCanvas,
  IconOrbitalLaunch,
  IconPrismDeck,
  IconScriptLine,
  IconSignalBeam,
  type StudioIconProps,
} from '@/components/studio/studio-icons';
import { localizedPath, type Locale } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import Link from '@/lib/next-compat/link';
import { AgentWorkspaceLayout, type AgentSceneAgent } from '@/components/shared/agent-workspace-layout';
import solutionsTeamImage from '@/assets/clauthor-solutions-team.png.asset.json';

type Solution = {
  id: string;
  icon: ComponentType<StudioIconProps>;
  title: string;
  description: string;
};

type Variant = {
  eyebrow: string;
  title: [string, string];
  description: string;
  cta: string;
};

type HeroLocaleBundle = {
  solutions: Solution[];
  workflowSteps: string[];
  statusCycle: string[];
  variants: Variant[];
  roster: AgentSceneAgent[];
  demoConversation: (title: string) => { agent: string; text: string }[];
  ui: {
    seeAllSolutions: string;
    disclaimer: string;
    panelLabel: string;
    ready: string;
    live: string;
    close: string;
    challengeInProgress: string;
    demoSubtitle: string;
    agentsTalking: string;
    deliveryReady: string;
    receiveDelivery: string;
    pickAnother: string;
    modalTitle: string;
    modalSub: string;
    solve: string;
  };
};

const HERO_I18N: Record<Locale, HeroLocaleBundle> = {
  'pt-BR': {
    solutions: [
      { id: 'studio', icon: IconFrame, title: 'Álbum de Natal & Fotos HD', description: 'Suba 1 foto e gere cenários de estúdio em minutos' },
      { id: 'video', icon: IconOrbitalLaunch, title: 'Criar Reels em Lote (9:16)', description: 'Roteiro, visual e vídeo pronto para postar' },
      { id: 'influencer', icon: IconSignalBeam, title: 'Vídeo Influencer IA', description: 'Apresentador realista vendendo seu produto' },
      { id: 'campaign', icon: IconCompassTarget, title: 'Campanha & Anúncios', description: 'Copy, criativos e oferta prontos para converter' },
      { id: 'commerce', icon: IconCommerceArc, title: 'Fechar Vendas no WhatsApp', description: 'Respostas humanas e contorno de objeções' },
      { id: 'content', icon: IconScriptLine, title: 'Carrossel Viral', description: '8 a 10 slides salváveis para Instagram e LinkedIn' },
      { id: 'data', icon: IconBalanceBars, title: 'Margem, Preço & Lucro', description: 'Cálculo de CPA máximo e precificação real' },
      { id: 'landing', icon: IconGridCanvas, title: 'Oferta Irresistível & VSL', description: 'Promessa, bônus e página de alta conversão' },
      { id: 'presentation', icon: IconPrismDeck, title: 'Criar apresentação', description: 'Slides profissionais prontos para usar' },
      { id: 'briefing', icon: IconBlueprintNode, title: 'Análise de Contratos', description: 'Riscos, cláusulas e pontos de negociação' },
    ],
    workflowSteps: [
      'Diretor Geral: “Objetivo definido. Plano estratégico montado.”',
      'Analista de Marketing: “Copy, roteiro e legendas prontos.”',
      'Diretor Criativo: “Cenas do produto e Reels gerados.”',
      'Analista Financeiro: “Margem e entrega revisadas. Pronto para aprovar.”',
    ],
    statusCycle: [
      'Clique em uma solução para testar',
      'Agentes trabalhando na solução',
      'Plano criado',
      'Criando textos, cenas e vídeos',
      'Revisando a entrega final',
    ],
    variants: [
      {
        eyebrow: 'CLAUTHOR · SOLUÇÕES CRIATIVAS COM IA',
        title: ['Escolha a solução,', 'receba pronto em minutos.'],
        description: 'Fotos de Natal e produto em HD, Reels em lote, vídeos de Influencer e campanhas prontas — nossos agentes criam, você revisa e aprova com 1 clique.',
        cta: 'Abrir Estúdio de Natal',
      },
    ],
    roster: [
      { id: 'ceo', name: 'Diretor Geral', role: 'Estratégia', activity: 'Organizando o objetivo' },
      { id: 'cmo', name: 'Analista de Marketing', role: 'Oferta & Copy', activity: 'Desenhando campanha e textos' },
      { id: 'art', name: 'Diretor Criativo', role: 'Estúdio & Vídeo', activity: 'Criando cenas e Reels' },
      { id: 'cfo', name: 'Analista Financeiro', role: 'Margem & Revisão', activity: 'Validando a entrega final' },
      { id: 'cto', name: 'Especialista em IA', role: 'Automação', activity: 'Preparando publicação' },
    ],
    demoConversation: (title) => [
      { agent: 'Diretor Geral', text: `Pedido recebido: ${title.toLowerCase()}. Acionando o time.` },
      { agent: 'Analista de Marketing', text: 'Defini público, gancho comercial e copy principal. Direção Criativa, pode criar.' },
      { agent: 'Diretor Criativo', text: 'Cenas comerciais com seu produto real e Reels 9:16 prontos. Financeiro, valida?' },
      { agent: 'Analista Financeiro', text: 'Revisado com foco em conversão e margem. Entrega pronta para você aprovar.' },
    ],
    ui: {
      seeAllSolutions: 'Ver demonstração',
      disclaimer: 'Você envia sua foto, escolhe o formato, revisa e aprova antes de baixar.',
      panelLabel: 'Fluxo Clauthor',
      ready: 'Pronto',
      live: 'Ao vivo',
      close: 'Fechar',
      challengeInProgress: 'DEMONSTRAÇÃO EM ANDAMENTO',
      demoSubtitle: 'Direção, marketing, criação e revisão trabalham juntos. Você revisa e aprova cada entrega.',
      agentsTalking: 'Time trabalhando…',
      deliveryReady: 'Demonstração concluída. Crie sua conta para enviar sua foto e produzir a versão real.',
      receiveDelivery: 'Criar conta e começar',
      pickAnother: 'Ver outro exemplo',
      modalTitle: 'Qual exemplo você quer simular?',
      modalSub: 'Escolha um cenário abaixo para ver como o time divide e entrega o trabalho.',
      solve: 'Simular',
    },
  },
  en: {
    solutions: [
      { id: 'campaign', icon: IconSignalBeam, title: 'Launch campaign', description: 'Strategy, creatives, and next steps' },
      { id: 'video', icon: IconFrame, title: 'Produce video & Reels', description: 'Script, storyboard, and 9:16 product film' },
      { id: 'launch', icon: IconOrbitalLaunch, title: 'Plan product launch', description: 'From concept to go-live date' },
      { id: 'content', icon: IconScriptLine, title: 'Create content', description: 'Posts, captions, and editorial calendar' },
      { id: 'data', icon: IconBalanceBars, title: 'Analyze data & ROI', description: 'Turn numbers into clear decisions' },
      { id: 'strategy', icon: IconCompassTarget, title: 'Build growth strategy', description: 'Commercial roadmap from zero to revenue' },
      { id: 'presentation', icon: IconPrismDeck, title: 'Build pitch deck', description: 'Executive slides ready to present' },
      { id: 'briefing', icon: IconBlueprintNode, title: 'Structure briefing', description: 'Clear context for any project' },
      { id: 'landing', icon: IconGridCanvas, title: 'Create sales page', description: 'High-converting copy and layout' },
      { id: 'commerce', icon: IconCommerceArc, title: 'Sales playbook', description: 'Outreach, pitch, and follow-up' },
    ],
    workflowSteps: [
      'General Director: “Goal locked. Strategic plan ready.”',
      'Marketing Analyst: “Copy, script, and captions written.”',
      'Creative Director: “Product scenes & 9:16 Reels rendered.”',
      'Financial Analyst: “Margin & quality checked. Ready for approval.”',
    ],
    statusCycle: [
      'Ready to start',
      'Creative team collaborating',
      'Strategy created',
      'Generating copy, scenes & video',
      'Reviewing final delivery',
    ],
    variants: [
      {
        eyebrow: 'CLAUTHOR · AI CREATIVE STUDIO',
        title: ['With one click,', 'your agents get to work.'],
        description: 'Pick the Christmas album or the right creative team, upload your photo, and review every asset before approving.',
        cta: 'See Christmas Album',
      },
    ],
    roster: [
      { id: 'ceo', name: 'General Director', role: 'Strategy', activity: 'Structuring the goal' },
      { id: 'cmo', name: 'Marketing Analyst', role: 'Growth & Copy', activity: 'Writing campaign & copy' },
      { id: 'art', name: 'Creative Director', role: 'Studio & Film', activity: 'Creating scenes & Reels' },
      { id: 'cfo', name: 'Financial Analyst', role: 'Margin & Review', activity: 'Auditing final delivery' },
      { id: 'cto', name: 'AI Specialist', role: 'Automation', activity: 'Preparing distribution' },
    ],
    demoConversation: (title) => [
      { agent: 'General Director', text: `Request received: ${title.toLowerCase()}. Activating the team.` },
      { agent: 'Marketing Analyst', text: 'Audience, hook, and conversion copy are ready. Creative Director, over to you.' },
      { agent: 'Creative Director', text: 'Real-product studio scenes and 9:16 Reels are ready. Finance, please review.' },
      { agent: 'Financial Analyst', text: 'Reviewed for conversion and margin. Delivery is ready for your approval.' },
    ],
    ui: {
      seeAllSolutions: 'View preview',
      disclaimer: 'Upload your photo, choose the format, review, and approve before downloading.',
      panelLabel: 'Clauthor Workflow',
      ready: 'Ready',
      live: 'Live',
      close: 'Close',
      challengeInProgress: 'PREVIEW IN PROGRESS',
      demoSubtitle: 'Direction, marketing, creative, and review work together. You approve every delivery.',
      agentsTalking: 'Team collaborating…',
      deliveryReady: 'Preview ready. Create your account to upload your photo and produce the real assets.',
      receiveDelivery: 'Create account & start',
      pickAnother: 'Try another example',
      modalTitle: 'Which workflow would you like to preview?',
      modalSub: 'Pick an example below to see how the team collaborates step by step.',
      solve: 'Preview',
    },
  },
  es: {
    solutions: [
      { id: 'campaign', icon: IconSignalBeam, title: 'Crear campaña', description: 'Estrategia, creativos y próximos pasos' },
      { id: 'video', icon: IconFrame, title: 'Preparar video y Reels', description: 'Guion, storyboard y video 9:16 de producto' },
      { id: 'launch', icon: IconOrbitalLaunch, title: 'Planear lanzamiento', description: 'Del concepto a la fecha de salida' },
      { id: 'content', icon: IconScriptLine, title: 'Crear contenido', description: 'Posts, textos y calendario editorial' },
      { id: 'data', icon: IconBalanceBars, title: 'Analizar datos y ROI', description: 'Convertir números en decisiones' },
      { id: 'strategy', icon: IconCompassTarget, title: 'Armar estrategia', description: 'Ruta comercial de cero a resultados' },
      { id: 'presentation', icon: IconPrismDeck, title: 'Crear presentación', description: 'Slides ejecutivos listos para usar' },
      { id: 'briefing', icon: IconBlueprintNode, title: 'Organizar briefing', description: 'Contexto claro para cualquier proyecto' },
      { id: 'landing', icon: IconGridCanvas, title: 'Crear página de ventas', description: 'Copy y estructura de conversión' },
      { id: 'commerce', icon: IconCommerceArc, title: 'Estrategia comercial', description: 'Prospección, pitch y seguimiento' },
    ],
    workflowSteps: [
      'Director General: “Objetivo definido. Plan estratégico listo.”',
      'Analista de Marketing: “Copy, guion y textos redactados.”',
      'Director Creativo: “Escenas del producto y Reels 9:16 listos.”',
      'Analista Financiero: “Margen y calidad revisados. Listo para aprobar.”',
    ],
    statusCycle: [
      'Listo para empezar',
      'Equipo creativo colaborando',
      'Plan creado',
      'Creando textos, escenas y videos',
      'Revisando la entrega final',
    ],
    variants: [
      {
        eyebrow: 'CLAUTHOR · ESTUDIO CREATIVO IA',
        title: ['Con un clic,', 'tus agentes entran en acción.'],
        description: 'Elige el álbum de Navidad o el equipo ideal, sube tu foto y revisa cada entrega con aprobación en minutos.',
        cta: 'Ver Álbum de Navidad',
      },
    ],
    roster: [
      { id: 'ceo', name: 'Director General', role: 'Estrategia', activity: 'Estructurando el objetivo' },
      { id: 'cmo', name: 'Analista de Marketing', role: 'Growth y Copy', activity: 'Creando campaña y textos' },
      { id: 'art', name: 'Director Creativo', role: 'Estudio y Video', activity: 'Creando escenas y Reels' },
      { id: 'cfo', name: 'Analista Financiero', role: 'Margen y Revisión', activity: 'Validando la entrega final' },
      { id: 'cto', name: 'Especialista en IA', role: 'Automatización', activity: 'Preparando publicación' },
    ],
    demoConversation: (title) => [
      { agent: 'Director General', text: `Solicitud recibida: ${title.toLowerCase()}. Activando al equipo.` },
      { agent: 'Analista de Marketing', text: 'Público, gancho comercial y copy listos. Dirección Creativa, tu turno.' },
      { agent: 'Director Creativo', text: 'Escenas comerciales con tu producto real y Reels 9:16 listos. Finanzas, ¿revisas?' },
      { agent: 'Analista Financiero', text: 'Revisado con foco en conversión y margen. Entrega lista para tu aprobación.' },
    ],
    ui: {
      seeAllSolutions: 'Ver demostración',
      disclaimer: 'Sube tu foto, elige el formato, revisa y aprueba antes de descargar.',
      panelLabel: 'Flujo Clauthor',
      ready: 'Listo',
      live: 'En vivo',
      close: 'Cerrar',
      challengeInProgress: 'DEMOSTRACIÓN EN CURSO',
      demoSubtitle: 'Dirección, marketing, creación y revisión trabajan juntos. Tú apruebas cada entrega.',
      agentsTalking: 'Equipo trabajando…',
      deliveryReady: 'Demostración lista. Crea tu cuenta para subir tu foto y generar la versión real.',
      receiveDelivery: 'Crear cuenta y empezar',
      pickAnother: 'Ver otro ejemplo',
      modalTitle: '¿Qué ejemplo quieres simular?',
      modalSub: 'Elige un escenario abajo para ver cómo el equipo divide y entrega el trabajo.',
      solve: 'Simular',
    },
  },
};

type Phase = 'idle' | 'selecting' | 'processing' | 'done';

export function Hero() {
  const { locale } = useI18n();
  const bundle = HERO_I18N[locale] ?? HERO_I18N['pt-BR'];
  const [selectedSolution, setSelectedSolution] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [currentStep, setCurrentStep] = useState(0);
  const [statusIndex, setStatusIndex] = useState(0);
  const [cycleTick, setCycleTick] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [demoSolutionId, setDemoSolutionId] = useState<string | null>(null);
  const [demoStep, setDemoStep] = useState(0);

  const variant = bundle.variants[0];
  const demoSolution = demoSolutionId ? bundle.solutions.find((s) => s.id === demoSolutionId) ?? null : null;

  const resetCycle = useCallback(() => {
    setPhase('idle');
    setSelectedSolution(null);
    setCurrentStep(0);
    setStatusIndex(0);
    setCycleTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const solutionIdx = cycleTick % 5;
    const timeline: Array<{ delay: number; fn: () => void }> = [
      { delay: 1100, fn: () => { setSelectedSolution(solutionIdx); setPhase('selecting'); } },
      { delay: 2500, fn: () => setPhase('processing') },
      { delay: 2700, fn: () => setStatusIndex(1) },
      { delay: 3900, fn: () => { setStatusIndex(2); setCurrentStep(1); } },
      { delay: 5100, fn: () => { setStatusIndex(3); setCurrentStep(2); } },
      { delay: 6300, fn: () => { setStatusIndex(4); setCurrentStep(3); } },
      { delay: 7500, fn: () => setPhase('done') },
      { delay: 10200, fn: () => resetCycle() },
    ];
    const timers = timeline.map(({ delay, fn }) => setTimeout(fn, delay));
    return () => timers.forEach(clearTimeout);
  }, [cycleTick, resetCycle]);

  const handleCtaClick = () => setShowModal(true);

  const handleSolutionPick = (solutionId: string) => {
    setDemoSolutionId(solutionId);
    setDemoStep(0);
  };

  const activeDemoLines = demoSolution ? bundle.demoConversation(demoSolution.title) : [];

  useEffect(() => {
    if (!demoSolution) return;
    const total = activeDemoLines.length;
    if (demoStep >= total) return;
    const timer = setTimeout(() => setDemoStep((value) => value + 1), demoStep === 0 ? 500 : 1300);
    return () => clearTimeout(timer);
  }, [demoSolution, demoStep, activeDemoLines.length]);

  const closeModal = () => {
    setShowModal(false);
    setDemoSolutionId(null);
    setDemoStep(0);
  };

  const goToSignup = () => {
    const url = localizedPath(locale, '/login');
    window.location.href = demoSolution ? `${url}?desafio=${encodeURIComponent(demoSolution.id)}` : url;
  };

  const workflowActive = phase === 'processing' || phase === 'done';

  return (
    <>
      <section className="hero-solutions">
        <div className="hero-solutions-bg" aria-hidden="true">
          <span className="hero-solutions-glow hero-solutions-glow-1" />
          <span className="hero-solutions-glow hero-solutions-glow-2" />
          <span className="hero-solutions-grid" />
        </div>

        <div className="hero-solutions-layout">
          {/* Left: steady copy + CTA with subtle minimalist entrance */}
          <motion.div
            className="hero-solutions-copy"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="hero-eyebrow hero-eyebrow-pill">
              <span className="hero-eyebrow-dot" aria-hidden="true" />
              {variant.eyebrow}
            </p>
            <h1 className="hero-solutions-title">
              {variant.title[0]}
              <br />
              <span className="hero-em">{variant.title[1]}</span>
            </h1>
            <p className="hero-sub">{variant.description}</p>

            <div className="hero-ctas">
              <Link href="/estudio" className="btn-primary hero-solutions-cta">
                {variant.cta} <ArrowRight size={16} />
              </Link>
              <button type="button" className="btn-ghost" onClick={handleCtaClick}>
                {bundle.ui.seeAllSolutions}
              </button>
            </div>

            <p className="hero-solutions-disclaimer">{bundle.ui.disclaimer}</p>
          </motion.div>

          {/* Right: team artwork above the compact fixed-height simulation panel */}
          <motion.div
            className="hero-solutions-visual-stack"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="hero-solutions-team-visual public-dark-section" aria-hidden="true">
              <img src="/images/hero-clauthor-mascots.jpg" alt="Mascotes e identidade visual Clauthor" />
            </div>
            <div className="hero-solutions-panel">
              <div className="hero-solutions-panel-top">
                <span className="hero-solutions-panel-label">{bundle.ui.panelLabel}</span>
                <span className={`hero-solutions-live ${phase !== 'idle' ? 'is-on' : ''}`}>
                  <span className="hero-solutions-live-dot" /> {phase === 'idle' ? bundle.ui.ready : bundle.ui.live}
                </span>
              </div>

              <div className="hero-solutions-cards">
                {bundle.solutions.slice(0, 5).map((sol, i) => {
                  const isSelected = selectedSolution === i;
                  const isDimmed = selectedSolution !== null && !isSelected && phase !== 'idle';
                  return (
                    <button
                      type="button"
                      key={sol.id}
                      onClick={() => {
                        setShowModal(true);
                        handleSolutionPick(sol.id);
                      }}
                      style={{ opacity: isDimmed ? 0.55 : 1, transition: 'opacity 0.25s ease, border-color 0.2s ease, transform 0.2s ease', width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      className={`hero-solutions-card is-clickable ${isSelected ? 'is-selected' : ''} ${phase === 'processing' && isSelected ? 'is-processing' : ''} ${phase === 'done' && isSelected ? 'is-done' : ''}`}
                    >
                      <div className="hero-solutions-card-icon">
                        <sol.icon size={16} />
                      </div>
                      <div className="hero-solutions-card-body">
                        <strong>{sol.title}</strong>
                        <span>{sol.description}</span>
                      </div>
                      {isSelected && phase === 'idle' && (
                        <span className="hero-solutions-card-status">{bundle.ui.ready}</span>
                      )}
                      {isSelected && phase === 'selecting' && (
                        <span className="hero-solutions-card-cursor">
                          <ArrowRight size={12} />
                        </span>
                      )}
                      {isSelected && phase === 'processing' && (
                        <Loader2 size={14} className="hero-solutions-spinner" />
                      )}
                      {isSelected && phase === 'done' && (
                        <Check size={14} className="hero-solutions-check" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Reserved fixed-height workflow slot — zero layout shift */}
              <div className={`hero-solutions-workflow ${workflowActive ? 'is-visible' : 'is-standby'}`}>
                <div className="hero-solutions-workflow-status">
                  {workflowActive ? bundle.statusCycle[statusIndex] : bundle.statusCycle[0]}
                </div>
                <div className="hero-solutions-workflow-steps">
                  {bundle.workflowSteps.map((step, i) => {
                    const stepDone = workflowActive && (phase === 'done' || i < currentStep);
                    const stepActive = workflowActive && phase !== 'done' && i === currentStep;
                    return (
                      <div
                        key={step}
                        className={`hero-solutions-workflow-step ${stepDone ? 'is-done' : ''} ${stepActive ? 'is-active' : ''} ${!stepDone && !stepActive ? 'is-pending' : ''}`}
                      >
                        <span className="hero-solutions-workflow-dot">
                          {stepDone ? <Check size={10} /> : stepActive ? <Loader2 size={10} className="hero-solutions-spinner" /> : i + 1}
                        </span>
                        <span>{step}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="hero-solutions-workflow-bar">
                  <i
                    style={{
                      width: workflowActive
                        ? `${((phase === 'done' ? bundle.workflowSteps.length : currentStep + 1) / bundle.workflowSteps.length) * 100}%`
                        : '0%',
                    }}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Solution picker modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            className="hero-solutions-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
          >
            <motion.div
              className={`hero-solutions-modal ${demoSolution ? 'hero-solutions-modal-demo' : ''}`}
              initial={{ scale: 0.92, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 20 }}
              transition={{ type: 'spring', stiffness: 300, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button className="hero-solutions-modal-close" onClick={closeModal} aria-label={bundle.ui.close}>
                <X size={18} />
              </button>
              {demoSolution ? (
                <AgentWorkspaceLayout
                  state={demoStep >= activeDemoLines.length ? 'done' : 'working'}
                  activeStep={Math.min(demoStep, bundle.roster.length - 1)}
                  request={demoSolution.title}
                  roster={bundle.roster}
                  className="aw-layout-public"
                >
                  <div className="hero-demo">
                    <span className="hero-eyebrow">{bundle.ui.challengeInProgress}</span>
                    <h2>{demoSolution.title}</h2>
                    <p>{bundle.ui.demoSubtitle}</p>
                    <div className="hero-demo-chat" aria-live="polite">
                      {activeDemoLines.slice(0, demoStep).map((line) => (
                        <motion.div key={line.agent} className="hero-demo-line" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                          <strong>{line.agent}</strong>
                          <span>{line.text}</span>
                        </motion.div>
                      ))}
                      {demoStep < activeDemoLines.length && (
                        <div className="hero-demo-typing"><Loader2 size={13} className="hero-solutions-spinner" /> {bundle.ui.agentsTalking}</div>
                      )}
                    </div>
                    {demoStep >= activeDemoLines.length ? (
                      <div className="hero-demo-done">
                        <span><Check size={15} /> {bundle.ui.deliveryReady}</span>
                        <button type="button" className="btn-primary" onClick={goToSignup}>{bundle.ui.receiveDelivery} <ArrowRight size={15} /></button>
                      </div>
                    ) : null}
                    <button type="button" className="btn-ghost hero-demo-back" onClick={() => { setDemoSolutionId(null); setDemoStep(0); }}>{bundle.ui.pickAnother}</button>
                  </div>
                </AgentWorkspaceLayout>
              ) : (
                <>
                  <h2>{bundle.ui.modalTitle}</h2>
                  <p>{bundle.ui.modalSub}</p>
                  <div className="hero-solutions-modal-grid">
                    {bundle.solutions.map((sol) => (
                      <button
                        key={sol.id}
                        className="hero-solutions-modal-card"
                        onClick={() => handleSolutionPick(sol.id)}
                      >
                        <span className="hero-solutions-modal-card-icon"><sol.icon size={18} /></span>
                        <div>
                          <strong>{sol.title}</strong>
                          <span>{sol.description}</span>
                        </div>
                        <span className="hero-solutions-modal-card-cta">{bundle.ui.solve} <ArrowRight size={13} /></span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

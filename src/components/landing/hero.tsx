import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Megaphone,
  Video,
  Rocket,
  FileText,
  BarChart3,
  Briefcase,
  Presentation,
  ClipboardList,
  LayoutTemplate,
  Target,
  Check,
  Loader2,
  X,
} from 'lucide-react';
import { localizedPath, type Locale } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import { AgentWorkspaceLayout, type AgentSceneAgent } from '@/components/shared/agent-workspace-layout';
import solutionsTeamImage from '@/assets/clauthor-solutions-team.png.asset.json';

type Solution = {
  id: string;
  icon: typeof Megaphone;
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
      { id: 'campaign', icon: Megaphone, title: 'Criar campanha', description: 'Estratégia, criativos e próximos passos' },
      { id: 'video', icon: Video, title: 'Preparar vídeo & Reels', description: 'Roteiro, storyboard e vídeo 9:16 do produto' },
      { id: 'launch', icon: Rocket, title: 'Planejar lançamento', description: 'Do conceito à data de ir ao ar' },
      { id: 'content', icon: FileText, title: 'Criar conteúdo', description: 'Posts, legendas e calendário editorial' },
      { id: 'data', icon: BarChart3, title: 'Analisar dados & ROI', description: 'Transformar números em decisões' },
      { id: 'strategy', icon: Target, title: 'Montar estratégia', description: 'Caminho comercial do zero ao resultado' },
      { id: 'presentation', icon: Presentation, title: 'Criar apresentação', description: 'Slides profissionais prontos para usar' },
      { id: 'briefing', icon: ClipboardList, title: 'Organizar briefing', description: 'Contexto estruturado para qualquer projeto' },
      { id: 'landing', icon: LayoutTemplate, title: 'Criar página de vendas', description: 'Copy e estrutura de conversão' },
      { id: 'commerce', icon: Briefcase, title: 'Estratégia comercial', description: 'Prospecção, pitch e follow-up' },
    ],
    workflowSteps: [
      'CEO: “Objetivo definido. Plano estratégico montado.”',
      'CMO: “Copy, roteiro e legendas prontos.”',
      'Dir. de Arte: “Cenas do produto e Reels gerados.”',
      'CFO: “Margem e entrega revisadas. Pronto para aprovar.”',
    ],
    statusCycle: [
      'Esperando o seu clique',
      'Diretoria C-Suite colaborando',
      'Plano criado',
      'Criando textos, cenas e vídeos',
      'Revisando a entrega',
    ],
    variants: [
      {
        eyebrow: 'CLAUTHOR · DIRETORIA C-SUITE + ESTÚDIO DE FILMES DE PRODUTO IA',
        title: ['Escolha o desafio.', 'Os agentes criam tudo.'],
        description: 'Um clique ativa CEO, CMO, CFO, CTO e Diretor de Arte para criar campanhas, fotos de produto em estúdio, Reels 9:16 e vídeos com Influencer IA.',
        cta: 'Resolver com um clique',
      },
      {
        eyebrow: 'SEM BRIEFING LONGO. SEM REUNIÃO.',
        title: ['Você dá o clique.', 'A equipe entrega pronto.'],
        description: 'Os agentes dividem o trabalho, preservam a foto real do seu produto e mostram o resultado em minutos. Você só aprova.',
        cta: 'Ver os agentes trabalhando',
      },
      {
        eyebrow: 'DA IDEIA À ENTREGA EM MINUTOS',
        title: ['Uma diretoria de IA e estúdio', 'que trabalha por você.'],
        description: 'Campanhas, Reels verticais, fotos comerciais em estúdio, vídeos com Influencer IA e atendimento no WhatsApp em um só lugar.',
        cta: 'Começar agora',
      },
    ],
    roster: [
      { id: 'ceo', name: 'CEO', role: 'Estratégia', activity: 'Organizando o desafio' },
      { id: 'cmo', name: 'CMO', role: 'Growth & Copy', activity: 'Desenhando campanha e textos' },
      { id: 'art', name: 'Dir. Arte', role: 'Estúdio & Vídeo', activity: 'Criando cenas e Reels' },
      { id: 'cfo', name: 'CFO', role: 'ROI & Revisão', activity: 'Validando a entrega final' },
      { id: 'cto', name: 'CTO', role: 'Automação IA', activity: 'Preparando publicação' },
    ],
    demoConversation: (title) => [
      { agent: 'CEO', text: `Pedido recebido: ${title.toLowerCase()}. Acionando a diretoria C-Suite.` },
      { agent: 'CMO', text: 'Defini público, gancho comercial e copy principal. Dir. de Arte, pode criar.' },
      { agent: 'Dir. Arte', text: 'Cenas comerciais com seu produto real e Reels 9:16 prontos. CFO, valida?' },
      { agent: 'CFO', text: 'Revisado com foco em conversão e ROI. Entrega pronta para você aprovar.' },
    ],
    ui: {
      seeAllSolutions: 'Ver todas as soluções',
      disclaimer: 'Você não precisa entender de marketing nem de IA: escolha o desafio e veja o Clauthor resolvendo na sua frente.',
      panelLabel: 'Soluções Clauthor',
      ready: 'Pronto',
      live: 'Ao vivo',
      close: 'Fechar',
      challengeInProgress: 'DESAFIO EM ANDAMENTO',
      demoSubtitle: 'Os agentes C-Suite conversam, criam e revisam. Você acompanha tudo por aqui.',
      agentsTalking: 'Agentes conversando…',
      deliveryReady: 'Entrega pronta. Crie sua conta em segundos para receber a sua de verdade.',
      receiveDelivery: 'Receber minha entrega',
      pickAnother: 'Escolher outro desafio',
      modalTitle: 'Qual desafio você quer resolver?',
      modalSub: 'Clique em um e veja os agentes do Clauthor criando tudo na hora.',
      solve: 'Resolver',
    },
  },
  en: {
    solutions: [
      { id: 'campaign', icon: Megaphone, title: 'Launch campaign', description: 'Strategy, creatives, and next steps' },
      { id: 'video', icon: Video, title: 'Produce video & Reels', description: 'Script, storyboard, and 9:16 product film' },
      { id: 'launch', icon: Rocket, title: 'Plan product launch', description: 'From concept to go-live date' },
      { id: 'content', icon: FileText, title: 'Create content', description: 'Posts, captions, and editorial calendar' },
      { id: 'data', icon: BarChart3, title: 'Analyze data & ROI', description: 'Turn numbers into clear decisions' },
      { id: 'strategy', icon: Target, title: 'Build growth strategy', description: 'Commercial roadmap from zero to revenue' },
      { id: 'presentation', icon: Presentation, title: 'Build pitch deck', description: 'Executive slides ready to present' },
      { id: 'briefing', icon: ClipboardList, title: 'Structure briefing', description: 'Clear context for any project' },
      { id: 'landing', icon: LayoutTemplate, title: 'Create sales page', description: 'High-converting copy and layout' },
      { id: 'commerce', icon: Briefcase, title: 'Sales playbook', description: 'Outreach, pitch, and follow-up' },
    ],
    workflowSteps: [
      'CEO: “Goal locked. Strategic plan ready.”',
      'CMO: “Copy, script, and captions written.”',
      'Art Director: “Product scenes & 9:16 Reels rendered.”',
      'CFO: “ROI & quality checked. Ready for approval.”',
    ],
    statusCycle: [
      'Waiting for your click',
      'C-Suite agents collaborating',
      'Strategy created',
      'Generating copy, scenes & video',
      'Reviewing final delivery',
    ],
    variants: [
      {
        eyebrow: 'CLAUTHOR · AI C-SUITE + PRODUCT FILM STUDIO',
        title: ['Pick your challenge.', 'Our AI team builds it all.'],
        description: 'One click activates your AI CEO, CMO, CFO, CTO & Art Director to produce campaigns, studio product photography, 9:16 Reels, and AI Influencer videos.',
        cta: 'Solve with one click',
      },
      {
        eyebrow: 'NO LONG BRIEFINGS. NO MEETINGS.',
        title: ['You click once.', 'The team delivers ready.'],
        description: 'Specialized AI agents divide the work, preserve your real product photo, and deliver finished assets in minutes. You just approve.',
        cta: 'Watch the agents work',
      },
      {
        eyebrow: 'FROM IDEA TO FINISHED FILM IN MINUTES',
        title: ['An AI executive team', 'and film studio in one place.'],
        description: 'Campaigns, vertical Reels, commercial product scenes, AI Influencer videos, and WhatsApp automation — all starting with one click.',
        cta: 'Get started now',
      },
    ],
    roster: [
      { id: 'ceo', name: 'CEO', role: 'Strategy', activity: 'Structuring the goal' },
      { id: 'cmo', name: 'CMO', role: 'Growth & Copy', activity: 'Writing campaign & copy' },
      { id: 'art', name: 'Art Dir.', role: 'Studio & Film', activity: 'Creating scenes & Reels' },
      { id: 'cfo', name: 'CFO', role: 'ROI & Review', activity: 'Auditing final delivery' },
      { id: 'cto', name: 'CTO', role: 'AI Automation', activity: 'Preparing distribution' },
    ],
    demoConversation: (title) => [
      { agent: 'CEO', text: `Request received: ${title.toLowerCase()}. Activating the C-Suite team.` },
      { agent: 'CMO', text: 'Audience, hook, and conversion copy are ready. Art Director, over to you.' },
      { agent: 'Art Dir.', text: 'Real-product studio scenes and 9:16 Reels are ready. CFO, please review.' },
      { agent: 'CFO', text: 'Reviewed for conversion and ROI. Delivery is ready for your approval.' },
    ],
    ui: {
      seeAllSolutions: 'Explore all solutions',
      disclaimer: 'No marketing or AI expertise required: pick a challenge and watch Clauthor solve it live.',
      panelLabel: 'Clauthor Solutions',
      ready: 'Ready',
      live: 'Live',
      close: 'Close',
      challengeInProgress: 'CHALLENGE IN PROGRESS',
      demoSubtitle: 'Our C-Suite agents collaborate, create, and review in real time right here.',
      agentsTalking: 'Agents collaborating…',
      deliveryReady: 'Delivery ready. Create your free account in seconds to generate yours for real.',
      receiveDelivery: 'Claim my delivery',
      pickAnother: 'Pick another challenge',
      modalTitle: 'Which challenge do you want to solve?',
      modalSub: 'Click one and watch Clauthor agents build it live.',
      solve: 'Solve',
    },
  },
  es: {
    solutions: [
      { id: 'campaign', icon: Megaphone, title: 'Crear campaña', description: 'Estrategia, creativos y próximos pasos' },
      { id: 'video', icon: Video, title: 'Preparar video y Reels', description: 'Guion, storyboard y video 9:16 de producto' },
      { id: 'launch', icon: Rocket, title: 'Planear lanzamiento', description: 'Del concepto a la fecha de salida' },
      { id: 'content', icon: FileText, title: 'Crear contenido', description: 'Posts, textos y calendario editorial' },
      { id: 'data', icon: BarChart3, title: 'Analizar datos y ROI', description: 'Convertir números en decisiones' },
      { id: 'strategy', icon: Target, title: 'Armar estrategia', description: 'Ruta comercial de cero a resultados' },
      { id: 'presentation', icon: Presentation, title: 'Crear presentación', description: 'Slides ejecutivos listos para usar' },
      { id: 'briefing', icon: ClipboardList, title: 'Organizar briefing', description: 'Contexto claro para cualquier proyecto' },
      { id: 'landing', icon: LayoutTemplate, title: 'Crear página de ventas', description: 'Copy y estructura de conversión' },
      { id: 'commerce', icon: Briefcase, title: 'Estrategia comercial', description: 'Prospección, pitch y seguimiento' },
    ],
    workflowSteps: [
      'CEO: “Objetivo definido. Plan estratégico listo.”',
      'CMO: “Copy, guion y textos redactados.”',
      'Dir. de Arte: “Escenas del producto y Reels 9:16 listos.”',
      'CFO: “ROI y calidad revisados. Listo para aprobar.”',
    ],
    statusCycle: [
      'Esperando tu clic',
      'Directiva C-Suite colaborando',
      'Plan creado',
      'Creando textos, escenas y videos',
      'Revisando la entrega final',
    ],
    variants: [
      {
        eyebrow: 'CLAUTHOR · DIRECTIVA C-SUITE + ESTUDIO DE FILM DE PRODUCTO IA',
        title: ['Elige el desafío.', 'Los agentes crean todo.'],
        description: 'Un clic activa a CEO, CMO, CFO, CTO y Director de Arte para crear campañas, fotos de producto en estudio, Reels 9:16 y videos con Influencer IA.',
        cta: 'Resolver con un clic',
      },
      {
        eyebrow: 'SIN BRIEFINGS LARGOS. SIN REUNIONES.',
        title: ['Tú haces un clic.', 'El equipo entrega listo.'],
        description: 'Los agentes dividen el trabajo, conservan la foto real de tu producto y muestran el resultado en minutos. Tú solo apruebas.',
        cta: 'Ver a los agentes trabajar',
      },
      {
        eyebrow: 'DE LA IDEA A LA ENTREGA EN MINUTOS',
        title: ['Un equipo ejecutivo de IA', 'y estudio creativo para ti.'],
        description: 'Campañas, Reels verticales, fotos comerciales en estudio, videos con Influencer IA y atención por WhatsApp en un solo lugar.',
        cta: 'Empezar ahora',
      },
    ],
    roster: [
      { id: 'ceo', name: 'CEO', role: 'Estrategia', activity: 'Estructurando el objetivo' },
      { id: 'cmo', name: 'CMO', role: 'Growth y Copy', activity: 'Creando campaña y textos' },
      { id: 'art', name: 'Dir. Arte', role: 'Estudio y Video', activity: 'Creando escenas y Reels' },
      { id: 'cfo', name: 'CFO', role: 'ROI y Revisión', activity: 'Validando la entrega final' },
      { id: 'cto', name: 'CTO', role: 'Automatización IA', activity: 'Preparando publicación' },
    ],
    demoConversation: (title) => [
      { agent: 'CEO', text: `Solicitud recibida: ${title.toLowerCase()}. Activando la directiva C-Suite.` },
      { agent: 'CMO', text: 'Público, gancho comercial y copy listos. Dir. de Arte, tu turno.' },
      { agent: 'Dir. Arte', text: 'Escenas comerciales con tu producto real y Reels 9:16 listos. CFO, ¿revisas?' },
      { agent: 'CFO', text: 'Revisado con foco en conversión y ROI. Entrega lista para tu aprobación.' },
    ],
    ui: {
      seeAllSolutions: 'Ver todas las soluciones',
      disclaimer: 'No necesitas saber de marketing ni de IA: elige el desafío y mira a Clauthor resolverlo en vivo.',
      panelLabel: 'Soluciones Clauthor',
      ready: 'Listo',
      live: 'En vivo',
      close: 'Cerrar',
      challengeInProgress: 'DESAFÍO EN CURSO',
      demoSubtitle: 'Los agentes C-Suite conversan, crean y revisan. Tú acompañas todo aquí.',
      agentsTalking: 'Agentes conversando…',
      deliveryReady: 'Entrega lista. Crea tu cuenta en segundos para recibir la tuya de verdad.',
      receiveDelivery: 'Recibir mi entrega',
      pickAnother: 'Elegir otro desafío',
      modalTitle: '¿Qué desafío quieres resolver?',
      modalSub: 'Haz clic en uno y mira a los agentes de Clauthor crear todo al instante.',
      solve: 'Resolver',
    },
  },
};

type Phase = 'idle' | 'selecting' | 'processing' | 'done';

export function Hero() {
  const { locale } = useI18n();
  const bundle = HERO_I18N[locale] ?? HERO_I18N['pt-BR'];
  const [variantIndex, setVariantIndex] = useState(0);
  const [selectedSolution, setSelectedSolution] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [currentStep, setCurrentStep] = useState(0);
  const [statusIndex, setStatusIndex] = useState(0);
  const [cycleTick, setCycleTick] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [demoSolutionId, setDemoSolutionId] = useState<string | null>(null);
  const [demoStep, setDemoStep] = useState(0);

  const variant = bundle.variants[variantIndex] ?? bundle.variants[0];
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

  useEffect(() => {
    const vTimer = setInterval(() => {
      setVariantIndex((i) => (i + 1) % bundle.variants.length);
    }, 8000);
    return () => clearInterval(vTimer);
  }, [bundle.variants.length]);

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

  return (
    <>
      <section className="hero-solutions">
        <div className="hero-solutions-bg" aria-hidden="true">
          <span className="hero-solutions-glow hero-solutions-glow-1" />
          <span className="hero-solutions-glow hero-solutions-glow-2" />
          <span className="hero-solutions-grid" />
        </div>

        <div className="hero-solutions-layout">
          {/* Left: copy + CTA */}
          <div className="hero-solutions-copy">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${locale}-${variantIndex}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
              >
                <p className="hero-eyebrow">{variant.eyebrow}</p>
                <h1 className="hero-solutions-title">
                  {variant.title[0]}
                  <br />
                  <span className="hero-em">{variant.title[1]}</span>
                </h1>
                <p className="hero-sub">{variant.description}</p>
              </motion.div>
            </AnimatePresence>

            <div className="hero-ctas">
              <button type="button" className="btn-primary hero-solutions-cta" onClick={handleCtaClick}>
                {variant.cta} <ArrowRight size={16} />
              </button>
              <a href="#times" className="btn-ghost">{bundle.ui.seeAllSolutions}</a>
            </div>

            <p className="hero-solutions-disclaimer">{bundle.ui.disclaimer}</p>
          </div>

          {/* Right: team artwork above the compact animated solution panel */}
          <div className="hero-solutions-visual-stack">
            <div className="hero-solutions-team-visual public-dark-section" aria-hidden="true">
              <img src={solutionsTeamImage.url} alt="" />
            </div>
            <div className="hero-solutions-panel" aria-hidden="true">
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
                    <motion.div
                      key={sol.id}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: isDimmed ? 0.45 : 1, x: 0 }}
                      transition={{ duration: 0.4, delay: i * 0.1, ease: 'easeOut' }}
                      className={`hero-solutions-card ${isSelected ? 'is-selected' : ''} ${phase === 'processing' && isSelected ? 'is-processing' : ''} ${phase === 'done' && isSelected ? 'is-done' : ''}`}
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
                        <motion.span
                          className="hero-solutions-card-cursor"
                          initial={{ scale: 0 }}
                          animate={{ scale: [0, 1.2, 1] }}
                          transition={{ duration: 0.3 }}
                        >
                          <ArrowRight size={12} />
                        </motion.span>
                      )}
                      {isSelected && phase === 'processing' && (
                        <Loader2 size={14} className="hero-solutions-spinner" />
                      )}
                      {isSelected && phase === 'done' && (
                        <Check size={14} className="hero-solutions-check" />
                      )}
                    </motion.div>
                  );
                })}
              </div>

              <AnimatePresence>
                {(phase === 'processing' || phase === 'done') && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.35 }}
                    className="hero-solutions-workflow"
                  >
                    <div className="hero-solutions-workflow-status">
                      {bundle.statusCycle[statusIndex]}
                    </div>
                    <div className="hero-solutions-workflow-steps">
                      {bundle.workflowSteps.map((step, i) => (
                        <div
                          key={step}
                          className={`hero-solutions-workflow-step ${i < currentStep ? 'is-done' : ''} ${i === currentStep ? 'is-active' : ''} ${i > currentStep ? 'is-pending' : ''}`}
                        >
                          <span className="hero-solutions-workflow-dot">
                            {i < currentStep ? <Check size={10} /> : i === currentStep ? <Loader2 size={10} className="hero-solutions-spinner" /> : i + 1}
                          </span>
                          <span>{step}</span>
                        </div>
                      ))}
                    </div>
                    <div className="hero-solutions-workflow-bar">
                      <motion.i
                        initial={{ width: '0%' }}
                        animate={{ width: `${((currentStep + 1) / bundle.workflowSteps.length) * 100}%` }}
                        transition={{ duration: 0.6, ease: 'easeInOut' }}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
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

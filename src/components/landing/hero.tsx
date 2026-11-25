
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import { AgentWorkspaceLayout, type AgentSceneAgent } from '@/components/shared/agent-workspace-layout';
import solutionsTeamImage from '@/assets/clauthor-solutions-team.png.asset.json';

type Solution = {
  id: string;
  icon: typeof Megaphone;
  title: string;
  description: string;
};

const SOLUTIONS: Solution[] = [
  { id: 'campaign', icon: Megaphone, title: 'Criar campanha', description: 'Estratégia, criativos e próximos passos' },
  { id: 'video', icon: Video, title: 'Preparar vídeo', description: 'Roteiro, storyboard e plano de produção' },
  { id: 'launch', icon: Rocket, title: 'Planejar lançamento', description: 'Do conceito à data de ir ao ar' },
  { id: 'content', icon: FileText, title: 'Criar conteúdo', description: 'Posts, legendas e calendário' },
  { id: 'data', icon: BarChart3, title: 'Analisar dados', description: 'Transformar números em decisões' },
  { id: 'strategy', icon: Target, title: 'Montar estratégia', description: 'Caminho comercial do zero ao resultado' },
  { id: 'presentation', icon: Presentation, title: 'Criar apresentação', description: 'Slides profissionais prontos para usar' },
  { id: 'briefing', icon: ClipboardList, title: 'Organizar briefing', description: 'Contexto estruturado para qualquer projeto' },
  { id: 'landing', icon: LayoutTemplate, title: 'Criar página de vendas', description: 'Copy e estrutura de conversão' },
  { id: 'commerce', icon: Briefcase, title: 'Estratégia comercial', description: 'Prospecção, pitch e follow-up' },
];

const WORKFLOW_STEPS = [
  'Estrategista: “Entendi o objetivo. Plano montado.”',
  'Copywriter: “Textos e legendas prontos.”',
  'Diretor de Arte: “Imagens criadas.”',
  'Revisor: “Tudo revisado. Pronto para você aprovar.”',
];

const STATUS_CYCLE = [
  'Esperando o seu clique',
  'Agentes conversando entre si',
  'Plano criado',
  'Criando textos e imagens',
  'Revisando a entrega',
];

type Variant = {
  eyebrow: string;
  title: [string, string];
  description: string;
  cta: string;
};

const VARIANTS: Variant[] = [
  {
    eyebrow: 'UM CLIQUE. UM TIME INTEIRO TRABALHANDO.',
    title: ['Escolha o desafio.', 'Os agentes criam tudo.'],
    description: 'Você clica uma vez. Estrategista, redator, designer e revisor conversam entre si e entregam campanha, textos e imagens prontos para usar.',
    cta: 'Resolver com um clique',
  },
  {
    eyebrow: 'SEM BRIEFING LONGO. SEM REUNIÃO.',
    title: ['Você dá o clique.', 'A equipe entrega pronto.'],
    description: 'Os agentes dividem o trabalho, revisam o trabalho uns dos outros e mostram o resultado em minutos. Você só aprova.',
    cta: 'Ver os agentes trabalhando',
  },
  {
    eyebrow: 'DA IDEIA À ENTREGA EM MINUTOS',
    title: ['Uma equipe de marketing', 'que trabalha por você.'],
    description: 'Campanhas, posts, imagens, vídeos e atendimento pelo WhatsApp. Tudo começa com um clique.',
    cta: 'Começar agora',
  },
];

/** What the agents say, in order, when someone picks a challenge in the one-click demo. */
function demoConversation(title: string): { agent: string; text: string }[] {
  const goal = title.toLowerCase();
  return [
    { agent: 'Coordenador', text: `Pedido recebido: ${goal}. Chamando a equipe certa.` },
    { agent: 'Estrategista', text: 'Defini o público, a mensagem principal e as etapas. Copywriter, pode começar.' },
    { agent: 'Copywriter', text: 'Textos, títulos e legendas prontos. Diretor de Arte, as imagens são com você.' },
    { agent: 'Diretor de Arte', text: 'Imagens criadas no estilo da marca. Revisor, confere tudo?' },
    { agent: 'Revisor', text: 'Revisado e organizado. A entrega está pronta para você aprovar.' },
  ];
}

type Phase = 'idle' | 'selecting' | 'processing' | 'done';

const DEMO_ROSTER: AgentSceneAgent[] = [
  { id: 'coordinator', name: 'Coordenador', role: 'Orquestração', activity: 'Organizando o desafio' },
  { id: 'strategist', name: 'Estrategista', role: 'Estratégia', activity: 'Desenhando o plano' },
  { id: 'copywriter', name: 'Copywriter', role: 'Textos', activity: 'Criando textos e legendas' },
  { id: 'art-director', name: 'Diretor de Arte', role: 'Criação visual', activity: 'Criando as imagens' },
  { id: 'reviewer', name: 'Revisor', role: 'Qualidade', activity: 'Revisando a entrega' },
];

export function Hero() {
  const { locale } = useI18n();
  const [variantIndex, setVariantIndex] = useState(0);
  const [selectedSolution, setSelectedSolution] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [currentStep, setCurrentStep] = useState(0);
  const [statusIndex, setStatusIndex] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [demoSolution, setDemoSolution] = useState<Solution | null>(null);
  const [demoStep, setDemoStep] = useState(0);
  const cycleRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const variant = VARIANTS[variantIndex];

  const startCycle = useCallback(() => {
    setPhase('idle');
    setSelectedSolution(null);
    setCurrentStep(0);
    setStatusIndex(0);
  }, []);

  useEffect(() => {
    if (cycleRef.current) clearInterval(cycleRef.current);

    const timeline: Array<{ delay: number; fn: () => void }> = [
      { delay: 1200, fn: () => { setSelectedSolution(0); setPhase('selecting'); } },
      { delay: 2800, fn: () => setPhase('processing') },
      { delay: 3000, fn: () => setStatusIndex(1) },
      { delay: 4200, fn: () => { setStatusIndex(2); setCurrentStep(1); } },
      { delay: 5400, fn: () => { setStatusIndex(3); setCurrentStep(2); } },
      { delay: 6600, fn: () => { setStatusIndex(4); setCurrentStep(3); } },
      { delay: 7800, fn: () => setPhase('done') },
      { delay: 10500, fn: () => startCycle() },
    ];

    cycleRef.current = setInterval(() => {
      // restart cycle
    }, 11000);

    const timers = timeline.map(({ delay, fn }) => setTimeout(fn, delay));

    return () => {
      timers.forEach(clearTimeout);
      if (cycleRef.current) clearInterval(cycleRef.current);
    };
  }, [startCycle]);

  useEffect(() => {
    const vTimer = setInterval(() => {
      setVariantIndex((i) => (i + 1) % VARIANTS.length);
    }, 8000);
    return () => clearInterval(vTimer);
  }, []);

  const handleCtaClick = () => setShowModal(true);

  const handleSolutionPick = (solutionId: string) => {
    const solution = SOLUTIONS.find((item) => item.id === solutionId) ?? null;
    setDemoSolution(solution);
    setDemoStep(0);
  };

  useEffect(() => {
    if (!demoSolution) return;
    const total = demoConversation(demoSolution.title).length;
    if (demoStep >= total) return;
    const timer = setTimeout(() => setDemoStep((value) => value + 1), demoStep === 0 ? 500 : 1300);
    return () => clearTimeout(timer);
  }, [demoSolution, demoStep]);

  const closeModal = () => {
    setShowModal(false);
    setDemoSolution(null);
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
                key={variantIndex}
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
              <a href="#times" className="btn-ghost">Ver todas as soluções</a>
            </div>

            <p className="hero-solutions-disclaimer">
              Você não precisa entender de marketing nem de IA: escolha o desafio e veja os agentes resolvendo na sua frente.
            </p>
          </div>

          {/* Right: team artwork above the compact animated solution panel */}
          <div className="hero-solutions-visual-stack">
            <div className="hero-solutions-team-visual public-dark-section" aria-hidden="true">
              <img src={solutionsTeamImage.url} alt="" />
            </div>
            <div className="hero-solutions-panel" aria-hidden="true">
            <div className="hero-solutions-panel-top">
              <span className="hero-solutions-panel-label">Soluções</span>
              <span className={`hero-solutions-live ${phase !== 'idle' ? 'is-on' : ''}`}>
                <span className="hero-solutions-live-dot" /> {phase === 'idle' ? 'Pronto' : 'Ao vivo'}
              </span>
            </div>

            <div className="hero-solutions-cards">
              {SOLUTIONS.slice(0, 5).map((sol, i) => {
                const isSelected = selectedSolution === i;
                const isDimmed = selectedSolution !== null && !isSelected && phase !== 'idle';
                return (
                  <motion.div
                    key={sol.id}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: isDimmed ? 0.25 : 1, x: 0 }}
                    transition={{ duration: 0.4, delay: i * 0.12, ease: 'easeOut' }}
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
                      <span className="hero-solutions-card-status">Pronto</span>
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

            {/* Workflow timeline */}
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
                    {STATUS_CYCLE[statusIndex]}
                  </div>
                  <div className="hero-solutions-workflow-steps">
                    {WORKFLOW_STEPS.map((step, i) => (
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
                      animate={{ width: `${((currentStep + 1) / WORKFLOW_STEPS.length) * 100}%` }}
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
              <button className="hero-solutions-modal-close" onClick={closeModal} aria-label="Fechar">
                <X size={18} />
              </button>
              {demoSolution ? (
                <AgentWorkspaceLayout
                  state={demoStep >= demoConversation(demoSolution.title).length ? 'done' : 'working'}
                  activeStep={Math.min(demoStep, DEMO_ROSTER.length - 1)}
                  request={demoSolution.title}
                  roster={DEMO_ROSTER}
                  className="aw-layout-public"
                >
                  <div className="hero-demo">
                    <span className="hero-eyebrow">DESAFIO EM ANDAMENTO</span>
                    <h2>{demoSolution.title}</h2>
                    <p>Os agentes conversam, criam e revisam. Você acompanha tudo por aqui.</p>
                    <div className="hero-demo-chat" aria-live="polite">
                      {demoConversation(demoSolution.title).slice(0, demoStep).map((line) => (
                        <motion.div key={line.agent} className="hero-demo-line" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                          <strong>{line.agent}</strong>
                          <span>{line.text}</span>
                        </motion.div>
                      ))}
                      {demoStep < demoConversation(demoSolution.title).length && (
                        <div className="hero-demo-typing"><Loader2 size={13} className="hero-solutions-spinner" /> Agentes conversando...</div>
                      )}
                    </div>
                    {demoStep >= demoConversation(demoSolution.title).length ? (
                      <div className="hero-demo-done">
                        <span><Check size={15} /> Entrega pronta. Crie sua conta em segundos para receber a sua de verdade.</span>
                        <button type="button" className="btn-primary" onClick={goToSignup}>Receber minha entrega <ArrowRight size={15} /></button>
                      </div>
                    ) : null}
                    <button type="button" className="btn-ghost hero-demo-back" onClick={() => { setDemoSolution(null); setDemoStep(0); }}>Escolher outro desafio</button>
                  </div>
                </AgentWorkspaceLayout>
              ) : (
                <>
                  <h2>Qual desafio você quer resolver?</h2>
                  <p>Clique em um e veja os agentes criando tudo na hora.</p>
                  <div className="hero-solutions-modal-grid">
                    {SOLUTIONS.map((sol) => (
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
                        <span className="hero-solutions-modal-card-cta">Resolver <ArrowRight size={13} /></span>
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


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
  'Briefing recebido',
  'Estratégia sendo criada',
  'Conteúdo em produção',
  'Entrega pronta para aprovação',
];

const STATUS_CYCLE = [
  'Pronto para começar',
  'Iniciando solução',
  'Organizando briefing',
  'Criando entrega',
  'Em andamento',
];

type Variant = {
  eyebrow: string;
  title: [string, string];
  description: string;
  cta: string;
};

const VARIANTS: Variant[] = [
  {
    eyebrow: 'SOLUÇÕES PRONTAS PARA EMPRESAS',
    title: ['Escolha um desafio.', 'Resolva com um clique.'],
    description: 'Do planejamento à entrega final, transforme uma ideia em resultado sem começar do zero.',
    cta: 'Escolher uma solução',
  },
  {
    eyebrow: 'DO DESAFIO À ENTREGA',
    title: ['Você escolhe o objetivo.', 'A gente organiza o caminho.'],
    description: 'Campanhas, vídeos, conteúdos e estratégias preparados em um workspace inteligente.',
    cta: 'Começar agora',
  },
  {
    eyebrow: 'MENOS COMPLEXIDADE. MAIS RESULTADO.',
    title: ['Tudo o que você precisa', 'para fazer acontecer.'],
    description: 'Selecione uma solução pronta e acompanhe cada etapa enquanto o trabalho avança.',
    cta: 'Resolver meu desafio',
  },
];

type Phase = 'idle' | 'selecting' | 'processing' | 'done';

export function Hero() {
  const { locale } = useI18n();
  const [variantIndex, setVariantIndex] = useState(0);
  const [selectedSolution, setSelectedSolution] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [currentStep, setCurrentStep] = useState(0);
  const [statusIndex, setStatusIndex] = useState(0);
  const [showModal, setShowModal] = useState(false);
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
    setShowModal(false);
    const url = localizedPath(locale, '/login');
    window.location.href = url;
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
              Por trás de cada solução, uma inteligência especializada organiza o trabalho para você.
            </p>
          </div>

          {/* Right: animated solution panel */}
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
      </section>

      {/* Solution picker modal */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            className="hero-solutions-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowModal(false)}
          >
            <motion.div
              className="hero-solutions-modal"
              initial={{ scale: 0.92, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 20 }}
              transition={{ type: 'spring', stiffness: 300, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button className="hero-solutions-modal-close" onClick={() => setShowModal(false)} aria-label="Fechar">
                <X size={18} />
              </button>
              <h2>Qual problema você quer resolver?</h2>
              <p>Escolha uma solução e comece agora.</p>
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
                    <span className="hero-solutions-modal-card-cta">Começar <ArrowRight size={13} /></span>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

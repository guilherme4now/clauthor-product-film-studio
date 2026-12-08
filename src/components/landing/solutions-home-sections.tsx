import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, Play } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { SOLUTIONS_CATALOG } from '@/lib/solutions/solutions-catalog';

const EASE_APPLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const HERO_LIVE_STEPS = [
  {
    step: '01',
    label: 'Meta',
    summary: '“Criar 30 dias de conteúdo para atrair clientes no WhatsApp”',
    meta: '3 perguntas · 40s',
  },
  {
    step: '02',
    label: 'Plano',
    summary: '5 etapas mapeadas com entregas, fontes e pontos de aprovação',
    meta: 'Revisado antes de iniciar',
  },
  {
    step: '03',
    label: 'Produção',
    summary: 'Calendário de 30 dias, roteiros de Reels e legendas gerados',
    meta: 'Trabalho em andamento',
  },
  {
    step: '04',
    label: 'Aprovação',
    summary: 'Lote Semana 1 pausado aguardando sua autorização explícita',
    meta: 'Decisão humana obrigatória',
  },
  {
    step: '05',
    label: 'Entrega',
    summary: 'Artefatos versionados prontos para exportar, editar e publicar',
    meta: 'Auditoria registrada',
  },
];

const DEMO_STAGES = [
  {
    id: 'briefing',
    num: '01',
    label: 'Briefing recebido',
    tag: 'Estruturado',
    title: 'Objetivo, público, canal e prazo organizados em 10 campos editáveis.',
    docName: 'briefing-estruturado.md',
    lines: [
      { k: 'Objetivo', v: 'Atrair agendamentos particulares no WhatsApp' },
      { k: 'Canal', v: 'Instagram (Reels, Feed e Stories) + WhatsApp' },
      { k: 'Restrição', v: 'Sem promessas exageradas ou dados inventados' },
    ],
  },
  {
    id: 'plano',
    num: '02',
    label: 'Plano criado',
    tag: 'Antes de executar',
    title: 'Etapas, entregáveis e ações sensíveis visíveis antes de gastar qualquer recurso.',
    docName: 'plano-de-execucao.md',
    lines: [
      { k: 'Etapas', v: 'Contexto → Calendário 30 dias → Roteiros → Revisão → Aprovação' },
      { k: 'Aprovação', v: 'Obrigatória antes de agendar ou enviar externamente' },
      { k: 'Prazo', v: '8 a 15 minutos até a primeira entrega revisada' },
    ],
  },
  {
    id: 'contexto',
    num: '03',
    label: 'Contexto analisado',
    tag: 'Fontes reais',
    title: 'Memória da empresa, tom de voz e palavras proibidas carregadas com rastreabilidade.',
    docName: 'fontes-verificadas.json',
    lines: [
      { k: 'Empresa', v: 'Memória fixa cadastrada em /contexto' },
      { k: 'Tom de voz', v: 'Direto, confiável, brasileiro e sem jargão' },
      { k: 'Segurança', v: 'Credenciais isoladas — nunca expostas aos agentes' },
    ],
  },
  {
    id: 'producao',
    num: '04',
    label: 'Conteúdo produzido',
    tag: 'Em produção',
    title: 'Calendário de 4 semanas, roteiros cena a cena e legendas prontas para copiar.',
    docName: 'calendario-30-dias-v1.md',
    lines: [
      { k: 'Dia 01 · Reels', v: 'Gancho de 3s + roteiro prático + CTA direto para WhatsApp' },
      { k: 'Dia 03 · Carrossel', v: '5 sinais claros para ajudar o cliente a decidir' },
      { k: 'Dia 07 · Post', v: 'Guia transparente de atendimento e avaliação' },
    ],
  },
  {
    id: 'revisao',
    num: '05',
    label: 'Revisão concluída',
    tag: 'Validado',
    title: 'Checagem automática de clareza, diretrizes da marca e leitura no celular.',
    docName: 'revisao-qualidade.log',
    lines: [
      { k: 'Conformidade', v: 'Nenhuma palavra proibida ou afirmação sem fonte' },
      { k: 'Clareza', v: 'CTAs revisados para encaminhar conversa no WhatsApp' },
      { k: 'Status', v: 'Liberado para fila de aprovação humana' },
    ],
  },
  {
    id: 'aprovacao',
    num: '06',
    label: 'Aguardando aprovação',
    tag: 'Decisão humana',
    title: 'Nenhuma ação externa acontece sem sua autorização explícita.',
    docName: 'approval-card-semana-1',
    lines: [
      { k: 'Ação exata', v: 'Liberar lote Semana 1 (4 posts + 2 roteiros de Reels)' },
      { k: 'Destino', v: 'Fila de agendamento / pacote exportável' },
      { k: 'Decisão', v: 'Aprovar · Editar conteúdo · Recusar com motivo' },
    ],
  },
  {
    id: 'entrega',
    num: '07',
    label: 'Entrega pronta',
    tag: 'Pronto',
    title: 'Artefatos versionados prontos para editar, exportar e auditar.',
    docName: 'pacote-final-v1.md',
    lines: [
      { k: 'Artefato 01', v: 'Calendário Editorial de 30 Dias (v1 · exportável)' },
      { k: 'Artefato 02', v: 'Roteiros de Reels e Legendas (v1 · aprovado)' },
      { k: 'Auditoria', v: 'Responsável, data e fonte gravados no histórico' },
    ],
  },
];

const GOVERNANCE_SPECS = [
  {
    num: '01',
    title: 'Aprovação antes de agir',
    desc: 'Publicar conteúdo, enviar mensagens no WhatsApp ou alterar preços só acontece após sua autorização explícita.',
  },
  {
    num: '02',
    title: 'Histórico completo',
    desc: 'Cada etapa registra o que foi feito, quando ocorreu, qual sistema executou e qual foi o resultado.',
  },
  {
    num: '03',
    title: 'Fontes sempre visíveis',
    desc: 'Saiba exatamente em qual briefing, regra da empresa ou documento cada entregável se baseou.',
  },
  {
    num: '04',
    title: 'Permissões separadas',
    desc: 'Agente propõe, sistema valida, você autoriza e o conector executa. Credenciais nunca ficam expostas.',
  },
  {
    num: '05',
    title: 'Pause ou cancele em 1 clique',
    desc: 'Controle operacional contínuo para pausar, editar, recusar ou encerrar qualquer execução na hora.',
  },
  {
    num: '06',
    title: 'Exportação livre',
    desc: 'Seus documentos, calendários, scripts e relatórios ficam versionados e prontos para levar para onde quiser.',
  },
];

const QUICK_LAUNCH_OUTCOMES = [
  {
    id: 'estudio',
    tag: 'Visual 2K',
    title: 'Estúdio de Fotos',
    desc: '15 fotos do seu produto em estúdio',
    href: '/estudio',
  },
  {
    id: 'propostas',
    tag: 'Comercial',
    title: 'Propostas & Contratos',
    desc: 'Envie no WhatsApp com assinatura SHA-256',
    href: '/propostas',
  },
  {
    id: 'solucoes',
    tag: 'Marketing',
    title: 'Conteúdo 30 Dias',
    desc: 'Calendário, Reels e legendas prontas',
    href: '/solucoes',
  },
  {
    id: 'space',
    tag: 'Workspace',
    title: 'Abrir meu Time',
    desc: 'Converse e aprove entregas em tempo real',
    href: '/space',
  },
];

export function OutcomeHero() {
  const prefersReducedMotion = useReducedMotion();
  const [liveIdx, setLiveIdx] = useState(0);
  const [hoveredDock, setHoveredDock] = useState<string | null>(null);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const id = window.setInterval(() => {
      setLiveIdx((prev) => (prev + 1) % HERO_LIVE_STEPS.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion]);

  const current = HERO_LIVE_STEPS[liveIdx];

  return (
    <section className="relative overflow-hidden bg-[#000000] px-5 pb-24 pt-20 sm:px-8 sm:pt-24 lg:pb-32">
      {/* Subtle crimson studio halo behind the plush squad */}
      <div
        className="pointer-events-none absolute left-1/2 top-10 h-[440px] w-[760px] -translate-x-1/2 opacity-40"
        style={{
          background:
            'radial-gradient(ellipse 55% 48% at 50% 42%, rgba(229,72,77,0.22), rgba(255,255,255,0.03) 50%, transparent 74%)',
        }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-5xl">
        {/* Seamless Hero Visual Stage — pure #000000 blend, zero boxes */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.85, ease: EASE_APPLE }}
          className="relative mx-auto max-w-[780px] select-none"
        >
          <img
            src="/images/clauthor-hero-squad.png"
            alt="CLauthor — Equipe de agentes de IA"
            className="mx-auto block h-auto w-full object-contain"
            loading="eager"
            decoding="async"
          />
          {/* Bottom feather melt into pure black */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 sm:h-28"
            style={{
              background: 'linear-gradient(to top, #000000 12%, rgba(0,0,0,0) 100%)',
            }}
            aria-hidden="true"
          />
        </motion.div>

        {/* Minimalist Swiss Headline & Primary Actions */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.12, ease: EASE_APPLE }}
          className="-mt-2 text-center sm:-mt-5"
        >
          <h1 className="mx-auto max-w-3xl font-[family-name:var(--font-sora)] text-[2.2rem] font-semibold leading-[1.06] tracking-[-0.042em] text-[#F5F5F7] sm:text-[3.5rem] lg:text-[4.4rem]">
            Sua equipe de IA que planeja, cria e entrega
            <span className="text-[#E5484D]">.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-[15px] font-normal leading-[1.65] text-[#8E8E97] sm:text-[17px]">
            Fotos de produto, propostas com assinatura digital, conteúdo e atendimento — tudo coordenado em um só lugar, com sua aprovação antes de cada ação.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/space"
              className="group inline-flex items-center gap-2.5 rounded-full bg-[#F5F5F7] px-7 py-3.5 text-[13.5px] font-semibold text-[#000000] transition-all duration-300 hover:scale-[1.02] hover:bg-white"
            >
              Começar gratuitamente
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
            </Link>
            <Link
              href="/execucoes/demo-conteudo-30-dias"
              className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-6 py-3.5 text-[13.5px] font-medium text-[#E4E4E7] transition-all duration-300 hover:border-white/35 hover:bg-white/[0.07] hover:text-white"
            >
              <Play className="h-3.5 w-3.5 text-[#E5484D] transition-transform duration-300 group-hover:scale-110" />
              Ver demonstração real
            </Link>
          </div>
        </motion.div>

        {/* Innovative Interactive Quick-Launch Dock — 1-tap entry to every core outcome */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.22, ease: EASE_APPLE }}
          className="mx-auto mt-14 max-w-4xl"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK_LAUNCH_OUTCOMES.map((item) => {
              const isHovered = hoveredDock === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onMouseEnter={() => setHoveredDock(item.id)}
                  onMouseLeave={() => setHoveredDock(null)}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 text-left transition-all duration-300 hover:border-white/25 hover:bg-white/[0.05]"
                >
                  {isHovered && !prefersReducedMotion && (
                    <motion.span
                      layoutId="hero-dock-glow"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="pointer-events-none absolute inset-x-4 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#E5484D] to-transparent"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#7A7A85]">
                      {item.tag}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#6E6E77] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" />
                  </div>
                  <div className="mt-3">
                    <strong className="block font-[family-name:var(--font-sora)] text-[14px] font-medium text-[#F5F5F7]">
                      {item.title}
                    </strong>
                    <span className="mt-1 block text-[12px] leading-snug text-[#8E8E97]">
                      {item.desc}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </motion.div>

        {/* Minimal Kinetic Execution Strip */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3, ease: EASE_APPLE }}
          className="mx-auto mt-12 max-w-3xl"
        >
          <div className="overflow-hidden rounded-[20px] border border-white/[0.08] bg-white/[0.02] backdrop-blur-xl">
            <div className="grid grid-cols-5 border-b border-white/[0.06]">
              {HERO_LIVE_STEPS.map((item, idx) => {
                const active = idx === liveIdx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setLiveIdx(idx)}
                    className={`relative px-2 py-3 text-center transition-colors sm:px-4 ${
                      active ? 'text-white' : 'text-[#6E6E77] hover:text-[#B4B4BC]'
                    }`}
                  >
                    <span className="block font-mono text-[10px] tracking-widest opacity-60">
                      {item.step}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-medium sm:text-xs">
                      {item.label}
                    </span>
                    {active && (
                      <motion.span
                        layoutId="hero-step-indicator"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#E5484D]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="min-h-[82px] px-5 py-4 sm:px-7">
              <AnimatePresence mode="wait">
                <motion.div
                  key={current.step}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.3, ease: EASE_APPLE }}
                  className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center"
                >
                  <p className="text-[13.5px] font-medium leading-relaxed text-[#F5F5F7] sm:text-[14.5px]">
                    {current.summary}
                  </p>
                  <span className="shrink-0 font-mono text-[11px] text-[#7A7A85]">
                    {current.meta}
                  </span>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

export function WhatToSolveSection() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="solucoes-hoje"
      className="scroll-mt-20 border-t border-white/[0.06] bg-[#050507] px-5 py-24 sm:px-8 lg:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.65, ease: EASE_APPLE }}
          className="flex flex-col justify-between gap-6 md:flex-row md:items-end"
        >
          <div className="max-w-xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#7A7A85]">
              Soluções
            </span>
            <h2 className="mt-3 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.035em] text-[#F5F5F7] sm:text-[2.75rem] sm:leading-[1.08]">
              O que você quer resolver hoje?
            </h2>
          </div>
          <Link
            href="/solucoes"
            className="group inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-white"
          >
            Explorar todas as soluções
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </motion.div>

        {/* Ultra-minimalist hairline architectural index (no nested boxes, pure breathing room) */}
        <div className="mt-14 grid grid-cols-1 gap-x-10 gap-y-2 md:grid-cols-2">
          {SOLUTIONS_CATALOG.map((sol, idx) => (
            <motion.div
              key={sol.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: idx * 0.05, ease: EASE_APPLE }}
            >
              <Link
                href={`/solucoes?solucao=${sol.id}`}
                className="group flex h-full flex-col justify-between border-t border-white/[0.08] py-7 transition-colors duration-300 hover:border-white/25"
              >
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-mono text-[11px] text-[#6E6E77] transition-colors group-hover:text-[#E5484D]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="font-mono text-[11px] text-[#6E6E77]">
                      {sol.estimatedTime}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-4">
                    <h3 className="font-[family-name:var(--font-sora)] text-xl font-medium tracking-[-0.02em] text-[#F5F5F7] transition-transform duration-300 group-hover:translate-x-1 sm:text-[1.35rem]">
                      {sol.name}
                    </h3>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 text-[#8E8E97] transition-all duration-300 group-hover:border-white/40 group-hover:bg-white group-hover:text-[#050507]">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>

                  <p className="mt-2.5 text-[14px] leading-relaxed text-[#8E8E97]">
                    {sol.expectedOutcome}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#6E6E77]">
                  <span>{sol.deliverables.slice(0, 3).join(' · ')}</span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RealExecutionDemoSection() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState(5); // Highlights human approval first
  const [userTouched, setUserTouched] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion || userTouched) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % DEMO_STAGES.length);
    }, 4800);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, userTouched]);

  const activeStage = DEMO_STAGES[activeIdx];

  return (
    <section
      id="execucao-real"
      className="scroll-mt-20 border-t border-white/[0.06] bg-[#07070A] px-5 py-24 sm:px-8 lg:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.65, ease: EASE_APPLE }}
          className="max-w-2xl"
        >
          <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#7A7A85]">
            Execução transparente
          </span>
          <h2 className="mt-3 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.035em] text-[#F5F5F7] sm:text-[2.75rem] sm:leading-[1.08]">
            Trabalho concreto em andamento, não agentes conversando.
          </h2>
        </motion.div>

        <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left: Minimalist vertical stage rail with fluid layoutId indicator */}
          <div className="lg:col-span-5" role="tablist" aria-label="Etapas de uma execução real">
            {DEMO_STAGES.map((stage, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setUserTouched(true);
                    setActiveIdx(idx);
                  }}
                  className={`relative flex w-full items-center justify-between gap-4 border-l py-3.5 pl-5 pr-2 text-left transition-colors duration-200 ${
                    active
                      ? 'border-transparent text-white'
                      : 'border-white/[0.08] text-[#7A7A85] hover:text-[#D4D4D8]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="demo-stage-rail"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute bottom-0 left-[-1px] top-0 w-[2px] bg-[#E5484D]"
                    />
                  )}
                  <span className="flex items-center gap-3 text-[14px] font-medium">
                    <span className="font-mono text-[11px] opacity-55">{stage.num}</span>
                    {stage.label}
                  </span>
                  <span className="font-mono text-[10.5px] opacity-65">{stage.tag}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Sculpted obsidian sheet with AnimatePresence */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-[24px] border border-white/[0.09] bg-[#0B0B0F] shadow-[0_30px_90px_-30px_rgba(0,0,0,0.9)]">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
                <span className="font-mono text-[11.5px] text-[#8E8E97]">{activeStage.docName}</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D4D4D8]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
                  {activeStage.tag}
                </span>
              </div>

              <div className="min-h-[300px] p-6 sm:p-8">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStage.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.32, ease: EASE_APPLE }}
                  >
                    <h3 className="font-[family-name:var(--font-sora)] text-xl font-medium leading-snug tracking-[-0.02em] text-white sm:text-2xl">
                      {activeStage.title}
                    </h3>

                    <dl className="mt-7 divide-y divide-white/[0.07] border-y border-white/[0.07]">
                      {activeStage.lines.map((row) => (
                        <div
                          key={row.k}
                          className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-12 sm:gap-4"
                        >
                          <dt className="font-mono text-[11.5px] text-[#7A7A85] sm:col-span-3">
                            {row.k}
                          </dt>
                          <dd className="flex items-start gap-2 text-[14px] text-[#E4E4E7] sm:col-span-9">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
                            <span>{row.v}</span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.07] bg-white/[0.015] px-6 py-4 sm:px-8">
                <span className="text-xs text-[#7A7A85]">
                  Teste aprovar, editar ou pausar nesta execução
                </span>
                <Link
                  href="/execucoes/demo-conteudo-30-dias"
                  className="group inline-flex items-center gap-2 text-xs font-semibold text-white transition-colors hover:text-[#ff7d82]"
                >
                  Abrir execução interativa
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function GovernanceTrustSection() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section className="border-t border-white/[0.06] bg-[#050507] px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.65, ease: EASE_APPLE }}
          className="max-w-2xl"
        >
          <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#7A7A85]">
            Governança
          </span>
          <h2 className="mt-3 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.035em] text-[#F5F5F7] sm:text-[2.75rem] sm:leading-[1.08]">
            Controle humano em cada decisão importante.
          </h2>
        </motion.div>

        {/* Dieter Rams hairline spec grid — zero heavy boxes, pure clarity */}
        <div className="mt-14 grid grid-cols-1 gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {GOVERNANCE_SPECS.map((item, idx) => (
            <motion.div
              key={item.num}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.5, delay: idx * 0.05, ease: EASE_APPLE }}
              className="border-t border-white/[0.08] pt-6"
            >
              <span className="font-mono text-[11px] text-[#6E6E77]">{item.num}</span>
              <h3 className="mt-3 font-[family-name:var(--font-sora)] text-[17px] font-medium tracking-[-0.015em] text-[#F5F5F7]">
                {item.title}
              </h3>
              <p className="mt-2 text-[14px] leading-[1.65] text-[#8E8E97]">{item.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

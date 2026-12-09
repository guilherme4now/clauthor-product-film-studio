import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, Play, Sparkles } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { useRouter } from '@/lib/next-compat/navigation';
import { SOLUTIONS_CATALOG } from '@/lib/solutions/solutions-catalog';
import { ClayParallaxFrame, ClayReveal, ClayScrollTrack } from './clay-motion';

const EASE_CLAY: [number, number, number, number] = [0.22, 1, 0.36, 1];

const SCROLL_RIBBON_TOP = [
  { tag: 'Estúdio 2K', title: '15 fotos comerciais em 2 min', img: '/images/christmas/natal-produto-globo-cristal-neve.jpg', href: '/estudio' },
  { tag: 'Propostas', title: 'Contrato + assinatura cursiva + Pix 0%', img: '/images/christmas/natal-produto-bengala-serum.jpg', href: '/propostas' },
  { tag: 'Pet 2K', title: 'Ensaio cinematográfico com 1 foto', img: '/images/pets/pet-bengalas-neve-cachorro.jpg', href: '/estudio' },
  { tag: 'Criativos', title: 'Embalagens & campanhas prontas', img: '/images/gallery/Embalagem_Funko_Casal_Natalino.webp', href: '/estudio' },
  { tag: 'Conteúdo', title: '30 dias de Reels e legendas', img: '/images/christmas/natal-mulher-bola-gigante-casaco.jpg', href: '/solucoes' },
];

const SCROLL_RIBBON_PILLS = [
  '1ª prévia 2K grátis',
  'Pix direto 0% taxa',
  'Assinatura cursiva + rubrica + SHA-256',
  '7 templates de proposta comercial',
  'Aprovação humana antes de enviar',
  'Calendário editorial de 30 dias',
  'WhatsApp & E-mail em 1 clique',
  'Sem mensalidade no Estúdio 2K',
];

const CLAY_PROMPT_PRESETS = [
  { label: 'Criar 15 fotos 2K do meu produto', href: '/estudio' },
  { label: 'Gerar proposta + contrato com Pix direto', href: '/propostas' },
  { label: 'Planejar 30 dias de conteúdo para Instagram', href: '/solucoes' },
  { label: 'Abrir meu time de IA agora', href: '/space' },
];

const CLAY_PRODUCT_TABS = [
  {
    id: 'estudio',
    label: 'Estúdio 2K',
    eyebrow: 'FOTOGRAFIA COMERCIAL COM IA',
    title: 'Transforme 1 foto do celular em 15 fotos de estúdio.',
    desc: 'Fidelidade absoluta ao seu produto real. Teste a 1ª prévia gratuitamente e desbloqueie o álbum completo pronto para vender.',
    href: '/estudio',
    cta: 'Abrir Estúdio 2K',
    metrics: ['1ª prévia grátis', '15 fotos em 2K', 'Pix R$ 50 sem mensalidade'],
    kind: 'studio' as const,
  },
  {
    id: 'propostas',
    label: 'Propostas & Contratos',
    eyebrow: 'FECHAMENTO COMERCIAL EM 1 CLIQUE',
    title: 'Crie propostas, envie no WhatsApp e receba Pix direto após assinatura.',
    desc: 'IA redige proposta + 6 cláusulas jurídicas, 7 templates visuais, assinatura cursiva com rubrica, SHA-256 e QR Code Pix direto na sua conta (0% taxa).',
    href: '/propostas',
    cta: 'Criar proposta agora',
    metrics: ['7 templates visuais', 'Assinatura cursiva + SHA-256', 'Pix direto 0% taxa'],
    kind: 'proposal' as const,
  },
  {
    id: 'conteudo',
    label: 'Conteúdo 30 Dias',
    eyebrow: 'MARKETING & CALENDÁRIO EDITORIAL',
    title: 'Calendário de 4 semanas, roteiros de Reels e legendas no tom da sua marca.',
    desc: 'Sem prompts genéricos: o sistema aprende seu negócio uma vez e entrega peças prontas com sua aprovação antes de publicar.',
    href: '/solucoes',
    cta: 'Explorar soluções',
    metrics: ['30 dias estruturados', 'Tom de voz da marca', 'Aprovação humana'],
    kind: 'calendar' as const,
  },
  {
    id: 'workspace',
    label: 'Time de Agentes',
    eyebrow: 'ORQUESTRAÇÃO EM TEMPO REAL',
    title: 'Coordene agentes especialistas em um só painel com histórico auditável.',
    desc: 'Do briefing ao artefato final: veja cada etapa, edite qualquer entrega, pause em 1 clique e exporte tudo livremente.',
    href: '/space',
    cta: 'Entrar no painel',
    metrics: ['Controle humano total', 'Histórico versionado', 'Exportação livre'],
    kind: 'workspace' as const,
  },
];

const DEMO_STAGES = [
  {
    id: 'briefing',
    num: '01',
    label: 'Briefing recebido',
    tag: 'Estruturado',
    title: 'Objetivo, público, canal e prazo organizados em campos editáveis.',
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

export function OutcomeHero() {
  const prefersReducedMotion = useReducedMotion();
  const router = useRouter();
  const [promptInput, setPromptInput] = useState('');

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = promptInput.trim().toLowerCase();
    if (q.includes('proposta') || q.includes('contrato')) {
      router.push('/propostas');
    } else if (q.includes('foto') || q.includes('álbum') || q.includes('album') || q.includes('estúdio')) {
      router.push('/estudio');
    } else {
      router.push('/space');
    }
  };

  return (
    <section className="relative overflow-x-clip bg-[#FAF9F6] px-5 pb-20 pt-14 text-[#111111] sm:px-8 sm:pt-20 lg:pb-24">
      <div className="mx-auto max-w-5xl">
        {/* Persuasive Editorial Headline & Pill CTAs */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: EASE_CLAY }}
          className="text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-[#E7E5DF] bg-white px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#52525B] shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
            Zero prompts · Zero ferramentas · 100% pronto
          </span>

          <h1 className="mx-auto mt-6 max-w-4xl font-[family-name:var(--font-sora)] text-[2.25rem] font-semibold leading-[1.03] tracking-[-0.045em] text-[#111111] sm:text-[3.6rem] lg:text-[4.5rem]">
            Você não precisa de prompt, nem de ferramentas. Nossos agentes cuidam de tudo e te entregam pronto
            <span className="text-[#E5484D]">.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-[16px] font-normal leading-[1.6] text-[#52525B] sm:text-[18.5px]">
            Esqueça prompts complicados e dez ferramentas abertas. Peça em português simples e receba pronto:{' '}
            <strong className="font-semibold text-[#111111]">fotos de estúdio em 2K</strong>,{' '}
            <strong className="font-semibold text-[#111111]">propostas com contrato assinado</strong> e{' '}
            <strong className="font-semibold text-[#111111]">30 dias de conteúdo</strong> — tudo com sua aprovação antes de publicar.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/space"
              className="group inline-flex items-center gap-2 rounded-full bg-[#111111] px-7 py-3.5 text-[14px] font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-black"
            >
              Começar gratuitamente
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
            <Link
              href="/estudio"
              className="group inline-flex items-center gap-2 rounded-full border border-[#D6D3CB] bg-white px-7 py-3.5 text-[14px] font-semibold text-[#111111] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#111111]"
            >
              <Play className="h-3.5 w-3.5 text-[#E5484D]" />
              Testar Estúdio 2K grátis
            </Link>
          </div>
        </motion.div>

        {/* Sculptural Museum Diorama Frame — Continuous 3D Perspective Scroll Tilt */}
        <ClayParallaxFrame className="mt-12 sm:mt-14">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.12, ease: EASE_CLAY }}
            className="relative mx-auto overflow-hidden rounded-[28px] border border-black/10 bg-[#000000] px-4 pt-6 shadow-[0_36px_100px_-28px_rgba(17,17,17,0.36)] sm:px-10 sm:pt-10"
          >
            <img
              src="/images/clauthor-hero-squad.webp"
              alt="CLauthor — Equipe de agentes de IA"
              width={1024}
              height={574}
              className="mx-auto block h-auto w-full max-w-[760px] object-contain"
              loading="eager"
              fetchPriority="high"
              decoding="async"
            />
          </motion.div>
        </ClayParallaxFrame>

        {/* Clay.com Signature "What do you want to build?" Interactive Prompt Bar */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.22, ease: EASE_CLAY }}
          className="mx-auto mt-10 max-w-3xl"
        >
          <form
            onSubmit={handlePromptSubmit}
            className="flex flex-col gap-2 rounded-2xl border border-[#E7E5DF] bg-white p-2 shadow-[0_12px_36px_-18px_rgba(17,17,17,0.14)] sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2.5 px-3 py-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#E5484D]" />
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="O que você quer criar hoje? Ex.: proposta comercial, 15 fotos 2K..."
                className="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#8E8E97] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-black"
            >
              Começar
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            {CLAY_PROMPT_PRESETS.map((preset) => (
              <Link
                key={preset.label}
                href={preset.href}
                className="rounded-full border border-[#E7E5DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#111111] hover:text-[#111111]"
              >
                {preset.label}
              </Link>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Continuous Scroll-Scrubbed Opposing Horizontal Showcase Ribbons */}
      <div className="mt-16 space-y-4">
        <ClayScrollTrack direction="left" distance={180} className="flex w-max gap-4 px-4">
          {[...SCROLL_RIBBON_TOP, ...SCROLL_RIBBON_TOP].map((card, i) => (
            <Link
              key={`${card.title}-${i}`}
              href={card.href}
              className="group flex w-[280px] shrink-0 items-center gap-3.5 rounded-2xl border border-[#E7E5DF] bg-white p-2.5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#111111] sm:w-[320px]"
            >
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F3F1EC]">
                <img
                  src={card.img}
                  alt={card.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  loading="lazy"
                />
              </div>
              <div className="min-w-0 pr-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E5484D]">
                  {card.tag}
                </span>
                <strong className="mt-0.5 block truncate text-xs font-semibold text-[#111111] sm:text-[13px]">
                  {card.title}
                </strong>
              </div>
            </Link>
          ))}
        </ClayScrollTrack>

        <ClayScrollTrack direction="right" distance={150} className="flex w-max gap-2.5 px-4">
          {[...SCROLL_RIBBON_PILLS, ...SCROLL_RIBBON_PILLS].map((pill, i) => (
            <span
              key={`${pill}-${i}`}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#E7E5DF] bg-white px-4 py-2 text-xs font-medium text-[#52525B]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              {pill}
            </span>
          ))}
        </ClayScrollTrack>
      </div>
    </section>
  );
}

export function WhatToSolveSection() {
  const prefersReducedMotion = useReducedMotion();
  const [activeTabId, setActiveTabId] = useState(CLAY_PRODUCT_TABS[0].id);
  const activeTab = CLAY_PRODUCT_TABS.find((t) => t.id === activeTabId) ?? CLAY_PRODUCT_TABS[0];

  return (
    <section
      id="solucoes-hoje"
      className="scroll-mt-20 border-t border-[#E7E5DF] bg-white px-5 py-24 text-[#111111] sm:px-8 lg:py-32"
    >
      <div className="mx-auto max-w-6xl">
        {/* Clay.com Interactive Tabbed Product Stage */}
        <ClayReveal className="text-center">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#71717A]">
            Plataforma completa
          </span>
          <h2 className="mx-auto mt-3 max-w-2xl font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.035em] text-[#111111] sm:text-[2.75rem] sm:leading-[1.08]">
            O que equipes modernas constroem no CLauthor
          </h2>

          {/* Pill Tab Switcher */}
          <div className="mt-8 inline-flex flex-wrap justify-center gap-2 rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-1.5">
            {CLAY_PRODUCT_TABS.map((tab) => {
              const active = tab.id === activeTabId;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  className={`relative rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-[13px] ${
                    active ? 'text-white' : 'text-[#52525B] hover:text-[#111111]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="clay-product-tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[#111111]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </ClayReveal>

        {/* Active Tab Stage Card */}
        <ClayReveal delay={0.1} className="mt-8 overflow-hidden rounded-[28px] border border-[#E7E5DF] bg-[#FAF9F6] p-6 sm:p-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: EASE_CLAY }}
              className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12"
            >
              <div className="lg:col-span-5">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#E5484D]">
                  {activeTab.eyebrow}
                </span>
                <h3 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold leading-tight tracking-[-0.03em] text-[#111111] sm:text-3xl">
                  {activeTab.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#52525B]">
                  {activeTab.desc}
                </p>
                <ul className="mt-5 space-y-2 text-xs font-medium text-[#27272A]">
                  {activeTab.metrics.map((m) => (
                    <li key={m} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      {m}
                    </li>
                  ))}
                </ul>
                <Link
                  href={activeTab.href}
                  className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#111111] px-6 py-3 text-xs font-semibold text-white transition-transform hover:-translate-y-0.5 hover:bg-black"
                >
                  {activeTab.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="lg:col-span-7">
                {activeTab.kind === 'studio' && (
                  <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[#E7E5DF] bg-white p-3 shadow-sm">
                    {[
                      '/images/christmas/natal-produto-globo-cristal-neve.jpg',
                      '/images/pets/pet-bengalas-neve-cachorro.jpg',
                      '/images/gallery/Embalagem_Funko_Casal_Natalino.webp',
                    ].map((src) => (
                      <div key={src} className="aspect-[4/5] overflow-hidden rounded-xl bg-[#F3F1EC]">
                        <img
                          src={src}
                          alt="Foto real gerada no Estúdio 2K CLauthor"
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {activeTab.kind === 'proposal' && (
                  <div className="rounded-2xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5DF] pb-4">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                        Proposta Comercial · White-label
                      </span>
                      <span className="rounded-full bg-emerald-50 px-3 py-1 font-mono text-[10.5px] font-semibold text-emerald-700">
                        Assinado · SHA-256 + Pix Direto
                      </span>
                    </div>
                    <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <strong className="block font-[family-name:var(--font-sora)] text-xl font-semibold text-[#111111]">
                          Campanha de Lançamento 30 Dias
                        </strong>
                        <span className="mt-1 block text-xs text-[#52525B]">
                          7 templates · Assinatura cursiva + rubrica · WhatsApp &amp; E-mail
                        </span>
                      </div>
                      <strong className="font-[family-name:var(--font-sora)] text-2xl font-bold text-[#111111]">
                        R$ 4.800
                      </strong>
                    </div>
                    <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-[#FAF9F6] p-3 text-center text-[11px]">
                      <div>
                        <span className="block text-[#71717A]">Prazo</span>
                        <strong className="text-[#111111]">15 dias</strong>
                      </div>
                      <div>
                        <span className="block text-[#71717A]">Taxa Pix</span>
                        <strong className="text-emerald-700">0% direto</strong>
                      </div>
                      <div>
                        <span className="block text-[#71717A]">Validade</span>
                        <strong className="text-[#111111]">7 dias</strong>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab.kind === 'calendar' && (
                  <div className="space-y-2.5 rounded-2xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
                    {[
                      { day: 'Dia 01 · Reels', text: 'Gancho de 3s + roteiro validado + CTA WhatsApp', status: 'Aprovado' },
                      { day: 'Dia 03 · Carrossel', text: '5 provas claras para acelerar a decisão de compra', status: 'Aprovado' },
                      { day: 'Dia 07 · Oferta', text: 'Post de conversão com prova real e link direto', status: 'Aguardando ok' },
                    ].map((row) => (
                      <div
                        key={row.day}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] px-4 py-3 text-xs"
                      >
                        <div>
                          <span className="font-mono text-[10.5px] font-semibold text-[#E5484D]">{row.day}</span>
                          <p className="mt-0.5 font-medium text-[#111111]">{row.text}</p>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-[#52525B] border border-[#E7E5DF]">
                          {row.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab.kind === 'workspace' && (
                  <div className="space-y-3 rounded-2xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
                    <div className="flex items-center justify-between border-b border-[#E7E5DF] pb-3 text-xs">
                      <span className="font-mono text-[11px] uppercase text-[#71717A]">Workspace CLauthor</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Online
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#111111]">
                      “Crie a proposta, gere as 15 fotos do produto e prepare o calendário de 30 dias — pause antes de enviar para o cliente.”
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
                      <div className="rounded-xl bg-[#FAF9F6] p-3">
                        <strong className="block text-[#111111]">Aprovação humana</strong>
                        <span className="text-[#71717A]">Nenhuma ação externa sem seu clique</span>
                      </div>
                      <div className="rounded-xl bg-[#FAF9F6] p-3">
                        <strong className="block text-[#111111]">Memória da empresa</strong>
                        <span className="text-[#71717A]">Tom de voz e ofertas sempre aplicados</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </ClayReveal>

        {/* Clean Solutions Directory Index */}
        <ClayReveal className="mt-24 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-xl">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#71717A]">
              Soluções prontas
            </span>
            <h2 className="mt-2 font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-4xl">
              O que você quer resolver hoje?
            </h2>
          </div>
          <Link
            href="/solucoes"
            className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] transition-colors hover:text-[#111111]"
          >
            Explorar todas as soluções
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </ClayReveal>

        <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-2 md:grid-cols-2">
          {SOLUTIONS_CATALOG.map((sol, idx) => (
            <ClayReveal key={sol.id} delay={(idx % 2) * 0.08} y={20}>
              <Link
                href={`/solucoes?solucao=${sol.id}`}
                className="group flex h-full flex-col justify-between border-t border-[#E7E5DF] py-6 transition-colors hover:border-[#111111]"
              >
                <div>
                  <div className="flex items-center justify-between gap-4 font-mono text-[11px] text-[#71717A]">
                    <span className="transition-colors group-hover:text-[#E5484D]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{sol.estimatedTime}</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-4">
                    <h3 className="font-[family-name:var(--font-sora)] text-lg font-semibold tracking-[-0.02em] text-[#111111] sm:text-xl">
                      {sol.name}
                    </h3>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E7E5DF] text-[#52525B] transition-all group-hover:border-[#111111] group-hover:bg-[#111111] group-hover:text-white">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#52525B]">{sol.expectedOutcome}</p>
                </div>
                <div className="mt-4 text-[11.5px] text-[#71717A]">
                  {sol.deliverables.slice(0, 3).join(' · ')}
                </div>
              </Link>
            </ClayReveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RealExecutionDemoSection() {
  const prefersReducedMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [userTouched, setUserTouched] = useState(false);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 70%', 'end 40%'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (prefersReducedMotion || userTouched) return;
    const nextIdx = Math.min(
      DEMO_STAGES.length - 1,
      Math.max(0, Math.floor(latest * DEMO_STAGES.length)),
    );
    if (nextIdx !== activeIdx) setActiveIdx(nextIdx);
  });

  useEffect(() => {
    if (prefersReducedMotion || userTouched) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % DEMO_STAGES.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, userTouched]);

  const activeStage = DEMO_STAGES[activeIdx];

  return (
    <section
      ref={sectionRef}
      id="execucao-real"
      className="scroll-mt-20 border-t border-[#E7E5DF] bg-[#FAF9F6] px-5 py-24 text-[#111111] sm:px-8 lg:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <ClayReveal className="max-w-2xl">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#71717A]">
            Execução transparente · role para avançar
          </span>
          <h2 className="mt-3 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.035em] text-[#111111] sm:text-[2.75rem] sm:leading-[1.08]">
            Trabalho concreto em andamento, não agentes conversando.
          </h2>
        </ClayReveal>

        <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <ClayReveal delay={0.08} className="lg:col-span-5">
            <div role="tablist" aria-label="Etapas de uma execução real">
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
                    className={`relative flex w-full items-center justify-between gap-4 border-l-2 py-4 pl-5 pr-2 text-left transition-all duration-200 ${
                      active
                        ? 'border-[#E5484D] bg-white/80 text-[#111111] font-semibold'
                        : 'border-[#E7E5DF] text-[#71717A] hover:text-[#111111]'
                    }`}
                  >
                    <span className="flex items-center gap-3 text-[14px]">
                      <span className={`font-mono text-[11px] ${active ? 'text-[#E5484D]' : 'opacity-60'}`}>{stage.num}</span>
                      {stage.label}
                    </span>
                    <span className="font-mono text-[10.5px] opacity-70">{stage.tag}</span>
                  </button>
                );
              })}
            </div>
          </ClayReveal>

          <div className="lg:sticky lg:top-24 lg:col-span-7">
            <div className="overflow-hidden rounded-[24px] border border-[#E7E5DF] bg-white shadow-[0_24px_60px_-28px_rgba(17,17,17,0.14)]">
              <div className="flex items-center justify-between border-b border-[#E7E5DF] px-6 py-4">
                <span className="font-mono text-[11.5px] text-[#71717A]">{activeStage.docName}</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#111111]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
                  {activeStage.tag}
                </span>
              </div>

              <div className="min-h-[290px] p-6 sm:p-8">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStage.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_CLAY }}
                  >
                    <h3 className="font-[family-name:var(--font-sora)] text-xl font-semibold leading-snug tracking-[-0.02em] text-[#111111] sm:text-2xl">
                      {activeStage.title}
                    </h3>

                    <dl className="mt-6 divide-y divide-[#E7E5DF] border-y border-[#E7E5DF]">
                      {activeStage.lines.map((row) => (
                        <div key={row.k} className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-12 sm:gap-4">
                          <dt className="font-mono text-[11.5px] text-[#71717A] sm:col-span-3">{row.k}</dt>
                          <dd className="flex items-start gap-2 text-[14px] text-[#27272A] sm:col-span-9">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
                            <span>{row.v}</span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E7E5DF] bg-[#FAF9F6] px-6 py-4 sm:px-8">
                <span className="text-xs text-[#71717A]">
                  Teste aprovar, editar ou pausar nesta execução
                </span>
                <Link
                  href="/execucoes/demo-conteudo-30-dias"
                  className="group inline-flex items-center gap-2 text-xs font-semibold text-[#111111] hover:text-[#E5484D]"
                >
                  Abrir execução interativa
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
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
  return (
    <section className="border-t border-[#E7E5DF] bg-white px-5 py-24 text-[#111111] sm:px-8 lg:py-32">
      <div className="mx-auto max-w-6xl">
        <ClayReveal className="max-w-2xl">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#71717A]">
            Governança
          </span>
          <h2 className="mt-3 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.035em] text-[#111111] sm:text-[2.75rem] sm:leading-[1.08]">
            Controle humano em cada decisão importante.
          </h2>
        </ClayReveal>

        <div className="mt-12 grid grid-cols-1 gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {GOVERNANCE_SPECS.map((item, idx) => (
            <ClayReveal key={item.num} delay={(idx % 3) * 0.08} y={20} className="border-t border-[#E7E5DF] pt-6">
              <span className="font-mono text-[11px] font-semibold text-[#E5484D]">{item.num}</span>
              <h3 className="mt-3 font-[family-name:var(--font-sora)] text-base font-semibold tracking-[-0.015em] text-[#111111]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#52525B]">{item.desc}</p>
            </ClayReveal>
          ))}
        </div>
      </div>
    </section>
  );
}

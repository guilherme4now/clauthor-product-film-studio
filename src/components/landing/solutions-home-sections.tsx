import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  History,
  Lock,
  PauseCircle,
  Play,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { SOLUTIONS_CATALOG } from '@/lib/solutions/solutions-catalog';

const DEMO_STAGES = [
  {
    id: 'briefing',
    label: '1. Briefing recebido',
    status: 'Concluído',
    title: 'Objetivo, público, canal e prazo estruturados em 3 perguntas',
    artifactLabel: 'Briefing estruturado (10 campos editáveis)',
    previewLines: [
      'Objetivo: Atrair agendamentos no WhatsApp para clínica odontológica',
      'Público: Pacientes particulares 30–55 anos · Instagram e WhatsApp',
      'Tom de voz: Claro, confiável, brasileiro · Sem promessas exageradas',
    ],
  },
  {
    id: 'plano',
    label: '2. Plano criado',
    status: 'Concluído',
    title: 'Etapas, entregáveis e pontos de aprovação definidos antes de iniciar',
    artifactLabel: 'Plano de execução · 5 etapas',
    previewLines: [
      'Etapa 1: Consolidar linha editorial e restrições da marca',
      'Etapa 2: Montar calendário de 30 dias (4 semanas)',
      'Etapa 5 [Aprovação humana]: Validar lote antes de agendar ou publicar',
    ],
  },
  {
    id: 'contexto',
    label: '3. Contexto analisado',
    status: 'Concluído',
    title: 'Regras da empresa, palavras proibidas e ofertas reais carregadas',
    artifactLabel: 'Fontes verificadas (3 registros)',
    previewLines: [
      'Fonte 1: Briefing aprovado pelo responsável',
      'Fonte 2: Diretrizes de comunicação e palavras proibidas',
      'Fonte 3: Estrutura comercial brasileira para Reels, Feed e WhatsApp',
    ],
  },
  {
    id: 'producao',
    label: '4. Conteúdo produzido',
    status: 'Concluído',
    title: 'Calendário de 30 dias, legendas e roteiros de Reels gerados',
    artifactLabel: '2 artefatos em produção · v1',
    previewLines: [
      'Dia 01 (Reels): Gancho de 3s + roteiro cena a cena + CTA WhatsApp',
      'Dia 03 (Carrossel): 5 sinais práticos para decisão do cliente',
      'Dia 07 (Post): Guia transparente de atendimento e avaliação',
    ],
  },
  {
    id: 'revisao',
    label: '5. Revisão concluída',
    status: 'Concluído',
    title: 'Checagem automática de clareza, tom de voz e conformidade',
    artifactLabel: 'Checklist de qualidade · 100% validado',
    previewLines: [
      'Tom de voz alinhado à empresa — sem jargão genérico',
      'Nenhuma promessa sem evidência ou dado inventado',
      'CTAs conferidos para encaminhar conversa no WhatsApp',
    ],
  },
  {
    id: 'aprovacao',
    label: '6. Aguardando aprovação',
    status: 'Decisão humana',
    title: 'Nenhuma ação externa acontece sem sua autorização explícita',
    artifactLabel: 'Card de aprovação · Ação + Destino + Conteúdo',
    previewLines: [
      'Ação exata: Liberar lote da Semana 1 (4 posts + 2 roteiros de Reels)',
      'Destino: Fila de agendamento / pacote exportável',
      'Opções do responsável: Aprovar · Editar conteúdo · Recusar com motivo',
    ],
  },
  {
    id: 'entrega',
    label: '7. Entrega pronta',
    status: 'Pronto para uso',
    title: 'Artefatos versionados prontos para exportar, editar e compartilhar',
    artifactLabel: 'Pacote exportável (.md) + Histórico auditável',
    previewLines: [
      'Calendário Editorial de 30 Dias (v1 · exportável)',
      'Roteiros de Reels e Legendas da Semana 1 (v1 · aprovado)',
      'Registro completo de quem aprovou cada etapa e qual fonte foi usada',
    ],
  },
];

const TRUST_ITEMS = [
  {
    icon: UserCheck,
    title: 'Aprovação humana antes de ações importantes',
    desc: 'Publicar conteúdo, enviar mensagens no WhatsApp, alterar preços ou atualizar dados só acontece com sua autorização explícita.',
  },
  {
    icon: History,
    title: 'Histórico completo da execução',
    desc: 'Cada etapa registra o que aconteceu, quando, qual sistema executou e qual foi o resultado concreto.',
  },
  {
    icon: FileCheck2,
    title: 'Fontes utilizadas sempre visíveis',
    desc: 'Saiba exatamente em qual briefing, documento ou regra da empresa cada entrega se baseou.',
  },
  {
    icon: Lock,
    title: 'Controle de permissões e credenciais protegidas',
    desc: 'Separação clara entre quem propõe, quem valida e quem autoriza. Senhas e tokens nunca ficam expostos aos agentes.',
  },
  {
    icon: PauseCircle,
    title: 'Pause ou cancele a qualquer momento',
    desc: 'Você mantém controle operacional total para pausar, editar, recusar ou cancelar uma execução em 1 clique.',
  },
  {
    icon: Download,
    title: 'Registro de aprovação e exportação livre',
    desc: 'Tudo fica auditado com quem aprovou cada ação e pode ser exportado para usar onde sua empresa preferir.',
  },
];

export function OutcomeHero() {
  return (
    <section className="relative overflow-hidden border-b border-white/[0.07] bg-[#050507] px-5 pb-20 pt-28 sm:px-8 sm:pt-36 lg:pb-24">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-60"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 0%, rgba(229, 72, 77, 0.14), transparent 70%)',
        }}
        aria-hidden="true"
      />
      <div className="relative mx-auto max-w-5xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-zinc-300">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
          Plataforma de execução de trabalho para empresas brasileiras
        </span>

        <h1 className="mx-auto mt-6 max-w-4xl font-[family-name:var(--font-sora)] text-4xl font-semibold leading-[1.06] tracking-[-0.035em] text-[#F5F5F7] sm:text-5xl lg:text-[3.75rem]">
          Transforme uma meta em trabalho pronto.
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
          O CLauthor coordena agentes, ferramentas e pessoas para planejar, criar e executar tarefas da sua empresa — com aprovação antes de qualquer ação importante.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
          <a
            href="#solucoes-hoje"
            className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#E5484D]/25 transition-all hover:-translate-y-0.5 hover:bg-[#d33a40]"
          >
            Começar por um resultado
            <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/execucoes/demo-conteudo-30-dias"
            className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.04] px-7 py-3.5 text-sm font-semibold text-white transition-all hover:border-white/40 hover:bg-white/[0.08]"
          >
            <Play className="h-4 w-4 text-[#E5484D]" />
            Ver uma execução real
          </Link>
        </div>

        {/* Concrete workflow pill strip */}
        <div className="mx-auto mt-12 grid max-w-4xl grid-cols-2 gap-2.5 text-left sm:grid-cols-4">
          {[
            { step: '01', title: 'Escolha o resultado', desc: 'Sem precisar configurar agentes' },
            { step: '02', title: '3 perguntas rápidas', desc: 'Briefing e plano estruturados' },
            { step: '03', title: 'Execução acompanhada', desc: 'Progresso e fontes visíveis' },
            { step: '04', title: 'Aprovação e entrega', desc: 'Controle antes de qualquer envio' },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3.5"
            >
              <span className="font-mono text-[11px] font-semibold text-[#E5484D]">{item.step}</span>
              <div className="mt-1 text-xs font-semibold text-white sm:text-[13px]">{item.title}</div>
              <div className="mt-0.5 text-[11px] text-zinc-400">{item.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function WhatToSolveSection() {
  return (
    <section id="solucoes-hoje" className="scroll-mt-20 bg-[#050507] px-5 py-20 sm:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
              Soluções orientadas a resultado
            </p>
            <h2 className="mt-3 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl">
              O que você quer resolver hoje?
            </h2>
          </div>
          <Link
            href="/solucoes"
            className="inline-flex items-center gap-1.5 self-start rounded-full border border-white/15 bg-white/[0.03] px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/35 hover:text-white md:self-auto"
          >
            Ver catálogo completo de soluções <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {SOLUTIONS_CATALOG.map((sol) => (
            <article
              key={sol.id}
              className="flex flex-col rounded-2xl border border-white/[0.09] bg-[#0B0B0F] p-6 transition-all hover:border-white/25"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                  <Clock className="h-3 w-3 text-[#E5484D]" /> {sol.estimatedTime}
                </span>
                {sol.priority && (
                  <span className="rounded-full bg-[#E5484D]/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#ff868b]">
                    Prioritária
                  </span>
                )}
              </div>

              <h3 className="mt-4 font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                {sol.name}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{sol.shortDescription}</p>

              <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                  Resultado esperado
                </span>
                <p className="mt-1 text-xs font-medium text-zinc-100">{sol.expectedOutcome}</p>
              </div>

              <div className="mt-4 flex-1 space-y-3 text-xs">
                <div>
                  <span className="font-semibold text-zinc-300">Entregáveis:</span>
                  <p className="mt-1 text-zinc-400">{sol.deliverables.slice(0, 4).join(' · ')}</p>
                </div>
                <div>
                  <span className="font-semibold text-zinc-300">Integrações:</span>
                  <p className="mt-1 text-zinc-400">
                    {sol.integrations.map((i) => i.name).join(' · ')}
                  </p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/[0.07]">
                <Link
                  href={`/solucoes?solucao=${sol.id}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#070709] transition-colors hover:bg-zinc-200"
                >
                  Começar
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RealExecutionDemoSection() {
  const [activeIdx, setActiveIdx] = useState(5); // Highlights "Aguardando aprovação" by default
  const activeStage = DEMO_STAGES[activeIdx];

  return (
    <section
      id="execucao-real"
      className="scroll-mt-20 border-t border-white/[0.07] bg-[#07070A] px-5 py-20 sm:px-8 lg:py-24"
    >
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-[#E5484D]" />
            Demonstração de execução real
          </p>
          <h2 className="mt-3 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl">
            Veja trabalho concreto sendo produzido — etapa por etapa.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
            Em vez de uma caixa-preta de agentes conversando, você acompanha briefing, plano, artefatos e aprovações em um painel único.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 7 concrete states selector */}
          <div className="space-y-2 lg:col-span-5" role="tablist" aria-label="Etapas de uma execução real">
            {DEMO_STAGES.map((stage, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveIdx(idx)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all ${
                    active
                      ? 'border-[#E5484D]/60 bg-[#E5484D]/12 text-white'
                      : 'border-white/[0.08] bg-[#0B0B0F] text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className="text-sm font-medium">{stage.label}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                      stage.status === 'Decisão humana'
                        ? 'bg-amber-500/20 text-amber-200'
                        : stage.status === 'Pronto para uso'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    {stage.status}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active work output preview */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B0B0F] p-6 sm:p-7 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#ff868b]">
                  {activeStage.label}
                </span>
                <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-zinc-300">
                  {activeStage.artifactLabel}
                </span>
              </div>

              <h3 className="mt-5 font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
                {activeStage.title}
              </h3>

              <ul className="mt-5 space-y-3">
                {activeStage.previewLines.map((line) => (
                  <li
                    key={line}
                    className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-[#060609] px-4 py-3 text-sm text-zinc-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
              <span className="text-xs text-zinc-400">
                Ambiente demonstrativo interativo · você pode aprovar, editar ou pausar
              </span>
              <Link
                href="/execucoes/demo-conteudo-30-dias"
                className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#d33a40]"
              >
                Abrir execução completa
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function GovernanceTrustSection() {
  return (
    <section className="border-t border-white/[0.07] bg-[#050507] px-5 py-20 sm:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Governança e controle humano
          </p>
          <h2 className="mt-3 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl">
            Automação com freio de mão, auditoria e aprovação explícita.
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TRUST_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B0F] p-6"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-emerald-400">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

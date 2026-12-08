import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight, Cpu, Lock, ShieldCheck, Wrench } from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import Link from '@/lib/next-compat/link';
import { listExecutions, type SolutionExecution } from '@/lib/solutions/execution-store';

export const Route = createFileRoute('/agentes')({
  head: () => ({
    meta: [
      { title: 'Agentes (Área Avançada) — CLauthor' },
      {
        name: 'description',
        content: 'Veja quais agentes atuam nos bastidores das soluções, suas permissões e limites de segurança.',
      },
    ],
  }),
  component: AgentesPage,
});

const AGENTS_REGISTRY = [
  {
    name: 'Estrategista Editorial',
    specialty: 'Estruturação de pilares de conteúdo, posicionamento e linha editorial',
    tools: ['Briefing estruturado', 'Memória da empresa'],
    solutions: ['Criar 30 dias de conteúdo', 'Lançar uma oferta'],
    limits: 'Somente leitura de contexto e proposta de rascunhos. Sem acesso a publicação externa.',
  },
  {
    name: 'Redator de Conversão',
    specialty: 'Legendas, roteiros de Reels, páginas de produto e sequências comerciais',
    tools: ['Briefing estruturado', 'Diretrizes de tom de voz'],
    solutions: ['Criar 30 dias de conteúdo', 'Lançar uma oferta', 'Criar uma campanha'],
    limits: 'Proibido inventar métricas ou depoimentos; toda peça externa passa por revisão.',
  },
  {
    name: 'Especialista em WhatsApp Comercial',
    specialty: 'Segmentação de clientes inativos, qualificação de leads e roteiros de retomada',
    tools: ['Briefing estruturado', 'Conector WhatsApp (somente após aprovação)'],
    solutions: ['Recuperar clientes parados', 'Responder novos leads'],
    limits: 'Nunca envia mensagens sem autorização explícita no ApprovalCard.',
  },
  {
    name: 'Analista de Receita e Funil',
    specialty: 'Diagnóstico de queda nas vendas, gargalos comerciais e planos de 14 dias',
    tools: ['Dados informados no briefing', 'Exportação de relatórios'],
    solutions: ['Analisar minhas vendas', 'Recuperar clientes parados'],
    limits: 'Sinaliza lacunas de dados em vez de supor números inexistentes.',
  },
  {
    name: 'Revisor de Qualidade & Governança',
    specialty: 'Checagem de palavras proibidas, clareza, riscos e montagem de cards de aprovação',
    tools: ['Regras de aprovação da empresa', 'Registro de auditoria'],
    solutions: ['Todas as soluções'],
    limits: 'Bloqueia ações externas ou irreversíveis até decisão humana registrada.',
  },
];

function AgentesPage() {
  const [executions, setExecutions] = useState<SolutionExecution[]>([]);

  useEffect(() => {
    setExecutions(listExecutions());
  }, []);

  return (
    <div className="min-h-screen bg-[#050507] text-[#F5F5F7]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-5 pb-24 pt-28 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-300">
              <Cpu className="h-3.5 w-3.5 text-[#E5484D]" />
              Área Avançada · Bastidores
            </span>
            <h1 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl">
              Agentes que operam nos bastidores do CLauthor
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Você não precisa configurar nem escolher agentes manualmente. O CLauthor coordena cada especialista automaticamente a partir da solução escolhida — sempre dentro de limites rígidos de permissão.
            </p>
          </div>
          <Link
            href="/solucoes"
            className="inline-flex items-center gap-2 rounded-full bg-[#E5484D] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#d33a40]"
          >
            Ir para Soluções <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
          {AGENTS_REGISTRY.map((ag) => (
            <article key={ag.name} className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-6">
              <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                {ag.name}
              </h2>
              <p className="mt-1.5 text-sm text-zinc-300">{ag.specialty}</p>

              <div className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-start gap-2 text-zinc-400">
                  <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-300" />
                  <span>
                    <strong className="text-zinc-200">Ferramentas permitidas:</strong> {ag.tools.join(' · ')}
                  </span>
                </div>
                <div className="flex items-start gap-2 text-zinc-400">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    <strong className="text-zinc-200">Atua em:</strong> {ag.solutions.join(' · ')}
                  </span>
                </div>
                <div className="flex items-start gap-2 text-zinc-400">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>
                    <strong className="text-zinc-200">Limites:</strong> {ag.limits}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Execution history */}
        <section className="mt-12 rounded-2xl border border-white/10 bg-[#0B0B0F] p-6">
          <h2 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
            Histórico recente de execuções ({executions.length})
          </h2>
          <div className="mt-4 space-y-2.5">
            {executions.slice(0, 6).map((exec) => (
              <Link
                key={exec.id}
                href={`/execucoes/${exec.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#07070A] px-4 py-3 text-xs transition-colors hover:border-white/25"
              >
                <div>
                  <strong className="text-sm text-white">{exec.name}</strong>
                  <p className="text-zinc-400">{exec.objective}</p>
                </div>
                <span className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 font-semibold text-zinc-200">
                  {exec.status}
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

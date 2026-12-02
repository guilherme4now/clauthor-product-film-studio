import { useState } from 'react';
import { ArrowRight, Check, Play } from 'lucide-react';
import { AgentOrchestrationChat } from '@/components/space/agent-orchestration-chat';
import { IconDialogue, IconDirectorMark, IconOrchestStack } from '@/components/studio/studio-icons';

const PILLARS = [
  {
    icon: IconDirectorMark,
    title: 'Cargos reais em equilíbrio',
    desc: 'Diretor criativo, analista de marketing, copywriter e editor visual atuando em sintonia.',
  },
  {
    icon: IconDialogue,
    title: 'Aprovação na conversa',
    desc: 'Veja imagens, legendas e cenas no mesmo fluxo e aprove apenas o que estiver perfeito.',
  },
  {
    icon: IconOrchestStack,
    title: 'Contexto preservado',
    desc: 'Peça outra luz, outro ângulo ou um novo formato sem nunca precisar começar do zero.',
  },
];

export function StudioOrchestration() {
  const [open, setOpen] = useState(false);

  return (
    <section id="orquestracao" className="relative border-y border-white/[0.06] bg-[#09090B] px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
              Orquestração ao vivo
            </p>
            <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl lg:text-[2.75rem]">
              Você dirige. O time produz.
            </h2>
          </div>
          <p className="max-w-md text-[15px] leading-relaxed text-zinc-400">
            Acompanhe cada entrega direto no chat, aprove com um clique e peça ajustes mantendo o padrão visual da marca.
          </p>
        </div>

        {!open ? (
          <div className="mt-14 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0C0C0E]">
            <div className="grid divide-y divide-white/[0.08] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="p-7 sm:p-8">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-200">
                      <Icon size={17} strokeWidth={1.4} />
                    </span>
                    <h3 className="mt-6 font-[family-name:var(--font-sora)] text-base font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.desc}</p>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-col items-start justify-between gap-4 border-t border-white/[0.08] bg-white/[0.015] px-7 py-5 sm:flex-row sm:items-center sm:px-8">
              <p className="text-xs text-zinc-500">
                Teste o fluxo de aprovação em tempo real — sem criar conta e sem cobrança.
              </p>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="group inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#070708] transition-all duration-200 hover:-translate-y-px hover:bg-zinc-200"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Abrir demonstração ao vivo
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-12">
            <AgentOrchestrationChat
              demo
              title="Campanha em aprovação"
              description="O time criativo está trabalhando em uma nova direção visual."
              onBack={() => setOpen(false)}
            />
            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-zinc-500">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Demonstração interativa — nenhum pagamento é realizado aqui.
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

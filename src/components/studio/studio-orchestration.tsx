
import { useState } from 'react';
import { Bot, Check, ChevronRight, MessageSquare, Play, Workflow } from 'lucide-react';
import { AgentOrchestrationChat } from '@/components/space/agent-orchestration-chat';

export function StudioOrchestration() {
  const [open, setOpen] = useState(false);

  return (
    <section id="orquestracao" className="relative overflow-hidden border-y border-white/10 bg-[#090909] px-5 py-20 sm:px-8 lg:py-28">
      <div className="pointer-events-none absolute -right-40 top-10 h-[440px] w-[440px] rounded-full bg-[#FF1838]/[0.06] blur-[130px]" />
      <div className="relative mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#FF1838]">Orquestração ao vivo</p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-5xl">
            Você comanda. Os agentes trabalham.
          </h2>
          <p className="mt-5 text-base leading-relaxed text-zinc-300">
            Acompanhe cada entrega no chat, aprove o que está pronto e peça ajustes sem perder o contexto da campanha.
          </p>
        </div>

        {!open ? (
          <div className="mx-auto mt-10 max-w-4xl rounded-[28px] border border-white/10 bg-[#0D0D0F] p-5 shadow-[0_25px_80px_-45px_rgba(255,24,56,.5)] sm:p-8">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF1838]/10 text-[#FF6B7E]"><Bot className="h-5 w-5" aria-hidden="true" /></span>
                <p className="mt-4 text-sm font-semibold text-white">Agentes especializados</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">Designer, analista, copy e estratégia trabalhando juntos.</p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF1838]/10 text-[#FF6B7E]"><MessageSquare className="h-5 w-5" aria-hidden="true" /></span>
                <p className="mt-4 text-sm font-semibold text-white">Chat de aprovação</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">Veja imagens, textos e resultados direto na conversa.</p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF1838]/10 text-[#FF6B7E]"><Workflow className="h-5 w-5" aria-hidden="true" /></span>
                <p className="mt-4 text-sm font-semibold text-white">Decisão no seu ritmo</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-500">Aprove, rejeite ou peça uma nova versão quando quiser.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="mx-auto mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-[#FF1838] px-7 py-4 text-sm font-semibold text-white shadow-[0_12px_35px_-14px_rgba(255,24,56,.9)] transition-all hover:-translate-y-0.5 hover:bg-[#e91432]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Abrir demonstração ao vivo
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="mt-10">
            <AgentOrchestrationChat
              demo
              title="Campanha em aprovação"
              description="Os agentes estão trabalhando juntos em uma nova direção visual."
              onBack={() => setOpen(false)}
            />
            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-zinc-600">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Demonstração interativa — nenhum pagamento é realizado aqui.
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

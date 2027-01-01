import { Check, Circle, Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';

export type NamingPhase = 'saving' | 'generating' | 'loading' | 'refining';

const phases = [
  { id: 'saving', label: 'Salvar seu projeto', title: 'Preparando seu projeto' },
  { id: 'generating', label: 'Criar sugestões', title: 'Criando seus nomes' },
  { id: 'loading', label: 'Carregar sugestões', title: 'Organizando suas sugestões' },
] as const;

/** The progress reflects requests that actually finished, not a made-up timer-based percentage. */
export function BrandNamingProgress({ phase, elapsed, business }: {
  phase: NamingPhase; elapsed: number; business: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'auto' });
  }, []);
  const refining = phase === 'refining';
  const index = refining ? 1 : phases.findIndex(item => item.id === phase);
  const title = refining ? 'Criando novas sugestões' : phases[index].title;
  return (
    <section ref={ref} aria-label="Progresso da criação de nomes" className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-white/10 bg-[#151518]">
      <div className="space-y-5 p-5 sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#151518]">
            <Loader2 className="motion-safe:animate-spin" size={23} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span aria-label="Tempo decorrido" className="rounded-full border border-white/10 px-3 py-1.5 text-xs tabular-nums text-white/70">
            {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
          </span>
        </div>
        <div role="status" aria-live="polite">
          <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">{title}</h2>
          {business && <p className="mt-2 break-words text-sm text-white/70">{business}</p>}
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            {elapsed >= 30
              ? 'A resposta está demorando um pouco mais. Não é necessário clicar novamente.'
              : refining ? 'Suas sugestões anteriores ficam salvas.' : 'Você poderá comparar os nomes e escolher o seu favorito.'}
          </p>
        </div>
        {!refining && <ol className="grid gap-3 border-t border-white/10 pt-5 sm:grid-cols-3" aria-label="Etapas reais da geração">
          {phases.map((item, i) => (
            <li key={item.id} aria-current={i === index ? 'step' : undefined}
              className={`flex items-center gap-2 text-sm ${i <= index ? 'text-white' : 'text-white/45'}`}>
              {i < index ? <Check size={17} className="shrink-0 text-emerald-300" aria-label="Concluído" /> : i === index
                ? <Loader2 size={17} className="shrink-0 motion-safe:animate-spin" aria-label="Em andamento" />
                : <Circle size={13} className="shrink-0" aria-label="Aguardando" />}
              {item.label}
            </li>
          ))}
        </ol>}
      </div>
      {!refining && <div aria-hidden="true" className="grid grid-cols-2 gap-2 border-t border-white/10 bg-black/15 p-3 sm:grid-cols-3 sm:p-4">
        {Array.from({ length: 3 }, (_, i) => <div key={i} className={`space-y-3 rounded-xl bg-white/[0.035] p-4 motion-safe:animate-pulse ${i === 2 ? 'hidden sm:block' : ''}`}>
          <div className="h-6 w-2/3 rounded-md bg-white/10"/>
          <div className="h-2 w-full rounded bg-white/[0.07]"/>
          <div className="h-2 w-1/2 rounded bg-white/[0.07]"/>
        </div>)}
      </div>}
    </section>
  );
}

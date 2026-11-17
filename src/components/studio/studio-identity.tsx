import { Check, ShieldCheck, Bot } from 'lucide-react';
import { GALLERY_ITEMS, IDENTITY_POINTS, AGENT_ROSTER } from '@/lib/studio-content';

export function StudioIdentity() {
  const [primary, ...rest] = GALLERY_ITEMS;

  return (
    <section className="relative px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto grid max-w-7xl items-center gap-16 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E5484D]">Identidade preservada</p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-5xl">
            Os agentes transformam sua imagem. Sua identidade continua sendo sua.
          </h2>
          <p className="mt-6 text-base leading-relaxed text-zinc-300">
            Cada agente usa sua fotografia original como referência de identidade. Cada criação é desenvolvida para
            preservar ao máximo quem você é. Nenhuma tecnologia garante perfeição absoluta, mas esse é o nosso
            compromisso.
          </p>

          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {IDENTITY_POINTS.map((point) => (
              <li
                key={point}
                className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-200 transition-colors duration-300 hover:border-[#E5484D]/30 hover:bg-white/[0.06]"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D]" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative">
          <div className="absolute -inset-6 rounded-[40px] bg-gradient-to-br from-[#E5484D]/15 via-[#7C1D1F]/15 to-[#E5484D]/10 blur-3xl" />
          <div className="relative rounded-[32px] border border-white/10 bg-[#111]/80 p-4 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-6">
            <div className="grid grid-cols-[1fr_auto_1.4fr] items-center gap-3 sm:gap-5">
              <div className="flex aspect-[3/4] flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-4 text-center">
                <ShieldCheck className="h-6 w-6 text-zinc-400" aria-hidden="true" />
                <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-zinc-300">Foto original</p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-500">Sua referência</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#E5484D] to-[#DC2626] text-white shadow-[0_0_20px_-2px_rgba(229,72,77,0.9)]">
                <span aria-hidden="true" className="text-lg">&rarr;</span>
              </div>
              <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/15">
                <img src={primary.src} alt={primary.alt} loading="lazy" className="h-full w-full object-cover" />
                <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white backdrop-blur-md">
                  Álbum gerado
                </span>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Bot className="h-4 w-4 text-[#E5484D]" aria-hidden="true" />
                Agentes no seu álbum
              </div>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {AGENT_ROSTER.map((agent) => (
                  <li key={agent.name} className="text-xs text-zinc-300">
                    <span className="font-medium text-white">{agent.name}</span>
                    <span className="block text-zinc-500">{agent.role}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              {rest.slice(0, 3).map((item) => (
                <div key={item.id} className="overflow-hidden rounded-xl border border-white/10">
                  <img src={item.src} alt={item.alt} loading="lazy" className="aspect-square h-full w-full object-cover" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

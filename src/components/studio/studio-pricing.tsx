import { Check, Coins } from 'lucide-react';
import { PRICING_TIERS } from '@/lib/studio-content';

export function StudioPricing() {
  return (
    <section id="pacotes" className="scroll-mt-20 px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E5484D]">Álbuns</p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-5xl">
            Escolha seu álbum e deixe os agentes trabalharem.
          </h2>
          <p className="mt-5 text-base leading-relaxed text-zinc-300">
            Escolha o plano ideal para sua criação. Quanto mais cenários no seu álbum, mais tokens os agentes podem usar.
          </p>
        </div>

        <div className="mt-16 grid items-stretch gap-6 lg:grid-cols-3 lg:gap-5">
          {PRICING_TIERS.map((tier) => (
            <article
              key={tier.id}
              className={`group relative flex flex-col rounded-3xl border p-8 transition-all duration-500 hover:-translate-y-1 ${
                tier.highlighted
                  ? 'border-[#E5484D]/50 bg-gradient-to-b from-[#1A0D0E] to-[#111] shadow-[0_0_80px_-20px_rgba(229,72,77,0.5)] lg:-my-4 lg:py-10'
                  : 'border-white/10 bg-[#111]/80 hover:border-white/25'
              }`}
            >
              {tier.highlighted ? (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#E5484D] to-[#DC2626] px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
                  Recomendado
                </span>
              ) : null}
              <h3 className="font-[family-name:var(--font-sora)] text-lg font-semibold uppercase tracking-wide text-white">
                {tier.name}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">{tier.tagline}</p>

              <div className="mt-6 flex items-baseline gap-2">
                <span className="font-[family-name:var(--font-sora)] text-2xl font-semibold text-white">Pré-lançamento</span>
              </div>
              <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#E5484D]/25 bg-[#E5484D]/10 px-3 py-1.5 text-xs font-medium text-[#FCA5A5]">
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                Contratação indisponível
              </div>

              <ul className="mt-6 flex flex-1 flex-col gap-3">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3 text-sm text-zinc-200">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D]" aria-hidden="true" />
                    {feature}
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled
                className="mt-8 inline-flex w-full cursor-not-allowed items-center justify-center rounded-full border border-white/15 bg-white/[0.03] px-6 py-3.5 text-sm font-semibold tracking-wide text-zinc-400"
              >
                Pagamentos ainda não ativados
              </button>
            </article>
          ))}
        </div>

        <p className="mt-10 text-center text-sm text-zinc-500">
          Cada cenário adicional consome tokens do seu limite mensal. Os limites de tokens, quantidade de imagens e
          prazos de cada álbum serão confirmados antes da compra.
        </p>
      </div>
    </section>
  );
}

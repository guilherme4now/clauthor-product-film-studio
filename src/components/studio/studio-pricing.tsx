import { ArrowUpRight, Check } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { PRICING_TIERS } from '@/lib/studio-content';

export function StudioPricing() {
  return (
    <section id="pacotes" className="scroll-mt-20 border-t border-white/[0.06] px-5 py-24 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            Pacotes de Natal
          </p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl lg:text-[2.75rem]">
            Escolha o tamanho do seu álbum.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-zinc-400">
            Crie seu álbum de Natal diretamente dentro da plataforma — para produtos, retratos ou pets.
          </p>
        </div>

        <div className="mt-14 grid items-stretch gap-5 lg:grid-cols-3">
          {PRICING_TIERS.map((tier) => (
            <article
              key={tier.id}
              className={`relative flex flex-col rounded-3xl border p-8 transition-colors duration-200 ${
                tier.highlighted
                  ? 'border-white/25 bg-[#121215]'
                  : 'border-white/[0.08] bg-[#0B0B0D] hover:border-white/15'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-[family-name:var(--font-sora)] text-base font-semibold text-white">{tier.name}</h3>
                {tier.highlighted ? (
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#070708]">
                    Mais escolhido
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-sm text-zinc-400">{tier.tagline}</p>

              <div className="mt-7 border-y border-white/[0.08] py-5">
                <span className="font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-tight text-white">
                  {tier.price}
                </span>
                <p className="mt-1 text-xs text-zinc-500">{tier.tokenLimit} incluídos por ciclo</p>
              </div>

              <ul className="mt-6 flex flex-1 flex-col gap-3">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-zinc-300">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                    {feature}
                  </li>
                ))}
              </ul>

              <Link
                href="/space?view=studio&album=natal"
                className={`mt-8 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-5 py-3 text-xs font-semibold transition-colors ${
                  tier.highlighted
                    ? 'bg-white text-[#070708] hover:bg-zinc-200'
                    : 'border border-white/14 bg-white/[0.03] text-white hover:border-white/30 hover:bg-white/[0.07]'
                }`}
              >
                Criar meu álbum de Natal
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>

        <p className="mt-8 text-center text-xs text-zinc-500">
          Produção e gerenciamento de créditos realizados diretamente na sua conta dentro do Clauthor.
        </p>
      </div>
    </section>
  );
}

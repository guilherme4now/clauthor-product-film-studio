import { ArrowUpRight, Check, Film, Zap } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { CURRENCY_GUIDE } from '@/lib/billing/pricing-catalog';
import { PRICING_TIERS } from '@/lib/studio-content';

export function StudioPricing() {
  const guide = CURRENCY_GUIDE['pt-BR'];

  return (
    <section id="pacotes" className="scroll-mt-20 border-t border-white/[0.06] px-5 py-24 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            Planos &amp; Pacotes de Natal
          </p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl lg:text-[2.75rem]">
            Fotos de estúdio + vídeo animado incluído.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-zinc-400">
            Todo plano já inclui Tokens para gerar seus álbuns e Créditos de Vídeo para animar suas fotos favoritas — e
            você pode adicionar mais créditos de vídeo quando quiser.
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
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-tight text-white">
                    {tier.price}
                  </span>
                  <span className="text-[11px] font-medium text-emerald-400">{tier.annualPrice}</span>
                </div>
                <div className="mt-3 flex flex-col gap-1.5 text-xs text-zinc-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    {tier.tokenLimit}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Film className="h-3.5 w-3.5 text-[#E5484D]" aria-hidden="true" />
                    {tier.videoCredits}
                  </span>
                </div>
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
                href="/space?view=studio&album=album-natal-produtos"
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

        {/* Crystal-clear Tokens vs Video Credits explainer */}
        <div className="mt-10 rounded-3xl border border-white/[0.09] bg-[#0B0B0D] p-6 sm:p-8">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
              {guide.eyebrow}
            </span>
            <h3 className="font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
              {guide.title}
            </h3>
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Zap className="h-4 w-4 text-amber-400" aria-hidden="true" />
                {guide.tokensTitle}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{guide.tokensSummary}</p>
              <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-[11px] font-medium text-amber-200">
                {guide.tokensRate}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Film className="h-4 w-4 text-[#E5484D]" aria-hidden="true" />
                {guide.creditsTitle}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{guide.creditsSummary}</p>
              <p className="mt-3 rounded-xl border border-[#E5484D]/25 bg-[#E5484D]/[0.08] px-3 py-2 text-[11px] font-medium text-rose-200">
                {guide.creditsRate}
              </p>
            </div>
          </div>
          <p className="mt-4 text-xs text-zinc-400">{guide.topUpNote}</p>
        </div>
      </div>
    </section>
  );
}

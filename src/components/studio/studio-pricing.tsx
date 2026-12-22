import { ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowUpRight, Check, Film, Zap } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { CURRENCY_GUIDE, GLOBAL_PLANS, SINGLE_ALBUM_OFFER } from '@/lib/billing/pricing-catalog';
import { getPublicPricingCatalog } from '@/lib/billing/plans-store.functions';
import type { DynamicPlanSpec } from '@/lib/billing/plans-store.server';
import { useI18n } from '@/lib/i18n/provider';

const FALLBACK_STUDIO_PLANS: DynamicPlanSpec[] = GLOBAL_PLANS.map((plan, idx) => ({
  ...plan,
  billingType: 'subscription',
  status: 'active',
  badge: plan.highlighted ? 'Mais escolhido' : undefined,
  isBuiltIn: true,
  sortOrder: (idx + 1) * 10,
}));

export function StudioPricing() {
  const { locale } = useI18n();
  const fetchPublicCatalog = useServerFn(getPublicPricingCatalog);
  const [albumOffer, setAlbumOffer] = useState(SINGLE_ALBUM_OFFER);
  const [plans, setPlans] = useState<DynamicPlanSpec[]>(FALLBACK_STUDIO_PLANS);
  const guide = CURRENCY_GUIDE[locale === 'en' ? 'en' : locale === 'es' ? 'es' : 'pt-BR'];

  useEffect(() => {
    let mounted = true;
    void fetchPublicCatalog()
      .then((res) => {
        if (mounted && res.ok) setAlbumOffer(res.singleAlbumOffer);
        if (mounted && res.ok && res.plans.length > 0) {
          setPlans(res.plans);
        }
      })
      .catch(() => {
        // Fallback to built-in plans offline
      });
    return () => {
      mounted = false;
    };
  }, [fetchPublicCatalog]);

  if (ALBUM_LAUNCH_ONLY) return <section id="pacotes" className="scroll-mt-20 px-5 py-16 text-center"><div className="mx-auto max-w-xl rounded-3xl border border-zinc-200 bg-white p-8 text-zinc-900"><h2 className="text-2xl font-semibold">{albumOffer.postsCount} fotos profissionais</h2><p className="mt-3 text-3xl font-bold">R$ {albumOffer.priceBrl}</p><p className="mt-3">Primeira prévia grátis · Pix ou cartão via Mercado Pago · Sem mensalidade</p><a href="#criar" className="mt-6 inline-flex rounded-full bg-black px-6 py-3 font-semibold text-white">Criar meu álbum</a><p className="mt-5 text-sm text-zinc-600">Branding, CRM, Influencer IA, Reels e planos de assinatura: em breve.</p></div></section>;

  return (
    <section id="pacotes" className="scroll-mt-20 border-t border-white/[0.06] px-5 py-24 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            {locale === 'en' ? 'Plans & Pricing' : locale === 'es' ? 'Planes y Precios' : 'Planos & Pacotes'}
          </p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-3xl lg:text-[2.35rem]">
            {locale === 'en'
              ? 'Clear pricing: studio photos and videos ready in minutes.'
              : locale === 'es'
                ? 'Precios claros: fotos de estudio y videos listos en minutos.'
                : 'Sem letra miúda: fotos de estúdio e vídeo prontos em minutos.'}
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-zinc-400">
            Um ensaio fotográfico tradicional custa mais de <strong className="text-zinc-200">R$ 1.500</strong> e leva dias.
            No Clauthor você cria dezenas de fotos profissionais sem marca d&apos;água e vídeos animados em minutos.
          </p>
        </div>

        {/* Visual benefit comparison strip */}
        <div className="mt-10 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0D] px-5 py-4 text-center">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Economia real</div>
            <div className="mt-1 text-lg font-bold text-white">
              A partir de R${' '}
              {(() => {
                const candidates = plans
                  .filter((p) => p.approxPhotos > 0 && p.monthlyPriceBrl > 0)
                  .map((p) => (p.annualPriceBrl > 0 ? p.annualPriceBrl : p.monthlyPriceBrl) / p.approxPhotos);
                const minPerPhoto = candidates.length > 0 ? Math.min(...candidates) : 2.39;
                return minPerPhoto.toFixed(2).replace('.', ',');
              })()}{' '}
              / foto
            </div>
            <p className="mt-1 text-xs text-zinc-400">Até 95% mais barato que um estúdio físico</p>
          </div>
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.05] px-5 py-4 text-center">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Pronto na hora</div>
            <div className="mt-1 text-lg font-bold text-white">1 foto → Álbum completo</div>
            <p className="mt-1 text-xs text-zinc-300">Sem saber prompt, direto no celular ou PC</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B0D] px-5 py-4 text-center">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">Vídeo incluído</div>
            <div className="mt-1 text-lg font-bold text-white">Foto + Reels 9:16 + Share</div>
            <p className="mt-1 text-xs text-zinc-400">Baixe em alta definição ou envie direto no WhatsApp</p>
          </div>
        </div>

        <div className="mt-10 grid items-stretch gap-5 lg:grid-cols-3">
          {plans.map((tier) => {
            const isComingSoon = tier.status === 'coming_soon';
            const featuresList = tier.studioFeatures.length > 0 ? tier.studioFeatures : tier.features;
            const ctaText = isComingSoon
              ? 'Em breve'
              : tier.ctaLabel || 'Começar agora';
            const isExternal = Boolean(tier.ctaUrl && /^https?:\/\//i.test(tier.ctaUrl));
            return (
              <article
                key={tier.id}
                className={`relative flex flex-col rounded-3xl border p-8 transition-colors duration-200 ${
                  tier.highlighted
                    ? 'border-white/25 bg-[#121215]'
                    : 'border-white/[0.08] bg-[#0B0B0D] hover:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-[family-name:var(--font-sora)] text-base font-semibold text-white">
                    {tier.studioName || tier.name}
                  </h3>
                  {tier.highlighted || tier.badge || isComingSoon ? (
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#070708]">
                      {isComingSoon ? 'Em breve' : tier.badge || 'Mais escolhido'}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-sm text-zinc-400">{tier.tagline}</p>

                <div className="mt-7 border-y border-white/[0.08] py-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-tight text-white">
                      {tier.customPriceLabel?.trim()
                        ? tier.customPriceLabel
                        : `R$ ${tier.monthlyPriceBrl.toLocaleString('pt-BR')}${tier.billingType === 'one_time' ? '' : '/mês'}`}
                    </span>
                    {!tier.customPriceLabel?.trim() && tier.annualPriceBrl > 0 && tier.billingType === 'subscription' && (
                      <span className="text-[11px] font-medium text-emerald-400">
                        R$ {tier.annualPriceBrl.toLocaleString('pt-BR')}/mês no anual
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-col gap-1.5 text-xs text-zinc-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                      {tier.approxPhotos} fotos ({(tier.tokensLimit / 1_000_000).toFixed(1)}M tokens)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Film className="h-3.5 w-3.5 text-[#E5484D]" aria-hidden="true" />
                      {tier.creditsIncluded} créditos de vídeo
                    </span>
                  </div>
                </div>

                <ul className="mt-6 flex flex-1 flex-col gap-3">
                  {featuresList.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5 text-sm text-zinc-300">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>

                {isExternal ? (
                  <a
                    href={tier.ctaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`mt-8 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-5 py-3 text-xs font-semibold transition-colors ${
                      tier.highlighted
                        ? 'bg-white text-[#070708] hover:bg-zinc-200'
                        : 'border border-white/14 bg-white/[0.03] text-white hover:border-white/30 hover:bg-white/[0.07]'
                    }`}
                  >
                    {ctaText}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <Link
                    href={`/space?view=studio&album=album-natal-produtos&plan=${encodeURIComponent(tier.id)}`}
                    className={`mt-8 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-5 py-3 text-xs font-semibold transition-colors ${
                      tier.highlighted
                        ? 'bg-white text-[#070708] hover:bg-zinc-200'
                        : 'border border-white/14 bg-white/[0.03] text-white hover:border-white/30 hover:bg-white/[0.07]'
                    }`}
                  >
                    {ctaText}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </article>
            );
          })}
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

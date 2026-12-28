import { Sparkles, Check } from 'lucide-react';
import { BRAND_COMPLETE_OFFER, formatBrandCompletePrice } from '@/lib/billing/brand-complete-offer';

/** Admin-only preview: deliberately no payment CTA while entitlement/checkout
 * are not homologated. Never sell this as a generic token pack. */
export function BrandCompleteOfferPreview() {
  return (
    <section aria-label="Oferta Brand Completo" className="mb-4 rounded-xl border border-[var(--border-1)] bg-[var(--bg-2)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold"><Sparkles size={15}/> {BRAND_COMPLETE_OFFER.title}</h3>
          <p className="mt-1 text-xs text-[var(--text-3)]">Um projeto · pagamento único</p>
        </div>
        <span className="ds-badge">Em homologação · venda desativada</span>
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums">{formatBrandCompletePrice()}</p>
      <ul className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        {BRAND_COMPLETE_OFFER.features.map(feature => <li key={feature} className="flex items-start gap-2"><Check size={14} className="shrink-0 text-emerald-600"/>{feature}</li>)}
      </ul>
      <p className="mt-3 text-xs text-[var(--text-3)]">Não inclui: {BRAND_COMPLETE_OFFER.exclusions.join('; ')}.</p>
      <p role="status" className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs">
        Preço definido. A compra só poderá ser liberada após validar a confirmação do pagamento por projeto, o limite de 15 artes e a retomada sem nova cobrança. O checkout atual por créditos continua inalterado.
      </p>
    </section>
  );
}

import { formatBrandCommercialPrice, formatBrandCompletePrice } from '@/lib/billing/brand-complete-offer';

export function BrandVideoExample({ kind }: { kind: 'commercial' | 'influencer' }) {
  const commercial = kind === 'commercial';
  const file = commercial ? 'comercial-clauthor' : 'influencer-clauthor';
  return <section aria-label={commercial ? 'Vídeo publicitário' : 'Exemplo de Influencer IA'} className="grid min-w-0 gap-4 rounded-2xl border border-white/15 bg-white/[0.035] p-4 sm:grid-cols-[minmax(120px,180px)_minmax(0,1fr)] sm:items-center">
    <video className="mx-auto aspect-[9/16] w-full max-w-[180px] rounded-xl bg-black object-contain" poster={`/brand-references/${file}.jpg`} src={`/brand-references/${file}.mp4`} controls playsInline preload="none" aria-label={commercial ? 'Exemplo de vídeo publicitário Clauthor' : 'Exemplo de vídeo de Influencer IA Clauthor'} />
    <div className="min-w-0 space-y-2">
      <p className="text-xs font-medium text-white/65">Exemplo de 10 segundos</p>
      <h3 className="text-xl font-semibold text-white">{commercial ? 'Vídeo publicitário' : 'Influencer IA'}</h3>
      <p className="text-sm leading-relaxed text-white/75">{commercial ? 'Faça o seu vídeo publicitário. Envie a foto do seu produto e deixe a direção criativa, a iluminação, o roteiro e o som com a IA.' : 'Veja como uma apresentadora virtual pode demonstrar um produto e apresentar sua marca.'}</p>
      {commercial && <div className="space-y-1 pt-1">
        <p className="text-lg font-semibold text-white">{formatBrandCommercialPrice()} <span className="text-xs font-normal text-white/65">por vídeo · 8s</span></p>
        <p className="text-sm text-white/80">Incluso no pacote completo de {formatBrandCompletePrice()}</p>
        <p className="text-xs leading-relaxed text-white/65">Ofertas em homologação. Compra em reais ainda indisponível; a criação atual usa os créditos do estúdio.</p>
      </div>}
    </div>
  </section>;
}

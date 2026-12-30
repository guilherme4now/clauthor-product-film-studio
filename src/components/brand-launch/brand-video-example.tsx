import { Play, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { formatBrandCommercialPrice, formatBrandCompletePrice } from '@/lib/billing/brand-complete-offer';

export function BrandVideoExample({ kind }: { kind: 'commercial' | 'influencer' }) {
  const commercial = kind === 'commercial';
  const file = commercial ? 'comercial-clauthor' : 'influencer-clauthor';
  const [open, setOpen] = useState(false);
  const title = commercial ? 'Vídeo publicitário' : 'Influencer IA';
  return <section aria-label={`Exemplo de ${title}`} className="min-w-0 space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-3 sm:p-4">
    <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="flex w-full min-w-0 items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
      <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-black">
        <img className="h-full w-full object-cover" src={`/brand-references/${file}.jpg`} alt="" />
        <span className="absolute inset-0 grid place-items-center bg-black/20"><Play size={22} fill="white" className="text-white drop-shadow" /></span>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-sm font-semibold text-white">{open ? 'Ocultar exemplo' : 'Assistir exemplo'} · {title}</h3>
        <p className="text-xs leading-relaxed text-white/70">{commercial ? 'Direção cinematográfica para o seu produto.' : 'Apresentadora virtual demonstrando um produto.'}</p>
        <span className="text-xs text-white/55">10 segundos · demonstração</span>
      </div>
      <ChevronDown size={17} className={`shrink-0 text-white/70 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <video className="mx-auto aspect-[9/16] w-full max-w-[220px] rounded-xl bg-black object-contain" poster={`/brand-references/${file}.jpg`} src={`/brand-references/${file}.mp4`} controls playsInline preload="none" aria-label={`Exemplo de ${title} Clauthor`} />}
    {commercial && <div className="border-t border-white/10 pt-3 text-xs leading-relaxed text-white/70">
      <span className="font-semibold text-white">{formatBrandCommercialPrice()}</span> avulso · 8s <span className="text-white/40">|</span> Pacote {formatBrandCompletePrice()}
      <p className="mt-1 text-white/60">Preços em homologação. A criação atual usa créditos; compra em reais indisponível.</p>
    </div>}
  </section>;
}

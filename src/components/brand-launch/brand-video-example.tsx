import '@/styles/video-creation-studio.css';
import { Play, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { formatBrandCommercialPrice, formatBrandCompletePrice } from '@/lib/billing/brand-complete-offer';

export function BrandVideoExample({ kind }: { kind: 'commercial' | 'influencer' }) {
  const commercial = kind === 'commercial';
  const file = commercial ? 'comercial-clauthor' : 'influencer-clauthor';
  const [open, setOpen] = useState(false);
  const title = commercial ? 'Vídeo publicitário' : 'UGC';
  return <section aria-label={`Exemplo de ${title}`} className={`video-example-card${commercial ? " is-commercial" : " is-ugc"}`}>
    <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="video-example-trigger">
      <div className="video-example-poster">
        <img className="video-example-image" src={`/brand-references/${file}.jpg`} alt="" />
        <span className="video-example-play"><Play size={22} fill="white" className="text-white drop-shadow" /></span>
      </div>
      <div className="video-example-copy">
        <h3 className="video-example-title">{open ? 'Ocultar exemplo' : 'Assistir exemplo'} · {title}</h3>
        <p className="video-example-description">{commercial ? 'Direção cinematográfica para o seu produto.' : 'Demonstração de produto em estilo UGC, criada com IA.'}</p>
        <span className="video-example-duration">10 segundos · demonstração</span>
      </div>
      <ChevronDown size={17} className={`video-example-chevron ${open ? "is-open" : ""}`} />
    </button>
    {open && <video className="video-example-player" poster={`/brand-references/${file}.jpg`} src={`/brand-references/${file}.mp4`} controls playsInline preload="none" aria-label={`Exemplo de ${title} Clauthor`} />}
    {commercial && <div className="video-example-offer">
      <span className="video-example-price">{formatBrandCommercialPrice()}</span> avulso · 8s <span className="video-example-separator">|</span> Pacote {formatBrandCompletePrice()}
      <p className="video-example-offer-note">Preços em homologação. A criação atual usa créditos; compra em reais indisponível.</p>
    </div>}
  </section>;
}

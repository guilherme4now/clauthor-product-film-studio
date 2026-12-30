import { ChevronDown, Film, Globe, Layers, LayoutGrid, Package, PenTool, Sparkles, Video } from 'lucide-react';

export type BrandStudioCategory = 'marca' | 'identidade' | 'materiais' | 'artes' | 'influencer' | 'mockups' | 'website' | 'commercial';

const PRIMARY = [
  ['marca', 'Logo', PenTool],
  ['artes', '15 postagens', LayoutGrid],
  ['mockups', 'Mockups', Layers],
  ['website', 'Site', Globe],
  ['influencer', 'Influencer IA', Video],
] as const;

const SECONDARY = [
  ['identidade', 'Identidade visual', Sparkles],
  ['materiais', 'Materiais gráficos', Package],
] as const;

type Props = {
  active: BrandStudioCategory;
  influencerEnabled: boolean;
  officialLogo: boolean;
  identitySaved: boolean;
  mockupCount: number;
  siteStatus?: 'draft' | 'published';
  campaignActivity?: 'idle' | 'single' | 'batch';
  onSelect: (tool: BrandStudioCategory) => void;
  onAdvanced: (tab: 'dna' | 'references' | 'identity' | 'social15' | 'history' | 'connectors') => void;
};

export function BrandToolNavigation({ active, influencerEnabled, officialLogo, identitySaved, mockupCount, siteStatus, campaignActivity, onSelect, onAdvanced }: Props) {
  // Only show states backed by persisted assets. A missing count means unknown,
  // not an incomplete or failed deliverable (e.g. video and campaign).
  const status: Partial<Record<BrandStudioCategory, string>> = {
    marca: officialLogo ? 'Logo enviado' : identitySaved ? 'Identidade salva' : undefined,
    mockups: mockupCount > 0 ? `${mockupCount} salvos` : undefined,
    website: siteStatus === 'published' ? 'Publicado' : siteStatus === 'draft' ? 'Rascunho salvo' : undefined,
  };
  const activeSecondary = SECONDARY.find(([id]) => id === active);
  return <nav aria-label="Soluções da marca" className="min-w-0 space-y-1.5">
    <div role="group" aria-label="Ferramentas da marca" className={`grid min-w-0 grid-cols-2 gap-1.5 ${influencerEnabled ? 'min-[380px]:grid-cols-6 sm:grid-cols-5' : 'sm:grid-cols-4'}`}>
      {PRIMARY.filter(([id]) => id !== 'influencer' || influencerEnabled).map(([id, label, Icon], index) => (
        <button key={id} type="button" aria-pressed={active === id} aria-label={status[id] ? `${label}, ${status[id]}` : label}
          onClick={() => onSelect(id)}
          className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-2 text-center text-xs font-semibold leading-tight transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${influencerEnabled ? (index === 4 ? 'col-span-2 min-[380px]:col-span-3 sm:col-span-1' : index === 3 ? 'min-[380px]:col-span-3 sm:col-span-1' : 'min-[380px]:col-span-2 sm:col-span-1') : ''} ${active === id ? 'border-red-400/70 bg-red-950/80 text-white' : 'border-white/15 bg-white/[0.035] text-white/90 hover:border-white/40 hover:bg-white/[0.08]'}`}>
          <span className="flex flex-wrap items-center justify-center gap-1.5"><Icon size={16} strokeWidth={1.8} className={active === id ? 'shrink-0 text-red-300' : 'shrink-0 text-white/65'} aria-hidden="true" /><span>{label}</span></span>
          {status[id] && <span className="max-w-full text-[10px] font-normal text-white/70">{status[id]}</span>}
        </button>
      ))}
    </div>
    <button type="button" aria-pressed={active === 'commercial'} onClick={() => onSelect('commercial')} className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${active === 'commercial' ? 'border-red-400/70 bg-red-950/80 text-white' : 'border-white/15 bg-white/[0.035] text-white/90 hover:border-white/40'}`}><Film size={16} className="text-red-300" aria-hidden="true" />Vídeo publicitário</button>
    {active === 'artes' && campaignActivity === 'batch' && <p role="status" className="rounded-lg border border-amber-300/25 bg-amber-300/5 px-3 py-2 text-xs leading-relaxed text-amber-100">O lote está em andamento. Ao trocar de ferramenta, ele será pausado após a arte atual. Volte às postagens para conferir e retomar.</p>}
    <details className="group rounded-lg">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-2 text-xs font-medium text-white/75 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white [&::-webkit-details-marker]:hidden">
        <span>{activeSecondary ? activeSecondary[1] : 'Mais soluções e configurações'}</span>
        <ChevronDown size={14} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="grid grid-cols-2 gap-1.5 pb-2 sm:grid-cols-3">
        {SECONDARY.map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={active === id} onClick={() => onSelect(id)} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium ${active === id ? 'border-red-400/70 bg-red-950 text-white' : 'border-white/15 text-white/90 hover:bg-white/10'}`}><Icon size={14} aria-hidden="true" />{label}</button>)}
        {([['dna','DNA da marca'],['references','Referências'],['identity','Editor de logo'],['social15','Revisar 15 artes'],['history','Histórico e custos'],['connectors','Conectores']] as const).map(([id,label]) =>
          <button key={id} type="button" onClick={() => onAdvanced(id)} className="min-h-11 rounded-lg border border-white/15 px-2 text-xs text-white/90 hover:bg-white/10">{label}</button>
        )}
      </div>
    </details>
  </nav>;
}

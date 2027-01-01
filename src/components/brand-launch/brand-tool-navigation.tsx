import { useEffect, useRef, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown, Film, Globe, Layers, LayoutGrid, Package, PenTool, Aperture, Video } from 'lucide-react';

export type BrandStudioCategory = 'marca' | 'identidade' | 'materiais' | 'artes' | 'influencer' | 'mockups' | 'website' | 'commercial';

const PRIMARY = [
  ['marca', 'Logo', PenTool],
  ['artes', '15 postagens', LayoutGrid],
  ['mockups', 'Mockups', Layers],
  ['website', 'Site', Globe],
  ['influencer', 'UGC', Video],
  ['commercial', 'Vídeo publicitário', Film],
] as const;

const SECONDARY = [
  ['identidade', 'Identidade visual', Aperture],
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
  onOverview?: () => void;
  onVisualEditor?: () => void;
  onAdvanced: (tab: 'dna' | 'references' | 'identity' | 'social15' | 'history' | 'connectors') => void;
};

export function BrandToolNavigation({ active, influencerEnabled, officialLogo, identitySaved, mockupCount, siteStatus, campaignActivity, onSelect, onAdvanced, onOverview, onVisualEditor }: Props) {
  // Only show states backed by persisted assets. A missing count means unknown,
  // not an incomplete or failed deliverable (e.g. video and campaign).
  const status: Partial<Record<BrandStudioCategory, string>> = {
    marca: officialLogo ? 'Logo enviado' : identitySaved ? 'Identidade salva' : undefined,
    mockups: mockupCount > 0 ? `${mockupCount} salvos` : undefined,
    website: siteStatus === 'published' ? 'Publicado' : siteStatus === 'draft' ? 'Rascunho salvo' : undefined,
  };
  const activeSecondary = SECONDARY.find(([id]) => id === active);
  const rail = useRef<HTMLDivElement>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  useEffect(() => {
    const container = rail.current;
    const selected = container?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!container || !selected) return;
    // Reveal the selected tool horizontally without moving the page vertically.
    if (selected.offsetLeft < container.scrollLeft) container.scrollLeft = selected.offsetLeft;
    else if (selected.offsetLeft + selected.offsetWidth > container.scrollLeft + container.clientWidth)
      container.scrollLeft = selected.offsetLeft + selected.offsetWidth - container.clientWidth;
  }, [active]);
  return <nav aria-label="Soluções da marca" className="min-w-0">
    <div className="flex min-w-0 items-center gap-1.5">
    <div role="group" aria-label="Ferramentas da marca" ref={rail} className="relative flex min-w-0 flex-1 snap-x items-stretch gap-1 overflow-x-auto py-1 [scrollbar-width:thin]">
      {PRIMARY.filter(([id]) => id !== 'influencer' || influencerEnabled).map(([id, label, Icon]) => (
        <button key={id} type="button" aria-pressed={active === id} aria-label={status[id] ? `${label}, ${status[id]}` : label}
          onClick={() => onSelect(id)}
          className={`flex min-h-11 min-w-max flex-1 snap-start flex-col items-center justify-center gap-0.5 rounded-lg border px-3 py-1.5 text-center text-xs font-semibold leading-tight transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white ${active === id ? 'border-red-400/70 bg-red-950/80 text-white' : 'border-white/15 bg-white/[0.035] text-white/90 hover:border-white/40 hover:bg-white/[0.08]'}`}>
          <span className="flex items-center justify-center gap-1.5 whitespace-nowrap"><Icon size={16} strokeWidth={1.8} className={active === id ? 'shrink-0 text-red-300' : 'shrink-0 text-white/65'} aria-hidden="true" /><span>{label}</span></span>
          {status[id] && <span className="max-w-full text-[10px] font-normal text-white/70">{status[id]}</span>}
        </button>
      ))}
    </div>

    <Popover open={advancedOpen} onOpenChange={setAdvancedOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={activeSecondary ? activeSecondary[1] : 'Mais soluções e configurações'} className={`flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2 text-xs font-medium hover:bg-white/10 ${activeSecondary ? 'bg-red-950 text-white' : 'text-white/80'}`}>
          <span>Mais</span><ChevronDown size={14} aria-hidden="true"/>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} collisionPadding={10} className="z-[60] grid w-[min(340px,calc(100vw-24px))] grid-cols-2 gap-1.5 border-white/15 bg-[#151519] p-2 text-white" aria-label="Mais soluções e configurações">
        {onOverview && <button type="button" onClick={() => { setAdvancedOpen(false); onOverview(); }} className="min-h-11 rounded-lg border border-white/15 px-2 text-xs text-white/90 hover:bg-white/10">Estúdio completo</button>}
        {onVisualEditor && <button type="button" onClick={() => { setAdvancedOpen(false); onVisualEditor(); }} className="min-h-11 rounded-lg border border-white/15 px-2 text-xs text-white/90 hover:bg-white/10">Editor visual</button>}
        {SECONDARY.map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={active === id} onClick={() => { setAdvancedOpen(false); onSelect(id); }} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium ${active === id ? 'border-red-400/70 bg-red-950 text-white' : 'border-white/15 text-white/90 hover:bg-white/10'}`}><Icon size={14} aria-hidden="true" />{label}</button>)}
        {([['dna','DNA da marca'],['references','Referências'],['identity','Editor de logo'],['social15','Revisar 15 artes'],['history','Histórico e custos'],['connectors','Conectores']] as const).map(([id,label]) =>
          <button key={id} type="button" onClick={() => { setAdvancedOpen(false); onAdvanced(id); }} className="min-h-11 rounded-lg border border-white/15 px-2 text-xs text-white/90 hover:bg-white/10">{label}</button>
        )}
      </PopoverContent>
    </Popover>
    </div>
    {active === 'artes' && campaignActivity === 'batch' && <p role="status" className="rounded-lg border border-amber-300/25 bg-amber-300/5 px-3 py-2 text-xs leading-relaxed text-amber-100">O lote está em andamento. Ao trocar de ferramenta, ele será pausado após a arte atual. Volte às postagens para conferir e retomar.</p>}
  </nav>;
}

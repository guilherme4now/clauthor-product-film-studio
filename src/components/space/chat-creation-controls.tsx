import { useState } from 'react';
import { ArrowUpRight, FolderOpen, ArrowRight, Coins, ChevronDown, Aperture, Globe, Images, Layers, LayoutGrid, PenTool, Video, Film, Search, MoreHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { formatTokensCompact } from '@/lib/token-display';

const PRIMARY_TOOLS = [
  { id: 'website', label: 'Site', title: 'Crie seu site', hint: 'Escolher e personalizar um site', image: 'site-sora', width: 760, height: 480, Icon: Globe },
  { id: 'influencer', label: 'UGC', title: 'Crie seu vídeo UGC', hint: 'Criar vídeos estilo UGC com IA', image: 'influencer', width: 508, height: 508, Icon: Video },
  { id: 'complete', label: 'Marca completa', title: 'Crie sua marca completa', hint: 'Criar uma marca do nome até o site', image: 'brand', width: 508, height: 508, Icon: Aperture },
  { id: 'posts', label: '15 postagens', title: 'Crie 15 postagens', hint: 'Criar uma campanha visual de 15 postagens', image: 'posts-umami', width: 640, height: 404, Icon: LayoutGrid },
  { id: 'lookup', label: 'Domínio e INPI', title: 'Domínio e INPI', hint: 'Consultar domínios e pesquisar marcas no INPI', image: 'lookup', width: 508, height: 508, Icon: Search },
  { id: 'commercial', label: 'Vídeo publicitário', title: 'Vídeo publicitário', hint: 'Veja o exemplo e crie seu comercial', image: 'commercial', width: 360, height: 640, Icon: Film },
] as const;
const SECONDARY_TOOLS = [
  { id: 'logo', label: 'Logo', hint: 'Criar um logo', Icon: PenTool },
  { id: 'mockups', label: 'Mockups', hint: 'Aplicar a marca em embalagens, fachadas e outras peças', Icon: Layers },
  { id: 'albums', label: 'Álbuns', hint: 'Escolher fotos do álbum', Icon: Images },
] as const;

export type ChatCreationTool = typeof PRIMARY_TOOLS[number]['id'] | typeof SECONDARY_TOOLS[number]['id'];
type CreationActionsProps = {
  brand: boolean; influencer: boolean; albums: boolean; commercial?: boolean; disabled?: boolean;
  onSelect: (tool: ChatCreationTool) => void;
};
function visibleTools<T extends { id: ChatCreationTool }>(tools: readonly T[], props: Pick<CreationActionsProps, 'brand' | 'influencer' | 'albums' | 'commercial'>) {
  return tools.filter(({ id }) => id === 'commercial' ? props.commercial : id === 'influencer' ? props.influencer : id === 'albums' ? props.albums : props.brand);
}

/** Opening or minimizing a studio does not change the chat's underlying presentation. */
export function chatCreationSurface(view: string, creationWindowActive: boolean, messageCount: number): 'welcome' | 'compact' | 'none' {
  if (view !== 'home' && view !== 'solutions' && !creationWindowActive) return 'none';
  return messageCount === 0 ? 'welcome' : 'compact';
}

/** The initial chat screen is an image-led launcher, not a second generation flow. */
export function ChatCreationShowcase(props: CreationActionsProps) {
  const tools = visibleTools(PRIMARY_TOOLS, props);
  if (!tools.length) return null;
  return <section className="ms-v2-showcase" aria-label="Principais ferramentas de criação" data-tour="quick-suggestions">
    <div className="ms-v2-showcase-grid" data-count={tools.length}>
      {tools.map(({ id, title, hint, image, width, height, Icon }) => (
        <button key={id} type="button" title={hint} onClick={() => props.onSelect(id)} disabled={props.disabled}
          className="ms-v2-showcase-card" data-tool={id}>
          <span className="ms-v2-showcase-media">
            <Icon size={30} strokeWidth={1.4} aria-hidden="true" className="ms-v2-showcase-fallback" />
            <img src={id === 'commercial' ? '/brand-references/comercial-clauthor.jpg' : '/images/chat-showcase/' + image + '.webp'} alt="" width={width} height={height} decoding="async"
              onError={(event) => { event.currentTarget.hidden = true; }} />
          </span>
          <span className="ms-v2-showcase-caption"><strong>{title}</strong><ArrowUpRight size={16} strokeWidth={1.8} aria-hidden="true" /></span>
        </button>
      ))}
    </div>
  </section>;
}

/** Existing account projects are a resume path, not another generation shortcut. */
export function ChatRecentBrands({ brands, onResume, onBrowse, disabled }: {
  brands: readonly { projectId: string; runId: string; name: string }[];
  onResume: (brand: { projectId: string; runId: string; name: string }) => void;
  onBrowse: () => void;
  disabled?: boolean;
}) {
  if (!brands.length) return null;
  return <section aria-label="Seus projetos salvos" className="ms-v2-recent-brands">
    <div className="ms-v2-recent-heading"><h3>Seus projetos</h3><button type="button" disabled={disabled} onClick={onBrowse}>Ver todos <ArrowRight size={14} aria-hidden="true"/></button></div>
    <div className="ms-v2-recent-list">
      {brands.slice(0,2).map(brand => <button key={brand.projectId} type="button" disabled={disabled} className="ms-v2-recent-brand" onClick={() => onResume(brand)} aria-label={`Retomar projeto ${brand.name}`}>
        <span className="ms-v2-recent-icon"><FolderOpen size={17} aria-hidden="true"/></span>
        <span className="ms-v2-recent-name"><strong>{brand.name}</strong><small>Retomar marca</small></span>
        <ArrowUpRight size={15} aria-hidden="true"/>
      </button>)}
    </div>
  </section>;
}

/** Less common tools remain directly accessible, without repeating the five cards. */
export function ChatCreationSecondary(props: CreationActionsProps) {
  const tools = visibleTools(SECONDARY_TOOLS, props);
  if (!tools.length) return null;
  return <div role="group" aria-label="Outras ferramentas de criação" className="ms-v2-secondary-tools">
    {tools.map(({ id, label, hint, Icon }) => (
      <button key={id} type="button" title={hint} disabled={props.disabled} onClick={() => props.onSelect(id)}>
        <Icon size={15} strokeWidth={1.7} aria-hidden="true" /><span>{label}</span>
      </button>
    ))}
  </div>;
}

/** Once messages exist, keep the same primary destinations in a compact control above the composer. */
export function ChatCreationDock(props: CreationActionsProps) {
  const tools = visibleTools(PRIMARY_TOOLS, props);
  const secondary = visibleTools(SECONDARY_TOOLS, props);
  const [moreOpen, setMoreOpen] = useState(false);
  if (!tools.length && !secondary.length) return null;
  return (
    <div role="group" aria-label="Ferramentas de criação" className="ms-v2-tool-dock">
      {tools.map(({ id, label, hint, image, width, height, Icon }) => (
        <button key={id} type="button" title={hint} onClick={() => props.onSelect(id)} disabled={props.disabled} className={id === 'complete' ? 'ms-v2-tool ms-v2-tool-complete' : 'ms-v2-tool'}>
          <span className="ms-v2-tool-preview" aria-hidden="true">
            <Icon size={18} strokeWidth={1.8} className="ms-v2-tool-icon" />
            <img src={id === 'commercial' ? '/brand-references/comercial-clauthor.jpg' : '/images/chat-showcase/' + image + '.webp'} alt="" width={width} height={height} decoding="async"
              onError={(event) => { event.currentTarget.hidden = true; }} />
          </span>
          <span>{label}</span>
        </button>
      ))}
      {secondary.length > 0 && <Popover open={moreOpen} onOpenChange={setMoreOpen}>
        <PopoverTrigger asChild>
          <button type="button" className="ms-v2-tool ms-v2-more-trigger" aria-label="Mais ferramentas de criação" disabled={props.disabled}>
            <MoreHorizontal size={19} aria-hidden="true" /><span>Mais</span>
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={8} collisionPadding={12} aria-label="Mais ferramentas de criação" className="ms-v2-more-menu">
          {secondary.map(({ id, label, hint, Icon }) => <button key={id} type="button" title={hint} disabled={props.disabled} onClick={() => { setMoreOpen(false); props.onSelect(id); }}>
            <Icon size={17} strokeWidth={1.75} aria-hidden="true" /><span>{label}</span>
          </button>)}
        </PopoverContent>
      </Popover>}
    </div>
  );
}

/** Ask only for the name. The existing read-only report runs after explicit submit. */
export function BrandLookupDialog({ open, onOpenChange, onLookup, busy }: {
  open: boolean; onOpenChange: (open: boolean) => void; onLookup: (name: string) => void; busy?: boolean;
}) {
  const [name, setName] = useState('');
  const target = name.trim();
  const valid = target.length >= 2 && target.length <= 60;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="ms-v2-lookup-dialog" closeLabel="Fechar">
      <DialogTitle>Domínio e INPI</DialogTitle>
      <DialogDescription>Pesquise domínios relacionados e possíveis marcas semelhantes no INPI. A consulta é preliminar e não registra nada.</DialogDescription>
      <form onSubmit={event => { event.preventDefault(); if (valid && !busy) onLookup(target); }} className="ms-v2-lookup-form">
        <label htmlFor="chat-brand-lookup-name">Nome da marca</label>
        <input id="chat-brand-lookup-name" autoComplete="off" maxLength={60} minLength={2} required value={name}
          onChange={event => setName(event.target.value)} placeholder="Ex.: Casa Nativa" />
        <button type="submit" disabled={!valid || busy}><Search size={17} aria-hidden="true" />{busy ? 'Consultando…' : 'Consultar domínio e INPI'}</button>
      </form>
    </DialogContent>
  </Dialog>;
}

/** Existing balances are displayed, never recalculated or charged in this control. */
export function WorkspaceCreditsMenu({ photos, videos, tokensUsed, tokensLimit, tokenPercent, isTest, onOpenAccount }: {
  photos: number; videos: number; tokensUsed: number; tokensLimit: number; tokenPercent: number;
  isTest?: boolean; onOpenAccount: () => void;
}) {
  const percent = Math.max(0, Math.min(100, tokenPercent));
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="ms-credits-trigger" aria-label="Créditos e consumo" title="Ver saldo e consumo sem sair do chat">
          <Coins size={16} strokeWidth={1.8} aria-hidden="true" />
          <span>Créditos</span>
          <ChevronDown size={13} strokeWidth={1.8} aria-hidden="true" className="ms-credits-chevron" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={12} aria-label="Créditos e consumo" className="ms-credits-popover">
        <div className="ms-credits-heading"><strong>Seus créditos</strong>{isTest && <span>Modo teste</span>}</div>
        <dl className="ms-credits-balances">
          <div><dt>Fotos disponíveis</dt><dd>{photos.toLocaleString('pt-BR')}</dd></div>
          <div><dt>Créditos de vídeo</dt><dd>{videos.toLocaleString('pt-BR')}</dd></div>
        </dl>
        <div className="ms-credits-usage">
          <div><span>Tokens utilizados</span><strong>{percent}%</strong></div>
          <div role="progressbar" aria-label="Consumo de tokens" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="ms-credits-progress">
            <i style={{ width: percent + '%' }} />
          </div>
          <small>{formatTokensCompact(tokensUsed)} / {formatTokensCompact(tokensLimit)} tokens</small>
        </div>
        <button type="button" className="ms-credits-account" onClick={() => { setOpen(false); onOpenAccount(); }}>Ver saldo e histórico</button>
      </PopoverContent>
    </Popover>
  );
}

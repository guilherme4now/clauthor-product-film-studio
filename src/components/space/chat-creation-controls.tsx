import { useState } from 'react';
import { Coins, ChevronDown, Sparkles, Globe, Images, Layers, LayoutGrid, PenTool, Video } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatTokensCompact } from '@/lib/token-display';

const CREATION_TOOLS = [
  { id: 'complete', label: 'Marca completa', hint: 'Criar uma marca do nome até o site', Icon: Sparkles },
  { id: 'logo', label: 'Logo', hint: 'Criar um logo', Icon: PenTool },
  { id: 'mockups', label: 'Mockups', hint: 'Aplicar a marca em embalagens, fachadas e outras peças', Icon: Layers },
  { id: 'website', label: 'Site', hint: 'Escolher e personalizar um site', Icon: Globe },
  { id: 'posts', label: '15 postagens', hint: 'Criar uma campanha visual de 15 postagens', Icon: LayoutGrid },
  { id: 'influencer', label: 'Influencer IA', hint: 'Criar com um apresentador virtual', Icon: Video },
  { id: 'albums', label: 'Álbuns', hint: 'Escolher fotos do álbum', Icon: Images },
] as const;
export type ChatCreationTool = typeof CREATION_TOOLS[number]['id'];

export function ChatCreationDock({ brand, influencer, albums, disabled, onSelect }: {
  brand: boolean; influencer: boolean; albums: boolean; disabled?: boolean;
  onSelect: (tool: ChatCreationTool) => void;
}) {
  const tools = CREATION_TOOLS.filter(({ id }) => id === 'influencer' ? influencer : id === 'albums' ? albums : brand);
  if (!tools.length) return null;
  return (
    <div role="group" aria-label="Ferramentas de criação" className="ms-v2-tool-dock">
      {tools.map(({ id, label, hint, Icon }) => (
        <button key={id} type="button" title={hint} onClick={() => onSelect(id)} disabled={disabled} className={id === 'complete' ? 'ms-v2-tool ms-v2-tool-complete' : 'ms-v2-tool'}>
          <Icon size={20} strokeWidth={1.8} className="ms-v2-tool-icon" aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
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

import { ArrowRight, ChartNoAxesCombined, Globe, Images, Layers, LayoutGrid, PenTool, Search, Sparkles, Video, Film, type LucideIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { ChatCreationTool } from './chat-creation-controls';
import { moduleVisible, type ModuleVisibility } from '@/lib/space/module-visibility';

type SolutionAction = { kind: 'tool'; tool: ChatCreationTool } | { kind: 'prompt'; prompt: string };
type Solution = SolutionAction & {
  id: string; title: string; detail: string; icon: LucideIcon;
  group: 'creation' | 'strategy'; module?: string;
};

const SOLUTIONS: Solution[] = [
  { id: 'website', title: 'Site', detail: 'Crie e personalize seu site', icon: Globe, group: 'creation', kind: 'tool', tool: 'website', module: 'site-studio' },
  { id: 'complete', title: 'Marca completa', detail: 'Do nome à identidade visual', icon: Sparkles, group: 'creation', kind: 'tool', tool: 'complete', module: 'brand-launch' },
  { id: 'logo', title: 'Logo', detail: 'Crie o símbolo da sua marca', icon: PenTool, group: 'creation', kind: 'tool', tool: 'logo', module: 'brand-launch' },
  { id: 'mockups', title: 'Mockups', detail: 'Visualize a marca em aplicações', icon: Layers, group: 'creation', kind: 'tool', tool: 'mockups', module: 'brand-launch' },
  { id: 'posts', title: '15 postagens', detail: 'Planeje uma campanha visual', icon: LayoutGrid, group: 'creation', kind: 'tool', tool: 'posts', module: 'brand-launch' },
  { id: 'influencer', title: 'Influencer IA', detail: 'Crie uma apresentadora virtual', icon: Video, group: 'creation', kind: 'tool', tool: 'influencer', module: 'influencer' },
  { id: 'lookup', title: 'Domínio e INPI', detail: 'Consulte nomes e domínios', icon: Search, group: 'creation', kind: 'tool', tool: 'lookup', module: 'brand-launch' },
  { id: 'commercial', title: 'Vídeo publicitário', detail: 'Crie um comercial com a foto do produto', icon: Film, group: 'creation', kind: 'tool', tool: 'commercial', module: 'ad-video' },
  { id: 'albums', title: 'Álbuns', detail: 'Crie um ensaio de fotos', icon: Images, group: 'creation', kind: 'tool', tool: 'albums', module: 'studio' },
  { id: 'marketing', title: 'Plano de marketing', detail: 'Defina objetivos, canais e ações', icon: ChartNoAxesCombined, group: 'strategy', kind: 'prompt', prompt: 'Quero um plano de marketing para minha empresa. Ajude-me a definir objetivos, público, canais e próximos passos.' },
  { id: 'research', title: 'Pesquisa de mercado', detail: 'Entenda seu público e concorrentes', icon: Search, group: 'strategy', kind: 'prompt', prompt: 'Quero pesquisar meu mercado e meus concorrentes. Ajude-me a identificar o público, oportunidades e riscos.' },
];

export function getVisibleSolutions(flags: ModuleVisibility) {
  return SOLUTIONS.filter(({ module }) => !module || moduleVisible(flags, module));
}

export function prepareSolutionDraft(current: string, prompt: string): string {
  if (!current.trim()) return prompt;
  if (current.includes(prompt)) return current;
  return current + '\n\n' + prompt;
}

export function SolutionsCatalog({ open, onOpenChange, visibility, onSelect, disabled, onCloseAutoFocus }: {
  open: boolean; onOpenChange: (open: boolean) => void; visibility: ModuleVisibility;
  onSelect: (action: SolutionAction) => void; disabled?: boolean; onCloseAutoFocus?: (event: Event) => void;
}) {
  const items = getVisibleSolutions(visibility);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel="Fechar soluções" overlayClassName="!z-[130]" onCloseAutoFocus={onCloseAutoFocus} className="!z-[131] !w-[calc(100%_-_24px)] !max-w-[640px] !max-h-[85dvh] !overflow-hidden !grid-rows-[auto_minmax(0,1fr)] !rounded-2xl !p-5 sm:!p-6 [&>button]:!flex [&>button]:!size-11 [&>button]:!items-center [&>button]:!justify-center [&>button]:!right-2 [&>button]:!top-2">
        <div className="pr-7">
          <DialogTitle className="!text-xl">Soluções</DialogTitle>
          <DialogDescription className="mt-2">Escolha o que você quer resolver sem sair da conversa.</DialogDescription>
        </div>
        <div className="grid min-h-0 gap-4 overflow-y-auto overscroll-contain pr-1">
        {([{ id: 'strategy', label: 'Estratégia' }, { id: 'creation', label: 'Criação' }] as const).map(group => {
          const groupItems = items.filter(item => item.group === group.id);
          if (!groupItems.length) return null;
          return <section key={group.id} aria-labelledby={`solution-group-${group.id}`} className="space-y-2">
            <h3 id={`solution-group-${group.id}`} className="text-xs font-medium text-muted-foreground">{group.label}</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {groupItems.map(({ id, title, detail, icon: Icon, ...action }) => (
                <button key={id} type="button" disabled={disabled}
                  onClick={() => onSelect(action.kind === 'tool' ? { kind: 'tool', tool: action.tool } : { kind: 'prompt', prompt: action.prompt })}
                  className="group flex min-h-[64px] w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-[var(--signal)]"><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-foreground">{title}</span><span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{detail}</span></span>
                  <ArrowRight size={15} aria-hidden="true" className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          </section>;
        })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

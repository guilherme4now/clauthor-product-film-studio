import { BrandMarkIcon } from '@/components/brand-launch/brand-mark-icon';
import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, Images, Clapperboard, Film, Megaphone, FileSignature, TrendingUp, MessageSquare, Workflow, LayoutGrid, X, CheckCircle2, Clock } from 'lucide-react';

const OPEN_SOLUTIONS_EVENT = 'clauthor:open-solutions-catalog';

export type SolutionsMode = 'explore' | 'create' | 'agents';
export const WORKSPACE_ACTION_EVENT = 'clauthor:workspace-navigation';
export type WorkspaceNavigationAction = 'create-album' | 'albums' | 'projects' | 'history' | 'new-chat';
export function requestWorkspaceAction(action: WorkspaceNavigationAction) {
  if (action === 'create-album' && !['/', '/app', '/space'].includes(window.location.pathname)) {
    window.location.assign('/space?view=home&create=1');
    return;
  }
  window.dispatchEvent(new CustomEvent(WORKSPACE_ACTION_EVENT, { detail: action }));
}
function showSolutionsMode(mode: SolutionsMode) {
  window.dispatchEvent(new CustomEvent(OPEN_SOLUTIONS_EVENT, { detail: mode }));
}
export function openSolutionsCatalog() { showSolutionsMode('explore'); }
// Stable handlers for React onClick (never interpret a mouse event as a mode).
export const openExplore = () => showSolutionsMode('explore');
export const openCreate = () => showSolutionsMode('create');
export const openAgents = () => showSolutionsMode('agents');

// This is a public roadmap, not a permission or checkout catalogue.
export const SOLUTIONS_ROADMAP = [
  { id: 'albums', title: 'Estúdio de Álbuns', description: 'Ensaios de fotos, coleções temáticas e imagens para compartilhar.', icon: Images, available: true },
  { id: 'brand', title: 'Branding', description: 'Criação de marcas, identidade visual e mockups.', icon: BrandMarkIcon },
  { id: 'site', title: 'Sites e páginas', description: 'Páginas digitais e presença online para sua marca.', icon: LayoutGrid },
  { id: 'influencer', title: 'Influencer IA', description: 'Apresentadores virtuais para marcas e produtos.', icon: Clapperboard },
  { id: 'video', title: 'Vídeos e Reels', description: 'Roteiros, vídeos curtos e produção de conteúdo.', icon: Film },
  { id: 'creative', title: 'Marketing e criativos', description: 'Campanhas, posts, carrosséis e anúncios.', icon: Megaphone },
  { id: 'proposals', title: 'Propostas e contratos', description: 'Documentos comerciais e assinatura eletrônica.', icon: FileSignature },
  { id: 'crm', title: 'CRM e financeiro', description: 'Gestão de clientes, oportunidades de venda e caixa.', icon: TrendingUp },
  { id: 'whatsapp', title: 'Atendimento e WhatsApp', description: 'Assistentes para conversar com clientes e acompanhar contatos.', icon: MessageSquare },
  { id: 'agents', title: 'Agentes e automações', description: 'Times de IA para organizar tarefas e fluxos de trabalho.', icon: Workflow },
] as const;

const CREATE_LABELS: Record<string, string> = {
  albums: 'Criar álbum', brand: 'Criar marca', site: 'Criar site', influencer: 'Criar influencer',
  video: 'Criar vídeo', creative: 'Criar campanha', proposals: 'Criar documentos', crm: 'Organizar vendas',
  whatsapp: 'Criar atendimento', agents: 'Criar automação',
};
const MODE_COPY = {
  explore: { label: 'Explorar', title: 'O que você quer descobrir?', description: 'Explore as soluções ClauThor. O Estúdio de Álbuns está disponível agora; os demais recursos estão em preparação.' },
  create: { label: 'Criar', title: 'O que vamos criar hoje?', description: 'Escolha o que deseja criar. As ferramentas disponíveis abrem dentro do chat.' },
  agents: { label: 'Agentes de IA', title: 'Conheça seus especialistas', description: 'O time de Estúdio de Álbuns já trabalha com você. Outros times estão em preparação.' },
} as const;

export function SolutionsCatalog() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<SolutionsMode>('explore');
  const actionStarted = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const show = (event: Event) => {
      const requested = (event as CustomEvent<SolutionsMode>).detail;
      setMode(requested === 'create' || requested === 'agents' ? requested : 'explore');
      actionStarted.current = false;
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
    };
    window.addEventListener(OPEN_SOLUTIONS_EVENT, show);
    return () => window.removeEventListener(OPEN_SOLUTIONS_EVENT, show);
  }, []);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm" />
        <Dialog.Content
          className="cl-solutions-catalog fixed left-1/2 top-1/2 z-[121] flex max-h-[min(86dvh,780px)] w-[calc(100vw_-_24px)] max-w-[820px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl"
          onCloseAutoFocus={(event) => { event.preventDefault(); if (!actionStarted.current) returnFocus.current?.focus(); }}
        >
          <div className="shrink-0 border-b border-[var(--border)] px-5 pb-4 pt-5 sm:px-7">
            <div className="flex items-center gap-2 pr-10 text-xs font-medium text-[var(--text-2)]"><LayoutGrid size={14} /> {MODE_COPY[mode].label} · ClauThor</div>
            <Dialog.Title className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl">{MODE_COPY[mode].title}</Dialog.Title>
            <Dialog.Description className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">{MODE_COPY[mode].description}</Dialog.Description>
            <Dialog.Close aria-label="Fechar soluções" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-xl border border-[var(--border)] text-[var(--text-2)] hover:bg-[var(--surface-2)]"><X size={19} /></Dialog.Close>
          </div>
          <div className="flex shrink-0 gap-1.5 border-b border-[var(--border)] px-4 py-2 sm:px-7" role="group" aria-label="Áreas do catálogo">
            {(['explore','create','agents'] as const).map(key => <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)} className={`min-h-11 flex-1 rounded-lg px-2 text-xs font-semibold sm:text-sm ${mode === key ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--text-2)]'}`}>{MODE_COPY[key].label}</button>)}
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-7">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {(mode === 'agents' ? SOLUTIONS_ROADMAP.filter(item => ['albums','agents','creative','video','whatsapp','crm'].includes(item.id)) : SOLUTIONS_ROADMAP).map(item => {
                const active = 'available' in item && item.available;
                const Icon = item.icon;
                return (
                  <article key={item.id} className={`rounded-xl border p-4 ${active ? 'border-[#e5484d]/60 bg-[var(--surface-2)]' : 'border-[var(--border)]'}`}>
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]"><Icon size={19} strokeWidth={1.6} /></div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold">{mode === 'create' ? CREATE_LABELS[item.id] : mode === 'agents' && item.id === 'albums' ? 'Time de Estúdio de Álbuns' : item.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">{mode === 'agents' && item.id === 'albums' ? 'Direção de cenário, fidelidade da referência, iluminação e revisão visual.' : item.description}</p>
                        <span className={`mt-2 inline-flex items-center gap-1 text-xs font-medium ${active ? 'text-[#22c55e]' : 'text-[var(--text-2)]'}`}>{active ? <CheckCircle2 size={13} /> : <Clock size={13} />}{active ? 'Disponível agora' : 'Em breve'}</span>
                        {active && <button type="button" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#e5484d] px-3 text-xs font-semibold text-white hover:bg-[#cf343b]" onClick={() => { actionStarted.current = true; setOpen(false); requestWorkspaceAction('create-album'); }}>Criar álbum <ArrowRight size={14} /></button>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

import { SpecialistShowcase } from './specialist-showcase';
import { BrandMarkIcon } from '@/components/brand-launch/brand-mark-icon';
import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, Images, Clapperboard, Film, Megaphone, FileSignature, TrendingUp, MessageSquare, Workflow, LayoutGrid, X } from 'lucide-react';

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
  { id: 'brand', title: 'Criar Marca', description: 'Logo SVG, identidade visual e site com um clique.', icon: BrandMarkIcon },
  { id: 'site', title: 'Sites e páginas', description: 'Páginas digitais e presença online para sua marca.', icon: LayoutGrid },
  { id: 'influencer', title: 'Influencer IA', description: 'Apresentador virtual da marca.', icon: Clapperboard },
  { id: 'video', title: 'Vídeos e Reels', description: 'Roteiros, vídeos curtos e produção de conteúdo.', icon: Film },
  { id: 'creative', title: 'Marketing e criativos', description: 'Campanhas, posts, carrosséis e anúncios.', icon: Megaphone },
  { id: 'proposals', title: 'Propostas & Contratos', description: 'Assinatura digital e Pix.', icon: FileSignature },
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
  explore: { label: 'Explorar', title: 'Explorar', description: 'Escolha o que deseja fazer.' },
  create: { label: 'Criar', title: 'Criar', description: 'Comece uma criação dentro do chat.' },
  agents: { label: 'Agentes', title: 'Agentes de IA', description: 'Conheça as soluções de IA disponíveis e em desenvolvimento.' },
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
          className="cl-solutions-catalog fixed left-1/2 top-1/2 z-[121] flex max-h-[min(88dvh,720px)] w-[calc(100vw_-_24px)] max-w-[640px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl"
          onCloseAutoFocus={(event) => { event.preventDefault(); if (!actionStarted.current) returnFocus.current?.focus(); }}
        >
          <div className="shrink-0 px-5 pb-2 pt-5 sm:px-7">
            <Dialog.Title className="pr-12 text-xl font-semibold tracking-tight sm:text-2xl">{MODE_COPY[mode].title}</Dialog.Title>
            <Dialog.Description className="sr-only">{MODE_COPY[mode].description}</Dialog.Description>
            <Dialog.Close aria-label="Fechar soluções" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-[var(--text-2)] hover:bg-[var(--surface-2)]"><X size={20} /></Dialog.Close>
          </div>
          <div className="mx-5 flex shrink-0 gap-4 border-b border-[var(--border)] sm:mx-7" role="group" aria-label="Áreas do catálogo">
            {(['explore','create','agents'] as const).map(key => <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)} className={`min-h-11 border-b-2 px-1 text-sm font-medium transition-colors ${mode === key ? 'border-[#e5484d] text-[var(--text)]' : 'border-transparent text-[var(--text-2)] hover:text-[var(--text)]'}`}>{MODE_COPY[key].label}</button>)}
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-5 pt-4 sm:px-7">
            <button type="button" className="group flex min-h-20 w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-left transition-colors hover:border-[#e5484d] focus-visible:outline-2 focus-visible:outline-[#e5484d] sm:p-4" onClick={() => { actionStarted.current = true; setOpen(false); requestWorkspaceAction('create-album'); }}>
              {mode === 'agents' ? <img src="/images/pets/pet-bengalas-neve-cachorro.jpg" alt="" loading="lazy" decoding="async" className="h-16 w-16 shrink-0 rounded-lg object-cover" /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--surface)] text-[#e5484d]"><Images size={20} strokeWidth={1.7} /></span>}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold sm:text-base">Estúdio de Álbuns</span>
                <span className="mt-1 block text-xs leading-relaxed text-[var(--text-2)]">Disponível · Pets, retratos, produtos e coleções.</span>
                <span className="mt-1.5 block text-xs font-medium text-[var(--text)]">Bora! Criar álbum</span>
              </span>
              <ArrowRight size={18} className="shrink-0 text-[#e5484d] transition-transform group-hover:translate-x-0.5" />
            </button>
            {mode === 'agents' ? <>
              <h2 className="mb-1 mt-6 text-base font-semibold">Especialistas em breve</h2>
              <p className="mb-3 text-xs leading-relaxed text-[var(--text-2)]">Soluções previstas, ainda não disponíveis para execução. Orquestração de agentes em teste interno.</p>
              <SpecialistShowcase compact />
            </> : <>
            <h2 className="mb-1 mt-6 text-xs font-medium text-[var(--text-2)]">Em breve</h2>
            <div className="grid grid-cols-1 gap-x-5 sm:grid-cols-2">
              {SOLUTIONS_ROADMAP.filter(item => item.id !== 'albums').map(item => {
                const Icon = item.icon;
                return (
                  <article key={item.id} aria-disabled="true" className="flex min-h-14 items-center gap-3 border-b border-[var(--border)] py-2.5">
                    <Icon size={19} strokeWidth={1.6} className="shrink-0 text-[var(--text-2)]" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium text-[var(--text)]">{mode === 'create' ? CREATE_LABELS[item.id] : item.title}</h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-2)]">{item.description}</p>
                    </div>
                  </article>
                );
              })}
            </div>
            </>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

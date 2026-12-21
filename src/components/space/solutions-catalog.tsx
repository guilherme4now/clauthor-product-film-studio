import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Images, Sparkles, Clapperboard, Film, Megaphone, FileSignature, TrendingUp, MessageSquare, Workflow, LayoutGrid, X, CheckCircle2, Clock } from 'lucide-react';

const OPEN_SOLUTIONS_EVENT = 'clauthor:open-solutions-catalog';

export function openSolutionsCatalog() {
  window.dispatchEvent(new Event(OPEN_SOLUTIONS_EVENT));
}

// This is a public roadmap, not a permission or checkout catalogue.
export const SOLUTIONS_ROADMAP = [
  { id: 'albums', title: 'Estúdio de Álbuns', description: 'Ensaios de fotos, coleções temáticas e imagens para compartilhar.', icon: Images, available: true },
  { id: 'brand', title: 'Branding e sites', description: 'Criação de marcas, identidade visual, mockups e sites.', icon: Sparkles },
  { id: 'influencer', title: 'Influencer IA', description: 'Apresentadores virtuais para marcas e produtos.', icon: Clapperboard },
  { id: 'video', title: 'Vídeos e Reels', description: 'Roteiros, vídeos curtos e produção de conteúdo.', icon: Film },
  { id: 'creative', title: 'Marketing e criativos', description: 'Campanhas, posts, carrosséis e anúncios.', icon: Megaphone },
  { id: 'proposals', title: 'Propostas e contratos', description: 'Documentos comerciais e assinatura eletrônica.', icon: FileSignature },
  { id: 'crm', title: 'CRM e financeiro', description: 'Gestão de clientes, oportunidades de venda e caixa.', icon: TrendingUp },
  { id: 'whatsapp', title: 'Atendimento e WhatsApp', description: 'Assistentes para conversar com clientes e acompanhar contatos.', icon: MessageSquare },
  { id: 'agents', title: 'Agentes e automações', description: 'Times de IA para organizar tarefas e fluxos de trabalho.', icon: Workflow },
] as const;

export function SolutionsCatalog() {
  const [open, setOpen] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const show = () => {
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
          onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus.current?.focus(); }}
        >
          <div className="shrink-0 border-b border-[var(--border)] px-5 pb-4 pt-5 sm:px-7">
            <div className="flex items-center gap-2 pr-10 text-xs font-medium text-[var(--text-2)]"><LayoutGrid size={14} /> Soluções ClauThor</div>
            <Dialog.Title className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl">Uma plataforma para criar e fazer mais</Dialog.Title>
            <Dialog.Description className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-2)]">O Estúdio de Álbuns já está disponível. Conheça as próximas soluções que estamos preparando para o seu chat.</Dialog.Description>
            <Dialog.Close aria-label="Fechar soluções" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-xl border border-[var(--border)] text-[var(--text-2)] hover:bg-[var(--surface-2)]"><X size={19} /></Dialog.Close>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-7">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SOLUTIONS_ROADMAP.map(item => {
                const active = 'available' in item && item.available;
                const Icon = item.icon;
                return (
                  <article key={item.id} className={`rounded-xl border p-4 ${active ? 'border-[#e5484d]/60 bg-[var(--surface-2)]' : 'border-[var(--border)]'}`}>
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]"><Icon size={19} strokeWidth={1.6} /></div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold">{item.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">{item.description}</p>
                        <span className={`mt-2 inline-flex items-center gap-1 text-xs font-medium ${active ? 'text-[#22c55e]' : 'text-[var(--text-2)]'}`}>{active ? <CheckCircle2 size={13} /> : <Clock size={13} />}{active ? 'Disponível agora' : 'Em breve'}</span>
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

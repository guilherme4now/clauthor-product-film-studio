import { useState } from 'react';
import { Download, Loader2, Pencil, RefreshCw } from 'lucide-react';
import type { BrandArtwork } from '@/lib/branding/brand-artwork-history';

type Props = {
  items: BrandArtwork[];
  loading: boolean;
  error: string;
  nextOffset: number | null;
  actionId: string | null;
  onLoadMore: () => void;
  onReload: () => void;
  onRetrySave: (art: BrandArtwork) => void;
  onRefresh: (art: BrandArtwork) => void;
  onEdit: (art: BrandArtwork) => void;
};

export function BrandArtworkLibrary({ items, loading, error, nextOffset, actionId, onLoadMore, onReload, onRetrySave, onRefresh, onEdit }: Props) {
  const [broken, setBroken] = useState<Record<string, string>>({});
  if (!items.length && !loading && !error && nextOffset === null) return null;
  return <section aria-label="Criações salvas" className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.025] p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-white">Minhas criações</h3>
      <button type="button" onClick={() => { setBroken({}); onReload(); }} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-medium text-white/75 hover:bg-white/5 disabled:opacity-50">
        <RefreshCw size={14} /> Atualizar
      </button>
    </div>
    {loading && <p role="status" className="text-xs text-white/70">Carregando criações…</p>}
    {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
    {items.length > 0 && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(art => {
        const unavailable = !art.url || broken[art.id] === art.url;
        const actionBusy = actionId === art.id;
        return <article key={art.id} className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-black/25">
          <div className="grid aspect-square place-items-center bg-black/30">
            {unavailable ? <div className="space-y-2 p-4 text-center">
              <p className="text-xs text-white/70">Prévia indisponível</p>
              {art.saved && <button type="button" disabled={!!actionId} onClick={() => { setBroken(previous => { const next = { ...previous }; delete next[art.id]; return next; }); onRefresh(art); }} className="min-h-11 rounded-lg border border-white/20 px-3 text-xs">Recarregar imagem</button>}
            </div> : <img src={art.url!} alt={art.instruction} loading="lazy" className="h-full w-full object-contain" onError={() => setBroken(previous => ({ ...previous, [art.id]: art.url! }))} />}
          </div>
          <div className="space-y-3 p-3">
            <p className="line-clamp-2 break-words text-sm text-white">{art.instruction}</p>
            <p className="text-xs text-white/60">{art.sourceId ? 'Versão editada' : art.engine} · {new Date(art.createdAt).toLocaleDateString('pt-BR')}</p>
            {!art.saved && <div className="space-y-2 rounded-lg border border-amber-400/30 p-2">
              <p className="text-xs text-amber-200">Imagem pronta, salvamento pendente. Salve antes de sair; não será gerada outra imagem.</p>
              <button type="button" disabled={!!actionId} onClick={() => onRetrySave(art)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-white/20 text-xs font-semibold text-white disabled:opacity-50">
                {actionBusy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Salvar sem gerar novamente
              </button>
            </div>}
            <div className="flex gap-2">
              <button type="button" disabled={!art.saved || unavailable} onClick={() => onEdit(art)} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-white px-2 text-xs font-semibold text-black disabled:opacity-40">
                <Pencil size={14} /> Editar no Canvas
              </button>
              {!unavailable && <a href={art.url!} download={`clauthor-arte-${art.id.slice(0, 8)}`} target="_blank" rel="noreferrer" aria-label="Baixar arte" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-white/20 text-white"><Download size={16} /></a>}
            </div>
          </div>
        </article>;
      })}
    </div>}
    {!items.length && !loading && !error && nextOffset !== null && <p className="text-xs text-white/60">Há mais criações nesta marca.</p>}
    {nextOffset !== null && <button type="button" onClick={onLoadMore} disabled={loading} className="min-h-11 w-full rounded-xl border border-white/20 px-3 text-xs font-semibold text-white disabled:opacity-50">Ver mais criações</button>}
  </section>;
}

import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildSimpleHead } from '@/lib/i18n/seo';
import { PREMIUM_SOCIAL_BOARDS, premiumAssetUrl } from '@/lib/branding/premium-social-directions';
import { BRANDING_SEGMENT_PROFILES } from '@/lib/branding/segment-intelligence';

export const Route = createFileRoute('/posts')({
  head: () => buildSimpleHead(
    'CLAUTHOR | Galeria de postagens',
    'Explore as artes originais do Brand, organizadas por segmento e coleção.',
  ),
  component: PostsGallery,
});

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function PostsGallery() {
  const [segment, setSegment] = useState('');
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState<{ boardKey: string; slot: number } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const segments = useMemo(() => [...new Set(PREMIUM_SOCIAL_BOARDS.map(board => board.segment))]
    .map(id => ({ id, name: BRANDING_SEGMENT_PROFILES[id].label }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), []);
  const boards = PREMIUM_SOCIAL_BOARDS.filter(board =>
    (!segment || board.segment === segment) &&
    normalize(board.title + ' ' + BRANDING_SEGMENT_PROFILES[board.segment].label).includes(normalize(query.trim())));
  const count = boards.reduce((total, board) => total + board.referenceCount, 0);
  const active = opened && PREMIUM_SOCIAL_BOARDS.find(board => board.key === opened.boardKey);
  const move = (delta: number) => {
    if (!active || !opened) return;
    setOpened({ boardKey: active.key, slot: (opened.slot + delta + active.referenceCount) % active.referenceCount });
  };

  useEffect(() => {
    if (opened && dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
    if (!opened && dialogRef.current?.open) dialogRef.current.close();
  }, [opened]);

  return (
    <main className="min-h-screen bg-[#f6f5f2] text-[#191919]">
      <header className="border-b border-black/10">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-10">
          <a href="/" className="text-xl font-black tracking-[-0.08em]">clauthor<span className="text-[#6955f5]">.</span></a>
          <a href="/" className="text-sm font-medium text-black/70 hover:text-black">Criar minha marca →</a>
        </div>
      </header>
      <div className="mx-auto max-w-[1440px] px-5 pb-20 pt-10 sm:px-10 sm:pt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-5xl font-black leading-none tracking-[-0.075em] sm:text-7xl">Artes para<br />postagens.</h1>
          <p aria-live="polite" className="text-sm text-black/60">{count} artes · {boards.length} coleções</p>
        </div>
        <div className="my-8 grid gap-3 sm:grid-cols-[1fr_320px]">
          <input type="search" aria-label="Buscar segmento ou coleção" placeholder="Buscar segmento ou coleção" value={query}
            onChange={event => setQuery(event.target.value)} className="rounded-xl border border-black/15 bg-white px-4 py-3 text-base outline-none focus:border-[#6955f5]" />
          <select aria-label="Filtrar por segmento" value={segment} onChange={event => setSegment(event.target.value)}
            className="rounded-xl border border-black/15 bg-white px-4 py-3 text-base outline-none focus:border-[#6955f5]">
            <option value="">Todos os segmentos</option>
            {segments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        {!boards.length && <p className="rounded-xl border border-black/10 p-8 text-center text-black/60">Nenhuma coleção encontrada. Experimente outro segmento.</p>}
        {boards.map(board => (
          <section key={board.key} className="mb-12" aria-label={board.title}>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-black/10 pb-3">
              <h2 className="text-2xl font-bold tracking-tight">{board.title}</h2>
              <span className="text-sm text-black/60">{board.referenceCount} artes</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: board.referenceCount }, (_, slot) => (
                <button key={slot} type="button" onClick={() => setOpened({ boardKey: board.key, slot })}
                  aria-label={`Ampliar: ${board.posts[slot]?.title || board.title}`}
                  className="group aspect-[4/5] overflow-hidden rounded-lg bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#6955f5]">
                  <img src={premiumAssetUrl(board, slot)} alt={board.posts[slot]?.title || board.title}
                    width={640} height={800} loading="lazy" decoding="async"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]" />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <dialog ref={dialogRef} onClose={() => setOpened(null)} onClick={event => { if (event.target === event.currentTarget) setOpened(null); }}
        onKeyDown={event => { if (event.key === 'ArrowLeft') move(-1); if (event.key === 'ArrowRight') move(1); }}
        className="m-auto max-h-[95dvh] w-[min(94vw,640px)] overflow-y-auto rounded-xl bg-[#181818] p-3 text-white backdrop:bg-black/85">
        {active && opened && <>
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="text-sm">{active.title} · {opened.slot + 1}/{active.referenceCount}</span>
            <button type="button" onClick={() => setOpened(null)} aria-label="Fechar arte" className="rounded px-3 py-2 hover:bg-white/15">✕</button>
          </div>
          <img src={premiumAssetUrl(active, opened.slot)} alt={active.posts[opened.slot]?.title || active.title} className="mx-auto max-h-[75dvh] w-auto rounded-md object-contain" />
          <div className="flex justify-between pt-2">
            <button type="button" onClick={() => move(-1)} className="rounded px-3 py-2 hover:bg-white/15">← Anterior</button>
            <button type="button" onClick={() => move(1)} className="rounded px-3 py-2 hover:bg-white/15">Próxima →</button>
          </div>
        </>}
      </dialog>
    </main>
  );
}

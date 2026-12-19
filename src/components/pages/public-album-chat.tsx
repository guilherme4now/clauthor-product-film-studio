import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, ArrowUp, Loader2 } from 'lucide-react';
import { InstallClauthor } from '@/components/mobile/install-clauthor';
import { LanguageSwitcher } from '@/components/landing/language-switcher';
import { useI18n } from '@/lib/i18n/provider';
import { localizedPath } from '@/lib/i18n/config';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import type { StudioAlbum } from '@/lib/studio/albums-catalog';
import { getPetCoverExamples } from '@/lib/studio/album-presentation';
import { isChristmasAlbum, isChristmasScene, scopeStudioAlbums } from '@/lib/studio/studio-surface';
import { SINGLE_ALBUM_OFFER } from '@/lib/billing/pricing-catalog';
import { classifyPublicAlbumRequest, type AlbumChatIntent } from '@/lib/studio/public-album-chat';

type Message = { role: 'user' | 'assistant'; text: string };

export function PublicAlbumChat() {
  const { locale } = useI18n();
  const home = localizedPath(locale, '/');
  const copy = locale === 'en' ? {
    about: 'About Clauthor', login: 'Log in', greeting: 'What would you like to create?',
    intro: 'Choose a photo album or tell me what you want to create. You can explore without signing in.',
    cats: ['Christmas', 'Pet', 'Baby', 'Couple', 'Products', 'All albums'],
    placeholder: 'Tell me which album you want…', send: 'Send', albums: 'Choose an album',
    pet: 'For both cats and dogs', choose: 'Explore album', loading: 'Loading albums…', error: 'Could not load the albums.',
    retry: 'Try again', empty: 'No published albums in this category yet.', all: 'See all albums',
    reply: 'Choose an album below, select the scenes and upload your own photo. Sign in only when you generate.',
    soon: 'Branding, CRM, proposals, influencer, reels and subscriptions are coming soon. You can create photo albums now.',
    price: `Your first preview is free. Unlock the full ${SINGLE_ALBUM_OFFER.postsCount}-image album for R$ ${SINGLE_ALBUM_OFFER.priceBrl} via Pix or card.`,
    note: 'Sign in when you are ready to generate your first image.',
    terms: 'Terms', privacy: 'Privacy',
  } : locale === 'es' ? {
    about: 'Conoce Clauthor', login: 'Iniciar sesión', greeting: '¿Qué quieres crear?',
    intro: 'Elige un álbum o dime qué quieres crear. Explora sin iniciar sesión.',
    cats: ['Navidad', 'Mascotas', 'Bebé', 'Pareja', 'Productos', 'Todos los álbumes'],
    placeholder: 'Dime qué álbum quieres…', send: 'Enviar', albums: 'Elige un álbum',
    pet: 'Para gatos y perros', choose: 'Explorar álbum', loading: 'Cargando álbumes…', error: 'No se pudieron cargar los álbumes.',
    retry: 'Reintentar', empty: 'Todavía no hay álbumes publicados en esta categoría.', all: 'Ver todos los álbumes',
    reply: 'Elige un álbum, selecciona las escenas y sube tu foto. Inicia sesión solo al generar.',
    soon: 'Branding, CRM, propuestas, influencer, reels y suscripciones estarán disponibles próximamente. Ya puedes crear álbumes.',
    price: `Tu primera vista previa es gratis. Desbloquea el álbum de ${SINGLE_ALBUM_OFFER.postsCount} imágenes por R$ ${SINGLE_ALBUM_OFFER.priceBrl} vía Pix o tarjeta.`,
    note: 'Inicia sesión cuando estés listo para generar tu primera imagen.',
    terms: 'Términos', privacy: 'Privacidad',
  } : {
    about: 'Conhecer o Clauthor', login: 'Entrar', greeting: 'O que você quer criar hoje?',
    intro: 'Escolha um álbum ou me conte o que quer criar. Você pode explorar sem precisar entrar.',
    cats: ['Natal', 'Pet', 'Bebê', 'Casal', 'Produtos', 'Todos os álbuns'],
    placeholder: 'Me diga qual álbum você quer criar…', send: 'Enviar', albums: 'Escolha seu álbum',
    pet: 'Serve tanto para gatos como para cachorros', choose: 'Explorar álbum', loading: 'Carregando álbuns…', error: 'Não foi possível carregar os álbuns.',
    retry: 'Tentar novamente', empty: 'Ainda não há álbuns publicados nesta categoria.', all: 'Ver todos os álbuns',
    reply: 'Escolha um álbum abaixo, selecione os cenários e envie sua foto. Você só precisa entrar na hora de gerar.',
    soon: 'Branding, CRM, propostas, influencer, reels e assinaturas chegam em breve. Por enquanto, você pode criar seus álbuns de fotos.',
    price: `Sua primeira prévia é grátis. Libere o álbum completo com ${SINGLE_ALBUM_OFFER.postsCount} imagens por R$ ${SINGLE_ALBUM_OFFER.priceBrl} no Pix ou cartão.`,
    note: 'Entre ou crie sua conta somente quando for gerar sua primeira imagem.',
    terms: 'Termos', privacy: 'Privacidade',
  };
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [albums, setAlbums] = useState<StudioAlbum[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [intent, setIntent] = useState<AlbumChatIntent>('all');
  const [input, setInput] = useState('');
  const latest = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    void fetchPublished({ data: { surface: 'estudio' } }).then(res => {
      if (!active) return;
      if (!res.ok) { setStatus('error'); return; }
      setAlbums(scopeStudioAlbums(res.albums.filter(album => album.showInEstudio), 'all'));
      setStatus('ready');
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [fetchPublished, retry]);

  const visibleAlbums = useMemo(() => {
    if (intent === 'natal') return albums.filter(album => isChristmasAlbum(album) || album.scenes.some(isChristmasScene));
    if (intent === 'all') return albums;
    return albums.filter(album => album.subjectType === intent || album.scenes.some(scene => scene.subjectType === intent));
  }, [albums, intent]);

  function send(message: string, selected?: AlbumChatIntent) {
    const value = message.trim();
    if (!value) return;
    const next = selected ?? classifyPublicAlbumRequest(value);
    const reply = next === 'price' ? copy.price : next === 'coming-soon' ? copy.soon : copy.reply;
    setMessages(previous => [...previous, { role: 'user', text: value }, { role: 'assistant', text: reply }]);
    if (next !== 'price' && next !== 'coming-soon') setIntent(next);
    setInput('');
  }

  useEffect(() => {
    if (messages.length) latest.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [messages.length]);

  const choices: AlbumChatIntent[] = ['natal', 'pet', 'bebe', 'familia', 'produto', 'all'];
  return (
    <div className="flex h-[100dvh] min-h-0 flex-col overflow-hidden bg-[#f8f7f4] text-[#171717]">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-black/5 bg-[#f8f7f4] px-4 py-3 sm:px-8" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <a href={home} aria-label="Clauthor"><img src="/Logo_clauthor_em_preto_com_ponto_vermelho.png" alt="Clauthor" className="w-24 h-auto" /></a>
        <div className="flex items-center gap-3 sm:gap-5">
          <LanguageSwitcher />
          <a href={localizedPath(locale, '/login')} className="rounded-full bg-[#171717] px-5 py-2.5 text-sm font-semibold text-white">{copy.login}</a>
        </div>
      </header>
      <main className="mx-auto min-h-0 w-full max-w-4xl flex-1 overflow-y-auto px-4 pb-8 pt-8 sm:px-8 sm:pt-14">
        <div className="flex items-center gap-2 text-sm font-semibold"><span className="h-2 w-2 rounded-full bg-[#eb404b]" /> Clauthor</div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">{copy.greeting}</h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-[#555]">{copy.intro}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {choices.map((choice, i) => <button type="button" key={choice} onClick={() => send(copy.cats[i], choice)} aria-pressed={intent === choice} className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${intent === choice ? 'border-[#171717] bg-[#171717] text-white' : 'border-[#d9d6d0] bg-white hover:border-[#eb404b]'}`}>{copy.cats[i]}</button>)}
        </div>
        <div role="log" aria-live="polite" className="mt-5 space-y-3">
          {messages.map((message, i) => <div key={i} className={`flex scroll-mt-24 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`} ref={i === messages.length - 2 ? latest : undefined}>
            <p className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] sm:text-base ${message.role === 'user' ? 'bg-[#171717] text-white' : 'border border-[#e4e1db] bg-white'}`}>{message.text}</p>
          </div>)}
        </div>
        <section className="mt-7" aria-label={copy.albums}>
          <h2 className="mb-3 text-sm font-semibold">{copy.albums}</h2>
          {status === 'loading' ? <div role="status" className="flex items-center gap-2 py-8 text-sm"><Loader2 className="animate-spin" size={18} />{copy.loading}</div>
            : status === 'error' ? <div role="alert" className="rounded-xl border p-4 text-sm">{copy.error} <button type="button" className="ml-2 underline" onClick={() => setRetry(n => n + 1)}>{copy.retry}</button></div>
            : visibleAlbums.length === 0 ? <div className="rounded-xl border p-4 text-sm">{copy.empty} <button type="button" className="ml-2 underline" onClick={() => setIntent('all')}>{copy.all}</button></div>
            : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {visibleAlbums.map(album => {
                const pets = album.subjectType === 'pet' ? getPetCoverExamples(album) : null;
                return <a className="group overflow-hidden rounded-2xl border border-[#e4e1db] bg-white transition hover:border-[#eb404b] focus-visible:outline-2 focus-visible:outline-[#eb404b]" key={album.id} href={`/album/${encodeURIComponent(album.id)}#galeria`}>
                  <div className="aspect-[4/3] overflow-hidden bg-[#eeeae4]">
                    {pets ? <div className="grid h-full grid-cols-2 gap-px"><img src={pets.cat} alt="Gato / Cat / Gato" className="h-full w-full object-cover" loading="lazy" /><img src={pets.dog} alt="Cachorro / Dog / Perro" className="h-full w-full object-cover" loading="lazy" /></div>
                      : <img src={album.coverSrc || album.scenes[0].src} alt={album.title} className="h-full w-full object-cover" loading="lazy" />}
                  </div>
                  <div className="p-3 sm:p-4"><h3 className="font-semibold leading-tight">{album.title}</h3>
                    {pets && <p className="mt-1 text-xs text-[#666]">{copy.pet}</p>}
                    <span className="mt-3 flex items-center gap-1 text-xs font-semibold group-hover:text-[#c52838] sm:text-sm">{copy.choose}<ArrowRight size={14} /></span>
                  </div>
                </a>;
              })}
            </div>}
        </section>
      </main>
      <footer className="sticky bottom-0 z-10 border-t border-black/5 bg-[#f8f7f4] px-4 pb-3 pt-3 sm:px-8" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <div className="mx-auto max-w-4xl">
          <form className="flex items-center gap-2 rounded-3xl border border-[#d9d6d0] bg-white p-2 shadow-sm focus-within:border-[#eb404b]" onSubmit={event => { event.preventDefault(); send(input); }}>
            <input aria-label={copy.placeholder} placeholder={copy.placeholder} value={input} onChange={event => setInput(event.target.value)} className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base outline-none" />
            <button aria-label={copy.send} disabled={!input.trim()} type="submit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#171717] text-white disabled:opacity-35"><ArrowUp size={20} /></button>
          </form>
          <p className="mt-2 text-center text-xs text-[#666]">{copy.note}</p>
          <nav className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-[#666]">
            <InstallClauthor />
            <a className="underline" href={home + '?pagina=institucional'}>{copy.about}</a>
            <a href={localizedPath(locale, '/termos-uso')}>{copy.terms}</a>
            <a href={localizedPath(locale, '/politica-privacidade')}>{copy.privacy}</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

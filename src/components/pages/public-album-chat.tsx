import { BrandMarkIcon } from '@/components/brand-launch/brand-mark-icon';
import '@/styles/public-workspace.css';
import { PublicChatAlbumFlow } from './public-chat-album-flow';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, ArrowUp, BookOpen, Clock, Clapperboard, FileSignature, Images, LayoutGrid, Loader2, Menu, MessageSquare, Plus, UserRound, X } from 'lucide-react';
import { useRouter } from '@/lib/next-compat/navigation';
import { InstallClauthor } from '@/components/mobile/install-clauthor';
import { LanguageSwitcher } from '@/components/landing/language-switcher';
import { useI18n } from '@/lib/i18n/provider';
import { localizedPath } from '@/lib/i18n/config';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import type { StudioAlbum } from '@/lib/studio/albums-catalog';
import { getPetCoverExamples } from '@/lib/studio/album-presentation';
import { isChristmasAlbum, isChristmasScene, scopeStudioAlbums } from '@/lib/studio/studio-surface';
import { getPublicPricingCatalog } from '@/lib/billing/plans-store.functions';
import { SINGLE_ALBUM_OFFER } from '@/lib/billing/pricing-catalog';
import { classifyPublicAlbumRequest, type AlbumChatIntent } from '@/lib/studio/public-album-chat';

type Message = { role: 'user' | 'assistant'; text: string; albumAction?: boolean };

export function PublicAlbumChat() {
  const { locale } = useI18n();
  const fetchPricing = useServerFn(getPublicPricingCatalog);
  const [publicOffer, setPublicOffer] = useState(SINGLE_ALBUM_OFFER);
  useEffect(() => { let active = true; void fetchPricing().then(res => { if (active && res.ok) setPublicOffer(res.singleAlbumOffer); }).catch(() => {}); return () => { active = false; }; }, [fetchPricing]);
  const home = localizedPath(locale, '/');
  const router = useRouter();
  const loginHref = localizedPath(locale, '/login');
  const copy = locale === 'en' ? {
    about: 'About Clauthor', login: 'Log in', greeting: 'What would you like to create?',
    intro: 'Choose a photo album or tell me what you want to create. You can explore without signing in.',
    cats: ['Christmas', 'Pet', 'Baby', 'Couple', 'Products', 'All albums'],
    placeholder: 'Tell me which album you want…', send: 'Send', albums: 'Choose an album',
    pet: 'For both cats and dogs', choose: 'Explore album', loading: 'Loading albums…', error: 'Could not load the albums.',
    retry: 'Try again', empty: 'No published albums in this category yet.', all: 'See all albums',
    reply: 'Choose an album below, select the scenes and upload your own photo. Sign in only when you generate.',
    soon: 'Branding, agents, CRM, proposals, influencer, reels and subscriptions are coming soon. You can create photo albums now.',
    price: `Your first preview is free if still available. Unlock the full ${publicOffer.postsCount}-image album for R$ ${publicOffer.priceBrl} via Pix or card.`,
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
    soon: 'Branding, agentes, CRM, propuestas, influencer, reels y suscripciones estarán disponibles próximamente. Ya puedes crear álbumes.',
    price: `Tu primera vista previa es gratis si aún está disponible. Desbloquea el álbum de ${publicOffer.postsCount} imágenes por R$ ${publicOffer.priceBrl} vía Pix o tarjeta.`,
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
    soon: 'Criar Marca, agentes, CRM, propostas, influencer, reels e assinaturas chegam em breve. Por enquanto, você pode criar seus álbuns de fotos.',
    price: `Sua primeira prévia é grátis se ainda estiver disponível. Libere o álbum completo com ${publicOffer.postsCount} imagens por R$ ${publicOffer.priceBrl} no Pix ou cartão.`,
    note: 'Entre ou crie sua conta somente quando for gerar sua primeira imagem.',
    terms: 'Termos', privacy: 'Privacidade',
  };
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [albums, setAlbums] = useState<StudioAlbum[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [intent, setIntent] = useState<AlbumChatIntent>('all');
  const [activeAlbum, setActiveAlbum] = useState<StudioAlbum | null>(null);
  const [input, setInput] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeMenuButton = useRef<HTMLButtonElement>(null);
  const mainScroll = useRef<HTMLElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const latest = useRef<HTMLDivElement>(null);

  // A returning customer opens the actual authenticated workspace, not a public landing page.
  useEffect(() => {
    let active = true;
    void import('@/lib/supabase').then(async ({ supabase }) => {
      const { data } = await supabase.auth.getSession();
      if (active && data.session) router.replace('/space?view=home');
    }).catch(() => { /* keep the safe public workspace available */ });
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    closeMenuButton.current?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMobileMenuOpen(false); menuButton.current?.focus(); }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [mobileMenuOpen]);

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
    if (intent === 'all') return [...albums].sort((a, b) => Number(b.id === 'album-natal-produtos') - Number(a.id === 'album-natal-produtos'));
    return albums.filter(album => album.subjectType === intent || album.scenes.some(scene => scene.subjectType === intent));
  }, [albums, intent]);

  const t = (pt: string, en: string, es: string) => locale === 'en' ? en : locale === 'es' ? es : pt;
  function beginAlbum() {
    if (status !== 'ready') return;
    if (visibleAlbums.length === 1) {
      setActiveAlbum(visibleAlbums[0]);
      mainScroll.current?.scrollTo({ top: 0 });
      return;
    }
    if (!visibleAlbums.length) setIntent('all');
    requestAnimationFrame(() => {
      const gallery = document.getElementById('public-chat-albums');
      gallery?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      gallery?.focus({ preventScroll: true });
    });
  }

  function send(message: string, selected?: AlbumChatIntent) {
    const value = message.trim();
    if (!value) return;
    if (!selected && /^(bora|vamos|let.s go)[! .]*$/i.test(value)) {
      setInput('');
      beginAlbum();
      return;
    }
    const next = selected ?? classifyPublicAlbumRequest(value);
    const contextualReply = next === 'pet'
      ? t('Vamos transformar a foto do seu cachorro ou gato em um ensaio. Escolha o álbum e envie uma foto nítida do seu pet.', 'Let’s turn a photo of your dog or cat into a photoshoot. Choose an album and upload a clear photo of your pet.', 'Transformemos la foto de tu perro o gato en una sesión. Elige un álbum y sube una foto nítida de tu mascota.')
      : next === 'produto'
        ? t('Vamos criar fotos de catálogo com seu produto. Escolha os cenários e envie uma foto do item que quer destacar.', 'Let’s create catalogue images with your product. Choose scenes and upload a photo of your item.', 'Creemos fotos de catálogo con tu producto. Elige escenas y sube una foto del artículo.')
        : copy.reply;
    const reply = next === 'price' ? copy.price : next === 'coming-soon' ? copy.soon : contextualReply;
    setMessages(previous => [...previous, { role: 'user', text: value }, { role: 'assistant', text: reply, albumAction: next !== 'coming-soon' }]);
    if (next !== 'price' && next !== 'coming-soon') { setActiveAlbum(null); setIntent(next); }
    setInput('');
  }

  useEffect(() => {
    if (messages.length) latest.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [messages.length]);

  const sidebar = locale === 'en' ? {
    workspace: 'Workspace', chat: 'Chat', newChat: 'New chat', albums: 'Photo albums', account: 'My account', library: 'Library', history: 'History', plans: 'Plans', branding: 'Branding', agents: 'Agents', reels: 'Reels', influencer: 'Influencer', crm: 'CRM', proposals: 'Proposals', soon: 'Coming soon', menu: 'Open menu', close: 'Close menu',
  } : locale === 'es' ? {
    workspace: 'Espacio de trabajo', chat: 'Chat', newChat: 'Nuevo chat', albums: 'Álbumes de fotos', account: 'Mi cuenta', library: 'Biblioteca', history: 'Historial', plans: 'Planes', branding: 'Branding', agents: 'Agentes', reels: 'Reels', influencer: 'Influencer', crm: 'CRM', proposals: 'Propuestas', soon: 'Próximamente', menu: 'Abrir menú', close: 'Cerrar menú',
  } : {
    workspace: 'Espaço de trabalho', chat: 'Chat', newChat: 'Novo chat', albums: 'Álbuns de fotos', account: 'Minha conta', library: 'Biblioteca', history: 'Histórico', plans: 'Planos', branding: 'Criar Marca', agents: 'Agentes', reels: 'Reels', influencer: 'Influencer IA', crm: 'CRM', proposals: 'Propostas', soon: 'Em breve', menu: 'Abrir menu', close: 'Fechar menu',
  };

  function closeMenu() {
    setMobileMenuOpen(false);
    menuButton.current?.focus();
  }

  function resetChat() {
    setMessages([]);
    setActiveAlbum(null);
    setIntent('all');
    setInput('');
    setMobileMenuOpen(false);
    mainScroll.current?.scrollTo({ top: 0 });
    composer.current?.focus();
  }

  const soonItems = [
    { label: sidebar.library, icon: BookOpen }, { label: sidebar.history, icon: Clock },
    { label: sidebar.branding, icon: BrandMarkIcon }, { label: sidebar.influencer, icon: Clapperboard },
    { label: sidebar.agents, icon: LayoutGrid }, { label: sidebar.reels, icon: Clapperboard }, { label: sidebar.crm, icon: LayoutGrid },
    { label: sidebar.proposals, icon: FileSignature }, { label: sidebar.plans, icon: LayoutGrid },
  ];

  const choices: AlbumChatIntent[] = ['natal', 'pet', 'bebe', 'familia', 'produto', 'all'];
  return (
    <div className="cl-public-workspace flex h-[100dvh] min-h-0 overflow-hidden bg-[var(--pw-bg)] text-[var(--pw-text)]">
      {mobileMenuOpen && <button type="button" aria-label={sidebar.close} onClick={closeMenu} className="fixed inset-0 z-30 bg-black/35 lg:hidden" />}
      <aside id="public-workspace-menu" aria-label={sidebar.workspace} className={`fixed inset-y-0 left-0 z-40 w-[270px] max-w-[85vw] shrink-0 flex-col border-r border-[var(--pw-border)] bg-[var(--pw-sidebar)] p-4 lg:static lg:z-auto lg:max-w-none ${mobileMenuOpen ? 'flex' : 'hidden lg:flex'}`} style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
        <div className="mb-7 flex items-center justify-between gap-3 px-1">
          <a href={home} aria-label="Clauthor"><img src="/Clauthor_Logo_with_Red_Dot.png" alt="Clauthor" className="h-auto w-28" /></a>
          <button ref={closeMenuButton} type="button" onClick={closeMenu} aria-label={sidebar.close} className="rounded-lg p-2 hover:bg-[var(--pw-surface-2)] lg:hidden"><X size={20} /></button>
        </div>
        <button type="button" onClick={resetChat} className="mb-4 flex w-full items-center justify-between rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface)] px-3 py-3 text-sm font-semibold hover:border-[#eb404b]">{sidebar.newChat}<Plus size={19} /></button>
        <nav className="cl-public-workspace-scroll min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label={sidebar.workspace}>
          <div className="mb-2 px-2 text-xs font-medium text-[var(--pw-muted)]">{sidebar.workspace}</div>
          <button type="button" onClick={resetChat} className="flex w-full items-center gap-3 rounded-lg bg-[var(--pw-surface)] px-3 py-2.5 text-left text-sm font-semibold" aria-current="page"><MessageSquare size={17} />{sidebar.chat}</button>
          <button type="button" onClick={() => { setActiveAlbum(null); setIntent('all'); setMobileMenuOpen(false); requestAnimationFrame(() => document.getElementById('public-chat-albums')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-[var(--pw-surface-2)]"><Images size={18} />{sidebar.albums}</button>
          {soonItems.map(({label, icon: Icon}) => <div key={label} aria-disabled="true" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--pw-muted)]"><Icon size={16} /><span className="flex-1">{label}</span><span className="text-[10px] whitespace-nowrap text-[var(--pw-muted)]">{sidebar.soon}</span></div>)}
        </nav>
        <div className="mt-4 space-y-2 border-t border-[var(--pw-border)] pt-4">
          <a href={loginHref} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-[var(--pw-surface-2)]"><UserRound size={18} />{sidebar.account}</a>
          <a href={loginHref} className="flex justify-center rounded-xl bg-[var(--pw-text)] px-3 py-3 text-sm font-semibold text-[var(--pw-bg)]">{copy.login}</a>
          <a href={home + '?pagina=institucional'} className="block px-3 py-1 text-xs text-[var(--pw-muted)] hover:underline">{copy.about}</a>
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="z-20 flex items-center justify-between gap-3 border-b border-[var(--pw-border)] bg-[var(--pw-bg)] px-4 py-3 sm:px-8" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <div className="flex items-center gap-3">
          <button ref={menuButton} type="button" onClick={() => setMobileMenuOpen(true)} aria-label={sidebar.menu} aria-expanded={mobileMenuOpen} aria-controls="public-workspace-menu" className="rounded-lg p-2 hover:bg-[var(--pw-surface-2)] lg:hidden"><Menu size={22} /></button>
          <span className="flex items-center gap-2 text-sm font-semibold"><span className="h-2 w-2 rounded-full bg-[#eb404b]" />{sidebar.chat}</span>
        </div>
        <div className="flex items-center gap-3 sm:gap-5">
          <LanguageSwitcher />
          <a href={loginHref} className="rounded-full bg-[var(--pw-text)] px-5 py-2.5 text-sm font-semibold text-[var(--pw-bg)]">{copy.login}</a>
        </div>
      </header>
      <main ref={mainScroll} className="cl-public-workspace-scroll min-h-0 w-full flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 pb-8 pt-8 sm:px-8 sm:pt-14">
        {activeAlbum ? <PublicChatAlbumFlow key={activeAlbum.id} album={activeAlbum} subjectHint={intent} onBack={() => { setActiveAlbum(null); requestAnimationFrame(() => document.getElementById('public-chat-albums')?.scrollIntoView({ block: 'start' })); }} /> : <>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">{copy.greeting}</h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-[var(--pw-muted)]">{copy.intro}</p>
        <div className="mt-6 rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <Images className="mt-1 shrink-0 text-[#eb404b]" size={24} />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold tracking-tight">{t('Transforme uma foto em um álbum','Turn one photo into an album','Transforma una foto en un álbum')}</h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--pw-muted)]">{t('Escolha o estilo, envie sua foto e veja o resultado antes de decidir se quer comprar.','Choose a style, upload your photo and see the result before deciding whether to buy.','Elige un estilo, sube tu foto y ve el resultado antes de decidir si compras.')}</p>
              <p className="mt-3 text-sm font-medium">{t('1ª prévia grátis, se disponível','Free first preview, if available','Primera vista previa gratis, si está disponible')}</p>
              <p className="mt-1 text-sm text-[var(--pw-muted)]">{t(`Álbum completo: ${publicOffer.postsCount} imagens por R$ ${publicOffer.priceBrl}`, `Full album: ${publicOffer.postsCount} images for R$ ${publicOffer.priceBrl}`, `Álbum completo: ${publicOffer.postsCount} imágenes por R$ ${publicOffer.priceBrl}`)}</p>
            </div>
          </div>
          <button type="button" disabled={status !== 'ready' || albums.length === 0} onClick={beginAlbum} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--pw-text)] px-4 py-3 font-semibold text-[var(--pw-bg)] hover:opacity-90 disabled:opacity-40 sm:w-auto">{t('Bora! Escolher meu álbum','Let’s go! Choose my album','¡Vamos! Elegir mi álbum')}<ArrowRight size={18} /></button>
          <p className="mt-2 text-xs text-[var(--pw-muted)]">{t('Sem cobrança ao escolher.','No charge for choosing.','Sin cobro al elegir.')}</p>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--pw-muted)]">{sidebar.soon}: {sidebar.branding} · {sidebar.influencer} · {sidebar.agents} · {sidebar.proposals}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {choices.map((choice, i) => <button type="button" key={choice} onClick={() => send(copy.cats[i], choice)} aria-pressed={intent === choice} className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${intent === choice ? 'border-[var(--pw-text)] bg-[var(--pw-text)] text-[var(--pw-bg)]' : 'border-[var(--pw-border)] bg-[var(--pw-surface)] hover:border-[#eb404b]'}`}>{copy.cats[i]}</button>)}
        </div>
        <div role="log" aria-live="polite" className="mt-5 space-y-3">
          {messages.map((message, i) => <div key={i} className={`flex scroll-mt-24 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`} ref={i === messages.length - 2 ? latest : undefined}>
            <div className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%] sm:text-base ${message.role === 'user' ? 'bg-[var(--pw-text)] text-[var(--pw-bg)]' : 'border border-[var(--pw-border)] bg-[var(--pw-surface)]'}`}>{message.text}{message.albumAction && i === messages.length - 1 && <button type="button" disabled={status !== 'ready' || !albums.length} onClick={beginAlbum} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--pw-text)] px-4 py-2 font-semibold text-[var(--pw-bg)] disabled:opacity-40 sm:w-auto">{t('Bora! Continuar', 'Let’s go! Continue', '¡Vamos! Continuar')}<ArrowRight size={16} /></button>}</div>
          </div>)}
        </div>
        <section id="public-chat-albums" tabIndex={-1} className="mt-7 scroll-mt-4 outline-none" aria-label={copy.albums}>
          <h2 className="mb-3 text-sm font-semibold">{copy.albums}</h2>
          {status === 'loading' ? <div role="status" className="flex items-center gap-2 py-8 text-sm"><Loader2 className="animate-spin" size={18} />{copy.loading}</div>
            : status === 'error' ? <div role="alert" className="rounded-xl border p-4 text-sm">{copy.error} <button type="button" className="ml-2 underline" onClick={() => setRetry(n => n + 1)}>{copy.retry}</button></div>
            : visibleAlbums.length === 0 ? <div className="rounded-xl border p-4 text-sm">{copy.empty} <button type="button" className="ml-2 underline" onClick={() => setIntent('all')}>{copy.all}</button></div>
            : <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:grid-cols-3 sm:gap-4">
              {visibleAlbums.map(album => {
                const pets = album.subjectType === 'pet' ? getPetCoverExamples(album) : null;
                return <button type="button" className="group text-left overflow-hidden rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] transition hover:border-[#eb404b] focus-visible:outline-2 focus-visible:outline-[#eb404b]" key={album.id} onClick={() => { setActiveAlbum(album); mainScroll.current?.scrollTo({ top: 0 }); }}>
                  <div className="aspect-[4/3] overflow-hidden bg-[var(--pw-surface-2)]">
                    {pets ? <div className="grid h-full grid-cols-2 gap-px"><img src={pets.cat} alt="Gato / Cat / Gato" className="h-full w-full object-cover" loading="lazy" /><img src={pets.dog} alt="Cachorro / Dog / Perro" className="h-full w-full object-cover" loading="lazy" /></div>
                      : <img src={album.coverSrc || album.scenes[0].src} alt={album.title} className="h-full w-full object-cover" loading="lazy" />}
                  </div>
                  <div className="p-3 sm:p-4"><h3 className="font-semibold leading-tight">{album.title}</h3>
                    {pets && <p className="mt-1 text-xs text-[var(--pw-muted)]">{copy.pet}</p>}
                    <span className="mt-3 flex items-center gap-1 text-xs font-semibold group-hover:text-[#ff686f] sm:text-sm">{copy.choose}<ArrowRight size={14} /></span>
                  </div>
                </button>;
              })}
            </div>}
        </section>
        </>}
        </div>
      </main>
      {!activeAlbum && <footer className="shrink-0 border-t border-[var(--pw-border)] bg-[var(--pw-bg)] px-4 pb-3 pt-3 sm:px-8" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="mx-auto max-w-4xl">
          <form className="flex items-center gap-2 rounded-3xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-2 focus-within:border-[#eb404b]" onSubmit={event => { event.preventDefault(); send(input); }}>
            <input ref={composer} aria-label={copy.placeholder} placeholder={copy.placeholder} value={input} onChange={event => setInput(event.target.value)} className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base outline-none" />
            <button aria-label={copy.send} disabled={!input.trim()} type="submit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--pw-text)] text-[var(--pw-bg)] disabled:opacity-35"><ArrowUp size={20} /></button>
          </form>
          <p className="mt-2 text-center text-xs text-[var(--pw-muted)]">{copy.note}</p>
          <div className="mt-2 flex justify-center text-xs text-[var(--pw-muted)]"><InstallClauthor /></div>
          <nav className="mt-2 hidden sm:flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-[var(--pw-muted)]">
            <a className="underline" href={home + '?pagina=institucional'}>{copy.about}</a>
            <a href={localizedPath(locale, '/termos-uso')}>{copy.terms}</a>
            <a href={localizedPath(locale, '/politica-privacidade')}>{copy.privacy}</a>
          </nav>
        </div>
      </footer>}
      </div>
    </div>
  );
}

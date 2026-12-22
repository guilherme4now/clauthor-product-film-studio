import { BrandMarkIcon } from '@/components/brand-launch/brand-mark-icon';
import { SolutionsCatalog, openExplore, openCreate, openAgents, requestWorkspaceAction } from '@/components/space/solutions-catalog';
import { InstallClauthor } from '@/components/mobile/install-clauthor';
import '@/styles/workspace.css';
import { useState, useEffect, useRef, useCallback, type ComponentType } from 'react';
import Link from '@/lib/next-compat/link';
import Image from '@/lib/next-compat/image';
import { usePathname, useRouter, useSearchParams } from '@/lib/next-compat/navigation';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Coins,
  Ticket,
  Settings,
  BarChart3,
  Plug,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  Bell,
  LogOut,
  User,
  ShieldCheck,
  MessageSquare,
  History,
  Megaphone,
  BrainCircuit,
  Radio,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Gauge,
  Clapperboard,
  Search,
  CircleUserRound,
  Compass,
  Images,
  MessageCircle,
  ArrowUpRight,
  Film,
  BookOpen,
  TrendingUp,
  Layers,
  Plus, FolderOpen, SquarePlus,
} from 'lucide-react';
import {
  IconDialogue,
  IconIdentityMark,
  IconOrchestStack,
} from '@/components/studio/studio-icons';
import { getWorkspaceAccess } from '@/lib/auth/tester-access.functions';
import { ALBUM_LAUNCH_MESSAGE } from '@/lib/billing/album-only-access';
import { useServerFn } from '@tanstack/react-start';
import { ThemeToggle } from './theme-toggle';
import { TokenLimitGate } from './space/token-limit-modal';
import { supabase } from '@/lib/supabase';
import { listUserNotifications, markUserNotificationRead } from '@/lib/space/user-panel.functions';

type NavItem = {
  label: string;
  href: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  badge?: string;
  roles?: string[];
  comingSoon?: boolean;
};

const adminNav: NavItem[] = [
  { label: 'Painel', href: '/admin', icon: LayoutDashboard },
  { label: 'Crescimento & Retenção', href: '/admin?tab=growth', icon: TrendingUp },
  { label: 'Clientes', href: '/admin?tab=accounts', icon: Users },
  { label: 'Tokens & Créditos', href: '/admin?tab=tokens', icon: Gauge },
  { label: 'Produção & Canais', href: '/admin?tab=production', icon: Clapperboard },
  { label: 'Álbuns & Estúdio', href: '/admin?tab=albums', icon: Images },
  { label: 'Branding & Artes', href: '/admin?tab=branding_studio', icon: BrandMarkIcon },
  { label: 'Referências & Grades', href: '/admin?tab=references', icon: Layers },
  { label: 'Agentes & Times', href: '/admin?tab=times', icon: CircleUserRound },
  { label: 'Configurações do site', href: '/admin?tab=site_settings', icon: Settings },
  { label: 'APIs', href: '/admin?tab=apis', icon: Plug },
  { label: 'Suporte', href: '/admin?tab=support', icon: Ticket },
  { label: 'Monitoramento', href: '/admin?tab=monitoring', icon: Radio },
  { label: 'Auditoria', href: '/admin?tab=audit', icon: ShieldCheck },
  { label: 'Assistente IA', href: '/admin?tab=assistant', icon: BrainCircuit },
];

const userNav: NavItem[] = [
  { label: 'Conta', href: '/space?view=account', icon: IconIdentityMark },
];

const SIDEBAR_NEWS = [
  {
    tag: 'NOVIDADE',
    title: 'Criar Marca (1 clique)',
    desc: 'Jogue sua ideia no chat: nomes, domínios, INPI, logo SVG, mockups e site.',
    href: '/space?view=brand-launch',
    thumb: '/images/gallery/Embalagem_Funko_Casal_Natalino.webp',
  },
  {
    tag: 'VENDAS & ERP',
    title: 'CRM & Financeiro',
    desc: 'Funil Kanban e caixa direto no chat; ao ativar no Pix, cria sua página dedicada.',
    href: '/space?view=crm-erp',
    thumb: '/images/gallery/Embalagem_Funko_Casal_Natalino.webp',
  },
  {
    tag: 'NATAL',
    title: 'Álbum de Natal',
    desc: 'Cenários exclusivos 2K para substituir pela sua foto em 1 clique.',
    href: '/space?view=studio&album=album-natal-produtos',
    thumb: '/images/christmas/natal-produto-globo-cristal-neve.jpg',
  },
  {
    tag: 'PETS',
    title: 'Álbum de Pets',
    desc: 'Seu gato ou cachorro em cenários exclusivos de estúdio.',
    href: '/space?view=studio&album=album-pets',
    thumb: '/images/pets/pet-bengalas-neve-cachorro.jpg',
  },
  {
    tag: 'BEBÊS',
    title: 'Bebê · Meu Primeiro Natal',
    desc: 'Ensaios infantis delicados para menino ou menina em 2K.',
    href: '/space?view=studio&album=album-natal-bebe',
    thumb: '/images/christmas/natal-bebe-negro-meu-primeiro-natal.jpg',
  },
];

function isWorkspacePath(pathname: string): boolean {
  return pathname === '/space' || pathname === '/' || pathname === '/app';
}

function getBreadcrumbs(pathname: string, view?: string, tab?: string): { label: string; href?: string }[] {
  if (pathname === '/admin') {
    const tabLabels: Record<string, string> = {
      dashboard: 'Painel',
      growth: 'Crescimento & Retenção',
      accounts: 'Clientes',
      subs: 'Clientes',
      payments: 'Clientes',
      tokens: 'Tokens & Créditos',
      production: 'Produção & Canais',
      albums: 'Álbuns & Estúdio',
      branding_studio: 'Branding & Artes',
      references: 'Referências & Grades',
      agents: 'Agentes & Times',
      times: 'Agentes & Times',
      support: 'Suporte',
      site_settings: 'Configurações do site',
      apis: 'APIs',
      audit: 'Auditoria',
      assistant: 'Assistente IA',
      monitoring: 'Monitoramento',
    };
    return [{ label: 'Admin' }, { label: tabLabels[tab ?? 'dashboard'] ?? 'Painel' }];
  }
  if (isWorkspacePath(pathname)) {
    const viewLabels: Record<string, string> = {
      home: 'Chat',
      propostas: 'Propostas & Contratos',
      'brand-launch': 'Brand Launch',
      'crm-erp': 'CRM & Financeiro',
      'ad-video': 'Time Publicitário',
      library: 'Biblioteca',
      studio: 'Estúdio de Álbuns',
      albums: 'Meus álbuns',
      creatives: 'Carrossel & Artes IA',
      agents: 'Times',
      history: 'Histórico de conversas',
      projects: 'Meus projetos',
      activity: 'Acompanhamento',
      influencer: 'Influencer IA',
      reels: 'Reels 9:16',
      explore: 'Times',
      integrations: 'Integrações',
      account: 'Conta & Brand Kit',
      briefing: 'Briefing',
      preview: 'Revisão',
      execution: 'Execução',
    };
    return [{ label: 'ClauThor' }, { label: viewLabels[view ?? 'home'] ?? 'Chat' }];
  }
  return [];
}

type NotificationItem = {
  id: string;
  title: string;
  preview: string;
  status: string;
  created_at: string;
};

function timeAgo(iso: string): string {
  const d = new Date(iso);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `${diffMin}min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD}d`;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(d);
}

export function AppShell({
  children,
  variant = 'user',
}: {
  children: React.ReactNode;
  variant?: 'admin' | 'user';
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [userName, setUserName] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [newsIndex, setNewsIndex] = useState(0);
  const profileLoaded = useRef(false);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fetchWorkspaceAccess = useServerFn(getWorkspaceAccess);
  const [albumOnly, setAlbumOnly] = useState(variant === 'user');
  const nav: NavItem[] = variant === 'admin' ? adminNav : userNav;
  useEffect(() => {
    if (variant !== 'user') return;
    let alive = true;
    let refreshVersion = 0;
    const refresh = async () => {
      const version = ++refreshVersion;
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          if (alive && version === refreshVersion) setAlbumOnly(true);
          return;
        }
        const access = await fetchWorkspaceAccess();
        if (alive && version === refreshVersion) setAlbumOnly(access.albumOnly);
      } catch { /* keep last known restriction on temporary failures */ }
    };
    void refresh();
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') { refreshVersion++; setAlbumOnly(true); }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') window.setTimeout(() => { if (alive) void refresh(); }, 0);
    });
    window.addEventListener('clauthor:credits-updated', refresh);
    return () => { alive = false; authListener.subscription.unsubscribe(); window.removeEventListener('clauthor:credits-updated', refresh); };
  }, [variant, fetchWorkspaceAccess]);
  const workspaceHref = (href: string) => variant === 'user' && (pathname === '/' || pathname === '/app') && href.startsWith('/space?') ? pathname + href.slice('/space'.length) : href;
  const browsingAlbums = searchParams.get('view') === 'studio' && (searchParams.get('albums') === '1' || searchParams.get('projects') === '1');
  const crumbs = getBreadcrumbs(pathname, browsingAlbums ? 'albums' : searchParams.get('view') ?? undefined, searchParams.get('tab') ?? undefined);

  useEffect(() => {
    const saved = localStorage.getItem('sidebar-collapsed');
    if (saved === 'true') setCollapsed(true);
  }, []);

  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    if (variant !== 'user') return;
    const timer = window.setInterval(() => {
      setNewsIndex((prev) => (prev + 1) % SIDEBAR_NEWS.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [variant]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  useEffect(() => {
    let active = true;
    const syncHeaderUser = async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      if (data.session?.user) {
        setIsSignedIn(true);
        setUserEmail(data.session.user.email || '');
        const { data: profile } = await supabase
          .from('company_profiles')
          .select('role, full_name')
          .eq('id', data.session.user.id)
          .maybeSingle();
        if (!active) return;
        setUserName(profile?.full_name || data.session.user.email?.split('@')[0] || '');
        setIsAdmin(profile?.role === 'admin');
      } else {
        setIsSignedIn(false);
        setUserEmail('');
        setUserName('');
        setIsAdmin(false);
      }
    };
    if (!profileLoaded.current) {
      profileLoaded.current = true;
      void syncHeaderUser();
    }
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      void syncHeaderUser();
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const fetchPersistentNotifs = useServerFn(listUserNotifications);
  const markPersistentNotifRead = useServerFn(markUserNotificationRead);

  const loadNotifications = useCallback(async () => {
    setNotifLoading(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) { setNotifLoading(false); return; }
      try {
        const res = await fetchPersistentNotifs();
        if (res?.ok && Array.isArray(res.notifications) && res.notifications.length > 0) {
          setNotifications(
            res.notifications.slice(0, 10).map((n) => ({
              id: n.id,
              title: n.title,
              preview: n.message,
              status: n.type === 'generation_error' ? 'error' : n.read ? 'read' : 'completed',
              created_at: n.createdAt,
            })),
          );
          setNotifLoading(false);
          return;
        }
      } catch {
        /* fallback to agent_runs below */
      }
      const userId = session.session.user.id;
      const { data, error } = await supabase
        .from('agent_runs')
        .select('id, agent_slug, status, created_at, input_preview')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(8);
      if (error) { setNotifLoading(false); return; }
      const items: NotificationItem[] = (data ?? []).map((r: Record<string, unknown>) => ({
        id: r.id as string,
        title: (r.agent_slug as string) ?? 'Agente',
        preview: ((r.input_preview as string) ?? '').slice(0, 70),
        status: r.status as string,
        created_at: r.created_at as string,
      }));
      setNotifications(items);
    } catch {
      /* ignore */
    } finally {
      setNotifLoading(false);
    }
  }, [fetchPersistentNotifs]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleNotifClick = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    setProfileOpen(false);
    if (next) void loadNotifications();
  };

  const toggleCollapse = () => setCollapsed((c) => !c);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const closeMobile = () => setMobileOpen(false);

  const isActive = (href: string) => {
    if (href.includes('?')) {
      const [basePath, query] = href.split('?');
      const params = new URLSearchParams(query);
      const tab = params.get('tab');
      const view = params.get('view');
      const area = params.get('area');
      const sameSection =
        basePath === pathname || (basePath === '/space' && isWorkspacePath(pathname));
      if (sameSection) {
        if (area) {
          return (searchParams.get('view') ?? 'home') === (view ?? 'home') && searchParams.get('area') === area;
        }
        const queryKey = tab ? 'tab' : view ? 'view' : null;
        const queryVal = tab ?? view;
        if (!queryKey) return true;
        const currentVal = searchParams.get(queryKey);
        if (queryKey === 'view' && queryVal === 'home' && searchParams.get('area')) return false;
        return currentVal === queryVal || (!currentVal && queryVal === 'home');
      }
      return false;
    }
    if (variant === 'admin' && href === '/admin' && searchParams.get('tab')) return false;
    return pathname === href;
  };

  return (
    <div className={`app-shell ${variant === 'admin' ? 'is-admin' : ''}`}>
      {variant === 'user' && <SolutionsCatalog />}
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          onClick={closeMobile}
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'hsl(0 0% 0% / 0.56)',
            zIndex: 94,
          }}
          className="md:hidden"
        />
      )}

      <aside className={`app-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="app-sidebar-brand">
          <Link
            href={variant === 'admin' ? '/admin' : workspaceHref('/space?view=home')}
            style={{ display: 'flex', alignItems: 'center', gap: 10 }}
            onClick={closeMobile}
          >
            {!logoError ? (
              <>
                <span className="app-sidebar-logo-mark">
                  <Image src="/White_C_with_Red_Accent_Dot.png" alt="clauthor" width={32} height={32} priority onError={() => setLogoError(true)} />
                </span>
                <span className="app-sidebar-logo-full">
                  <Image className="app-sidebar-logo-dark" src="/Clauthor_Logo_with_Red_Dot.png" alt="clauthor" width={96} height={32} priority onError={() => setLogoError(true)} />
                  <Image className="app-sidebar-logo-light" src="/Logo_clauthor_em_preto_com_ponto_vermelho.png" alt="clauthor" width={96} height={32} />
                </span>
              </>
            ) : (
              <span className="brand-text">clauthor</span>
            )}
          </Link>
        </div>

        <nav className="app-sidebar-nav">
          <div className="app-sidebar-section-label">{variant === 'admin' ? 'Administração' : 'Espaço de trabalho'}</div>
          {variant === 'user' && (
            <>
              <Link href={workspaceHref('/space?view=home')} className={`app-sidebar-item ${isActive('/space?view=home') ? 'is-active' : ''}`} title="Chat" aria-label="Chat" aria-current={isActive('/space?view=home') ? 'page' : undefined} onClick={closeMobile}>
                <IconDialogue size={18} strokeWidth={1.5} /><span>Chat</span>
              </Link>
              <button type="button" className="app-sidebar-item app-workspace-new-chat w-full text-left" title="Novo chat" aria-label="Novo chat" onClick={() => { closeMobile(); if (isWorkspacePath(pathname)) requestWorkspaceAction('new-chat'); else router.push('/space?view=home'); }}>
                <Plus size={18} strokeWidth={1.8} /><span>Novo chat</span>
              </button>
              <button type="button" className="app-sidebar-item w-full text-left" title="Explorar" aria-label="Explorar" onClick={() => { closeMobile(); openExplore(); }}>
                <Compass size={18} strokeWidth={1.5} /><span>Explorar</span>
              </button>
              <button type="button" className="app-sidebar-item w-full text-left" title="Criar" aria-label="Criar" onClick={() => { closeMobile(); openCreate(); }}>
                <SquarePlus size={18} strokeWidth={1.5} /><span>Criar</span>
              </button>
              {albumOnly ? <button type="button" className="app-sidebar-item w-full text-left" title="Agentes de IA · Em breve" aria-label="Agentes de IA" onClick={() => { closeMobile(); openAgents(); }}>
                <IconOrchestStack size={18} strokeWidth={1.5} /><span>Agentes de IA</span>
              </button> : <Link href={workspaceHref('/space?view=agents')} className={`app-sidebar-item ${isActive('/space?view=agents') ? 'is-active' : ''}`} title="Agentes de IA" onClick={closeMobile}>
                <IconOrchestStack size={18} strokeWidth={1.5} /><span>Agentes de IA</span>
              </Link>}
              {albumOnly ? <div className="app-sidebar-item is-coming-soon" aria-disabled="true" title="Biblioteca · Em breve">
                <BookOpen size={18} strokeWidth={1.5} /><span>Biblioteca</span><span className="app-sidebar-item-badge">Em breve</span>
              </div> : <Link href={workspaceHref('/space?view=library')} className={`app-sidebar-item ${isActive('/space?view=library') ? 'is-active' : ''}`} title="Biblioteca" aria-label="Biblioteca" onClick={closeMobile}>
                <BookOpen size={18} strokeWidth={1.5} /><span>Biblioteca</span>
              </Link>}
              <button type="button" className={`app-sidebar-item w-full text-left${searchParams.get('view') === 'studio' && (searchParams.get('albums') === '1' || searchParams.get('projects') === '1') ? ' is-active' : ''}`} title="Meus álbuns" aria-label="Meus álbuns" onClick={() => { closeMobile(); if (isWorkspacePath(pathname)) requestWorkspaceAction('albums'); else router.push('/space?view=studio&albums=1'); }}>
                <Images size={18} strokeWidth={1.5} /><span>Meus álbuns</span>
              </button>
              <button type="button" className={`app-sidebar-item w-full text-left${searchParams.get('view') === 'projects' ? ' is-active' : ''}`} title="Meus projetos" aria-label="Meus projetos" onClick={() => { closeMobile(); if (isWorkspacePath(pathname)) requestWorkspaceAction('projects'); else router.push('/space?view=projects'); }}>
                <FolderOpen size={18} strokeWidth={1.5} /><span>Meus projetos</span>
              </button>
              <button type="button" className={`app-sidebar-item w-full text-left${searchParams.get('view') === 'history' ? ' is-active' : ''}`} title="Histórico de conversas" aria-label="Histórico de conversas" onClick={() => { closeMobile(); if (isWorkspacePath(pathname)) requestWorkspaceAction('history'); else router.push('/space?view=history'); }}>
                <History size={18} strokeWidth={1.5} /><span>Histórico de conversas</span>
              </button>
            </>
          )}
          {nav.map((item) => {
            const Icon = item.icon;
            const active = !item.comingSoon && item.badge !== 'Upgrade' && isActive(item.href);
            if (item.comingSoon) return (
              <div key={item.label} className="app-sidebar-item is-coming-soon" aria-disabled="true" title={`${item.label} · Em breve`}>
                <Icon size={18} strokeWidth={1.5} />
                <span>{item.label}</span>
                <span className="app-sidebar-item-badge">{item.badge}</span>
              </div>
            );
            return (
              <Link
                key={item.label}
                href={workspaceHref(item.href)}
                title={item.badge === 'Upgrade' ? `${item.label} · exige upgrade` : undefined}
                className={`app-sidebar-item ${active ? 'is-active' : ''}`}
                onClick={closeMobile}
              >
                <Icon size={18} strokeWidth={1.5} />
                <span>{item.label}</span>
                {item.badge && <span className="app-sidebar-item-badge">{item.badge}</span>}
              </Link>
            );
          })}

          {variant === 'user' && isAdmin && (
            <>
              <div className="app-sidebar-section-label">Conta</div>
              <Link
                href="/admin"
                className="app-sidebar-item"
                onClick={closeMobile}
              >
                <Settings size={18} />
                <span>Admin</span>
              </Link>
            </>
          )}
        </nav>

        {variant === 'user' && !albumOnly && (
          <div className="app-sidebar-news" aria-label="Destaques do estúdio">
            <Link href={SIDEBAR_NEWS[newsIndex].href} className="app-sidebar-news-card" onClick={closeMobile}>
              <div className="app-sidebar-news-media">
                <img
                  src={SIDEBAR_NEWS[newsIndex].thumb}
                  alt={SIDEBAR_NEWS[newsIndex].title}
                  loading="lazy"
                />
                <span className="app-sidebar-news-badge">{SIDEBAR_NEWS[newsIndex].tag}</span>
              </div>
              <div className="app-sidebar-news-body">
                <div className="app-sidebar-news-top">
                  <strong className="app-sidebar-news-title">{SIDEBAR_NEWS[newsIndex].title}</strong>
                  <ArrowUpRight size={13} className="app-sidebar-news-arrow" />
                </div>
                <p className="app-sidebar-news-desc">{SIDEBAR_NEWS[newsIndex].desc}</p>
              </div>
            </Link>
            <div className="app-sidebar-news-dots" role="tablist" aria-label="Alternar destaque">
              {SIDEBAR_NEWS.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={item.title}
                  aria-selected={idx === newsIndex}
                  className={`app-sidebar-news-dot ${idx === newsIndex ? 'is-active' : ''}`}
                  onClick={() => setNewsIndex(idx)}
                />
              ))}
            </div>
            <Link
              href="/space?view=account"
              onClick={closeMobile}
              className="app-sidebar-plan-cta"
            >
              <span>Planos &amp; Créditos</span>
              <ArrowUpRight size={12} />
            </Link>
          </div>
        )}

        {variant === "user" && !collapsed && <div className="px-3 py-2 text-xs"><InstallClauthor /></div>}
        <div className="app-sidebar-footer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <button type="button" className="app-sidebar-collapse-btn" onClick={toggleCollapse} title={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'} aria-expanded={!collapsed} aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          {variant === 'admin' && !collapsed && (
            <Link
              href="/space"
              onClick={closeMobile}
              className="ds-btn ds-btn-ghost ds-btn-sm"
              style={{ flex: 1, justifyContent: 'center', fontSize: 11, border: '1px solid var(--border)' }}
            >
              <ArrowUpRight size={13} /> Ir ao Espaço
            </Link>
          )}
        </div>
      </aside>

      <div className="app-main">
        <header className="app-header">
          <div className="app-header-left">
            <button
              type="button"
              className="app-sidebar-collapse-btn"
              style={{ width: 34, height: 34 }}
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                  setMobileOpen((v) => !v);
                } else {
                  toggleCollapse();
                }
              }}
              aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
              aria-expanded={!collapsed}
              title={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            >
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </button>
            <div className="app-header-breadcrumb" aria-label="Você está em">
              {crumbs.map((crumb, i) => (
                <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {i > 0 && <ChevronRight size={12} className="sep" />}
                  {crumb.href ? (
                    <Link href={crumb.href}>{crumb.label}</Link>
                  ) : i === crumbs.length - 1 ? (
                    <strong>{crumb.label}</strong>
                  ) : (
                    <span>{crumb.label}</span>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="app-header-right">
            <ThemeToggle />
            {variant === 'user' && !isSignedIn && (
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    const ev = new CustomEvent('clauthor:open-quick-auth', { cancelable: true });
                    window.dispatchEvent(ev);
                    if (!ev.defaultPrevented && !isWorkspacePath(pathname)) {
                      router.push('/login');
                    }
                  }
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 34,
                  padding: '0 14px',
                  borderRadius: 999,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: '#ffffff',
                  color: '#09090b',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Entrar
              </button>
            )}
            {!(variant === 'user' && !isSignedIn) && (
              <>
            <div style={{ position: 'relative' }}>
              <button className="app-header-icon-btn" onClick={handleNotifClick} aria-label="Notificações">
                <Bell size={18} />
                {notifications.length > 0 && <span className="dot" />}
              </button>
              {notifOpen && (
                <>
                  <div style={{ position: 'fixed', inset: 0, zIndex: 98 }} onClick={() => setNotifOpen(false)} />
                  <div
                    style={{
                      position: 'absolute',
                      top: 42,
                      right: 0,
                      zIndex: 99,
                      width: 'min(320px, calc(100vw - 24px))',
                      maxHeight: 420,
                      overflowY: 'auto',
                      padding: 8,
                      border: '1px solid hsl(var(--scheme-border))',
                      borderRadius: 12,
                      background: 'hsl(var(--scheme-popover))',
                      boxShadow: '0 16px 48px hsl(0 0% 0% / 0.25)',
                    }}
                  >
                    <div style={{ padding: '10px 12px', borderBottom: '1px solid hsl(var(--scheme-border))', marginBottom: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <strong style={{ fontSize: 13, color: 'hsl(var(--scheme-foreground))' }}>Notificações</strong>
                      <Link href="/space?view=activity&tab=notifications" onClick={() => setNotifOpen(false)} style={{ fontSize: 11, color: 'hsl(var(--scheme-primary))' }}>Ver tudo</Link>
                    </div>
                    {notifLoading ? (
                      <div style={{ padding: '20px 12px', display: 'flex', justifyContent: 'center' }}><LoaderCircle size={16} className="auth-spinner" style={{ color: 'hsl(var(--scheme-muted-foreground))' }} /></div>
                    ) : notifications.length === 0 ? (
                      <div style={{ padding: '20px 12px', textAlign: 'center' }}>
                        <Bell size={20} style={{ color: 'hsl(var(--scheme-muted-foreground))', marginBottom: 8 }} />
                        <p style={{ fontSize: 12, color: 'hsl(var(--scheme-muted-foreground))' }}>Nenhuma notificação ainda.</p>
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const isError = n.status === 'error';
                        const isDone = n.status === 'completed' || n.status === 'read';
                        const Icon = isError ? AlertCircle : isDone ? CheckCircle2 : LoaderCircle;
                        const color = isError ? 'hsl(var(--scheme-destructive))' : isDone ? 'hsl(var(--brand-success))' : 'hsl(var(--scheme-muted-foreground))';
                        return (
                          <Link
                            key={n.id}
                            href="/space?view=activity&tab=notifications"
                            onClick={() => {
                              setNotifOpen(false);
                              void markPersistentNotifRead({ data: { notificationId: n.id } }).catch(() => undefined);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 10,
                              padding: '10px 12px',
                              borderRadius: 8,
                              fontSize: 12,
                              color: 'hsl(var(--scheme-muted-foreground))',
                              borderBottom: '1px solid hsl(var(--scheme-border) / 0.5)',
                            }}
                          >
                            <Icon size={14} style={{ color, flexShrink: 0, marginTop: 1 }} />
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 2 }}>
                                <strong style={{ fontSize: 12, color: 'hsl(var(--scheme-foreground))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</strong>
                                <span style={{ fontSize: 10, color: 'hsl(var(--scheme-muted-foreground) / 0.7)', flexShrink: 0 }}>{timeAgo(n.created_at)}</span>
                              </div>
                              <p style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.preview || 'Sem descrição'}</p>
                            </div>
                          </Link>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
            <div style={{ position: 'relative' }}>
              <button
                className="app-header-avatar"
                onClick={() => setProfileOpen((o) => !o)}
              >
                {userName.charAt(0).toUpperCase() || 'U'}
              </button>
              {profileOpen && (
                <>
                  <div
                    style={{ position: 'fixed', inset: 0, zIndex: 98 }}
                    onClick={() => setProfileOpen(false)}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      top: 42,
                      right: 0,
                      zIndex: 99,
                      minWidth: 220,
                      padding: 8,
                      border: '1px solid hsl(var(--scheme-border))',
                      borderRadius: 12,
                      background: 'hsl(var(--scheme-popover))',
                      boxShadow: '0 16px 48px hsl(0 0% 0% / 0.2)',
                    }}
                  >
                    <div style={{ padding: '10px 12px', borderBottom: '1px solid hsl(var(--scheme-border))', marginBottom: 4 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'hsl(var(--scheme-foreground))' }}>
                        {userName}
                      </div>
                      <div style={{ fontSize: 11, color: 'hsl(var(--scheme-muted-foreground))', marginTop: 2 }}>
                        {userEmail}
                      </div>
                    </div>
                    <Link
                      href="/space?view=activity"
                      onClick={() => setProfileOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '9px 12px',
                        borderRadius: 8,
                        fontSize: 13,
                        color: 'hsl(var(--scheme-muted-foreground))',
                      }}
                      className="hover:bg-accent"
                    >
                      <BarChart3 size={15} />
                      Painel &amp; Créditos
                    </Link>
                    <Link
                      href="/space?view=activity&tab=albums"
                      onClick={() => setProfileOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '9px 12px',
                        borderRadius: 8,
                        fontSize: 13,
                        color: 'hsl(var(--scheme-muted-foreground))',
                      }}
                      className="hover:bg-accent"
                    >
                      <Images size={15} />
                      Meus Álbuns
                    </Link>
                    <Link
                      href="/space?view=account"
                      onClick={() => setProfileOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '9px 12px',
                        borderRadius: 8,
                        fontSize: 13,
                        color: 'hsl(var(--scheme-muted-foreground))',
                      }}
                      className="hover:bg-accent"
                    >
                      <User size={15} />
                      Minha conta
                    </Link>
                    {isAdmin && variant === 'user' && (
                      <Link
                        href="/admin"
                        onClick={() => setProfileOpen(false)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '9px 12px',
                          borderRadius: 8,
                          fontSize: 13,
                          color: 'hsl(var(--scheme-muted-foreground))',
                        }}
                        className="hover:bg-accent"
                      >
                        <ShieldCheck size={15} />
                        Painel Admin
                      </Link>
                    )}
                    <button
                      onClick={handleLogout}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '9px 12px',
                        borderRadius: 8,
                        fontSize: 13,
                        width: '100%',
                        textAlign: 'left',
                        color: 'hsl(var(--scheme-destructive))',
                      }}
                    >
                      <LogOut size={15} />
                      Sair
                    </button>
                  </div>
                </>
              )}
            </div>
              </>
            )}
          </div>
        </header>

        <main className="app-content">{variant === 'user' && albumOnly && !['/', '/app', '/space'].includes(pathname)
          ? <div className="ds-empty"><p>{ALBUM_LAUNCH_MESSAGE}</p><Link className="ds-btn ds-btn-primary" href={workspaceHref("/space?view=studio")}>Voltar aos meus álbuns</Link></div>
          : children}</main>
        {variant === 'user' && isSignedIn && !albumOnly && searchParams.get('view') !== 'studio' && <TokenLimitGate />}
      </div>
    </div>
  );
}


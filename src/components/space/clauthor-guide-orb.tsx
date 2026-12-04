import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Compass, Film, Gift, Play, UserCheck, X } from "lucide-react";
import { ClauthorInteractiveTour } from "./clauthor-interactive-tour";

const TOUR_SEEN_KEY = "clauthor_spotlight_tour_seen_v2";
const MISSIONS_KEY = "clauthor_user_missions_v1";

export interface ClauthorGuideOrbProps {
  currentView: string;
  companyName?: string;
  lastPrompt?: string;
  hasNiche?: boolean;
  hasSentMessage?: boolean;
  suppressAutoInvite?: boolean;
  autoStartTour?: boolean;
  onSelectView: (view: "home" | "studio" | "influencer" | "reels" | "explore" | "account") => void;
  onTrySamplePrompt?: (prompt: string) => void;
  onOpenSegment?: () => void;
}

type SquadSuggestion = {
  id: "reels" | "studio" | "influencer";
  title: string;
  badge: string;
  reason: string;
  icon: typeof Film;
};

type MissionItem = {
  id: "segment" | "chat" | "studio" | "reels";
  title: string;
  subtitle: string;
  done: boolean;
  action: () => void;
};

const VIEW_HELP: Record<string, { title: string; tip: string; steps: string[] }> = {
  home: {
    title: "Central C-Suite · Comando Único",
    tip: "Escreva o que quer vender ou criar no chat. Os agentes dividem o trabalho e entregam sem você sair da tela.",
    steps: [
      "Escolha um atalho 1-clique ou escreva livremente no chat",
      "Arraste fotos de produtos ou vídeos direto na caixa de texto",
      "Aprove cada entrega no botão de confirmação na conversa",
    ],
  },
  "ad-video": {
    title: "Vídeo Publicitário · 8 Agentes IA",
    tip: "Envie seu produto ou escolha na Biblioteca, selecione 1 ou mais presets e revise o briefing + storyboard antes de gerar.",
    steps: [
      "Suba foto do produto ou selecione um produto/marca salvo na Biblioteca",
      'Escolha presets (como Cinemático Neon Azul) ou ative "Decidir tudo automaticamente"',
      'Revise o Controle de Qualidade e clique em "Aprovar e gerar vídeo"',
    ],
  },
  library: {
    title: "Biblioteca de Conhecimento · RAG",
    tip: "Cadastre produtos, marcas, PDFs, URLs e manuais para que todos os agentes do ClauThor respondam com dados oficiais.",
    steps: [
      "Adicione documentos por upload, URL, texto ou formulário guiado",
      "Cadastre Produtos e Marcas com regras de comunicação e palavras proibidas",
      "Use a aba Busca Semântica (RAG) para auditar fontes e lacunas",
    ],
  },
  reels: {
    title: "Reels Studio · Dualidade & 9:16",
    tip: "Escolha Dualidade 50/50 ou Tela Cheia, personalize o estilo editorial e acompanhe tudo no celular ao vivo.",
    steps: [
      "Escolha a estrutura da tela e suba seus vídeos ou fotos",
      "Teste os estilos (Editorial Matte, Glass, Clean) e tags Antes/Depois",
      "Aprove o roteiro e baixe o vídeo em alta resolução",
    ],
  },
  studio: {
    title: "Pacote de Natal & Álbum no Chat",
    tip: "Selecione o formato (Reels, Stories ou Feed), suba a foto do produto e dispare todos os cenários de uma vez.",
    steps: [
      "Escolha Reels (9:16), Stories (9:16) ou Feed (4:5 / 1:1)",
      'Clique em "Enviar produto e disparar" para gerar o álbum inteiro',
      "Baixe cada arte ou o pacote completo já nos formatos certos",
    ],
  },
  influencer: {
    title: "Influencer IA · Vídeos comerciais",
    tip: "Suba a foto do seu produto, defina a persona da influenciadora e gere roteiro + vídeo real.",
    steps: [
      "Envie uma foto nítida do produto na etapa 1",
      "Personalize a influenciadora na etapa 2",
      "Aprove o roteiro e acompanhe a renderização em tempo real",
    ],
  },
  agents: {
    title: "Times de IA Especialistas",
    tip: "Explore todos os squads disponíveis e abra qualquer time diretamente dentro da sua conversa.",
    steps: [
      "Filtre por Criação & Vídeo, Vendas ou Jurídico & Gestão",
      'Clique em "Iniciar" para chamar o time no chat',
    ],
  },
  account: {
    title: "Minha Conta, Planos & Créditos",
    tip: "Gerencie seu plano, recarregue tokens ou créditos de vídeo via Stripe e ajuste sua marca.",
    steps: [
      "Confira seu saldo na Visão Geral",
      "Recarregue tokens ou créditos instantaneamente quando precisar",
    ],
  },
};

function recommendSquads(contextText: string): SquadSuggestion[] {
  const q = contextText.toLowerCase();
  const list: SquadSuggestion[] = [];

  if (
    /natal|foto|produto|ecommerce|e-commerce|loja|catalogo|catálogo|campanha|pet|familia/.test(q)
  ) {
    list.push({
      id: "studio",
      title: "Pacote de Natal & Álbum",
      badge: "NO CHAT",
      reason: "1 foto do produto dispara todos os cenários em Reels, Stories e Feed.",
      icon: Gift,
    });
  }
  if (/reel|video|vídeo|instagram|tiktok|dualidade|conteudo|conteúdo/.test(q)) {
    list.push({
      id: "reels",
      title: "Reels Studio & Dualidade",
      badge: "NOVO UX",
      reason: "Tela dividida editorial com prévia no celular ao vivo e exportação 9:16.",
      icon: Film,
    });
  }
  if (/influenc|anuncio|anúncio|venda|ugc|apresentad|comercial/.test(q)) {
    list.push({
      id: "influencer",
      title: "Time de Influencer IA",
      badge: "VÍDEO",
      reason: "Apresentadora virtual ultra-realista mostrando seu produto real.",
      icon: UserCheck,
    });
  }

  if (list.length === 0) {
    return [
      {
        id: "studio",
        title: "Pacote de Natal & Álbum",
        badge: "NO CHAT",
        reason: "1 foto do produto → álbum completo em Reels, Stories e Feed.",
        icon: Gift,
      },
      {
        id: "reels",
        title: "Reels Studio & Dualidade",
        badge: "NOVO UX",
        reason: "Dualidade 50/50 editorial com prévia ao vivo e exportação limpa.",
        icon: Film,
      },
      {
        id: "influencer",
        title: "Time de Influencer IA",
        badge: "VÍDEO",
        reason: "Roteiro + vídeo comercial com influenciadora virtual e seu produto.",
        icon: UserCheck,
      },
    ];
  }
  return list.slice(0, 3);
}

function readVisitedViews(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(MISSIONS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function ClauthorGuideOrb({
  currentView,
  companyName,
  lastPrompt = "",
  hasNiche = false,
  hasSentMessage = false,
  suppressAutoInvite = false,
  autoStartTour = false,
  onSelectView,
  onTrySamplePrompt,
  onOpenSegment,
}: ClauthorGuideOrbProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [visited, setVisited] = useState<Record<string, boolean>>(() => readVisitedViews());

  const help = VIEW_HELP[currentView] ?? VIEW_HELP.home;
  const recommendations = useMemo(
    () => recommendSquads(`${companyName || ""} ${lastPrompt}`),
    [companyName, lastPrompt],
  );

  // Track organic mission progress silently
  useEffect(() => {
    if (currentView !== "studio" && currentView !== "reels") return;
    setVisited((prev) => {
      if (prev[currentView]) return prev;
      const next = { ...prev, [currentView]: true };
      try {
        localStorage.setItem(MISSIONS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [currentView]);

  // Listen for external requests to reopen the tour (e.g. from Account Settings / Help)
  useEffect(() => {
    const onOpenTour = () => {
      setInviteVisible(false);
      setDrawerOpen(false);
      onSelectView("home");
      window.setTimeout(() => setTourActive(true), 60);
    };
    window.addEventListener("clauthor:open-tour", onOpenTour);
    return () => window.removeEventListener("clauthor:open-tour", onOpenTour);
  }, [onSelectView]);

  // First-visit tour handling: Flow A auto-starts tour on home, Flow B suppresses generic invite
  useEffect(() => {
    if (suppressAutoInvite) {
      setInviteVisible(false);
      return undefined;
    }
    try {
      if (localStorage.getItem(TOUR_SEEN_KEY) === "true") return undefined;
      if (autoStartTour && currentView === "home") {
        const timer = window.setTimeout(() => setTourActive(true), 700);
        return () => window.clearTimeout(timer);
      }
      const timer = window.setTimeout(() => setInviteVisible(true), 1500);
      return () => window.clearTimeout(timer);
    } catch {
      return undefined;
    }
  }, [suppressAutoInvite, autoStartTour, currentView]);

  const markTourSeen = (persist = true) => {
    setInviteVisible(false);
    if (!persist) return;
    try {
      localStorage.setItem(TOUR_SEEN_KEY, "true");
    } catch {
      /* ignore */
    }
  };

  const launchTour = () => {
    setInviteVisible(false);
    setDrawerOpen(false);
    onSelectView("home");
    window.setTimeout(() => setTourActive(true), 50);
  };

  const missions: MissionItem[] = [
    {
      id: "segment",
      title: "Definir segmento da marca",
      subtitle: "Personaliza roteiros e direção criativa",
      done: Boolean(hasNiche),
      action: () => {
        setDrawerOpen(false);
        if (onOpenSegment) onOpenSegment();
        else onSelectView("home");
      },
    },
    {
      id: "chat",
      title: "Enviar 1º pedido no chat",
      subtitle: "Deixe a diretoria C-Suite orquestrar",
      done: Boolean(hasSentMessage),
      action: () => {
        setDrawerOpen(false);
        onSelectView("home");
      },
    },
    {
      id: "studio",
      title: "Testar Pacote de Natal no chat",
      subtitle: "1 produto → artes em Reels, Stories e Feed",
      done: Boolean(visited.studio),
      action: () => {
        setDrawerOpen(false);
        onSelectView("studio");
      },
    },
    {
      id: "reels",
      title: "Abrir Reels Studio & Dualidade",
      subtitle: "Monte um vídeo 50/50 com prévia ao vivo",
      done: Boolean(visited.reels),
      action: () => {
        setDrawerOpen(false);
        onSelectView("reels");
      },
    },
  ];

  const completedMissions = missions.filter((m) => m.done).length;
  const missionPct = Math.round((completedMissions / missions.length) * 100);

  return (
    <>
      <ClauthorInteractiveTour
        active={tourActive}
        onClose={(completed, dontShowAgain) => {
          setTourActive(false);
          markTourSeen(Boolean(completed || dontShowAgain));
        }}
        onNavigateView={(target) => onSelectView(target)}
        onTrySamplePrompt={onTrySamplePrompt}
      />

      <div className="cguide-dock">
        {/* Minimalist Apple-style First-Visit Tour Invite */}
        {!drawerOpen && !tourActive && inviteVisible && (
          <div className="cguide-invite" role="status" aria-live="polite">
            <div className="cguide-invite-top">
              <span className="cguide-invite-badge">Tour rápido · 45s</span>
              <button
                type="button"
                className="cguide-close-mini"
                onClick={() => markTourSeen(true)}
                aria-label="Dispensar convite do tour"
              >
                <X size={12} strokeWidth={1.8} />
              </button>
            </div>
            <strong>Conheça o Chat do ClauThor</strong>
            <p>7 passos visuais para dominar times, álbuns, vídeos e sua Biblioteca.</p>
            <div className="cguide-invite-actions">
              <button type="button" className="cguide-btn-ghost" onClick={() => markTourSeen(true)}>
                Agora não
              </button>
              <button type="button" className="cguide-btn-primary" onClick={launchTour}>
                <Play size={10} fill="currentColor" /> Começar
              </button>
            </div>
          </div>
        )}

        {/* Mission Coach & Smart Guide Drawer */}
        {drawerOpen && !tourActive && (
          <aside
            className="cguide-drawer"
            role="dialog"
            aria-label="Guia interativo e missões Clauthor"
          >
            <div className="cguide-drawer-head">
              <div className="cguide-drawer-title">
                <span className="cguide-orb-dot" aria-hidden="true">
                  <Compass size={13} strokeWidth={1.7} />
                </span>
                <div>
                  <strong>{help.title}</strong>
                  <span>
                    {completedMissions} de {missions.length} concluídas
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="cguide-close-mini"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar guia"
              >
                <X size={13} strokeWidth={1.8} />
              </button>
            </div>

            <div className="cguide-drawer-body">
              {/* Primary 1-Click Interactive Spotlight Tour CTA */}
              <button type="button" className="cguide-tour-launch" onClick={launchTour}>
                <span className="cguide-tour-launch-icon">
                  <Play size={11} fill="currentColor" />
                </span>
                <div>
                  <strong>Iniciar tour interativo</strong>
                  <span>7 passos visuais direto na tela · 45s</span>
                </div>
                <ArrowRight size={14} strokeWidth={1.8} />
              </button>

              {/* Interactive Mission Progress Checklist */}
              <div className="cguide-section">
                <div className="cguide-section-head">
                  <span>JORNADA RÁPIDA</span>
                  <strong>{missionPct}%</strong>
                </div>
                <div className="cguide-progress-bar">
                  <i style={{ width: `${missionPct}%` }} />
                </div>
                <div className="cguide-mission-list">
                  {missions.map((mission) => (
                    <button
                      key={mission.id}
                      type="button"
                      className={`cguide-mission-item ${mission.done ? "is-done" : ""}`}
                      onClick={mission.action}
                    >
                      <span className="cguide-mission-check">
                        {mission.done ? <Check size={10} strokeWidth={2.4} /> : null}
                      </span>
                      <div>
                        <strong>{mission.title}</strong>
                        <span>{mission.subtitle}</span>
                      </div>
                      <ArrowRight size={12} className="cguide-mission-arrow" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Contextual Help for Current View */}
              <div className="cguide-context-box">
                <p>{help.tip}</p>
                <ol>
                  {help.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>

              {/* Quick Jump Recommendations */}
              <div className="cguide-section">
                <div className="cguide-section-head">
                  <span>ATALHOS</span>
                </div>
                <div className="cguide-rec-list">
                  {recommendations.map((rec) => {
                    const Icon = rec.icon;
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        className="cguide-rec-card"
                        onClick={() => {
                          onSelectView(rec.id);
                          setDrawerOpen(false);
                        }}
                      >
                        <span className="cguide-rec-icon">
                          <Icon size={13} strokeWidth={1.7} />
                        </span>
                        <div>
                          <div className="cguide-rec-title">
                            <strong>{rec.title}</strong>
                            <em>{rec.badge}</em>
                          </div>
                          <span>{rec.reason}</span>
                        </div>
                        <ArrowRight size={12} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                className="cguide-explore-btn"
                onClick={() => {
                  onSelectView("explore");
                  setDrawerOpen(false);
                }}
              >
                <Compass size={13} strokeWidth={1.7} /> Explorar Times de IA
              </button>
            </div>
          </aside>
        )}

        {/* Whisper-Quiet Apple-Style Minimalist Floating Guide Pill */}
        {!tourActive && (
          <button
            type="button"
            className={`cguide-trigger ${drawerOpen ? "is-open" : ""}`}
            onClick={() => {
              setInviteVisible(false);
              setDrawerOpen((v) => !v);
            }}
            aria-label="Abrir guia interativo ClauThor"
            title="Tour guiado e atalhos"
          >
            <span className="cguide-trigger-ring" aria-hidden="true">
              <svg viewBox="0 0 20 20" width="16" height="16">
                <circle
                  cx="10"
                  cy="10"
                  r="7.5"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.2"
                  strokeWidth="1.75"
                />
                <circle
                  cx="10"
                  cy="10"
                  r="7.5"
                  fill="none"
                  stroke={completedMissions >= missions.length ? "#34d399" : "currentColor"}
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeDasharray={47.12}
                  strokeDashoffset={
                    47.12 * (1 - Math.max(0.18, completedMissions / missions.length))
                  }
                  transform="rotate(-90 10 10)"
                />
              </svg>
            </span>
            <span className="cguide-trigger-label">{drawerOpen ? "Fechar" : "Tour"}</span>
          </button>
        )}
      </div>
    </>
  );
}

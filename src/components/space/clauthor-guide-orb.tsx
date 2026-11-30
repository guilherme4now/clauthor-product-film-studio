import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Film,
  Layers,
  MessageSquare,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';

const GUIDE_SEEN_KEY = 'clauthor_ai_tooltip_seen_v1';

const FIRST_VISIT_TIPS: Array<{
  agent: string;
  text: string;
  actionLabel: string;
  targetView: 'home' | 'reels' | 'studio' | 'influencer';
}> = [
  {
    agent: 'Clauthor (CEO) · Guia IA',
    text: 'Olá! Bem-vindo ao seu workspace. Aqui você escreve o que precisa e nossa diretoria C-Suite (CEO, CMO, CFO, CTO) divide e executa tudo com você.',
    actionLabel: 'Próxima dica',
    targetView: 'home',
  },
  {
    agent: 'Diretor de Vídeos · Reels & Influencer',
    text: 'Em Vídeos você cria comerciais com Influencer IA em 1 clique, Reels 9:16 com até 3 Telas e pode ativar o Piloto Automático para gerar o mês inteiro.',
    actionLabel: 'Abrir Reels Studio',
    targetView: 'reels',
  },
  {
    agent: 'Diretor Criativo · Estúdio All-in-One',
    text: 'No Estúdio você gera Carrosséis de 5 Slides, Frases de Autoridade, Artes Publicitárias em PNG 1080×1350 e Cenários 1-Clique já com o seu @.',
    actionLabel: 'Conhecer o Estúdio',
    targetView: 'studio',
  },
];

function MinimalVoiceWave() {
  return (
    <span className="inline-flex items-center gap-[2px]" aria-hidden="true">
      <span className="h-2.5 w-[2px] rounded-full bg-white animate-pulse" />
      <span className="h-3.5 w-[2px] rounded-full bg-white animate-pulse [animation-delay:150ms]" />
      <span className="h-2 w-[2px] rounded-full bg-white animate-pulse [animation-delay:300ms]" />
    </span>
  );
}

export interface ClauthorGuideOrbProps {
  currentView: string;
  companyName?: string;
  lastPrompt?: string;
  onSelectView: (view: 'home' | 'studio' | 'influencer' | 'reels' | 'explore' | 'account') => void;
}

type SquadSuggestion = {
  id: 'reels' | 'studio' | 'influencer' | 'explore';
  title: string;
  badge: string;
  reason: string;
  icon: typeof Film;
};

const VIEW_HELP: Record<string, { title: string; tip: string; steps: string[] }> = {
  home: {
    title: 'Central C-Suite · Como começar',
    tip: 'Digite seu objetivo no chat abaixo — CEO, CMO, CFO, CTO e Dir. de Arte dividem o trabalho e entregam pronto.',
    steps: [
      'Escolha um objetivo rápido ou escreva o que precisa vender/criar',
      'Acompanhe os agentes C-Suite no topo do chat em tempo real',
      'Clique no botão vermelho "Continuar" para aprovar cada entrega',
    ],
  },
  reels: {
    title: 'Reels Studio · Produção 9:16',
    tip: 'Envie suas fotos ou vídeos, escolha o layout e exporte até 20 variações prontas com sua marca.',
    steps: [
      'Suba suas mídias no passo 1',
      'Ajuste a identidade visual e o texto no chat',
      'Exporte direto em 9:16 pronto para Instagram e TikTok',
    ],
  },
  studio: {
    title: 'Estúdio Sazonal · 1 Clique',
    tip: 'Escolha um cenário pronto (Natal, Luxo, Editorial) e suba a foto do seu produto, família ou pet.',
    steps: [
      'Selecione o tipo de sujeito (Produto, Família, Bebê ou Pet)',
      'Clique em qualquer cenário pronto da galeria',
      'Baixe a imagem final mantendo luz e fidelidade do produto',
    ],
  },
  influencer: {
    title: 'Influencer IA · Vídeos com Veo',
    tip: 'Suba a foto do seu produto, defina a persona da influenciadora e gere o roteiro + vídeo real.',
    steps: [
      'Envie a foto nítida do produto na etapa 1',
      'Escolha o perfil da influenciadora na etapa 2',
      'Aprove o roteiro e acompanhe a renderização do vídeo',
    ],
  },
  explore: {
    title: 'Explorar Times & Squads',
    tip: 'Descubra os times especializados recomendados para o momento do seu negócio.',
    steps: [
      'Filtre pelo objetivo que você quer destravar hoje',
      'Veja os times com selo NEW recém-lançados',
      'Clique em "Abrir" para começar direto no chat',
    ],
  },
  account: {
    title: 'Minha Conta & Tokens',
    tip: 'Acompanhe seu plano, compre recargas de tokens/vídeos com segurança Stripe e ajuste seu perfil.',
    steps: [
      'Confira seu saldo de tokens e créditos de vídeo na Visão Geral',
      'Use o botão "Tokens & Créditos" para recarga instantânea',
      'Clique em "Mais opções" no menu para fiscal, LGPD e segurança 2FA',
    ],
  },
};

function recommendSquads(contextText: string): SquadSuggestion[] {
  const q = contextText.toLowerCase();
  const list: SquadSuggestion[] = [];

  if (/reel|video|vídeo|instagram|tiktok|conteudo|conteúdo|post/.test(q)) {
    list.push({
      id: 'reels',
      title: 'Reels Studio IA',
      badge: 'NEW',
      reason: 'Ideal pelo que você busca: gera até 20 roteiros e vídeos 9:16 com sua marca.',
      icon: Film,
    });
  }
  if (/natal|foto|produto|ecommerce|e-commerce|loja|catalogo|catálogo|campanha|pet|familia/.test(q)) {
    list.push({
      id: 'studio',
      title: 'Estúdio Sazonal 1-Clique',
      badge: 'NEW',
      reason: 'Coloca seu produto real em cenários comerciais de estúdio em segundos.',
      icon: Wand2,
    });
  }
  if (/influenc|anuncio|anúncio|venda|ugc|apresentad|comercial/.test(q)) {
    list.push({
      id: 'influencer',
      title: 'Time de Influencer IA',
      badge: 'NEW',
      reason: 'Cria influenciadora virtual apresentando seu produto real em vídeo.',
      icon: UserCheck,
    });
  }

  if (list.length === 0) {
    return [
      {
        id: 'reels',
        title: 'Reels Studio IA',
        badge: 'NEW',
        reason: 'Mais usado para criar vídeos verticais 9:16 com a cara da sua marca.',
        icon: Film,
      },
      {
        id: 'studio',
        title: 'Estúdio Sazonal 1-Clique',
        badge: 'NEW',
        reason: 'Transforme fotos simples de produto em campanhas de alto padrão.',
        icon: Wand2,
      },
      {
        id: 'influencer',
        title: 'Time de Influencer IA',
        badge: 'NEW',
        reason: 'Roteiro + vídeo comercial com influenciadora virtual apresentando seu produto.',
        icon: UserCheck,
      },
    ];
  }
  return list.slice(0, 3);
}

export function ClauthorGuideOrb({
  currentView,
  companyName,
  lastPrompt = '',
  onSelectView,
}: ClauthorGuideOrbProps) {
  const [open, setOpen] = useState(false);
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const help = VIEW_HELP[currentView] ?? VIEW_HELP.home;
  const recommendations = useMemo(
    () => recommendSquads(`${companyName || ''} ${lastPrompt}`),
    [companyName, lastPrompt],
  );

  useEffect(() => {
    try {
      if (localStorage.getItem(GUIDE_SEEN_KEY) === 'true') return;
      const timer = window.setTimeout(() => setBubbleVisible(true), 2400);
      return () => window.clearTimeout(timer);
    } catch {
      return undefined;
    }
  }, []);

  const dismissBubble = () => {
    setBubbleVisible(false);
    try {
      localStorage.setItem(GUIDE_SEEN_KEY, 'true');
    } catch {
      /* ignore */
    }
  };

  const activeTip = FIRST_VISIT_TIPS[tipIndex] ?? FIRST_VISIT_TIPS[0];

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {/* Conversational AI Agent First-Visit Tooltip */}
      {!open && bubbleVisible && (
        <div
          role="status"
          aria-live="polite"
          className="w-[min(88vw,320px)] rounded-2xl border border-white/14 bg-[#0d0d11]/95 p-3.5 text-left shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ff1a3a] to-[#b80d28] text-white">
                <MinimalVoiceWave />
              </span>
              <span className="text-[10.5px] font-semibold tracking-tight text-white">
                {activeTip.agent}
              </span>
            </div>
            <button
              type="button"
              onClick={dismissBubble}
              aria-label="Fechar dica do agente"
              className="grid h-6 w-6 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X size={12} />
            </button>
          </div>
          <p className="mt-2 m-0 text-xs leading-relaxed text-zinc-300">
            {activeTip.text}
          </p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[10px] font-medium text-zinc-500">
              Dica {tipIndex + 1} de {FIRST_VISIT_TIPS.length}
            </span>
            <div className="flex items-center gap-1.5">
              {tipIndex < FIRST_VISIT_TIPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setTipIndex((i) => i + 1)}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-black transition hover:opacity-90"
                >
                  Próxima <ArrowRight size={11} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    dismissBubble();
                    onSelectView(activeTip.targetView);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#ff1a3a] px-3 py-1 text-[11px] font-semibold text-white transition hover:brightness-110"
                >
                  {activeTip.actionLabel} <ArrowRight size={11} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {open && (
        <aside
          role="dialog"
          aria-label="Guia inteligente Clauthor"
          className="w-[min(92vw,360px)] overflow-hidden rounded-2xl border border-white/12 bg-[#0c0c0f]/95 text-foreground shadow-[0_24px_70px_rgba(0,0,0,0.65)] backdrop-blur-xl animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          {/* Minimalist Silicon-Valley Header */}
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ff1a3a] to-[#b80d28] text-white shadow-[0_0_18px_rgba(255,26,58,0.45)]">
                <MinimalVoiceWave />
              </span>
              <div className="min-w-0">
                <strong className="block truncate text-xs font-semibold tracking-tight text-white">
                  {help.title}
                </strong>
                <span className="block text-[10px] text-zinc-400">
                  Guia interativo · Sensível ao seu momento
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar guia"
              className="grid h-7 w-7 place-items-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>

          <div className="max-h-[430px] space-y-4 overflow-y-auto p-4">
            {/* Contextual Screen Explanation */}
            <div className="space-y-2 rounded-xl border border-white/8 bg-white/[0.03] p-3">
              <p className="m-0 text-xs leading-relaxed text-zinc-300">{help.tip}</p>
              <ol className="m-0 space-y-1.5 pl-4 text-[11px] text-zinc-400">
                {help.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </div>

            {/* Behavior-based Smart Recommendations */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Recomendado para você agora
                </span>
                <span className="rounded-full bg-[#ff1a3a]/15 px-2 py-0.5 text-[9px] font-bold tracking-wide text-[#ff4d67]">
                  NEW TIMES
                </span>
              </div>
              <div className="space-y-2">
                {recommendations.map((rec) => {
                  const Icon = rec.icon;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => {
                        onSelectView(rec.id);
                        setOpen(false);
                      }}
                      className="group flex w-full items-start justify-between gap-2.5 rounded-xl border border-white/8 bg-white/[0.03] p-3 text-left transition hover:border-[#ff1a3a]/50 hover:bg-white/[0.06]"
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/6 text-[#ff4d67]">
                        <Icon size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <strong className="text-xs font-semibold text-white">{rec.title}</strong>
                          <span className="rounded bg-[#ff1a3a] px-1.5 py-0.5 text-[9px] font-bold text-white">
                            {rec.badge}
                          </span>
                        </div>
                        <p className="mt-0.5 m-0 text-[11px] leading-snug text-zinc-400">{rec.reason}</p>
                      </div>
                      <ArrowRight size={14} className="mt-1 shrink-0 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Signal Crimson CTA */}
            <button
              type="button"
              onClick={() => {
                onSelectView('explore');
                setOpen(false);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff1a3a] to-[#d91230] px-4 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(255,26,58,0.32)] transition hover:brightness-110"
            >
              <Compass size={14} /> Explorar todos os times e continuar <ArrowRight size={14} />
            </button>
          </div>
        </aside>
      )}

      {/* Ultra-minimalist Floating Trigger Orb */}
      <button
        type="button"
        onClick={() => {
          setBubbleVisible(false);
          setOpen((v) => !v);
        }}
        aria-label="Abrir guia interativo Clauthor"
        title="Agente Guia IA & recomendações de times"
        className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0e0e12]/90 px-3.5 py-2.5 text-xs font-semibold text-white shadow-[0_12px_36px_rgba(0,0,0,0.5)] backdrop-blur-md transition hover:border-[#ff1a3a]/60 hover:scale-[1.03] active:scale-95"
      >
        <span className="relative grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-[#ff1a3a] to-[#b80d28] text-white">
          <MessageSquare size={12} />
          <span className="absolute -inset-0.5 rounded-full border border-[#ff1a3a]/60 animate-ping opacity-40" />
        </span>
        <span className="tracking-tight">{open ? 'Fechar guia' : 'Agente Guia'}</span>
      </button>
    </div>
  );
}

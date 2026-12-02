export type TourTargetView = 'home' | 'studio' | 'reels' | 'influencer';

export type InteractiveTourStep = {
  id: string;
  badge: string;
  agent: string;
  title: string;
  description: string;
  proTip: string;
  selector: string;
  targetView: TourTargetView;
  placement: 'right' | 'left' | 'top' | 'bottom' | 'center';
  tryActionLabel?: string;
  samplePrompt?: string;
};

export const TOUR_TITLE = 'Conheça o Chat do ClauThor';

export const INTERACTIVE_TOUR_STEPS: InteractiveTourStep[] = [
  {
    id: 'composer',
    badge: 'ETAPA 1 DE 7',
    agent: 'Chat do ClauThor',
    title: 'Converse com o ClauThor usando linguagem natural.',
    description:
      'Escreva o que você precisa como se estivesse falando com sua equipe — sem menus complicados.',
    proTip: 'Pressione Enter para enviar ou Shift+Enter para quebrar linha.',
    selector: '[data-tour="composer"]',
    targetView: 'home',
    placement: 'top',
  },
  {
    id: 'team-selector',
    badge: 'ETAPA 2 DE 7',
    agent: 'Seletor de Times',
    title: 'Escolha um time especializado ou deixe o ClauThor decidir automaticamente.',
    description:
      'Busque por publicidade, vídeos, marketing, vendas ou atendimento, ou explore os times Em alta e Recomendados.',
    proTip: 'No modo ClauThor Geral, o sistema identifica o time certo para você automaticamente.',
    selector: '[data-tour="team-selector"]',
    targetView: 'home',
    placement: 'bottom',
  },
  {
    id: 'ad-team',
    badge: 'ETAPA 3 DE 7',
    agent: 'Time Publicitário',
    title: 'Crie roteiros, campanhas e vídeos publicitários diretamente pelo Chat.',
    description:
      'Ao selecionar o Time Publicitário — ou pedir um anúncio — os agentes criam conceito, roteiro, storyboard e vídeo sem sair da conversa.',
    proTip: 'Você sempre revisa e aprova o briefing antes de iniciar a geração do vídeo.',
    selector: '[data-tour="team-selector"]',
    targetView: 'home',
    placement: 'bottom',
  },
  {
    id: 'attach-btn',
    badge: 'ETAPA 4 DE 7',
    agent: 'Anexos',
    title: 'Envie produtos, documentos, imagens, vídeos e referências.',
    description:
      'Clique no clipe ou arraste arquivos direto na conversa para o ClauThor analisar seu produto real.',
    proTip: 'Você também pode colar prints direto da área de transferência.',
    selector: '[data-tour="attach-btn"]',
    targetView: 'home',
    placement: 'top',
  },
  {
    id: 'library-btn',
    badge: 'ETAPA 5 DE 7',
    agent: 'Biblioteca',
    title: 'A Biblioteca guarda o conhecimento que alimenta o ClauThor.',
    description:
      'Cadastre produtos, marcas, documentos e referências uma única vez para que todos os times respondam com dados oficiais.',
    proTip: 'Acesse a Biblioteca pelo ícone no Chat ou no menu lateral.',
    selector: '[data-tour="library-btn"]',
    targetView: 'home',
    placement: 'top',
  },
  {
    id: 'quick-suggestions',
    badge: 'ETAPA 6 DE 7',
    agent: 'Sugestões Rápidas',
    title: 'Comece com uma sugestão ou escreva o que precisa.',
    description:
      'Use os atalhos iniciais para testar um anúncio, criar Reels ou montar uma campanha com 1 clique.',
    proTip: 'As sugestões somem automaticamente assim que sua conversa começa.',
    selector: '[data-tour="quick-suggestions"]',
    targetView: 'home',
    placement: 'top',
  },
  {
    id: 'try-ad-video',
    badge: 'ETAPA 7 DE 7',
    agent: 'Ação Prática',
    title: 'Quer experimentar? Envie uma imagem de produto e peça um vídeo publicitário.',
    description:
      'Clique abaixo para ativar o Time Publicitário agora mesmo e testar seu primeiro briefing dentro do Chat.',
    proTip: 'Você pode reabrir este tour quando quiser em Ajuda (Guia IA) ou nas Configurações da Conta.',
    selector: '[data-tour="composer"]',
    targetView: 'home',
    placement: 'top',
    tryActionLabel: 'Experimentar com o Time Publicitário',
    samplePrompt: 'Crie um vídeo publicitário cinematográfico para o meu produto com foco em conversão no Instagram.',
  },
];

export type SpotlightRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

/** Computes collision-free HUD card coordinates relative to a spotlight rectangle and viewport. */
export function computeTourCardPosition(
  rect: SpotlightRect | null,
  viewport: { width: number; height: number },
  cardSize: { width: number; height: number },
  preferred: InteractiveTourStep['placement'],
): { top: number; left: number } {
  const margin = 16;
  const gap = 18;
  const maxLeft = Math.max(margin, viewport.width - cardSize.width - margin);
  const maxTop = Math.max(margin, viewport.height - cardSize.height - margin);
  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

  if (!rect || preferred === 'center') {
    return {
      left: clamp(Math.round((viewport.width - cardSize.width) / 2), margin, maxLeft),
      top: clamp(Math.round(viewport.height - cardSize.height - 28), margin, maxTop),
    };
  }

  const centerX = rect.left + rect.width / 2 - cardSize.width / 2;
  const centerY = rect.top + rect.height / 2 - cardSize.height / 2;

  const fitsRight = rect.left + rect.width + gap + cardSize.width <= viewport.width - margin;
  const fitsLeft = rect.left - gap - cardSize.width >= margin;
  const fitsBottom = rect.top + rect.height + gap + cardSize.height <= viewport.height - margin;
  const fitsTop = rect.top - gap - cardSize.height >= margin;

  if (preferred === 'right' && fitsRight) {
    return { left: Math.round(rect.left + rect.width + gap), top: clamp(Math.round(centerY), margin, maxTop) };
  }
  if (preferred === 'left' && fitsLeft) {
    return { left: Math.round(rect.left - gap - cardSize.width), top: clamp(Math.round(centerY), margin, maxTop) };
  }
  if (preferred === 'top' && fitsTop) {
    return { left: clamp(Math.round(centerX), margin, maxLeft), top: Math.round(rect.top - gap - cardSize.height) };
  }
  if (preferred === 'bottom' && fitsBottom) {
    return { left: clamp(Math.round(centerX), margin, maxLeft), top: Math.round(rect.top + rect.height + gap) };
  }

  // Automatic fallback order
  if (fitsBottom) return { left: clamp(Math.round(centerX), margin, maxLeft), top: Math.round(rect.top + rect.height + gap) };
  if (fitsTop) return { left: clamp(Math.round(centerX), margin, maxLeft), top: Math.round(rect.top - gap - cardSize.height) };
  if (fitsRight) return { left: Math.round(rect.left + rect.width + gap), top: clamp(Math.round(centerY), margin, maxTop) };
  if (fitsLeft) return { left: Math.round(rect.left - gap - cardSize.width), top: clamp(Math.round(centerY), margin, maxTop) };

  return {
    left: clamp(Math.round((viewport.width - cardSize.width) / 2), margin, maxLeft),
    top: clamp(Math.round(viewport.height - cardSize.height - 24), margin, maxTop),
  };
}

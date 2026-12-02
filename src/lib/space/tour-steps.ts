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

export const INTERACTIVE_TOUR_STEPS: InteractiveTourStep[] = [
  {
    id: 'agents-rail',
    badge: 'PASSO 1 · DIRETORIA IA',
    agent: 'Clauthor (CEO)',
    title: 'Seu time C-Suite trabalhando ao vivo',
    description:
      'Aqui à esquerda você vê exatamente qual agente está ativo em cada entrega — CEO, Diretor Criativo, CMO, CFO e Especialistas.',
    proTip: 'Quando você abre Reels, Influencer ou Pacote de Natal, esta coluna se adapta ao time especialista daquela tarefa.',
    selector: '[data-tour="agents-rail"]',
    targetView: 'home',
    placement: 'right',
  },
  {
    id: 'composer',
    badge: 'PASSO 2 · COMANDO ÚNICO',
    agent: 'Orquestrador',
    title: 'Escreva, cole ou arraste tudo em um só chat',
    description:
      'Digite o que quer criar, cole um print ou arraste a foto do seu produto aqui. O Clauthor identifica o time certo e executa sem sair da conversa.',
    proTip: 'Experimente digitar "Quero o pacote de Natal do meu produto" ou "Crie 3 reels de dualidade".',
    selector: '[data-tour="composer"]',
    targetView: 'home',
    placement: 'top',
    tryActionLabel: 'Preencher prompt de exemplo',
    samplePrompt: 'Quero criar o Pacote de Natal completo do meu produto em formato Reels, Stories e Feed.',
  },
  {
    id: 'templates',
    badge: 'PASSO 3 · ATALHOS 1-CLIQUE',
    agent: 'Diretor de Produto',
    title: 'Comece em 1 segundo com missões prontas',
    description:
      'Sem página em branco: alterne entre Destaques, Vídeos, Criação e Finanças para disparar Reels, Pacote de Natal, Campanhas 360° ou Raio-X do CFO.',
    proTip: 'Tudo abre dentro desta mesma conversa contínua — sem janelas perdidas.',
    selector: '[data-tour="templates"]',
    targetView: 'home',
    placement: 'top',
  },
  {
    id: 'studio-pack',
    badge: 'PASSO 4 · PACOTE DE NATAL NO CHAT',
    agent: 'Designer de Natal',
    title: '1 foto do produto → Álbum inteiro em Reels, Stories ou Feed',
    description:
      'Escolha o formato (Reels 9:16, Stories 9:16 ou Feed 4:5 / 1:1), envie a foto do produto e clique em "Disparar todos os prompts" para gerar todas as artes em sequência.',
    proTip: 'Cada arte preserva seu rótulo original e pode ser baixada em qualquer formato com 1 clique.',
    selector: '[data-tour="studio-pack"]',
    targetView: 'studio',
    placement: 'center',
  },
  {
    id: 'reels-stage',
    badge: 'PASSO 5 · REELS & DUALIDADE',
    agent: 'Editor de Dualidade',
    title: 'Palco de Reels com prévia no celular ao vivo',
    description:
      'Escolha Dualidade 50/50 ou Lado a Lado, troque estilos editoriais, adicione tags Antes/Depois, inverta as telas com 1 clique e exporte em alta.',
    proTip: 'O celular à direita atualiza instantaneamente a cada ajuste — o vídeo exportado sai idêntico à prévia.',
    selector: '[data-tour="reels-stage"]',
    targetView: 'reels',
    placement: 'center',
  },
  {
    id: 'workspace-chips',
    badge: 'PASSO 6 · SALDO & CONTROLE',
    agent: 'Clauthor (CEO)',
    title: 'Acompanhe créditos, tokens e navegue com clareza',
    description:
      'Seu saldo de créditos de vídeo e uso de tokens fica sempre visível aqui no topo. Nada é cobrado ou publicado sem sua aprovação humana.',
    proTip: 'Você pode reabrir este tour ou ver suas missões a qualquer momento clicando em "Guia IA" no canto inferior direito.',
    selector: '[data-tour="workspace-chips"]',
    targetView: 'home',
    placement: 'bottom',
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

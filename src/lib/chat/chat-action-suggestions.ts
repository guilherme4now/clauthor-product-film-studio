export type ChatActionTarget =
  | "studio-natal"
  | "studio-albums"
  | "brand-launch"
  | "studio-pets"
  | "studio-pets-natal"
  | "influencer"
  | "creatives"
  | "reels"
  | "ad-video"
  | "agents"
  | "account"
  | "library"
  | "whatsapp"
  | "history"
  | "integrations"
  | "activity"
  | "support";

export interface ChatGuidedAction {
  target: ChatActionTarget;
  label: string;
  hint: string;
}

const ACTION_RULES: Array<{
  pattern: RegExp;
  action: ChatGuidedAction;
}> = [
  {
    pattern: /\b(carrossel|carrosseis|arte|artes|post visual|design|banner|criativo|criativos)\b/,
    action: {
      target: "creatives",
      label: "Abrir Carrossel & Artes IA",
      hint: "Crie slides editoriais e fotos prontas para postar",
    },
  },
  {
    pattern:
      /\b(natal|natalino|natalina)\b/,
    action: {
      target: "studio-natal",
      label: "Abrir Coleção de Natal",
      hint: "Selecione cenas da coleção especial de Natal",
    },
  },
  {
    pattern: /\b(pet|pets|cachorro|gato|cao|filhote)\b/,
    action: {
      target: "studio-pets",
      label: "Abrir Álbum de Pets",
      hint: "Seu gato ou cachorro em 10 cenários exclusivos",
    },
  },
  {
    pattern: /\b(album|albuns|foto de produto|cenario|cenarios|ensaio|bebe|casal|familia)\b/,
    action: { target: "studio-albums", label: "Escolher álbum", hint: "Escolha uma coleção publicada e envie sua foto" },
  },
  {
    pattern: /\b(logo|logotipo|logomarca|identidade visual)\b/,
    action: { target: "brand-launch", label: "Abrir Brand Studio", hint: "Crie ou refine a identidade da sua marca" },
  },
  {
    pattern: /\b(influencer|influenciadora|ugc|apresentador|apresentadora|avatar|rosto realista)\b/,
    action: {
      target: "influencer",
      label: "Abrir Influencer de IA",
      hint: "Gere foto hiper-realista 85mm ou vídeo com seu produto",
    },
  },
  {
    pattern: /\b(reels|reel|tiktok|shorts|video vertical|9:16)\b/,
    action: {
      target: "reels",
      label: "Abrir Reels 9:16",
      hint: "Roteiros, identidade visual e exportação vertical 9:16",
    },
  },
  {
    pattern: /\b(video publicitario|comercial|anuncio em video|propaganda|campanha de video)\b/,
    action: {
      target: "ad-video",
      label: "Abrir Vídeo Publicitário",
      hint: "Produza anúncios cinematográficos com seu produto",
    },
  },
  {
    pattern: /\b(whatsapp|zap|atendimento automatico|responder cliente|evolution)\b/,
    action: {
      target: "whatsapp",
      label: "Conectar WhatsApp",
      hint: "Ative seus agentes para atender no WhatsApp",
    },
  },
  {
    pattern: /\b(integracao|integracoes|conectar|gmail|crm|pipedrive|asaas|slack|notion|webhook)\b/,
    action: {
      target: "integrations",
      label: "Abrir Integrações",
      hint: "Gerencie conexões e canais integrados da sua conta",
    },
  },
  {
    pattern: /\b(acompanhamento|metricas|status dos videos|andamento|atividade)\b/,
    action: {
      target: "activity",
      label: "Abrir Acompanhamento",
      hint: "Veja vídeos gerados, WhatsApp e saldo em tempo real",
    },
  },
  {
    pattern:
      /\b(brand kit|paleta|credito|creditos|plano|pagamento|assinar|stripe)\b/,
    action: {
      target: "account",
      label: "Abrir Conta & Brand Kit",
      hint: "Salve logo/marca uma vez ou gerencie créditos e plano",
    },
  },
  {
    pattern: /\b(biblioteca|documento|base de conhecimento|memoria|subir pdf|catalogo da marca)\b/,
    action: {
      target: "library",
      label: "Abrir Biblioteca de Conhecimento",
      hint: "Salve produtos e documentos para todos os times usarem",
    },
  },
  {
    pattern: /\b(historico|anterior|anteriores|o que eu fiz|resultado antigo|conversa antiga)\b/,
    action: {
      target: "history",
      label: "Abrir Histórico",
      hint: "Veja todas as entregas, resultados e criativos salvos",
    },
  },
  {
    pattern: /\b(suporte|ajuda|erro|bug|chamado|falar com humano|atendente)\b/,
    action: {
      target: "support",
      label: "Falar com o Suporte",
      hint: "Abra um chamado direto com a equipe ClauThor",
    },
  },
  {
    pattern:
      /\b(time|times|especialista|especialistas|juridico|contrato|marketing|vendas|cfo|financeiro|seo|concorrente)\b/,
    action: {
      target: "agents",
      label: "Explorar Times de IA",
      hint: "Escolha um time pronto de especialistas para essa entrega",
    },
  },
];

const VIEW_TO_TARGET: Record<string, ChatActionTarget | undefined> = {
  studio: "studio-albums",
  "brand-launch": "brand-launch",
  influencer: "influencer",
  creatives: "creatives",
  reels: "reels",
  "ad-video": "ad-video",
  agents: "agents",
  account: "account",
  library: "library",
  history: "history",
  integrations: "integrations",
  activity: "activity",
};

/**
 * Analyzes the user request and assistant reply to surface up to 2 direct 1-click
 * navigation actions inside the chat across the entire ClauThor workspace.
 */
export function suggestChatActions(
  userMessage: string,
  assistantReply = "",
  currentView?: string,
): ChatGuidedAction[] {
  const haystack = `${userMessage || assistantReply}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const currentTarget = currentView ? VIEW_TO_TARGET[currentView] : undefined;
  if (currentView !== 'studio' && /\b(natal|natalino|natalina)\b/.test(haystack) && /\b(pet|pets|cachorro|gato|cao)\b/.test(haystack)) return [{ target: 'studio-pets-natal', label: 'Abrir Pet de Natal', hint: 'Escolha cenas de Natal para seu gato ou cachorro' }];
  const matched: ChatGuidedAction[] = [];
  const seen = new Set<ChatActionTarget>();

  for (const rule of ACTION_RULES) {
    if (rule.action.target === currentTarget || (currentView === 'studio' && rule.action.target.startsWith('studio-'))) continue;
    if (rule.pattern.test(haystack) && !seen.has(rule.action.target)) {
      seen.add(rule.action.target);
      matched.push(rule.action);
      if (matched.length >= 2) break;
    }
  }

  return matched;
}

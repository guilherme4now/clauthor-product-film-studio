export type ChatActionTarget =
  | "studio-natal"
  | "studio-pets"
  | "influencer"
  | "creatives"
  | "reels"
  | "ad-video"
  | "agents"
  | "account"
  | "library"
  | "whatsapp"
  | "history";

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
      /\b(album|albuns|natal|foto de produto|cenario|cenarios|ensaio|substituir produto|trocar fundo)\b/,
    action: {
      target: "studio-natal",
      label: "Abrir Estúdio de Álbuns",
      hint: "Suba 1 foto e aplique em cenários de estúdio prontos",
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
    pattern:
      /\b(brand kit|logo|logotipo|identidade visual|paleta|credito|creditos|plano|pagamento|assinar|stripe)\b/,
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
    pattern:
      /\b(time|times|especialista|especialistas|juridico|contrato|marketing|vendas|cfo|financeiro|seo|concorrente)\b/,
    action: {
      target: "agents",
      label: "Explorar Times de IA",
      hint: "Escolha um time pronto de especialistas para essa entrega",
    },
  },
];

/**
 * Analyzes the user request and assistant reply to surface up to 2 direct 1-click
 * navigation actions inside the chat so the user never gets lost.
 */
export function suggestChatActions(userMessage: string, assistantReply = ""): ChatGuidedAction[] {
  const haystack = `${userMessage} ${assistantReply}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const matched: ChatGuidedAction[] = [];
  const seen = new Set<ChatActionTarget>();

  for (const rule of ACTION_RULES) {
    if (rule.pattern.test(haystack) && !seen.has(rule.action.target)) {
      seen.add(rule.action.target);
      matched.push(rule.action);
      if (matched.length >= 2) break;
    }
  }

  return matched;
}

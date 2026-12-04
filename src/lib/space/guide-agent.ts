export type GuideTargetView = "home" | "studio" | "influencer" | "reels" | "explore" | "account";

export interface GuideAgentAction {
  label: string;
  targetView?: GuideTargetView;
  launchTour?: boolean;
  samplePrompt?: string;
}

export interface GuideAgentReply {
  text: string;
  steps?: string[];
  actions?: GuideAgentAction[];
  needsLiveAi?: boolean;
}

export const GUIDE_QUICK_QUESTIONS = [
  "Como faço um vídeo de alta qualidade?",
  "Como gero e baixo as 15 fotos em ZIP?",
  "Como crio uma Influencer IA?",
  "Quero fazer o tour guiado visual",
] as const;

/**
 * Instant, deterministic platform navigation & how-to mentor for the Clauthor Guide Agent.
 * Returns clear step-by-step answers with 1-click action buttons that take the user directly
 * to the right workspace screen. Sets `needsLiveAi: true` for open-ended questions.
 */
export function resolveGuideAgentAnswer(question: string, currentView = "home"): GuideAgentReply {
  const q = question.toLowerCase().trim();

  if (
    /(tour|guia visual|me mostra|mostrar tela|por onde come|estou perdido|nao sei usar|não sei usar|como funciona)/.test(
      q,
    )
  ) {
    return {
      text: "Posso te guiar passo a passo pela tela agora mesmo ou te levar direto para a ferramenta que você precisa:",
      steps: [
        "No Chat Central você digita qualquer pedido e os times de IA executam",
        "No Estúdio de Álbuns você sobe 1 foto e gera 15 criativos únicos prontos",
        "No Influencer IA e Reels Studio você cria vídeos comerciais em 9:16",
      ],
      actions: [
        { label: "Iniciar Tour Guiado (45s)", launchTour: true },
        { label: "Abrir Estúdio de Álbuns", targetView: "studio" },
        { label: "Abrir Influencer IA", targetView: "influencer" },
      ],
    };
  }

  if (
    /(vídeo|video|omni|animar|animação|animacao|comercial|filme|alta qualidade)/.test(q) &&
    !/(reel|dualidade)/.test(q)
  ) {
    return {
      text: "Você pode gerar vídeos em alta definição (motor Omni Flash 1080p) de 3 formas super simples no Clauthor:",
      steps: [
        "Animar uma foto do álbum: abra o Estúdio de Álbuns, clique na foto pronta e use 'Transformar em vídeo animado'",
        "Vídeo com Influencer IA: suba a foto do produto, aprove o roteiro e gere a apresentadora falando",
        "Vídeo Publicitário no Chat: peça no chat principal para criar um comercial do seu produto",
      ],
      actions: [
        { label: "Animar foto no Estúdio", targetView: "studio" },
        { label: "Criar vídeo com Influencer IA", targetView: "influencer" },
        {
          label: "Pedir vídeo no Chat",
          targetView: "home",
          samplePrompt: "Quero criar um vídeo publicitário de alta qualidade para o meu produto",
        },
      ],
    };
  }

  if (/(zip|baixar|download|15|álbum|album|natal|pet|foto|ampliar|popup|galeria)/.test(q)) {
    return {
      text: "Para criar, ampliar e baixar suas 15 fotos únicas em alta resolução:",
      steps: [
        "Escolha o álbum (Natal Produto, Mulher, Homem, Casal ou Pets) e o formato (Reels, Stories ou Feed)",
        "Envie 1 foto nítida e clique para gerar os 15 melhores criativos sem repetição",
        "Clique em qualquer foto para abrir o popup em tela cheia e use as setas ← → para ver todas inteiras",
        "Role até o rodapé da galeria e clique em 'Baixar todas (.ZIP)' para salvar tudo junto",
      ],
      actions: [{ label: "Ir para o Estúdio de Álbuns", targetView: "studio" }],
    };
  }

  if (/(influenc|ugc|apresentadora|avatar|persona|rosto|realismo)/.test(q)) {
    return {
      text: "Para criar uma Influencer IA ultra-realista apresentando o seu produto:",
      steps: [
        "Abra o time Influencer IA",
        "Suba uma foto nítida do seu produto (ou da pessoa de referência)",
        "Defina o perfil/fala, revise o roteiro e clique em aprovar para gerar o vídeo em alta definição",
      ],
      actions: [{ label: "Abrir Influencer IA", targetView: "influencer" }],
    };
  }

  if (/(reel|dualidade|tiktok|9:16|cortes|legenda)/.test(q)) {
    return {
      text: "No Reels Studio você monta vídeos verticais 9:16 com tela dividida (Dualidade 50/50) ou tela cheia:",
      steps: [
        "Escolha o layout (Dualidade ou Tela Cheia) e suba seus vídeos ou fotos",
        "Ajuste os roteiros, legendas e estilo editorial direto na conversa",
        "Aprove e exporte o vídeo final pronto para Instagram e TikTok",
      ],
      actions: [{ label: "Abrir Reels Studio", targetView: "reels" }],
    };
  }

  if (/(crédito|credito|token|plano|assinatura|pix|pagar|upgrade|acabou|saldo)/.test(q)) {
    return {
      text: "Seus saldos funcionam assim — sem pegadinhas:",
      steps: [
        "Tokens: usados para fotos de álbum, textos, roteiros e conversas com os agentes",
        "Créditos de Vídeo: usados para animar fotos do álbum (2 créditos) ou vídeos com Influencer IA (3 créditos)",
        "Você pode trocar de plano ou recarregar créditos avulsos em 1 clique em Minha Conta",
      ],
      actions: [{ label: "Abrir Minha Conta & Créditos", targetView: "account" }],
    };
  }

  return {
    text: `Entendi sua dúvida! Posso consultar a IA para te responder em detalhes sobre isso${currentView !== "home" ? " enquanto você continua nessa tela" : ""}, ou você pode ir direto para uma das ferramentas abaixo:`,
    needsLiveAi: true,
    actions: [
      { label: "Abrir Estúdio de Álbuns", targetView: "studio" },
      { label: "Abrir Influencer IA", targetView: "influencer" },
      { label: "Iniciar Tour Visual", launchTour: true },
    ],
  };
}

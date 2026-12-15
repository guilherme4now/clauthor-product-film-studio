export const TOKENS_PER_ALBUM_PHOTO = 50_000;
export const ALBUM_VIDEO_CREDITS_COST = 2;
export const INFLUENCER_VIDEO_CREDITS_COST = 3;

export type GlobalPlanId = "essential" | "scale" | "enterprise";

export type GlobalPlanSpec = {
  id: GlobalPlanId;
  name: string;
  studioName: string;
  tagline: string;
  monthlyPriceBrl: number;
  annualPriceBrl: number;
  tokensLimit: number;
  approxPhotos: number;
  creditsIncluded: number;
  approxAlbumVideos: number;
  approxInfluencerVideos: number;
  highlighted?: boolean;
  features: string[];
  studioFeatures: string[];
};

export const GLOBAL_PLANS: GlobalPlanSpec[] = [
  {
    id: "essential",
    name: "Essencial",
    studioName: "Álbum Essencial",
    tagline: "Para lançar sua primeira campanha com fotos de estúdio e 1 vídeo animado incluído.",
    monthlyPriceBrl: 117,
    annualPriceBrl: 94,
    tokensLimit: 1_000_000,
    approxPhotos: 20,
    creditsIncluded: 3,
    approxAlbumVideos: 1,
    approxInfluencerVideos: 1,
    features: [
      "Até 20 fotos de estúdio sem marca d'água/mês (1M tokens)",
      "1 vídeo animado em HD ou Influencer IA incluído (3 créditos)",
      "Álbuns prontos (Natal, Bebês, Família, Produtos e Pets)",
      "Exportação em Reels 9:16, Stories, Feed 4:5 e Quadrado 1:1",
      "Recarregue fotos ou vídeos extras em 1 clique quando quiser",
    ],
    studioFeatures: [
      "Até 20 fotos de estúdio em alta definição sem marca d'água",
      "1 vídeo animado em HD incluído (3 créditos de vídeo)",
      "Acesso completo aos Álbuns de Natal e Pets",
      "Download individual e pacote completo em .ZIP",
      "Adicione créditos extras de vídeo sob demanda",
    ],
  },
  {
    id: "scale",
    name: "Profissional",
    studioName: "Álbum Profissional",
    tagline:
      "O mais escolhido por marcas e lojistas para rodar múltiplas campanhas com foto e vídeo.",
    monthlyPriceBrl: 247,
    annualPriceBrl: 197,
    tokensLimit: 3_000_000,
    approxPhotos: 60,
    creditsIncluded: 9,
    approxAlbumVideos: 4,
    approxInfluencerVideos: 3,
    highlighted: true,
    features: [
      "Até 60 fotos de estúdio sem marca d'água/mês (3M tokens)",
      "Até 4 vídeos animados ou 3 Influencer IA incluídos (9 créditos)",
      "Todos os times de Criação & Vendas + Estúdio Reels & Carrossel",
      "Preservação fiel de rosto, rótulo, embalagem e identidade",
      "Integração WhatsApp & suporte prioritário",
    ],
    studioFeatures: [
      "Até 60 fotos de estúdio por ciclo sem marca d'água",
      "Até 4 vídeos animados incluídos (9 créditos de vídeo)",
      "Ideal para 3 a 4 produtos com campanha completa o mês todo",
      "Todos os formatos: Reels 9:16, Stories, Feed 4:5 e 1:1",
      "Recarga instantânea de créditos extras em 1 clique",
    ],
  },
  {
    id: "enterprise",
    name: "Agência",
    studioName: "Álbum Agência",
    tagline: "Para agências, e-commerces e operações com alto volume de produtos, fotos e vídeos.",
    monthlyPriceBrl: 597,
    annualPriceBrl: 477,
    tokensLimit: 10_000_000,
    approxPhotos: 200,
    creditsIncluded: 25,
    approxAlbumVideos: 12,
    approxInfluencerVideos: 8,
    features: [
      "Até 200 fotos de estúdio sem marca d'água/mês (10M tokens)",
      "Até 12 vídeos animados ou 8 Influencer IA incluídos (25 créditos)",
      "Times personalizados e War Room de Anúncios",
      "Atendimento dedicado, auditoria e prioridade na fila",
      "Pacotes extras com maior desconto por foto e vídeo",
    ],
    studioFeatures: [
      "Até 200 fotos de estúdio por ciclo sem marca d'água",
      "Até 12 vídeos animados incluídos (25 créditos de vídeo)",
      "Produção em escala para catálogos e múltiplos clientes",
      "Estúdio completo: Álbuns, Reels Dualidade e Influencer IA",
      "Prioridade máxima na geração e suporte dedicado",
    ],
  },
];

export const PLAN_LIMITS_BY_ID: Record<GlobalPlanId, { tokens: number; credits: number }> = {
  essential: { tokens: 1_000_000, credits: 3 },
  scale: { tokens: 3_000_000, credits: 9 },
  enterprise: { tokens: 10_000_000, credits: 25 },
};

export const CURRENCY_GUIDE = {
  "pt-BR": {
    eyebrow: "TRANSPARÊNCIA TOTAL · SEM CONFUSÃO",
    title: "Entenda a diferença entre Tokens e Créditos de Vídeo",
    tokensTitle: "Tokens (Fotos, Álbuns & Agentes)",
    tokensSummary:
      "Usados para gerar fotos de álbum, textos, roteiros, carrosséis e conversar com os times de IA.",
    tokensRate: "1 foto de álbum = 50.000 tokens · 1M tokens = até 20 fotos",
    creditsTitle: "Créditos de Vídeo (Animações & Influencer IA)",
    creditsSummary:
      "Exclusivos para transformar qualquer foto do seu álbum em vídeo animado em HD ou gravar vídeo com Influencer IA.",
    creditsRate:
      "Vídeo animado do álbum (6s HD) = 2 créditos · Influencer IA (8s com voz) = 3 créditos",
    topUpNote:
      "Todo plano já inclui créditos de vídeo para começar. Precisou de mais vídeos? Recarregue créditos avulsos em 1 clique sem mudar de plano.",
  },
  en: {
    eyebrow: "FULL TRANSPARENCY · ZERO CONFUSION",
    title: "Understand the difference between Tokens and Video Credits",
    tokensTitle: "Tokens (Photos, Albums & AI Agents)",
    tokensSummary:
      "Used to generate album photos, copy, scripts, carousels, and chat with your AI teams.",
    tokensRate: "1 album photo = 50,000 tokens · 1M tokens = up to 20 photos",
    creditsTitle: "Video Credits (Animated Videos & AI Influencer)",
    creditsSummary:
      "Dedicated to turning any album photo into an HD animated video or generating a spoken AI Influencer video.",
    creditsRate:
      "Animated album video (6s HD) = 2 credits · AI Influencer (8s w/ voice) = 3 credits",
    topUpNote:
      "Every plan already includes video credits to start. Need more videos? Top up extra video credits in 1 click without changing plans.",
  },
  es: {
    eyebrow: "TRANSPARENCIA TOTAL · SIN CONFUSIÓN",
    title: "Entiende la diferencia entre Tokens y Créditos de Video",
    tokensTitle: "Tokens (Fotos, Álbumes y Agentes IA)",
    tokensSummary:
      "Se usan para generar fotos de álbum, textos, guiones, carruseles y conversar con tus equipos de IA.",
    tokensRate: "1 foto de álbum = 50.000 tokens · 1M tokens = hasta 20 fotos",
    creditsTitle: "Créditos de Video (Animaciones e Influencer IA)",
    creditsSummary:
      "Exclusivos para animar cualquier foto de tu álbum en video HD o crear videos con Influencer IA.",
    creditsRate:
      "Video animado del álbum (6s HD) = 2 créditos · Influencer IA (8s con voz) = 3 créditos",
    topUpNote:
      "Todos los planes ya incluyen créditos de video para empezar. ¿Necesitas más videos? Recarga créditos extra en 1 clic sin cambiar de plan.",
  },
} as const;

export interface SingleAlbumOffer {
  id: string;
  postsCount: number;
  priceBrl: number;
  priceCents: number;
  installmentsCount: number;
  installmentPriceBrl: number;
  installmentLabel: string;
  paymentMethod: "pix" | "card";
  title: string;
  priceLabel: string;
  badge: string;
  description: string;
  ctaLabel: string;
  highlights: readonly string[];
}

/**
 * Configurable one-time album unlock offer (independent from monthly subscriptions).
 * Change `postsCount` or `priceBrl` here to update UI and checkout preparation in one place.
 */
export const SINGLE_ALBUM_OFFER: SingleAlbumOffer = {
  id: "single-album-15-posts",
  postsCount: 15,
  priceBrl: 50,
  priceCents: 5000,
  installmentsCount: 5,
  installmentPriceBrl: 10,
  installmentLabel: "até 5x no cartão (com juros)",
  paymentMethod: "pix",
  title: "15 postagens prontas · R$ 50 à vista",
  priceLabel: "R$ 50,00",
  badge: "R$ 3,33/foto à vista · Pix ou até 5x no cartão · Sem mensalidade",
  description:
    "Libere seu álbum completo com 15 fotos de estúdio pagando R$ 50 à vista no Pix ou parcelado em até 5x no cartão (com juros calculados pelo Mercado Pago).",
  ctaLabel: "Liberar 15 postagens · R$ 50 à vista ou até 5x",
  highlights: [
    "15 fotos prontas para postar com qualidade de estúdio",
    "Apenas R$ 3,33 por foto à vista — sem assinatura nem renovação",
    "Pix à vista (R$ 50,00) ou parcelado em até 5x no cartão pelo Mercado Pago",
    "Continue exatamente de onde parou no seu álbum",
  ],
};

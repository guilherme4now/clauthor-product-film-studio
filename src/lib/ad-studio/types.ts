import type { KnowledgeSourceCitation } from '@/lib/knowledge/types';

export type AdFormatId =
  | 'reels'
  | 'stories'
  | 'tiktok'
  | 'feed_vertical'
  | 'feed_square'
  | 'youtube_horizontal'
  | 'youtube_shorts'
  | 'custom';

export type AdFormatSpec = {
  id: AdFormatId;
  label: string;
  width: number;
  height: number;
  aspectRatio: string;
  veoAspectRatio: '9:16' | '16:9';
  safeTopPct: number;
  safeBottomPct: number;
  safeSidePct: number;
  hint: string;
};

export const AD_FORMATS: AdFormatSpec[] = [
  {
    id: 'reels',
    label: 'Reels — 1080×1920',
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    veoAspectRatio: '9:16',
    safeTopPct: 14,
    safeBottomPct: 22,
    safeSidePct: 8,
    hint: 'Instagram Reels vertical em tela cheia',
  },
  {
    id: 'stories',
    label: 'Stories — 1080×1920',
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    veoAspectRatio: '9:16',
    safeTopPct: 16,
    safeBottomPct: 24,
    safeSidePct: 8,
    hint: 'Área livre para stickers, enquetes e link',
  },
  {
    id: 'tiktok',
    label: 'TikTok — 1080×1920',
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    veoAspectRatio: '9:16',
    safeTopPct: 12,
    safeBottomPct: 26,
    safeSidePct: 14,
    hint: 'Margem direita extra para ícones de engajamento',
  },
  {
    id: 'feed_vertical',
    label: 'Feed vertical — 1080×1350',
    width: 1080,
    height: 1350,
    aspectRatio: '4:5',
    veoAspectRatio: '9:16',
    safeTopPct: 8,
    safeBottomPct: 10,
    safeSidePct: 7,
    hint: 'Alta ocupação de tela no feed do Instagram',
  },
  {
    id: 'feed_square',
    label: 'Feed quadrado — 1080×1080',
    width: 1080,
    height: 1080,
    aspectRatio: '1:1',
    veoAspectRatio: '9:16',
    safeTopPct: 8,
    safeBottomPct: 8,
    safeSidePct: 8,
    hint: 'Clássico para anúncios, vitrine e LinkedIn',
  },
  {
    id: 'youtube_horizontal',
    label: 'YouTube horizontal — 1920×1080',
    width: 1920,
    height: 1080,
    aspectRatio: '16:9',
    veoAspectRatio: '16:9',
    safeTopPct: 8,
    safeBottomPct: 14,
    safeSidePct: 6,
    hint: 'Comercial widescreen YouTube Ads e TV',
  },
  {
    id: 'youtube_shorts',
    label: 'YouTube Shorts — 1080×1920',
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    veoAspectRatio: '9:16',
    safeTopPct: 12,
    safeBottomPct: 24,
    safeSidePct: 10,
    hint: 'Vertical rápido para Shorts',
  },
  {
    id: 'custom',
    label: 'Formato personalizado',
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    veoAspectRatio: '9:16',
    safeTopPct: 10,
    safeBottomPct: 15,
    safeSidePct: 8,
    hint: 'Defina largura e altura sob medida',
  },
];

export const AD_DURATIONS = [6, 8, 10, 15, 30] as const;
export type AdDurationSeconds = (typeof AD_DURATIONS)[number];

export const AD_OBJECTIVES = [
  'vender',
  'lançar',
  'divulgar',
  'gerar reconhecimento',
  'gerar leads',
  'divulgar uma promoção',
  'aumentar visitas',
  'outro',
] as const;

export const AD_PRODUCTION_MODES = [
  'somente o produto',
  'uma pessoa',
  'um avatar',
  'um influenciador de IA',
  'narração',
  'texto na tela',
  'estilo UGC',
  'estilo cinematográfico',
] as const;

export type AdPreset = {
  id: string;
  name: string;
  tag: string;
  description: string;
  defaultFormat: AdFormatId;
  defaultDuration: AdDurationSeconds;
  cameraStyle: string;
  lightingAndPalette: string;
  editingRhythm: string;
  soundDirection: string;
  endingStyle: string;
  visualTraits: string[];
  accentColor: string;
  isReferencePreset?: boolean;
  isCustom?: boolean;
};

export const BUILTIN_AD_PRESETS: AdPreset[] = [
  {
    id: 'cinematico-neon-azul-alta-energia',
    name: 'Cinemático Neon Azul — Alta Energia',
    tag: 'REFERÊNCIA FPV · 10s',
    description:
      'Câmera FPV em alta velocidade com sensação de voo, rastros de luz azul neon, contraste com luzes quentes, glow, lens flare, partículas e fechamento heroico com produto e CTA.',
    defaultFormat: 'reels',
    defaultDuration: 10,
    cameraStyle: 'Câmera FPV dinâmica com movimentos rápidos, sensação de voo e transições contínuas sem cortes bruscos',
    lightingAndPalette: 'Contraste cinematográfico entre azul neon elétrico e luzes quentes âmbar, glow controlado, lens flare anamórfico e partículas suspensas',
    editingRhythm: 'Alta energia, cortes invisíveis em speed-ramp, impacto imediato nos primeiros 2 segundos',
    soundDirection: 'Trilha eletrônica cinematográfica pulsando em 128 BPM com whooshes de voo, risers e sub-bass no reveal do produto',
    endingStyle: 'Freeze/orbit heroico no produto original em foco nítido com logotipo da marca e CTA de impacto',
    visualTraits: [
      'Vídeo vertical 9:16',
      '~10 segundos',
      'Câmera FPV & sensação de voo',
      'Rastro de luz azul neon',
      'Contraste azul neon + luzes quentes',
      'Glow, lens flare e partículas',
      'Transições contínuas',
      'Trilha eletrônica cinematográfica',
    ],
    accentColor: '#0ea5e9',
    isReferencePreset: true,
  },
  {
    id: 'cinematografico-premium',
    name: 'Cinematográfico Premium',
    tag: 'CINEMA · 35MM',
    description: 'Estética de comercial de cinema com profundidade de campo rasa, lente anamórfica e iluminação escultural.',
    defaultFormat: 'reels',
    defaultDuration: 15,
    cameraStyle: 'Dolly suave e tracking shots em lente 50mm/85mm f/1.4 com movimento elegante',
    lightingAndPalette: 'Chiaroscuro suave, rim light recortando a silhueta do produto, tons sóbrios de alto contraste',
    editingRhythm: 'Cadência envolvente com respiro visual para valorizar textura e acabamento',
    soundDirection: 'Trilha orquestral moderna com texturas eletrônicas sutis e foley cristalino',
    endingStyle: 'Hero shot do produto em pedestal minimalista + assinatura de marca e CTA sofisticado',
    visualTraits: ['Lente anamórfica', 'Luz escultural', 'Hero shot premium'],
    accentColor: '#e11d48',
  },
  {
    id: 'comercial-de-conversao',
    name: 'Comercial de Conversão',
    tag: 'PERFORMANCE · ADS',
    description: 'Estrutura direta de alta conversão: Gancho 3s → Dor/Desejo → Demonstração do Produto → Prova → CTA irresistível.',
    defaultFormat: 'reels',
    defaultDuration: 15,
    cameraStyle: 'Enquadramento dinâmico alternando plano médio e close nítido no benefício principal',
    lightingAndPalette: 'Iluminação clara, limpa e comercial com alto contraste para leitura imediata no feed',
    editingRhythm: 'Cortes precisos a cada 2 segundos mantendo atenção máxima até o clique',
    soundDirection: 'Locução persuasiva em ritmo ágil + trilha upbeat discreta em -18 dB',
    endingStyle: 'Oferta clara, produto em destaque absoluto e CTA direto para compra',
    visualTraits: ['Hook de 3s', 'Foco em benefício', 'CTA de alta conversão'],
    accentColor: '#10b981',
  },
  {
    id: 'ugc-autentico',
    name: 'UGC Autêntico',
    tag: 'ORGÂNICO · REAL',
    description: 'Linguagem nativa de criador de conteúdo com luz natural, câmera na mão e recomendação genuína.',
    defaultFormat: 'tiktok',
    defaultDuration: 15,
    cameraStyle: 'Câmera na mão em 35mm estilo smartphone flagship, contato visual real e close espontâneo no produto',
    lightingAndPalette: 'Luz natural de janela, textura real sem aparência artificial, ambiente doméstico autêntico',
    editingRhythm: 'Cortes ágeis estilo conversa real, ritmo humano sem excessos gráficos',
    soundDirection: 'Voz conversacional próxima ao microfone, som ambiente sutil e foley real da embalagem',
    endingStyle: 'Demonstração real do produto nas mãos e convite natural no final',
    visualTraits: ['Luz natural', 'Tom conversacional', 'Alta confiança'],
    accentColor: '#f59e0b',
  },
  {
    id: 'influenciador-de-ia',
    name: 'Influenciador de IA',
    tag: 'AVATAR · VÍDEO',
    description: 'Apresentador ou influenciadora virtual alinhada ao público demonstrando e recomendando seu produto real.',
    defaultFormat: 'reels',
    defaultDuration: 10,
    cameraStyle: 'Enquadramento de busto/mãos com foco preciso no produto original segurado pelo apresentador',
    lightingAndPalette: 'Luz editorial limpa com pele natural e cores fiéis ao produto',
    editingRhythm: 'Plano contínuo envolvente com expressão facial natural e transição para detalhe do produto',
    soundDirection: 'Voz carismática sincronizada em português brasileiro natural + trilha leve',
    endingStyle: 'Apresentador apontando para o produto + CTA claro na tela',
    visualTraits: ['Persona alinhada', 'Produto real preservado', 'Fala natural'],
    accentColor: '#ec4899',
  },
  {
    id: 'lifestyle',
    name: 'Lifestyle',
    tag: 'COTIDIANO · DESEJO',
    description: 'Mostra o produto inserido na rotina aspiracional do público-alvo em cenários reais e solares.',
    defaultFormat: 'reels',
    defaultDuration: 15,
    cameraStyle: 'Movimentos fluidos em gimbal acompanhando momentos reais de uso',
    lightingAndPalette: 'Golden hour acolhedor, paleta harmônica e profundidade suave',
    editingRhythm: 'Transições orgânicas entre uso real e sorriso/satisfação',
    soundDirection: 'Trilha indie/chill calorosa com sons reais do ambiente',
    endingStyle: 'Produto integrado à cena aspiracional + slogan da marca',
    visualTraits: ['Golden hour', 'Contexto real de uso', 'Conexão emocional'],
    accentColor: '#f97316',
  },
  {
    id: 'minimalista-elegante',
    name: 'Minimalista Elegante',
    tag: 'CLEAN · DESIGN',
    description: 'Menos elementos, máxima sofisticação: fundos limpos, arquitetura de luz e tipografia refinada.',
    defaultFormat: 'feed_vertical',
    defaultDuration: 10,
    cameraStyle: 'Movimentos lentos e precisos em slider motorizado, simetria impecável',
    lightingAndPalette: 'Softbox difusa, sombras longas suaves e paleta neutra que destaca as cores reais do produto',
    editingRhythm: 'Minimalista, pausas intencionais e cortes limpos',
    soundDirection: 'Trilha ambient minimalista com toques sutis de piano/synth',
    endingStyle: 'Produto centralizado em espaço negativo amplo + marca discreta',
    visualTraits: ['Espaço negativo', 'Luz difusa', 'Tipografia limpa'],
    accentColor: '#a1a1aa',
  },
  {
    id: 'viral-redes-sociais',
    name: 'Viral para Redes Sociais',
    tag: 'RETENÇÃO · HOOK',
    description: 'Abertura disruptiva nos 2 primeiros segundos, ritmo acelerado e quebra de padrão visual para viralizar.',
    defaultFormat: 'tiktok',
    defaultDuration: 10,
    cameraStyle: 'Whip pans, zooms rápidos e ângulos inusitados que prendem o olhar imediatamente',
    lightingAndPalette: 'Cores vibrantes e contraste alto otimizado para telas de celular',
    editingRhythm: 'Cortes de 0.8s a 1.5s, ritmo crescente e loop satisfatório',
    soundDirection: 'SFX de impacto, batida moderna energética e gancho falado direto',
    endingStyle: 'Revelação satisfatória do produto + CTA para comentar/clicar',
    visualTraits: ['Quebra de padrão', 'Ritmo acelerado', 'Retenção máxima'],
    accentColor: '#ef4444',
  },
  {
    id: 'produto-em-macro',
    name: 'Produto em Macro',
    tag: 'MACRO · TEXTURA',
    description: 'Lente macro extrema revelando gotículas, texturas, acabamentos, vapor e detalhes sensoriais do produto.',
    defaultFormat: 'reels',
    defaultDuration: 10,
    cameraStyle: 'Probe lens 24mm macro e câmera lenta 120fps deslizando por detalhes da embalagem e textura',
    lightingAndPalette: 'Reflexos especulares controlados, contraluz destacando textura e brilho real',
    editingRhythm: 'Sensorial e hipnótico, alternando macro extremo com revelação do produto inteiro',
    soundDirection: 'ASMR/foley rico (clique, spray, textura) + cama sonora sofisticada',
    endingStyle: 'Pull-back revelando o produto completo com rótulo 100% nítido',
    visualTraits: ['Probe lens macro', 'Slow motion sensorial', 'Fidelidade de textura'],
    accentColor: '#14b8a6',
  },
  {
    id: 'oferta-e-promocao',
    name: 'Oferta e Promoção',
    tag: 'VENDAS · URGÊNCIA',
    description: 'Foco direto em oportunidade, condição especial, benefício imediato e urgência clara sem perder elegância.',
    defaultFormat: 'stories',
    defaultDuration: 10,
    cameraStyle: 'Produto em destaque frontal com aproximação energética e enquadramento limpo para preço/benefício',
    lightingAndPalette: 'Iluminação vibrante de estúdio com acentos de destaque da marca',
    editingRhythm: 'Ágil e objetivo: benefício → oferta → escassez → ação',
    soundDirection: 'Locução enérgica e clara + trilha comercial dinâmica',
    endingStyle: 'Tela final com produto, condição oficial e CTA urgente',
    visualTraits: ['Clareza de oferta', 'Urgência real', 'Alta taxa de clique'],
    accentColor: '#eab308',
  },
  {
    id: 'corporativo',
    name: 'Corporativo',
    tag: 'B2B · AUTORIDADE',
    description: 'Comunicação executiva, credibilidade, clareza de valor e estética contemporânea para marcas B2B.',
    defaultFormat: 'youtube_horizontal',
    defaultDuration: 30,
    cameraStyle: 'Planos estáveis em tripé/gimbal com arquitetura moderna e demonstração objetiva',
    lightingAndPalette: 'Iluminação balanceada neutra com contraste corporativo limpo',
    editingRhythm: 'Estruturado e confiante: contexto → solução → resultados → contato',
    soundDirection: 'Locução firme e confiável + trilha corporativa moderna discreta',
    endingStyle: 'Marca, proposta de valor e CTA para agendar/conhecer',
    visualTraits: ['Autoridade B2B', 'Clareza executiva', 'Estética moderna'],
    accentColor: '#3b82f6',
  },
  {
    id: 'emocional',
    name: 'Emocional',
    tag: 'STORYTELLING',
    description: 'Narrativa humana sensível conectando o produto a memórias, transformação e significado real.',
    defaultFormat: 'reels',
    defaultDuration: 30,
    cameraStyle: 'Closes intimistas, profundidade de campo cinematográfica e movimentos delicados',
    lightingAndPalette: 'Luz quente envolvente, tons naturais e atmosfera acolhedora',
    editingRhythm: 'Crescente emocional com pausas que valorizam a história',
    soundDirection: 'Trilha cinematográfica emotiva (piano/cordas) + narração calorosa',
    endingStyle: 'Conexão entre história, produto e propósito da marca',
    visualTraits: ['Narrativa humana', 'Atmosfera acolhedora', 'Memória de marca'],
    accentColor: '#fb7185',
  },
  {
    id: 'luxo',
    name: 'Luxo',
    tag: 'ALTA-COSTURA · VIP',
    description: 'Direção de arte de maison internacional: superfícies nobres, reflexos precisos e aura exclusiva.',
    defaultFormat: 'reels',
    defaultDuration: 15,
    cameraStyle: 'Órbita lenta em alta precisão, lente 85mm cinema, foco seletivo sofisticado',
    lightingAndPalette: 'Preto profundo, mármore/metal/vidro e iluminação pontual dourada ou fria de galeria',
    editingRhythm: 'Contemplativo, magnético e impecável',
    soundDirection: 'Sound design minimalista de luxo + trilha eletrônica/clássica refinada',
    endingStyle: 'Silhueta iluminada do produto + assinatura da maison',
    visualTraits: ['Superfícies nobres', 'Luz de galeria', 'Posicionamento exclusivo'],
    accentColor: '#d97706',
  },
  {
    id: 'tecnologico',
    name: 'Tecnológico',
    tag: 'TECH · FUTURISTA',
    description: 'Visual limpo de inovação, motion design elegante, UI/detalhes precisos e iluminação high-tech.',
    defaultFormat: 'youtube_horizontal',
    defaultDuration: 15,
    cameraStyle: 'Câmera robótica precisa, transições geométricas e demonstração fluida',
    lightingAndPalette: 'Luz fria limpa, acentos ciano/branco e superfícies metálicas/vidro',
    editingRhythm: 'Sincronizado à batida, cortes cirúrgicos e ritmo inovador',
    soundDirection: 'Synth moderno, micro-SFX futuristas limpos e narração confiante',
    endingStyle: 'Produto/interface em destaque futurista + CTA direto',
    visualTraits: ['Precisão robótica', 'Estética high-tech', 'Motion limpo'],
    accentColor: '#06b6d4',
  },
  {
    id: 'institucional',
    name: 'Institucional',
    tag: 'MARCA · PROPÓSITO',
    description: 'Fortalece reputação, missão, valores e diferencial da empresa com estética cinematográfica sólida.',
    defaultFormat: 'youtube_horizontal',
    defaultDuration: 30,
    cameraStyle: 'Planos abertos cinematográficos alternados com bastidores e detalhe dos produtos',
    lightingAndPalette: 'Paleta oficial da marca com iluminação natural e equilibrada',
    editingRhythm: 'Clássico contemporâneo com narrativa inspiradora',
    soundDirection: 'Narração institucional marcante + trilha ascendente',
    endingStyle: 'Manifesto breve + logotipo oficial e canais',
    visualTraits: ['Posicionamento sólido', 'Identidade da marca', 'Visão institucional'],
    accentColor: '#64748b',
  },
];

export const AD_STUDIO_AGENTS = [
  { id: 'ad-product-analyst', name: 'Análise Visual', role: 'Produto, rótulo e fidelidade', activity: 'Analisando produto e embalagem', color: '#e11d48' },
  { id: 'ad-strategy', name: 'Estratégia & Público', role: 'Persona, dores e oferta', activity: 'Definindo persona e estratégia', color: '#e11d48' },
  { id: 'ad-creative-director', name: 'Direção Criativa', role: 'Estilo, luz, lentes e clima', activity: 'Criando direção cinematográfica', color: '#e11d48' },
  { id: 'ad-scriptwriter', name: 'Roteiro & Gancho', role: 'Conceito, fala e CTA', activity: 'Escrevendo roteiro e gancho 3s', color: '#e11d48' },
  { id: 'ad-storyboard', name: 'Storyboard', role: 'Cenas, câmera e ritmo', activity: 'Dividindo cenas do storyboard', color: '#e11d48' },
  { id: 'ad-video-engineer', name: 'Diretor de Vídeo', role: 'Prompts cinematográficos', activity: 'Convertendo storyboard em vídeo', color: '#e11d48' },
  { id: 'ad-audio-director', name: 'Áudio & Voz', role: 'Locução, trilha e SFX', activity: 'Projetando locução e sound design', color: '#e11d48' },
  { id: 'ad-qa-reviewer', name: 'Qualidade & Marca', role: 'Fidelidade e compliance', activity: 'Validando qualidade e fidelidade', color: '#e11d48' },
];

export type AdProductAnalysis = {
  productType: string;
  category: string;
  visualFeatures: string[];
  apparentBenefits: string[];
  differentials: string[];
  packagingDetails: string;
  dominantColors: string[];
  likelyAudience: string;
  usageContext: string;
  interpretationRisks: string[];
};

export type AdStrategy = {
  targetAudience: string;
  persona: string;
  pains: string[];
  desires: string[];
  objections: string[];
  awarenessStage: string;
  mainPromise: string;
  positioning: string;
  campaignObjective: string;
  salesArgument: string;
};

export type AdCreativeDirection = {
  visualStyle: string;
  atmosphere: string;
  palette: string[];
  lighting: string;
  cameraMovements: string;
  lenses: string;
  framing: string;
  setting: string;
  editingRhythm: string;
  cinematicLanguage: string;
};

export type AdStoryboardScene = {
  sceneNumber: number;
  durationSeconds: number;
  title: string;
  action: string;
  framing: string;
  cameraMovement: string;
  lighting: string;
  composition: string;
  onScreenText: string;
  audioCue: string;
  transition: string;
  productPresence: string;
};

export type AdAudioDirection = {
  voiceoverStyle: string;
  voiceProfile: string;
  accent: string;
  musicStyle: string;
  soundEffects: string[];
  syncNotes: string;
  musicIntensity: string;
};

export type AdQualityCheck = {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
};

export type AdQualityReport = {
  score: number;
  status: 'aprovado' | 'atencao' | 'bloqueado';
  summary: string;
  checks: AdQualityCheck[];
};

export type AdBriefing = {
  adName: string;
  productName: string;
  brandName: string;
  targetAudience: string;
  objective: string;
  concept: string;
  mainPromise: string;
  visualStyle: string;
  formatId: AdFormatId;
  customWidth?: number;
  customHeight?: number;
  durationSeconds: AdDurationSeconds;
  productionModes: string[];
  hook: string;
  script: string;
  voiceover: string;
  onScreenTexts: string[];
  cta: string;
  storyboard: AdStoryboardScene[];
  audio: AdAudioDirection;
  avatarDescription: string;
  referencesUsed: string[];
  videoPrompts: string[];
  productAnalysis: AdProductAnalysis;
  strategy: AdStrategy;
  creativeDirection: AdCreativeDirection;
  quality: AdQualityReport;
};

export type AdVideoJob = {
  status: 'idle' | 'queued' | 'processing' | 'completed' | 'failed' | 'not_configured';
  provider?: string;
  model?: string;
  jobId?: string;
  videoStoragePath?: string;
  videoSignedUrl?: string | null;
  voiceoverAudioDataUrl?: string | null;
  errorMessage?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  attemptId?: string;
  submissionUnknown?: boolean;
  creditsCharged?: number;
  creditsRefunded?: boolean;
};

export type AdProjectVersion = {
  version: number;
  createdAt: string;
  note: string;
  briefing: AdBriefing;
};

export type AdProject = {
  id: string;
  userId: string;
  status: 'rascunho' | 'aguardando_aprovacao' | 'aprovado' | 'gerando' | 'concluido' | 'erro';
  userPrompt: string;
  autoDecide: boolean;
  presetIds: string[];
  productId?: string | null;
  brandId?: string | null;
  brandProjectId?: string | null;
  quickCommercial?: boolean;
  productImagePath?: string | null;
  productImageName?: string | null;
  referenceNotes: string[];
  briefing: AdBriefing;
  sourcesUsed: KnowledgeSourceCitation[];
  knowledgeGaps: string[];
  knowledgeConflicts: string[];
  knowledgeRecommendations: string[];
  videoJob: AdVideoJob;
  version: number;
  versions: AdProjectVersion[];
  createdAt: string;
  updatedAt: string;
};

export type AdStudioStore = {
  version: number;
  customPresets: AdPreset[];
  projects: AdProject[];
};

export const EMPTY_AD_STUDIO_STORE: AdStudioStore = {
  version: 1,
  customPresets: [],
  projects: [],
};

export function getAdFormatSpec(formatId: AdFormatId): AdFormatSpec {
  return AD_FORMATS.find((f) => f.id === formatId) ?? AD_FORMATS[0];
}

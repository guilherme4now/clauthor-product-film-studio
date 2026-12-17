import { getStudioFormatSpec, type StudioOutputFormat } from '@/lib/studio/format-export';

export type StudioSubjectCategory = 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet';

export const MAX_IMAGE_VARIATIONS = 2;
export const SINGLE_IMAGE_CREDIT_COST = 1;
export const VARIATION_LIMIT_MESSAGE = 'Você atingiu o limite de 2 variações para esta imagem.';

export interface AlbumVisualContextLighting {
  temperature: string;
  direction: string;
  intensity: string;
  shadows: string;
}

/**
 * Reusable global visual bible shared by every image in an album so initial generation
 * and individual image regenerations keep identical aesthetics, lighting, color palette,
 * perspective, product scale, and brand fidelity.
 */
export interface AlbumVisualContext {
  albumId: string;
  albumTitle: string;
  theme: string;
  category: StudioSubjectCategory;
  productName: string;
  outputFormat: StudioOutputFormat;
  aspectRatio: '9:16' | '4:5' | '1:1';
  scenario: string;
  colorPalette: string;
  lighting: AlbumVisualContextLighting;
  exposureAndContrast: string;
  reflections: string;
  perspectiveAndScale: string;
  framing: string;
  photographicStyle: string;
  productIdentityRules: string;
  consistencyRules: string[];
  avoidanceRules: string[];
}

export interface AlbumVisualContextInput {
  albumId?: string;
  albumTitle?: string;
  theme?: string;
  category?: StudioSubjectCategory;
  productName?: string;
  outputFormat?: StudioOutputFormat;
  style?: string;
  customNote?: string;
}

const FORMAT_TO_ASPECT_RATIO: Record<StudioOutputFormat, '9:16' | '4:5' | '1:1'> = {
  reels: '9:16',
  stories: '9:16',
  'feed-4-5': '4:5',
  'feed-1-1': '1:1',
};

const UNIVERSAL_AVOIDANCE_RULES: string[] = [
  'Zero deformações, distorções geométricas ou derretimento no produto ou embalagem',
  'Zero objetos extras, acessórios aleatórios ou props de nicho que não pertençam à cena',
  'Zero textos inventados, letras ilegíveis, frases aleatórias ou marca d’água indevida',
  'Zero logotipos incorretos, alterados, borrados ou substituídos',
  'Zero mudanças na cor, textura, rótulo, tampa ou formato original do produto',
  'Zero variações bruscas de temperatura de luz, exposição ou contraste em relação ao álbum',
  'Zero fundos incompatíveis, recortes artificiais ou aspecto colado/CGI',
  'Zero alterações na identidade visual oficial do produto ou da pessoa/pet de referência',
];

function resolveThemeVisualDefaults(themeRaw: string, category: StudioSubjectCategory): {
  scenario: string;
  colorPalette: string;
  lighting: AlbumVisualContextLighting;
  exposureAndContrast: string;
  reflections: string;
  photographicStyle: string;
} {
  const theme = themeRaw.toLowerCase();

  if (theme.includes('natal') || theme.includes('christmas')) {
    return {
      scenario: 'Estúdio fotográfico editorial natalino com superfícies nobres, elementos festivos sutis e profundidade real',
      colorPalette: 'Vermelho carmim profundo, dourado champagne, verde pinheiro escuro, creme quente e branco neve equilibrado',
      lighting: {
        temperature: 'Quente equilibrada (~3600K–4200K) com luz ambiente festiva natural',
        direction: 'Luz principal direcional suave a 45° superior-lateral com recorte traseiro delicado (rim light)',
        intensity: 'Moderada a suave, sem estourar áreas claras nem esmagar sombras',
        shadows: 'Sombras de contato realistas e suaves ancorando o sujeito à superfície',
      },
      exposureAndContrast: 'Exposição comercial balanceada com contraste cinematográfico médio-alto e pretos limpos',
      reflections: 'Reflexos especulares controlados e fisicamente coerentes com vidro, metal, cetim e superfícies da cena',
      photographicStyle:
        category === 'produto'
          ? 'Fotografia publicitária de produto em estúdio 8K, lente 85mm full-frame, nitidez cristalina no rótulo'
          : 'Fotografia editorial de estúdio 8K, lente 85mm f/2.0 full-frame, profundidade de campo natural',
    };
  }

  if (theme.includes('pet')) {
    return {
      scenario: 'Estúdio pet editorial aconchegante com props seguros, textura real e fundo harmonizado',
      colorPalette: 'Tons neutros quentes e acentos sazonais coerentes sem saturar a pelagem do pet',
      lighting: {
        temperature: 'Neutra-quente (~4500K) preservando a cor exata da pelagem e dos olhos',
        direction: 'Softbox frontal-lateral suave a 45° com luz de preenchimento uniforme',
        intensity: 'Suave e difusa para destacar fios individuais da pelagem sem ofuscar',
        shadows: 'Sombras macias sob patas e corpo mantendo contato realista com o piso/cenário',
      },
      exposureAndContrast: 'Exposição equilibrada com microcontraste suave nos pelos e foco nítido nos olhos',
      reflections: 'Catchlights naturais e proporcionais nos olhos combinando com a fonte principal da cena',
      photographicStyle: 'Fotografia profissional de estúdio pet em 8K, lente 85mm full-frame, textura orgânica real',
    };
  }

  return {
    scenario: `Cenário fotográfico comercial coeso com o tema "${themeRaw || 'Editorial Estúdio'}" e profundidade realista`,
    colorPalette: 'Paleta editorial harmônica e consistente entre todas as cenas do álbum, preservando as cores reais do produto',
    lighting: {
      temperature: 'Neutra calibrada (~5000K) fiel às cores originais do produto',
      direction: 'Luz principal direcional suave a 45° com preenchimento controlado e recorte sutil',
      intensity: 'Controlada de estúdio profissional, evitando áreas estouradas ou subexpostas',
      shadows: 'Sombras de contato nítidas na base e gradiente suave compatível com a direção da luz',
    },
    exposureAndContrast: 'Exposição uniforme em todo o álbum com contraste limpo e faixa dinâmica natural',
    reflections: 'Reflexos realistas proporcionais ao material (fosco, acetinado, metálico ou vidro)',
    photographicStyle:
      category === 'produto'
        ? 'Fotografia comercial publicitária 8K, lente 85mm full-frame, foco absoluto no produto'
        : 'Fotografia editorial profissional 8K, lente 85mm full-frame, aparência fotográfica autêntica',
  };
}

/**
 * Builds the global reusable visual context for an album.
 * Every scene generated initially or regenerated individually inherits this context.
 */
export function buildAlbumVisualContext(input: AlbumVisualContextInput): AlbumVisualContext {
  const category: StudioSubjectCategory = input.category ?? 'produto';
  const outputFormat: StudioOutputFormat = input.outputFormat ?? 'feed-4-5';
  const formatSpec = getStudioFormatSpec(outputFormat);
  const aspectRatio = FORMAT_TO_ASPECT_RATIO[outputFormat];
  const theme = input.theme?.trim() || 'Editorial Estúdio';
  const albumTitle = input.albumTitle?.trim() || 'Álbum do Estúdio';
  const productName = input.productName?.trim() || (category === 'produto' ? 'Produto' : 'Sujeito');
  const defaults = resolveThemeVisualDefaults(theme, category);

  const customDirection = input.customNote?.trim();
  const photographicStyle = input.style?.trim()
    ? `${defaults.photographicStyle} · Estilo: ${input.style.trim()}`
    : defaults.photographicStyle;

  const productIdentityRules =
    category === 'produto'
      ? 'Preservar 100% da geometria, proporção real, cores oficiais, acabamento, tampa, embalagem, logotipo e tipografia exata do rótulo do produto enviado.'
      : category === 'pet'
        ? 'Preservar 100% da espécie, raça, pelagem, marcações, orelhas, focinho, cor dos olhos, porte físico e expressão real do pet enviado.'
        : 'Preservar 100% dos traços faciais, nariz, boca, sorriso, olhos, sobrancelhas, cílios, cabelo, peso, altura, corpo e mãos reais da pessoa enviada.';

  const consistencyRules = [
    'Manter exatamente o mesmo universo visual, paleta de cores e temperatura de cor entre todas as imagens do álbum.',
    'Manter direção, intensidade de luz, densidade de sombras, exposição e contraste coerentes em todas as cenas.',
    'Manter perspectiva óptica, distância focal equivalente e escala física real do produto consistentes.',
    `Respeitar enquadramento e proporção ${aspectRatio} (${formatSpec.label}) ponta a ponta, sem bordas ou cortes indevidos.`,
    ...(customDirection ? [`Direção criativa do álbum: ${customDirection}`] : []),
  ];

  return {
    albumId: input.albumId?.trim() || 'album-session',
    albumTitle,
    theme,
    category,
    productName,
    outputFormat,
    aspectRatio,
    scenario: defaults.scenario,
    colorPalette: defaults.colorPalette,
    lighting: defaults.lighting,
    exposureAndContrast: defaults.exposureAndContrast,
    reflections: defaults.reflections,
    perspectiveAndScale:
      category === 'produto'
        ? 'Perspectiva natural de câmera comercial (50mm–85mm), mantendo a escala física verdadeira do produto em relação aos elementos do cenário'
        : 'Perspectiva natural de retrato editorial (85mm full-frame), preservando proporções e altura reais do sujeito no ambiente',
    framing: `${formatSpec.label} (${aspectRatio} · ${formatSpec.width}x${formatSpec.height}). ${formatSpec.promptDirective}`,
    photographicStyle,
    productIdentityRules,
    consistencyRules,
    avoidanceRules: [...UNIVERSAL_AVOIDANCE_RULES],
  };
}

/**
 * Formats the global AlbumVisualContext into a concise, non-repetitive prompt block
 * inherited by every image in the album.
 */
export function formatAlbumVisualContextForPrompt(ctx: AlbumVisualContext): string {
  return [
    `ALBUM GLOBAL VISUAL CONTEXT (${ctx.albumTitle} · ${ctx.theme}):`,
    `- Scenario & Atmosphere: ${ctx.scenario}`,
    `- Color Palette: ${ctx.colorPalette}`,
    `- Lighting: Temp=${ctx.lighting.temperature} | Direction=${ctx.lighting.direction} | Intensity=${ctx.lighting.intensity} | Shadows=${ctx.lighting.shadows}`,
    `- Exposure & Contrast: ${ctx.exposureAndContrast}`,
    `- Reflections & Materials: ${ctx.reflections}`,
    `- Perspective & Scale: ${ctx.perspectiveAndScale}`,
    `- Framing & Aspect Ratio: ${ctx.framing}`,
    `- Photographic Style: ${ctx.photographicStyle}`,
    `- Subject/Product Identity Lock: ${ctx.productIdentityRules}`,
    `- Album Consistency Rules: ${ctx.consistencyRules.join(' ')}`,
    `- Strict Avoidance: ${ctx.avoidanceRules.join('; ')}.`,
  ].join('\n');
}

/**
 * Dedicated concise product photorealism block (used instead of human-skin/eye prose on product scenes)
 * to keep prompts objective, crisp, and free of repetition.
 */
export const PRODUCT_COMMERCIAL_PHOTOREALISM_RULE =
  'COMMERCIAL PRODUCT OPTICS & FIDELITY: Real commercial studio photograph (full-frame 85mm commercial lens, crisp focus across the entire product and label, physically accurate specular highlights, realistic contact shadows, true packaging texture). NEVER deform the product, NEVER invent or garble text/logos, NEVER shift brand colors or shape, NEVER add unrelated props, NEVER break lighting continuity with the album.';

export interface PromptComparisonPreview {
  originalPrompt: string;
  editedPrompt: string;
  feedback: string;
  changesSummary: string[];
  finalPrompt: string;
  hasCustomChanges: boolean;
}

/**
 * Builds the transparent preview shown to the user before confirming an individual image regeneration:
 * - Original prompt
 * - Explicit list of changes made (feedback + prompt edit)
 * - Final combined prompt inheriting the album's global visual context
 */
export function buildRegenerationPromptPreview(input: {
  originalPrompt: string;
  editedPrompt: string;
  feedback: string;
  visualContext: AlbumVisualContext;
  sceneTitle: string;
}): PromptComparisonPreview {
  const originalClean = input.originalPrompt.trim();
  const editedClean = input.editedPrompt.trim() || originalClean;
  const feedbackClean = input.feedback.trim();

  const changesSummary: string[] = [];
  if (feedbackClean) {
    changesSummary.push(`Ajuste solicitado (o que não gostou): "${feedbackClean}"`);
  }
  if (editedClean && editedClean !== originalClean) {
    changesSummary.push('Prompt específico desta imagem foi editado pelo usuário.');
  }

  const finalBlocks = [
    formatAlbumVisualContextForPrompt(input.visualContext),
    `SCENE INSTRUCTION ("${input.sceneTitle}"): ${editedClean}`,
    feedbackClean
      ? `USER CORRECTION FOR THIS REGENERATION ONLY (FIX WITHOUT CHANGING PRODUCT IDENTITY OR ALBUM LIGHTING/STYLE): ${feedbackClean}`
      : '',
  ].filter(Boolean);

  return {
    originalPrompt: originalClean,
    editedPrompt: editedClean,
    feedback: feedbackClean,
    changesSummary,
    finalPrompt: finalBlocks.join('\n\n'),
    hasCustomChanges: changesSummary.length > 0,
  };
}

export interface ImageVariationState {
  used: number;
  remaining: number;
  max: number;
  limitReached: boolean;
  nextVariationNumber: number | null;
  nextVariationLabel: string | null;
  currentCounterLabel: string;
  statusLabel: 'Variação disponível' | 'Limite atingido';
  limitMessage: string;
}

export function getImageVariationState(variationCountRaw: number | undefined): ImageVariationState {
  const used = Math.max(0, Math.min(MAX_IMAGE_VARIATIONS, Math.floor(variationCountRaw ?? 0)));
  const remaining = Math.max(0, MAX_IMAGE_VARIATIONS - used);
  const limitReached = used >= MAX_IMAGE_VARIATIONS;
  const nextVariationNumber = limitReached ? null : used + 1;
  const nextVariationLabel = nextVariationNumber
    ? `Variação ${nextVariationNumber} de ${MAX_IMAGE_VARIATIONS}`
    : null;
  const currentCounterLabel =
    used === 0
      ? `0 de ${MAX_IMAGE_VARIATIONS} variações`
      : `Variação ${used} de ${MAX_IMAGE_VARIATIONS}`;

  return {
    used,
    remaining,
    max: MAX_IMAGE_VARIATIONS,
    limitReached,
    nextVariationNumber,
    nextVariationLabel,
    currentCounterLabel,
    statusLabel: limitReached ? 'Limite atingido' : 'Variação disponível',
    limitMessage: VARIATION_LIMIT_MESSAGE,
  };
}

export interface CreditOperationPreview {
  availableCredits: number;
  operationCost: number;
  remainingAfter: number;
  hasEnoughCredits: boolean;
  isAdmin: boolean;
}

export function computeCreditOperationPreview(input: {
  availableCredits: number | null | undefined;
  operationCost?: number;
  isAdmin?: boolean;
}): CreditOperationPreview {
  const isAdmin = Boolean(input.isAdmin);
  const operationCost = Math.max(0, Math.floor(input.operationCost ?? SINGLE_IMAGE_CREDIT_COST));
  const availableCredits = Math.max(0, Math.floor(input.availableCredits ?? 0));
  if (isAdmin) {
    return {
      availableCredits,
      operationCost: 0,
      remainingAfter: availableCredits,
      hasEnoughCredits: true,
      isAdmin: true,
    };
  }
  const hasEnoughCredits = availableCredits >= operationCost;
  const remainingAfter = Math.max(0, availableCredits - operationCost);
  return {
    availableCredits,
    operationCost,
    remainingAfter,
    hasEnoughCredits,
    isAdmin: false,
  };
}

/**
 * Determines whether an album is already paid (non-watermarked completed/partial album)
 * so opening, viewing, comparing, or editing prompts NEVER triggers a payment prompt.
 */
export function isAlbumPaidRecord(album: {
  isPaid?: boolean;
  status?: string;
  images?: Array<{ watermarked?: boolean }>;
}): boolean {
  if (album.isPaid === true) return true;
  if (album.status === 'preview') return false;
  if (Array.isArray(album.images) && album.images.length > 0) {
    return album.images.every((img) => !img.watermarked);
  }
  return album.status === 'completed' || album.status === 'partial';
}

/**
 * Determines if the Studio UI should show a payment/unlock CTA for the active view.
 * Rule: Opening or editing an already-paid album MUST NEVER show "Você terá que pagar"
 * or force a new album payment.
 */
export function shouldShowPaymentPromptForAlbumView(input: {
  isViewingPaidAlbum: boolean;
  hasWatermarkedPreview: boolean;
  photosRemaining: number | null;
  isAdmin?: boolean;
  isRequestingNewGeneration?: boolean;
}): boolean {
  if (input.isAdmin) return false;
  if (input.isViewingPaidAlbum && !input.isRequestingNewGeneration) {
    return false;
  }
  if (input.hasWatermarkedPreview && (input.photosRemaining === null || input.photosRemaining <= 0)) {
    return true;
  }
  if (input.isRequestingNewGeneration && input.photosRemaining !== null && input.photosRemaining <= 0) {
    return true;
  }
  return false;
}

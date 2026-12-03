export const REELS_TEAM_ID = 'squad-reels-ia';
export const REELS_TEAM_NAME = 'Time de Produção de Reels IA';
export const REELS_BUCKET = 'reels-media';

export type ReelsStatus =
  | 'ideia'
  | 'referencia_encontrada'
  | 'roteiro_criado'
  | 'aguardando_edicao'
  | 'em_edicao'
  | 'aguardando_revisao'
  | 'precisa_alteracao'
  | 'aprovado'
  | 'agendado'
  | 'publicado'
  | 'arquivado';

export type ReelsLayout = 'single' | 'split-vertical' | 'split-horizontal' | 'split-triple' | 'picture-in-picture';
export type SignaturePosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type ReelsAspectRatio = '9:16' | '4:5' | '1:1' | '16:9';
export type ReelsBannerAnimation = 'none' | 'fade' | 'slide-up' | 'zoom';
export type ReelsBannerAlign = 'left' | 'center' | 'right';
export type ReelsDualityStyle = 'editorial' | 'glass' | 'minimal' | 'crimson';

export const DUALITY_STYLE_PRESETS: Array<{
  id: ReelsDualityStyle;
  label: string;
  description: string;
  swatch: string;
  gap: number;
  bannerPatch: Partial<ReelsBannerConfig>;
}> = [
  {
    id: 'editorial',
    label: 'Editorial Matte',
    description: 'Divisória limpa + faixa escura sofisticada',
    swatch: '#18181b',
    gap: 4,
    bannerPatch: {
      enabled: true,
      verticalPosition: 50,
      backgroundColor: '#0c0c0f',
      backgroundOpacity: 92,
      textColor: '#fafafa',
      borderColor: '#3f3f46',
      borderWidth: 1,
      borderRadius: 12,
      widthPercent: 84,
      height: 52,
      fontSize: 19,
      fontFamily: 'Sora',
      align: 'center',
      animation: 'fade',
    },
  },
  {
    id: 'glass',
    label: 'Glass Frosted',
    description: 'Vidro translúcido sobre o corte 50/50',
    swatch: '#e4e4e7',
    gap: 2,
    bannerPatch: {
      enabled: true,
      verticalPosition: 50,
      backgroundColor: '#18181b',
      backgroundOpacity: 62,
      textColor: '#ffffff',
      borderColor: '#ffffff',
      borderWidth: 1,
      borderRadius: 999,
      widthPercent: 80,
      height: 48,
      fontSize: 18,
      fontFamily: 'Sora',
      align: 'center',
      animation: 'fade',
    },
  },
  {
    id: 'minimal',
    label: 'Clean Editorial',
    description: 'Tarja branca limpa de alto contraste',
    swatch: '#ffffff',
    gap: 3,
    bannerPatch: {
      enabled: true,
      verticalPosition: 50,
      backgroundColor: '#ffffff',
      backgroundOpacity: 96,
      textColor: '#09090b',
      borderColor: '#e4e4e7',
      borderWidth: 1,
      borderRadius: 10,
      widthPercent: 82,
      height: 48,
      fontSize: 18,
      fontFamily: 'Inter',
      align: 'center',
      animation: 'slide-up',
    },
  },
  {
    id: 'crimson',
    label: 'Studio Crimson',
    description: 'Acento vermelho Clauthor com leitura nítida',
    swatch: '#e11d48',
    gap: 4,
    bannerPatch: {
      enabled: true,
      verticalPosition: 50,
      backgroundColor: '#e11d48',
      backgroundOpacity: 94,
      textColor: '#ffffff',
      borderColor: '#ffffff',
      borderWidth: 0,
      borderRadius: 10,
      widthPercent: 82,
      height: 50,
      fontSize: 19,
      fontFamily: 'Sora',
      align: 'center',
      animation: 'zoom',
    },
  },
];

export const DUALITY_TAG_PRESETS: Array<{ id: string; label: string; top: string; bottom: string }> = [
  { id: 'none', label: 'Sem tags', top: '', bottom: '' },
  { id: 'before-after', label: 'Antes / Depois', top: 'ANTES', bottom: 'DEPOIS' },
  { id: 'wrong-right', label: 'Erro / Certo', top: 'COMO FAZEM', bottom: 'JEITO CERTO' },
  { id: 'without-with', label: 'Sem / Com', top: 'SEM MÉTODO', bottom: 'COM MÉTODO' },
  { id: 'bts-final', label: 'Bastidores / Final', top: 'BASTIDORES', bottom: 'RESULTADO' },
];

export const ASPECT_RATIO_PRESETS: Array<{
  id: ReelsAspectRatio;
  label: string;
  platform: string;
  width: number;
  height: number;
}> = [
  { id: '9:16', label: '9:16', platform: 'Reels, TikTok & Stories', width: 720, height: 1280 },
  { id: '4:5', label: '4:5', platform: 'Feed vertical', width: 864, height: 1080 },
  { id: '1:1', label: '1:1', platform: 'Feed quadrado', width: 1080, height: 1080 },
  { id: '16:9', label: '16:9', platform: 'YouTube & Horizontal', width: 1280, height: 720 },
];

export type ReelsBannerConfig = {
  enabled: boolean;
  text: string;
  fontFamily: string;
  fontSize: number;
  textColor: string;
  backgroundColor: string;
  backgroundOpacity: number;
  height: number;
  widthPercent: number;
  verticalPosition: number;
  align: ReelsBannerAlign;
  borderRadius: number;
  borderColor: string;
  borderWidth: number;
  animation: ReelsBannerAnimation;
  startTime: number;
  endTime: number;
};

export type ReelsBrief = {
  niche: string;
  product: string;
  audience: string;
  objective: string;
  tone: string;
  language: string;
  callToAction: string;
  deadline: string;
  videoCount: number;
};

export type ReelsScriptVariation = {
  name: string;
  hook: string;
  onScreenText: string;
  voiceover: string;
  scenes: string[];
  editing: string;
  cta: string;
};

export type ReelsCopyTone = 'educativo' | 'emocional' | 'direto' | 'comercial';

export type ReelsCopyVersion = {
  tone: ReelsCopyTone;
  title: string;
  caption: string;
  hashtags: string[];
  cta: string;
  shortDescription: string;
  longDescription: string;
};

export type ReelsContent = {
  productionPlan: string;
  strategy: {
    hook: string;
    promise: string;
    structure: string;
    duration: string;
    rhythm: string;
    editing: string;
    callToAction: string;
    audience: string;
    performanceReasons: string;
  };
  variations: ReelsScriptVariation[];
  copies: ReelsCopyVersion[];
};

export type ReelsMediaRef = {
  path: string;
  name: string;
  mimeType: string;
  duration?: number;
  width?: number;
  height?: number;
  aspectRatio?: string;
};

export type ReelsMedia = {
  primary?: ReelsMediaRef;
  secondary?: ReelsMediaRef;
  tertiary?: ReelsMediaRef;
  gallery?: ReelsMediaRef[];
};

export type ReelsDesign = {
  layout: ReelsLayout;
  aspectRatio?: ReelsAspectRatio;
  dualityStyle?: ReelsDualityStyle;
  dualityTopLabel?: string;
  dualityBottomLabel?: string;
  dualityGap?: number;
  dualitySplit?: number;
  focusX?: number;
  focusY?: number;
  trimEnd?: number;
  exportResolution?: '720p' | '1080p';
  banner?: ReelsBannerConfig;
  hook: string;
  middleText: string;
  cta: string;
  captionText: string;
  primaryColor: string;
  textColor: string;
  fontFamily: string;
  showCaptions: boolean;
  signatureEnabled: boolean;
  signaturePosition: SignaturePosition;
  signatureSize: number;
  signatureOpacity: number;
  signatureMargin: number;
  trimStart: number;
  secondarySize: number;
  secondaryOpacity: number;
  borderRadius: number;
};

export type ReelsTemplate = {
  id: string;
  user_id: string | null;
  name: string;
  description: string;
  category: string;
  duration_seconds: number;
  config: {
    layout?: ReelsLayout;
    hookPosition?: string;
    captionStyle?: string;
    transition?: string;
    signaturePosition?: SignaturePosition;
  };
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ReelsBrandKit = {
  user_id: string;
  brand_name: string;
  instagram_handle: string;
  slogan: string;
  default_cta: string;
  colors: { primary: string; secondary: string; text: string };
  font_family: string;
  logo_path: string | null;
  signature_path: string | null;
  signature_text: string;
  signature_position: SignaturePosition;
  signature_size: number;
  signature_opacity: number;
  signature_margin: number;
  auto_apply: boolean;
  created_at?: string;
  updated_at?: string;
};

export type ReelsProject = {
  id: string;
  user_id: string;
  title: string;
  status: ReelsStatus;
  template_id: string | null;
  brief: ReelsBrief;
  content: Partial<ReelsContent>;
  media: ReelsMedia;
  design: ReelsDesign;
  caption: string;
  hashtags: string[];
  selected_variation: number;
  duration_seconds: number;
  version: number;
  quality: Record<string, unknown>;
  export_path: string | null;
  cover_path: string | null;
  export_mime_type: string | null;
  created_at: string;
  updated_at: string;
};

export type ReelsReference = {
  id: string;
  user_id: string;
  url: string;
  profile_name: string;
  reference_date: string | null;
  theme: string;
  duration_seconds: number | null;
  views_count: number;
  likes_count: number;
  comments_count: number;
  hook: string;
  structure: string;
  notes: string;
  rating: number;
  status: 'salva' | 'analisada' | 'arquivada';
  analysis: string;
  created_at: string;
  updated_at: string;
};

export type ReelsActivity = {
  id: string;
  user_id: string;
  project_id: string | null;
  member_name: string;
  task: string;
  result: string;
  status: string;
  created_at: string;
};

export type ReelsApproval = {
  id: string;
  user_id: string;
  project_id: string;
  version: number;
  member_name: string;
  comment: string;
  previous_status: string;
  new_status: string;
  quality: Record<string, unknown>;
  created_at: string;
};

export const REELS_AGENTS = [
  { id: 'reels-leader', name: 'Líder de Produção', role: 'Plano, distribuição e status', activity: 'Coordenando a produção' },
  { id: 'reels-researcher', name: 'Pesquisador de Referências', role: 'Referências públicas e métricas', activity: 'Organizando referências' },
  { id: 'reels-strategist', name: 'Estrategista de Conteúdo', role: 'Padrões e ideias originais', activity: 'Desenhando a estratégia' },
  { id: 'reels-scriptwriter', name: 'Roteirista', role: 'Ganchos, cenas e 3 variações', activity: 'Escrevendo 3 variações' },
  { id: 'reels-copywriter', name: 'Copywriter', role: 'Legendas, hashtags e CTAs', activity: 'Criando legendas em 4 tons' },
  { id: 'reels-template-designer', name: 'Designer de Templates', role: 'Formatos verticais reutilizáveis', activity: 'Montando o template' },
  { id: 'reels-duality-editor', name: 'Editor de Dualidade', role: 'Composição de duas mídias', activity: 'Ajustando a dualidade' },
  { id: 'reels-brand-manager', name: 'Responsável pela Identidade Visual', role: 'Brand Kit e assinatura', activity: 'Aplicando a identidade' },
  { id: 'reels-video-editor', name: 'Editor de Vídeo', role: 'Cortes, prévia e exportação', activity: 'Renderizando em 9:16' },
  { id: 'reels-quality-reviewer', name: 'Revisor de Qualidade', role: 'Checklist e classificação', activity: 'Revisando a versão final' },
] as const;

export const REELS_STATUSES: Array<{ id: ReelsStatus; label: string }> = [
  { id: 'ideia', label: 'Ideia' },
  { id: 'referencia_encontrada', label: 'Referência encontrada' },
  { id: 'roteiro_criado', label: 'Roteiro criado' },
  { id: 'aguardando_edicao', label: 'Aguardando edição' },
  { id: 'em_edicao', label: 'Em edição' },
  { id: 'aguardando_revisao', label: 'Aguardando revisão' },
  { id: 'precisa_alteracao', label: 'Precisa de alteração' },
  { id: 'aprovado', label: 'Aprovado' },
  { id: 'agendado', label: 'Agendado' },
  { id: 'publicado', label: 'Publicado' },
  { id: 'arquivado', label: 'Arquivado' },
];

export const REELS_LAYOUTS: Array<{ id: ReelsLayout; label: string }> = [
  { id: 'single', label: 'Tela cheia (9:16)' },
  { id: 'split-horizontal', label: 'Dualidade 50/50 (Cima + Baixo)' },
  { id: 'split-vertical', label: 'Dividida Lado a Lado' },
  { id: 'split-triple', label: '3 Telas (Triple Split 9:16)' },
  { id: 'picture-in-picture', label: 'PiP (Principal + Reação)' },
];

export const EMPTY_BRIEF: ReelsBrief = {
  niche: '', product: '', audience: '', objective: '', tone: 'Direto e descontraído',
  language: 'Português (Brasil)', callToAction: '', deadline: '', videoCount: 1,
};

export function defaultBanner(brand?: ReelsBrandKit | null): ReelsBannerConfig {
  return {
    enabled: false,
    text: '',
    fontFamily: brand?.font_family ?? 'Sora',
    fontSize: 19,
    textColor: '#fafafa',
    backgroundColor: '#0c0c0f',
    backgroundOpacity: 90,
    height: 50,
    widthPercent: 84,
    verticalPosition: 50,
    align: 'center',
    borderRadius: 12,
    borderColor: '#3f3f46',
    borderWidth: 1,
    animation: 'fade',
    startTime: 0,
    endTime: 0,
  };
}

export function defaultDesign(brand?: ReelsBrandKit | null): ReelsDesign {
  return {
    layout: 'single',
    aspectRatio: '9:16',
    dualityStyle: 'editorial',
    dualityTopLabel: '',
    dualityBottomLabel: '',
    dualityGap: 4,
    focusX: 50,
    focusY: 50,
    trimEnd: 0,
    exportResolution: '720p',
    banner: defaultBanner(brand),
    hook: '', middleText: '', cta: brand?.default_cta ?? '', captionText: '',
    primaryColor: brand?.colors.primary ?? '#e53950', textColor: brand?.colors.text ?? '#ffffff',
    fontFamily: brand?.font_family ?? 'Sora', showCaptions: true,
    signatureEnabled: brand?.auto_apply ?? true,
    signaturePosition: brand?.signature_position ?? 'top-right',
    signatureSize: brand?.signature_size ?? 18, signatureOpacity: brand?.signature_opacity ?? 80,
    signatureMargin: brand?.signature_margin ?? 24, trimStart: 0,
    secondarySize: 34, secondaryOpacity: 100, borderRadius: 18,
  };
}

export function emptyBrandKit(userId: string): ReelsBrandKit {
  return {
    user_id: userId, brand_name: '', instagram_handle: '', slogan: '', default_cta: '',
    colors: { primary: '#e53950', secondary: '#111111', text: '#ffffff' }, font_family: 'Sora',
    logo_path: null, signature_path: null, signature_text: '', signature_position: 'top-right',
    signature_size: 18, signature_opacity: 80, signature_margin: 24, auto_apply: true,
  };
}

export function statusLabel(status: string): string {
  return REELS_STATUSES.find((item) => item.id === status)?.label ?? status.replaceAll('_', ' ');
}

export function isVideo(mimeType?: string): boolean {
  return Boolean(mimeType?.startsWith('video/'));
}

export function templateLayout(template?: ReelsTemplate | null): ReelsLayout {
  return template?.config.layout ?? 'single';
}

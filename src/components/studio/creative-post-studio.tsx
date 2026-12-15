import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  LoaderCircle,
  Maximize2,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { shareImageNatively } from '@/lib/studio/native-share';
import {
  IconContactSheet,
  IconFrame,
  IconGridCanvas,
  IconPulseWave,
  IconScriptLine,
  IconSignalBeam,
  IconUploadTray,
} from '@/components/studio/studio-icons';
import { BRAND_KIT_EVENT, loadGlobalBrandKit, saveCreativeItem } from '@/lib/brand-kit-store';
import { generateCarouselCopy, generateEditorialVisual } from '@/lib/studio/carousel-ai.functions';
import {
  CAROUSEL_LIBRARY,
  CAROUSEL_SEGMENTS,
  getSegmentLibrary,
  getSegmentMeta,
  type CarouselLibraryItem,
  type CarouselSegmentId,
  type CarouselSlideCount,
} from '@/lib/studio/carousel-library';

export type CreativeMode = 'carousel' | 'ad' | 'quote';
type ThemeId =
  | 'obsidian-cinema'
  | 'porcelain-editorial'
  | 'noir-crimson'
  | 'champagne-studio'
  | 'emerald-atelier'
  | 'cobalt-studio';
type EditorialLayout = 'full-bleed' | 'split-gallery' | 'swiss-minimal';

export type EditorialArtwork = {
  id: string;
  label: string;
  category: string;
  url: string;
  isLight?: boolean;
  isGraphicPoster?: boolean;
};

export const EDITORIAL_ARTWORKS: EditorialArtwork[] = [
  {
    id: 'growth-ceo',
    label: 'Escala CEO',
    category: 'Dashboard & ROI',
    url: '/images/carousel/carousel-ad-growth-ceo.jpg',
    isGraphicPoster: true,
  },
  {
    id: 'neon-manifesto',
    label: 'Impacto Neon',
    category: 'Publicidade Ousada',
    url: '/images/carousel/carousel-ad-neon-manifesto.jpg',
    isGraphicPoster: true,
  },
  {
    id: 'versus-split',
    label: 'Antes × Depois',
    category: 'Comparativo Viral',
    url: '/images/carousel/carousel-ad-versus-split.jpg',
    isGraphicPoster: true,
  },
  {
    id: 'funnel-blueprint',
    label: 'Funil & Método',
    category: 'Estratégia CEO',
    url: '/images/carousel/carousel-ad-funnel-blueprint.jpg',
    isGraphicPoster: true,
  },
  {
    id: 'viral-reach',
    label: 'Alcance Viral',
    category: 'Prova & Métricas',
    url: '/images/carousel/carousel-ad-viral-reach.jpg',
    isGraphicPoster: true,
  },
  {
    id: 'swiss-agency',
    label: 'Agência Suíça',
    category: 'Publicidade Editorial',
    url: '/images/carousel/carousel-ad-swiss-agency.jpg',
    isLight: true,
    isGraphicPoster: true,
  },
  {
    id: 'creative-director',
    label: 'Estúdio Criativo',
    category: 'Direção de Arte',
    url: '/images/carousel/carousel-ad-creative-director.jpg',
    isGraphicPoster: true,
  },
  {
    id: 'authority-card',
    label: 'Visão CEO',
    category: 'Autoridade Executiva',
    url: '/images/carousel/carousel-ad-authority-card.jpg',
    isLight: true,
    isGraphicPoster: true,
  },
];

type StudioTheme = {
  id: ThemeId;
  label: string;
  bg: string;
  bgAccent: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
  scrimTop: string;
  scrimBottom: string;
  isLight?: boolean;
};

const THEMES: StudioTheme[] = [
  {
    id: 'obsidian-cinema',
    label: 'Obsidian Cinema',
    bg: '#060608',
    bgAccent: '#111116',
    surface: '#0e0e13',
    text: '#fafafa',
    muted: '#a1a1aa',
    accent: '#ffffff',
    border: 'rgba(255,255,255,0.12)',
    scrimTop: 'rgba(6,6,8,0.42)',
    scrimBottom: 'rgba(6,6,8,0.92)',
  },
  {
    id: 'porcelain-editorial',
    label: 'Porcelana Editorial',
    bg: '#f7f6f2',
    bgAccent: '#eceae3',
    surface: '#ffffff',
    text: '#09090b',
    muted: '#52525b',
    accent: '#09090b',
    border: 'rgba(9,9,11,0.12)',
    scrimTop: 'rgba(9,9,11,0.16)',
    scrimBottom: 'rgba(9,9,11,0.88)',
    isLight: true,
  },
  {
    id: 'noir-crimson',
    label: 'Noir Crimson',
    bg: '#080608',
    bgAccent: '#16080d',
    surface: '#110b0e',
    text: '#ffffff',
    muted: '#c4b5bb',
    accent: '#f43f5e',
    border: 'rgba(255,255,255,0.12)',
    scrimTop: 'rgba(8,6,8,0.42)',
    scrimBottom: 'rgba(8,6,8,0.94)',
  },
  {
    id: 'champagne-studio',
    label: 'Champagne Studio',
    bg: '#0b0a08',
    bgAccent: '#1a1711',
    surface: '#14120d',
    text: '#faf7f0',
    muted: '#c9bfa8',
    accent: '#e4c686',
    border: 'rgba(228,198,134,0.22)',
    scrimTop: 'rgba(11,10,8,0.38)',
    scrimBottom: 'rgba(11,10,8,0.93)',
  },
  {
    id: 'emerald-atelier',
    label: 'Esmeralda Atelier',
    bg: '#050d0a',
    bgAccent: '#0d1f18',
    surface: '#0a1612',
    text: '#f5f9f7',
    muted: '#a7c4b8',
    accent: '#d9c27e',
    border: 'rgba(217,194,126,0.2)',
    scrimTop: 'rgba(5,13,10,0.38)',
    scrimBottom: 'rgba(5,13,10,0.93)',
  },
  {
    id: 'cobalt-studio',
    label: 'Safira Tech',
    bg: '#050812',
    bgAccent: '#0c152b',
    surface: '#091020',
    text: '#f8fafc',
    muted: '#9db4d4',
    accent: '#7dd3fc',
    border: 'rgba(125,211,252,0.2)',
    scrimTop: 'rgba(5,8,18,0.38)',
    scrimBottom: 'rgba(5,8,18,0.93)',
  },
];

const EDITORIAL_LAYOUTS: Array<{ id: EditorialLayout; label: string; hint: string }> = [
  { id: 'full-bleed', label: 'Poster Editorial', hint: 'Arte criativa em tela cheia + tipografia' },
  { id: 'split-gallery', label: 'Galeria Split', hint: 'Janela de arte no topo + texto abaixo' },
  { id: 'swiss-minimal', label: 'Suíço Minimal', hint: 'Tipografia limpa + arte em destaque' },
];

type CarouselSlide = {
  kicker: string;
  headline: string;
  body: string;
  imagePrompt: string;
  imageUrl?: string | null;
};

const DEFAULT_EDITORIAL_PHOTOS = [
  EDITORIAL_ARTWORKS[1].url, // Impacto Neon
  EDITORIAL_ARTWORKS[2].url, // Antes × Depois
  EDITORIAL_ARTWORKS[3].url, // Funil & Método
  EDITORIAL_ARTWORKS[0].url, // Escala CEO
  EDITORIAL_ARTWORKS[4].url, // Alcance Viral
];

const NATAL_LUXURY_PHOTOS = [
  '/images/christmas/natal-produto-arvore-desejos-luxo.jpg',
  '/images/christmas/natal-produto-globo-cristal-neve.jpg',
  '/images/christmas/natal-produto-vela-globo-arvore.jpg',
  '/images/christmas/natal-produto-pedestal-dourado-luva.jpg',
  '/images/christmas/natal-produto-luzinhas-pisca-pisca.jpg',
];

const CAROUSEL_PRESETS: Array<{ id: string; label: string; topic: string; slides: CarouselSlide[] }> = [
  {
    id: 'vendas',
    label: 'Empresários & Escala',
    topic: 'Por que sua empresa não vende todo dia (e como destravar em 3 passos)',
    slides: [
      {
        kicker: '01 · CAPA PUBLICITÁRIA',
        headline: 'Você não tem problema de tráfego. Você tem problema de posicionamento.',
        body: 'Arraste para ver os 3 ajustes criativos que transformam atenção em faturamento.',
        imagePrompt: 'Modern creative advertising agency neon editorial poster with bold high-contrast design for entrepreneurs',
        imageUrl: EDITORIAL_ARTWORKS[1].url,
      },
      {
        kicker: '02 · O COMPARATIVO',
        headline: 'Post genérico compete por preço. Marca forte cobra 3× mais.',
        body: 'As pessoas não compram especificações técnicas. Elas compram a percepção de valor nos primeiros 2 segundos.',
        imagePrompt: 'High-contrast advertising before and after comparison card on sleek dark studio canvas',
        imageUrl: EDITORIAL_ARTWORKS[2].url,
      },
      {
        kicker: '03 · O FUNIL REAL',
        headline: 'Atenção magnética, autoridade e oferta óbvia na mesma jornada',
        body: 'Quando cada slide conduz o cliente com lógica e estética, a decisão de compra acontece sem esforço.',
        imagePrompt: 'Sleek executive 3-step sales funnel architecture blueprint on dark midnight grid',
        imageUrl: EDITORIAL_ARTWORKS[3].url,
      },
      {
        kicker: '04 · ESCALA DE RESULTADO',
        headline: 'Direção criativa consistente multiplica o retorno sobre cada campanha',
        body: 'Empresas que padronizam seu nível visual reduzem custo por lead e elevam a conversão mês após mês.',
        imagePrompt: 'Executive SaaS growth dashboard with upward emerald revenue trajectory on dark bento card',
        imageUrl: EDITORIAL_ARTWORKS[0].url,
      },
      {
        kicker: '05 · SALVE & APLIQUE',
        headline: 'Salve este guia estratégico e aplique na sua próxima campanha',
        body: 'Compartilhe com o seu time comercial e eleve o padrão publicitário da sua marca hoje.',
        imagePrompt: 'Modern organic viral reach analytics card with glowing crimson and violet bars',
        imageUrl: EDITORIAL_ARTWORKS[4].url,
      },
    ],
  },
  {
    id: 'autoridade',
    label: 'Autoridade & CEO',
    topic: '5 sinais de uma marca empresarial que domina o mercado',
    slides: [
      {
        kicker: '01 · POSICIONAMENTO CEO',
        headline: 'Empresas comuns disputam atenção. Marcas líderes criam categoria.',
        body: 'Os 4 pilares criativos que elevam o valor percebido do seu negócio imediatamente.',
        imagePrompt: 'Executive authority editorial monolith card on warm ivory architectural grid',
        imageUrl: EDITORIAL_ARTWORKS[7].url,
      },
      {
        kicker: '02 · DIREÇÃO DE ARTE',
        headline: 'Publicidade moderna comunica confiança antes da primeira frase',
        body: 'Grid limpo, contraste ousado e mensagem direta fazem sua oferta parecer incomparável.',
        imagePrompt: 'Cannes Lions Swiss editorial graphic design poster with bold vermilion and matte black card',
        imageUrl: EDITORIAL_ARTWORKS[5].url,
      },
      {
        kicker: '03 · ESTÚDIO CRIATIVO',
        headline: 'Cada peça precisa parecer parte de uma grande campanha',
        body: 'Quando identidade, narrativa e oferta falam a mesma língua, o público reconhece sua marca sem ler o @.',
        imagePrompt: 'Creative agency viewfinder studio moodboard with warm gold and crimson swatches',
        imageUrl: EDITORIAL_ARTWORKS[6].url,
      },
      {
        kicker: '04 · PROVA EM NÚMEROS',
        headline: 'Dados claros convencem empresários muito mais rápido que adjetivos',
        body: 'Substitua promessas genéricas por método visível, contraste real e resultados concretos.',
        imagePrompt: 'Executive revenue scale dashboard with KPI cards on dark architectural backdrop',
        imageUrl: EDITORIAL_ARTWORKS[0].url,
      },
      {
        kicker: '05 · PRÓXIMO PASSO',
        headline: 'Pronto para elevar o nível visual da sua empresa?',
        body: 'Salve este carrossel como referência e compartilhe com quem lidera o seu marketing.',
        imagePrompt: 'High-contrast modern advertising versus card comparing amateur vs high-standard brand',
        imageUrl: EDITORIAL_ARTWORKS[2].url,
      },
    ],
  },
  {
    id: 'natal',
    label: 'Campanha de Natal',
    topic: 'Como preparar sua vitrine de Natal para vender mais em dezembro',
    slides: [
      {
        kicker: '01 · NATAL EDITORIAL',
        headline: 'Seu produto pronto para o Natal sem montar estúdio físico',
        body: 'Veja como transformar 1 foto simples em uma campanha completa com cara de cinema.',
        imagePrompt: 'Warm editorial Christmas luxury product scene with pine branches, soft golden bokeh, and obsidian shadows',
        imageUrl: NATAL_LUXURY_PHOTOS[0],
      },
      {
        kicker: '02 · PRIMEIRA IMPRESSÃO',
        headline: 'No fim de ano, o cliente decide em 1 segundo o que vale presente',
        body: 'Cenários aconchegantes e luz quente aumentam imediatamente o desejo de presentear.',
        imagePrompt: 'Crystal snow globe and festive luxury aesthetic with warm golden bokeh on dark velvet, editorial photography',
        imageUrl: NATAL_LUXURY_PHOTOS[1],
      },
      {
        kicker: '03 · MULTIFORMATO',
        headline: 'Mesmo conceito no Feed, nos Stories e nos Reels 9:16',
        body: 'Consistência em todos os canais transforma visitantes curiosos em compradores.',
        imagePrompt: 'Warm holiday candlelit luxury studio scene with glowing golden reflections',
        imageUrl: NATAL_LUXURY_PHOTOS[2],
      },
      {
        kicker: '04 · OFERTA DE PRESENTE',
        headline: 'Apresente kits prontos com apresentação inesquecível',
        body: 'Facilite a escolha de quem está sem tempo: entregue o presente pronto para surpreender.',
        imagePrompt: 'Golden holiday pedestal luxury product presentation with festive rim light',
        imageUrl: NATAL_LUXURY_PHOTOS[3],
      },
      {
        kicker: '05 · SALVE A REFERÊNCIA',
        headline: 'Prepare sua vitrine de Natal com direção de estúdio',
        body: 'Salve este carrossel e aplique este padrão visual em toda a sua campanha de dezembro.',
        imagePrompt: 'Warm festive fairy lights bokeh luxury studio scene',
        imageUrl: NATAL_LUXURY_PHOTOS[4],
      },
    ],
  },
];

const MOTIVATIONAL_QUOTES: Array<{ text: string; author: string; tag: string; imageUrl: string }> = [
  {
    text: 'Consistência silenciosa constrói impérios que o barulho não consegue copiar.',
    author: 'Mentalidade de Escala',
    tag: 'DISCIPLINA',
    imageUrl: EDITORIAL_ARTWORKS[1].url,
  },
  {
    text: 'Clareza visual e velocidade vencem o perfeito que nunca sai do papel.',
    author: 'Execução Editorial',
    tag: 'AÇÃO',
    imageUrl: EDITORIAL_ARTWORKS[0].url,
  },
  {
    text: 'Seu padrão de entrega é a sua maior estratégia de marketing.',
    author: 'Direção de Marca',
    tag: 'EXCELÊNCIA',
    imageUrl: EDITORIAL_ARTWORKS[2].url,
  },
  {
    text: 'Quem resolve dores reais nunca precisa implorar por atenção.',
    author: 'Negócios',
    tag: 'VALOR',
    imageUrl: EDITORIAL_ARTWORKS[6].url,
  },
];

const AD_BADGES = ['EDIÇÃO LIMITADA', 'LANÇAMENTO', 'COLEÇÃO NATAL', 'DESTAQUE', 'EXCLUSIVO'] as const;

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 5): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(test).width > maxWidth) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0,
) {
  ctx.save();
  if (radius > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

async function renderEditorialCardToPng(options: {
  theme: StudioTheme;
  layout: EditorialLayout;
  mode: CreativeMode;
  handle: string;
  logoUrl?: string | null;
  kicker: string;
  headline: string;
  body: string;
  footerRight?: string;
  priceText?: string;
  ctaText?: string;
  photoUrl?: string | null;
}): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível.');

  const { theme, layout } = options;
  const hasPhoto = Boolean(options.photoUrl);
  let loadedPhoto: HTMLImageElement | null = null;
  if (options.photoUrl) {
    try {
      loadedPhoto = await loadImg(options.photoUrl);
    } catch {
      loadedPhoto = null;
    }
  }

  // Base obsidian / porcelain canvas
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, theme.bg);
  bgGrad.addColorStop(1, theme.bgAccent);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const isFullBleed = layout === 'full-bleed' && Boolean(loadedPhoto);
  const isSplit = layout === 'split-gallery' && Boolean(loadedPhoto);
  const isSwiss = layout === 'swiss-minimal';
  const matchedArt = options.photoUrl ? EDITORIAL_ARTWORKS.find((a) => a.url === options.photoUrl) : undefined;
  const isLightFullBleed = isFullBleed && Boolean(matchedArt?.isLight);
  const isGraphicPoster = isFullBleed && Boolean(matchedArt?.isGraphicPoster);

  // Photo composition per layout
  if (isFullBleed && loadedPhoto) {
    drawCoverImage(ctx, loadedPhoto, 0, 0, W, H, 0);
    if (isLightFullBleed) {
      const botScrim = ctx.createLinearGradient(0, H * 0.56, 0, H);
      botScrim.addColorStop(0, 'rgba(243,241,234,0)');
      botScrim.addColorStop(0.55, 'rgba(243,241,234,0.82)');
      botScrim.addColorStop(1, 'rgba(243,241,234,0.98)');
      ctx.fillStyle = botScrim;
      ctx.fillRect(0, H * 0.56, W, H * 0.44);
    } else if (isGraphicPoster) {
      // Preserve crisp executive graphic in upper 55%; gentle clean fade only for bottom typography
      const botScrim = ctx.createLinearGradient(0, H * 0.54, 0, H);
      botScrim.addColorStop(0, 'rgba(6,6,8,0)');
      botScrim.addColorStop(0.45, 'rgba(6,6,8,0.74)');
      botScrim.addColorStop(1, theme.scrimBottom);
      ctx.fillStyle = botScrim;
      ctx.fillRect(0, H * 0.54, W, H * 0.46);
    } else {
      // Top subtle readability scrim for full-frame photos
      const topScrim = ctx.createLinearGradient(0, 0, 0, 320);
      topScrim.addColorStop(0, theme.scrimTop);
      topScrim.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, W, 320);
      const botScrim = ctx.createLinearGradient(0, H * 0.36, 0, H);
      botScrim.addColorStop(0, 'rgba(0,0,0,0)');
      botScrim.addColorStop(0.55, 'rgba(6,6,8,0.68)');
      botScrim.addColorStop(1, theme.scrimBottom);
      ctx.fillStyle = botScrim;
      ctx.fillRect(0, H * 0.36, W, H * 0.64);
    }
  } else if (isSplit && loadedPhoto) {
    drawCoverImage(ctx, loadedPhoto, 64, 152, W - 128, 610, 28);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(64, 152, W - 128, 610, 28);
    ctx.stroke();
  } else if (isSwiss && loadedPhoto) {
    // Editorial inset portrait/product frame on right-top
    drawCoverImage(ctx, loadedPhoto, W - 384, 152, 300, 360, 22);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(W - 384, 152, 300, 360, 22);
    ctx.stroke();
  }

  // Outer ultra-fine architectural border
  ctx.strokeStyle = isFullBleed
    ? isLightFullBleed
      ? 'rgba(9,9,11,0.14)'
      : 'rgba(255,255,255,0.16)'
    : theme.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(36, 36, W - 72, H - 72, 28);
  ctx.stroke();

  const textPrimary = isFullBleed ? (isLightFullBleed ? '#09090b' : '#ffffff') : theme.text;
  const textMuted = isFullBleed ? (isLightFullBleed ? 'rgba(9,9,11,0.68)' : 'rgba(255,255,255,0.78)') : theme.muted;

  // Top bar: Brand logo / handle + slide index
  const safeHandle = options.handle.trim() || '@suamarca';
  let handleX = 84;
  if (options.logoUrl) {
    try {
      const logoImg = await loadImg(options.logoUrl);
      const lh = 34;
      const lw = Math.min(140, (logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight)) * lh);
      ctx.drawImage(logoImg, 84, 78, lw, lh);
      handleX = 84 + lw + 18;
    } catch {
      // Ignore logo draw failure
    }
  }

  ctx.font = '500 24px "Geist", "Inter", system-ui, sans-serif';
  ctx.fillStyle = textMuted;
  ctx.textAlign = 'left';
  ctx.fillText(safeHandle, handleX, 104);

  if (options.footerRight) {
    ctx.textAlign = 'right';
    ctx.fillStyle = textPrimary;
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText(options.footerRight, W - 84, 104);
  }

  // Copy anchor position depends on layout
  const copyTop = isFullBleed ? 770 : isSplit ? 830 : hasPhoto ? 565 : 420;
  const copyMaxW = W - 168;

  // Precision kicker with micro crimson optical dot
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(90, copyTop - 9, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '500 21px "JetBrains Mono", monospace';
  ctx.fillStyle = textMuted;
  ctx.fillText(options.kicker.toUpperCase(), 110, copyTop);

  // Sculptural Space Grotesk Headline
  const headlineSize =
    options.mode === 'quote'
      ? 62
      : isSplit
        ? 52
        : isFullBleed
          ? 58
          : 64;
  ctx.font = `500 ${headlineSize}px "Space Grotesk", "Geist", system-ui, sans-serif`;
  ctx.fillStyle = textPrimary;
  const headlineText = options.mode === 'quote' ? `“${options.headline}”` : options.headline;
  const headlineLines = wrapCanvasText(ctx, headlineText, copyMaxW, 4);
  let y = copyTop + 74;
  for (const line of headlineLines) {
    ctx.fillText(line, 84, y);
    y += headlineSize * 1.14;
  }

  // Editorial Body copy
  if (options.body.trim()) {
    y += 14;
    ctx.font = '400 29px "Geist", "Inter", system-ui, sans-serif';
    ctx.fillStyle = textMuted;
    const bodyLines = wrapCanvasText(ctx, options.body, copyMaxW, 3);
    for (const line of bodyLines) {
      ctx.fillText(line, 84, y);
      y += 42;
    }
  }

  // Bottom editorial bar (no fake clickable CTA pill buttons)
  ctx.strokeStyle = isFullBleed
    ? isLightFullBleed
      ? 'rgba(9,9,11,0.14)'
      : 'rgba(255,255,255,0.16)'
    : theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(84, H - 178);
  ctx.lineTo(W - 84, H - 178);
  ctx.stroke();

  if (options.mode === 'ad') {
    if (options.priceText?.trim()) {
      ctx.font = '500 44px "Space Grotesk", system-ui, sans-serif';
      ctx.fillStyle = textPrimary;
      ctx.textAlign = 'left';
      ctx.fillText(options.priceText.trim(), 84, H - 98);
    } else {
      ctx.font = '500 20px "JetBrains Mono", monospace';
      ctx.fillStyle = textMuted;
      ctx.textAlign = 'left';
      ctx.fillText(safeHandle.toUpperCase(), 84, H - 104);
    }
    const rightNote = (options.ctaText?.trim() || safeHandle).toUpperCase();
    ctx.font = '500 21px "JetBrains Mono", monospace';
    ctx.fillStyle = textMuted;
    ctx.textAlign = 'right';
    ctx.fillText(rightNote, W - 84, H - 104);
  } else {
    ctx.fillStyle = textMuted;
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('CLAUTHOR · ESTÚDIO EDITORIAL', 84, H - 104);

    ctx.textAlign = 'right';
    ctx.fillStyle = textPrimary;
    ctx.fillText(options.mode === 'carousel' ? 'ARRASTE →' : safeHandle, W - 84, H - 104);
  }

  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar PNG.'))), 'image/png'),
  );
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function fileToDataUrl(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

export function CreativePostStudio({
  mode: initialMode = 'carousel',
  onBackHome,
}: {
  mode?: CreativeMode;
  onBackHome?: () => void;
}) {
  const runCarouselCopy = useServerFn(generateCarouselCopy);
  const runEditorialVisual = useServerFn(generateEditorialVisual);

  const [mode, setMode] = useState<CreativeMode>(initialMode);
  const [themeId, setThemeId] = useState<ThemeId>('obsidian-cinema');
  const [layout, setLayout] = useState<EditorialLayout>('full-bleed');
  const [brandKit, setBrandKit] = useState(() => loadGlobalBrandKit());
  const [handle, setHandle] = useState<string>(() => loadGlobalBrandKit().handle || '@suamarca');

  const [selectedSegment, setSelectedSegment] = useState<CarouselSegmentId>('negocios');
  const [slideCount, setSlideCount] = useState<CarouselSlideCount>(5);
  const [pickedLibraryIds, setPickedLibraryIds] = useState<string[]>(() =>
    getSegmentLibrary('negocios').slice(0, 5).map((item) => item.id),
  );
  const [libraryLightboxIdx, setLibraryLightboxIdx] = useState<number | null>(null);
  const libraryTrackRef = useRef<HTMLDivElement | null>(null);
  const studioShellRef = useRef<HTMLDivElement | null>(null);

  const [topicInput, setTopicInput] = useState('');
  const [contextDetail, setContextDetail] = useState('');
  const contextInputRef = useRef<HTMLInputElement | null>(null);
  const [slides, setSlides] = useState<CarouselSlide[]>(CAROUSEL_PRESETS[0].slides);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const [quoteIdx, setQuoteIdx] = useState(0);
  const [customQuote, setCustomQuote] = useState(MOTIVATIONAL_QUOTES[0].text);
  const [customAuthor, setCustomAuthor] = useState(MOTIVATIONAL_QUOTES[0].author);
  const [customTag, setCustomTag] = useState(MOTIVATIONAL_QUOTES[0].tag);
  const [quotePhotoUrl, setQuotePhotoUrl] = useState<string | null>(MOTIVATIONAL_QUOTES[0].imageUrl);

  const [adBadge, setAdBadge] = useState<string>(AD_BADGES[0]);
  const [adTitle, setAdTitle] = useState('Design de estúdio que eleva o valor da sua marca');
  const [adSubtitle, setAdSubtitle] = useState('Direção de arte cinematográfica pronta para publicar no Feed e Carrossel.');
  const [adPrice, setAdPrice] = useState('R$ 149,90');
  const [adEditorialNote, setAdEditorialNote] = useState('');
  const [adImageUrl, setAdImageUrl] = useState<string | null>(EDITORIAL_ARTWORKS[0].url);
  const [referenceDataUrl, setReferenceDataUrl] = useState<string | null>(null);

  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [generatingPhotoIdx, setGeneratingPhotoIdx] = useState<number | 'all' | 'single' | null>(null);
  const [generatingProgress, setGeneratingProgress] = useState<{ current: number; total: number } | null>(null);
  const [aiError, setAiError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  const slideFileRef = useRef<HTMLInputElement>(null);
  const adFileRef = useRef<HTMLInputElement>(null);

  const segmentItems = useMemo(() => getSegmentLibrary(selectedSegment), [selectedSegment]);
  const segmentMeta = useMemo(() => getSegmentMeta(selectedSegment), [selectedSegment]);

  const pickedLibraryItems = useMemo(() => {
    const map = new Map(CAROUSEL_LIBRARY.map((item) => [item.id, item]));
    return pickedLibraryIds.map((id) => map.get(id)).filter((item): item is CarouselLibraryItem => Boolean(item));
  }, [pickedLibraryIds]);

  useEffect(() => {
    if (libraryLightboxIdx === null || segmentItems.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLibraryLightboxIdx(null);
      } else if (event.key === 'ArrowRight') {
        setLibraryLightboxIdx((i) => (i === null ? 0 : (i + 1) % segmentItems.length));
      } else if (event.key === 'ArrowLeft') {
        setLibraryLightboxIdx((i) => (i === null ? 0 : (i - 1 + segmentItems.length) % segmentItems.length));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [libraryLightboxIdx, segmentItems.length]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const syncBrand = () => {
      const kit = loadGlobalBrandKit();
      setBrandKit(kit);
      if (kit.handle) setHandle(kit.handle);
    };
    window.addEventListener(BRAND_KIT_EVENT, syncBrand);
    return () => window.removeEventListener(BRAND_KIT_EVENT, syncBrand);
  }, []);

  const theme = useMemo(() => THEMES.find((t) => t.id === themeId) ?? THEMES[0], [themeId]);
  const currentSlide = slides[activeSlideIdx] ?? slides[0];

  const updateCurrentSlide = (patch: Partial<CarouselSlide>) => {
    setSlides((prev) => prev.map((s, idx) => (idx === activeSlideIdx ? { ...s, ...patch } : s)));
  };

  const buildSlidesForCount = (targetCount: number, baseSlides: CarouselSlide[], chosenItems: CarouselLibraryItem[]): CarouselSlide[] => {
    const pool = chosenItems.length > 0 ? chosenItems : segmentItems;
    return Array.from({ length: targetCount }, (_, idx) => {
      const existing = baseSlides[idx];
      const lib = pool[idx % Math.max(1, pool.length)];
      const num = String(idx + 1).padStart(2, '0');
      const defaultKicker =
        idx === 0
          ? `${num} · CAPA EDITORIAL`
          : idx === targetCount - 1
            ? `${num} · PRÓXIMO PASSO`
            : `${num} · ${lib?.category?.toUpperCase() || 'PONTO-CHAVE'}`;
      return {
        kicker: existing?.kicker || defaultKicker,
        headline:
          existing?.headline ||
          (idx === targetCount - 1
            ? 'Salve este carrossel e aplique na sua marca hoje.'
            : `${lib?.label || `Slide ${idx + 1}`}: direção visual que prende atenção.`),
        body:
          existing?.body ||
          'Edite este texto ou clique em Criar com IA para gerar o roteiro completo sob medida.',
        imagePrompt: lib?.stylePrompt || existing?.imagePrompt || 'Minimalist luxury editorial studio photograph',
        imageUrl: lib?.url || existing?.imageUrl || DEFAULT_EDITORIAL_PHOTOS[idx % DEFAULT_EDITORIAL_PHOTOS.length],
      };
    });
  };

  const handleSelectSegment = (seg: CarouselSegmentId) => {
    setSelectedSegment(seg);
    const items = getSegmentLibrary(seg);
    setPickedLibraryIds(items.slice(0, slideCount).map((item) => item.id));
    libraryTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
  };

  const handleSelectSlideCount = (nextCount: CarouselSlideCount) => {
    setSlideCount(nextCount);
    setPickedLibraryIds((prev) => {
      if (prev.length >= nextCount) return prev.slice(0, nextCount);
      const next = [...prev];
      for (const item of segmentItems) {
        if (next.length >= nextCount) break;
        if (!next.includes(item.id)) next.push(item.id);
      }
      return next;
    });
    const nextChosen = segmentItems.slice(0, nextCount);
    setSlides((prev) => buildSlidesForCount(nextCount, prev, pickedLibraryItems.length > 0 ? pickedLibraryItems : nextChosen));
    setActiveSlideIdx((i) => Math.min(i, nextCount - 1));
  };

  const toggleLibraryPick = (item: CarouselLibraryItem) => {
    setPickedLibraryIds((prev) => {
      if (prev.includes(item.id)) {
        return prev.filter((id) => id !== item.id);
      }
      if (prev.length >= slideCount) {
        return [...prev.slice(0, slideCount - 1), item.id];
      }
      return [...prev, item.id];
    });
  };

  const applyPickedLibraryToSlides = () => {
    const itemsToUse = pickedLibraryItems.length > 0 ? pickedLibraryItems : segmentItems.slice(0, slideCount);
    setSlides((prev) => buildSlidesForCount(slideCount, prev, itemsToUse));
    setActiveSlideIdx(0);
    studioShellRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const applyStudioArtwork = (art: EditorialArtwork) => {
    if (mode === 'carousel') {
      updateCurrentSlide({ imageUrl: art.url });
    } else if (mode === 'ad') {
      setAdImageUrl(art.url);
    } else {
      setQuotePhotoUrl(art.url);
    }
    if (art.isLight) {
      setThemeId('porcelain-editorial');
    } else if (art.id === 'versus-split' || art.id === 'viral-reach') {
      setThemeId('noir-crimson');
    } else if (art.id === 'creative-director') {
      setThemeId('champagne-studio');
    } else if (art.id === 'growth-ceo') {
      setThemeId('emerald-atelier');
    } else if (art.id === 'funnel-blueprint') {
      setThemeId('cobalt-studio');
    } else {
      setThemeId('obsidian-cinema');
    }
  };

  // Real AI Carousel Copywriter via Lovable AI Gateway (supports 5, 8, or 10 slides + segment + user context)
  const handleGenerateAiCarousel = async (alsoGeneratePhotos = false) => {
    const rawTopic = topicInput.trim();
    if (!rawTopic) {
      setAiError('Escreva o contexto ou tema do seu carrossel acima (ou clique em "Usar sugestão do segmento") para a IA criar os textos e imagens sob medida.');
      contextInputRef.current?.focus();
      contextInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const extraContext = contextDetail.trim();
    const combinedTopic = extraContext ? `${rawTopic}. Contexto adicional: ${extraContext}` : rawTopic;
    setGeneratingCopy(true);
    setAiError('');
    try {
      const res = await runCarouselCopy({
        data: {
          topic: combinedTopic.slice(0, 280),
          brandName: brandKit.brandName || undefined,
          slideCount,
          tone: theme.label,
          segment: segmentMeta.label,
        },
      });
      if (!res.ok) {
        setAiError(res.error);
        return;
      }
      const chosenPool = pickedLibraryItems.length > 0 ? pickedLibraryItems : segmentItems;
      const nextSlides: CarouselSlide[] = res.slides.map((s, idx) => {
        const lib = chosenPool[idx % Math.max(1, chosenPool.length)];
        const contextHint = extraContext ? ` Context & brand details: ${extraContext}.` : ` Carousel theme: ${rawTopic}.`;
        return {
          ...s,
          imagePrompt: lib
            ? `${s.imagePrompt}.${contextHint} Visual direction: ${lib.stylePrompt}`
            : `${s.imagePrompt}.${contextHint}`,
          imageUrl: lib?.url ?? slides[idx]?.imageUrl ?? DEFAULT_EDITORIAL_PHOTOS[idx % DEFAULT_EDITORIAL_PHOTOS.length],
        };
      });
      setSlides(nextSlides);
      setActiveSlideIdx(0);
      window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
      studioShellRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

      if (alsoGeneratePhotos && nextSlides.length > 0) {
        await runBatchPhotosForSlides(nextSlides);
      }
    } catch {
      setAiError('Não foi possível conectar com a IA agora. Tente novamente.');
    } finally {
      setGeneratingCopy(false);
    }
  };

  const runBatchPhotosForSlides = async (targetSlides: CarouselSlide[]) => {
    setAiError('');
    setGeneratingPhotoIdx('all');
    setGeneratingProgress({ current: 1, total: targetSlides.length });
    try {
      for (let i = 0; i < targetSlides.length; i++) {
        setActiveSlideIdx(i);
        setGeneratingProgress({ current: i + 1, total: targetSlides.length });
        const s = targetSlides[i];
        const res = await runEditorialVisual({
          data: {
            prompt: s.imagePrompt || `${s.headline} — minimalist luxury editorial studio photograph`,
            style: theme.id === 'porcelain-editorial' ? 'editorial-clean' : theme.id === 'champagne-studio' ? 'luxury-gold' : theme.id === 'noir-crimson' ? 'clauthor-red' : 'minimal-dark',
            referenceImage: referenceDataUrl ?? undefined,
          },
        });
        if (res.ok) {
          setSlides((prev) => prev.map((item, idx) => (idx === i ? { ...item, imageUrl: res.image } : item)));
          window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
        } else {
          setAiError(res.error);
          break;
        }
      }
    } catch {
      setAiError('Erro ao gerar fotos dos slides.');
    } finally {
      setGeneratingPhotoIdx(null);
      setGeneratingProgress(null);
    }
  };

  // Real AI Editorial Photo for current slide (or Quote / Ad)
  const handleGenerateAiPhotoForCurrent = async () => {
    setAiError('');
    const prompt =
      mode === 'carousel'
        ? currentSlide.imagePrompt || `${currentSlide.headline} — minimalist editorial studio photography`
        : mode === 'ad'
          ? `${adTitle}. ${adSubtitle}. High-end commercial product editorial photography`
          : `${customQuote} — atmospheric luxury editorial photography`;

    setGeneratingPhotoIdx(mode === 'carousel' ? activeSlideIdx : 'single');
    try {
      const res = await runEditorialVisual({
        data: {
          prompt,
          style: theme.id === 'porcelain-editorial' ? 'editorial-clean' : theme.id === 'champagne-studio' ? 'luxury-gold' : theme.id === 'noir-crimson' ? 'clauthor-red' : 'minimal-dark',
          referenceImage: referenceDataUrl ?? undefined,
        },
      });
      if (!res.ok) {
        setAiError(res.error);
        return;
      }
      if (mode === 'carousel') {
        updateCurrentSlide({ imageUrl: res.image });
      } else if (mode === 'ad') {
        setAdImageUrl(res.image);
      } else {
        setQuotePhotoUrl(res.image);
      }
      window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
    } catch {
      setAiError('Não foi possível gerar a fotografia editorial agora.');
    } finally {
      setGeneratingPhotoIdx(null);
    }
  };

  // Generate AI Editorial Photos for ALL slides in sequence
  const handleGenerateAllSlidePhotos = async () => {
    await runBatchPhotosForSlides(slides);
  };

  const handlePhotoUpload = async (file: File | undefined, applyToAll = false) => {
    if (!file || file.size > 10 * 1024 * 1024) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      setReferenceDataUrl(dataUrl);
      if (mode === 'carousel') {
        if (applyToAll) {
          setSlides((prev) => prev.map((s) => ({ ...s, imageUrl: dataUrl })));
        } else {
          updateCurrentSlide({ imageUrl: dataUrl });
        }
      } else if (mode === 'ad') {
        setAdImageUrl(dataUrl);
      } else {
        setQuotePhotoUrl(dataUrl);
      }
    } catch {
      setAiError('Não foi possível carregar a imagem selecionada.');
    }
  };

  const handleDownloadSingle = async () => {
    setExporting(true);
    try {
      const blob = await renderEditorialCardToPng(
        mode === 'carousel'
          ? {
              theme,
              layout,
              mode: 'carousel',
              handle,
              logoUrl: brandKit.logoDataUrl,
              kicker: currentSlide.kicker,
              headline: currentSlide.headline,
              body: currentSlide.body,
              photoUrl: currentSlide.imageUrl,
              footerRight: `${String(activeSlideIdx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`,
            }
          : mode === 'quote'
            ? {
                theme,
                layout,
                mode: 'quote',
                handle,
                logoUrl: brandKit.logoDataUrl,
                kicker: customTag,
                headline: customQuote,
                body: `— ${customAuthor}`,
                photoUrl: quotePhotoUrl,
                footerRight: 'EDITORIAL',
              }
            : {
                theme,
                layout,
                mode: 'ad',
                handle,
                logoUrl: brandKit.logoDataUrl,
                kicker: adBadge,
                headline: adTitle,
                body: adSubtitle,
                priceText: adPrice,
                ctaText: adEditorialNote,
                photoUrl: adImageUrl,
                footerRight: 'EDITORIAL',
              },
      );
      const name =
        mode === 'carousel'
          ? `clauthor-carrossel-slide-${activeSlideIdx + 1}.png`
          : mode === 'quote'
            ? 'clauthor-card-editorial-4x5.png'
            : 'clauthor-post-editorial-4x5.png';
      triggerDownload(blob, name);
      saveCreativeItem({
        kind: mode,
        title: mode === 'carousel' ? currentSlide.headline : mode === 'quote' ? customQuote.slice(0, 64) : adTitle,
        subtitle:
          mode === 'carousel'
            ? `Carrossel IA · Slide ${activeSlideIdx + 1}/${slides.length}`
            : mode === 'quote'
              ? customAuthor
              : `${adBadge}${adPrice ? ` · ${adPrice}` : ''}`,
        caption:
          mode === 'carousel'
            ? `${currentSlide.headline}\n${currentSlide.body}`
            : mode === 'quote'
              ? `“${customQuote}” — ${customAuthor}`
              : `${adTitle} · ${adSubtitle}`,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadAllCarousel = async () => {
    setExporting(true);
    try {
      for (let i = 0; i < slides.length; i++) {
        const slide = slides[i];
        const blob = await renderEditorialCardToPng({
          theme,
          layout,
          mode: 'carousel',
          handle,
          logoUrl: brandKit.logoDataUrl,
          kicker: slide.kicker,
          headline: slide.headline,
          body: slide.body,
          photoUrl: slide.imageUrl,
          footerRight: `${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`,
        });
        triggerDownload(blob, `clauthor-carrossel-slide-${i + 1}.png`);
        await new Promise((r) => setTimeout(r, 200));
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCopyCaption = async () => {
    const caption =
      mode === 'carousel'
        ? `${slides[0]?.headline}\n\n${slides.slice(1, 4).map((s) => `— ${s.headline}`).join('\n')}\n\n${slides[slides.length - 1]?.body}\n\n${handle}`
        : mode === 'quote'
          ? `“${customQuote}” — ${customAuthor}\n\n${handle}`
          : `${adBadge}: ${adTitle}\n\n${adSubtitle}${adPrice ? `\n${adPrice}` : ''}${adEditorialNote ? `\n${adEditorialNote}` : ''}\n\n${handle}`;
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  const activePhotoUrl = mode === 'carousel' ? currentSlide.imageUrl : mode === 'ad' ? adImageUrl : quotePhotoUrl;
  const isFullBleedPreview = layout === 'full-bleed' && Boolean(activePhotoUrl);
  const isLightFullBleedPreview =
    isFullBleedPreview && Boolean(activePhotoUrl && EDITORIAL_ARTWORKS.some((a) => a.url === activePhotoUrl && a.isLight));
  const previewText = isFullBleedPreview ? (isLightFullBleedPreview ? '#09090b' : '#ffffff') : theme.text;
  const previewMuted = isFullBleedPreview
    ? isLightFullBleedPreview
      ? 'rgba(9,9,11,0.68)'
      : 'rgba(255,255,255,0.78)'
    : theme.muted;

  return (
    <div className="cps-editorial-wrap">
      {/* Top escape bar so user is never trapped */}
      <div className="cl-studio-back-row">
        <button
          type="button"
          className="cl-back-home-btn"
          onClick={() => {
            if (onBackHome) {
              onBackHome();
            } else {
              window.location.href = '/';
            }
          }}
        >
          <ArrowLeft size={14} />
          <span>Voltar para Home</span>
        </button>
        <span className="cl-studio-back-hint">
          {mode === 'carousel'
            ? `Biblioteca Editorial · ${CAROUSEL_LIBRARY.length} referências em 6 segmentos`
            : 'Estúdio Editorial IA · 1080 × 1350'}
        </span>
      </div>

      {/* Studio Header & Mode Switcher */}
      <div className="cps-editorial-head">
        <div>
          <span className="cps-kicker">ESTÚDIO EDITORIAL IA · 1080 × 1350</span>
          <h2>Carrossel Visual, Anúncios &amp; Cards com Fotografia IA</h2>
          <p>Escolha as melhores referências do seu segmento, defina 5, 8 ou 10 slides e gere seu carrossel pronto para postar.</p>
        </div>
        <div className="cps-studio-tabs" role="tablist" aria-label="Formato do estúdio editorial">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'carousel'}
            className={`cps-studio-tab${mode === 'carousel' ? ' is-active' : ''}`}
            onClick={() => setMode('carousel')}
          >
            <IconGridCanvas size={14} /> Carrossel IA
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ad'}
            className={`cps-studio-tab${mode === 'ad' ? ' is-active' : ''}`}
            onClick={() => setMode('ad')}
          >
            <IconSignalBeam size={14} /> Anúncio Editorial
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'quote'}
            className={`cps-studio-tab${mode === 'quote' ? ' is-active' : ''}`}
            onClick={() => setMode('quote')}
          >
            <IconScriptLine size={14} /> Card de Autoridade
          </button>
        </div>
      </div>

      {aiError && <div className="ms-chat-error">{aiError}</div>}

      {/* Visual-First Segmented Editorial Library Album (Carousel Mode) */}
      {mode === 'carousel' && (
        <section className="cps-library-showcase" aria-label="Biblioteca de imagens por segmento">
          <div className="cps-lib-top">
            <div className="cps-lib-title">
              <span className="cps-kicker">BIBLIOTECA POR SEGMENTO · ESCOLHA SUAS REFERÊNCIAS</span>
              <h3>{segmentMeta.label}</h3>
              <p>{segmentMeta.tagline}</p>
            </div>
            <div className="cps-lib-controls">
              <div className="cps-count-switcher" role="group" aria-label="Quantidade de slides do carrossel">
                {([5, 8, 10] as CarouselSlideCount[]).map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={`cps-count-btn${slideCount === count ? ' is-active' : ''}`}
                    onClick={() => handleSelectSlideCount(count)}
                  >
                    {count} slides
                  </button>
                ))}
              </div>
              <span className="cps-lib-counter">
                <strong>{pickedLibraryIds.length}</strong> / {slideCount} escolhidas
              </span>
            </div>
          </div>

          {/* Segment Filter Pills */}
          <div className="cps-segment-pills" role="tablist" aria-label="Filtrar biblioteca por segmento">
            {CAROUSEL_SEGMENTS.map((seg) => (
              <button
                key={seg.id}
                type="button"
                role="tab"
                aria-selected={selectedSegment === seg.id}
                className={`cps-segment-pill${selectedSegment === seg.id ? ' is-active' : ''}`}
                onClick={() => handleSelectSegment(seg.id)}
              >
                {seg.shortLabel}
              </button>
            ))}
          </div>

          {/* Large Visual Carousel Track with Left/Right Arrows */}
          <div className="cps-lib-stage">
            <button
              type="button"
              className="seas-showcase-arrow is-left"
              onClick={() => libraryTrackRef.current?.scrollBy({ left: -520, behavior: 'smooth' })}
              aria-label="Ver referências anteriores"
            >
              <ChevronLeft size={22} />
            </button>

            <div className="cps-lib-track" ref={libraryTrackRef}>
              {segmentItems.map((item, idx) => {
                const pickOrder = pickedLibraryIds.indexOf(item.id);
                const isPicked = pickOrder !== -1;
                return (
                  <div
                    key={item.id}
                    className={`cps-lib-card${isPicked ? ' is-picked' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isPicked}
                    onClick={() => toggleLibraryPick(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleLibraryPick(item);
                      }
                    }}
                  >
                    {item.url ? (
                      <img src={item.url} alt={item.label} loading="lazy" />
                    ) : (
                      <div
                        className="cps-lib-blueprint"
                        style={{ background: item.previewGradient }}
                      >
                        <span
                          className="cps-lib-blueprint-orb"
                          style={{ background: item.accentColor }}
                        />
                        <span className="cps-lib-blueprint-chip">
                          <Sparkles size={11} /> {item.compositionTag}
                        </span>
                      </div>
                    )}
                    <div className="cps-lib-card-top">
                      <span className={`cps-lib-pick-badge${isPicked ? ' is-picked' : ''}`}>
                        {isPicked ? `#${pickOrder + 1}` : '+ Escolher'}
                      </span>
                      {item.url && (
                        <button
                          type="button"
                          className="cps-lib-zoom-btn"
                          aria-label={`Ampliar ${item.label}`}
                          title="Ampliar imagem"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLibraryLightboxIdx(idx);
                          }}
                        >
                          <Maximize2 size={13} />
                        </button>
                      )}
                    </div>
                    {item.badge && <span className="cps-lib-tag">{item.badge}</span>}
                    <div className="cps-lib-card-meta">
                      <strong>{item.label}</strong>
                      <span>{item.category}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className="seas-showcase-arrow is-right"
              onClick={() => libraryTrackRef.current?.scrollBy({ left: 520, behavior: 'smooth' })}
              aria-label="Ver mais referências"
            >
              <ChevronRight size={22} />
            </button>
          </div>

          {/* Context Briefing Box — guides both Carousel Copy & AI Images */}
          <div className="cps-lib-context-box">
            <div className="cps-lib-context-head">
              <span className="cps-kicker">CONTE O CONTEXTO DO SEU CARROSSEL (TEXTOS + IMAGENS)</span>
              <button
                type="button"
                className="cps-lib-ghost-btn"
                onClick={() => {
                  setTopicInput(segmentMeta.defaultTopic);
                  setAiError('');
                }}
              >
                Usar sugestão do segmento
              </button>
            </div>
            <div className="cps-lib-context-grid">
              <input
                ref={contextInputRef}
                type="text"
                className="ds-input"
                value={topicInput}
                onChange={(e) => {
                  setTopicInput(e.target.value);
                  if (aiError) setAiError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleGenerateAiCarousel(true);
                }}
                placeholder={`Sobre o que é o carrossel? Ex.: ${segmentMeta.defaultTopic}`}
                aria-label="Contexto ou tema principal do carrossel"
              />
              <input
                type="text"
                className="ds-input"
                value={contextDetail}
                onChange={(e) => setContextDetail(e.target.value)}
                placeholder="Detalhes extras (público, oferta, cores ou produto nas imagens — opcional)"
                aria-label="Detalhes extras para textos e imagens do carrossel"
              />
            </div>
          </div>

          {/* Bottom Guided Action Bar */}
          <div className="cps-lib-footer">
            <div className="cps-lib-footer-left">
              <button
                type="button"
                className="cps-lib-ghost-btn"
                onClick={() => setPickedLibraryIds(segmentItems.slice(0, slideCount).map((i) => i.id))}
              >
                Top {slideCount} do segmento
              </button>
              <button
                type="button"
                className="cps-lib-ghost-btn"
                onClick={() => setPickedLibraryIds([])}
              >
                Limpar seleção
              </button>
            </div>
            <div className="cps-lib-footer-actions">
              <button
                type="button"
                className="ds-btn ds-btn-outline ds-btn-sm"
                onClick={applyPickedLibraryToSlides}
              >
                <Check size={14} />
                Aplicar direções nos {pickedLibraryIds.length || slideCount} slides
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={generatingCopy || generatingPhotoIdx === 'all'}
                onClick={() => void handleGenerateAiCarousel(true)}
              >
                {generatingCopy || generatingPhotoIdx === 'all' ? (
                  <>
                    <LoaderCircle size={14} className="ms-spinner" />
                    {generatingProgress
                      ? `Recriando imagem ${generatingProgress.current} de ${generatingProgress.total}…`
                      : `Criando ${slideCount} slides inéditos…`}
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    Recriar carrossel ({slideCount} imagens inéditas IA)
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Fullscreen Lightbox for Library Reference Preview */}
      {libraryLightboxIdx !== null && segmentItems[libraryLightboxIdx]?.url && (() => {
        const activeItem = segmentItems[libraryLightboxIdx];
        const pickOrder = pickedLibraryIds.indexOf(activeItem.id);
        const isPicked = pickOrder !== -1;
        return (
          <div
            className="seas-lightbox-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`Referência ${activeItem.label}`}
            onClick={() => setLibraryLightboxIdx(null)}
          >
            <div className="seas-lightbox-shell" onClick={(e) => e.stopPropagation()}>
              <div className="seas-lightbox-top">
                <div>
                  <strong>{activeItem.label}</strong>
                  <span>
                    {segmentMeta.shortLabel} · {activeItem.category} · {libraryLightboxIdx + 1} / {segmentItems.length}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className={`ds-btn ds-btn-sm ${isPicked ? 'ds-btn-primary' : 'ds-btn-outline'}`}
                    onClick={() => toggleLibraryPick(activeItem)}
                  >
                    {isPicked ? `✓ Selecionada (#${pickOrder + 1})` : `+ Escolher (${pickedLibraryIds.length}/${slideCount})`}
                  </button>
                  <button
                    type="button"
                    className="seas-lightbox-close"
                    onClick={() => setLibraryLightboxIdx(null)}
                    aria-label="Fechar visualização"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="seas-lightbox-stage">
                <button
                  type="button"
                  className="seas-lightbox-nav is-prev"
                  onClick={() =>
                    setLibraryLightboxIdx((i) => (i === null ? 0 : (i - 1 + segmentItems.length) % segmentItems.length))
                  }
                  aria-label="Imagem anterior"
                >
                  <ChevronLeft size={26} />
                </button>
                <img src={activeItem.url} alt={activeItem.label} className="seas-lightbox-img" />
                <button
                  type="button"
                  className="seas-lightbox-nav is-next"
                  onClick={() =>
                    setLibraryLightboxIdx((i) => (i === null ? 0 : (i + 1) % segmentItems.length))
                  }
                  aria-label="Próxima imagem"
                >
                  <ChevronRight size={26} />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <div className="cps-shell" ref={studioShellRef}>
        <div className="cps-controls">
          {/* Layout & Theme Bar */}
          <div className="cps-block">
            <div className="cps-row-between">
              <span className="cps-kicker">DIREÇÃO DE ARTE &amp; LAYOUT</span>
              <input
                type="text"
                className="cps-handle-input"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@suamarca"
                aria-label="Assinatura da marca"
              />
            </div>
            <div className="cps-theme-row">
              {EDITORIAL_LAYOUTS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={`cps-theme-pill${layout === l.id ? ' is-active' : ''}`}
                  onClick={() => setLayout(l.id)}
                  title={l.hint}
                >
                  <IconContactSheet size={12} /> {l.label}
                </button>
              ))}
            </div>
            <div className="cps-theme-row">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`cps-theme-pill${themeId === t.id ? ' is-active' : ''}`}
                  onClick={() => setThemeId(t.id)}
                >
                  <span className="cps-theme-dot" style={{ background: t.bg, borderColor: t.accent }} />
                  {t.label}
                </button>
              ))}
            </div>
            <div className="cps-artwork-gallery">
              <div className="cps-row-between">
                <span className="cps-kicker">EMPRESÁRIOS &amp; PUBLICIDADE · 1 CLIQUE</span>
                <span style={{ fontSize: 11, color: 'var(--text-3)' }}>Sem gastar tokens</span>
              </div>
              <div className="cps-artwork-strip">
                {EDITORIAL_ARTWORKS.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    className={`cps-artwork-thumb${activePhotoUrl === art.url ? ' is-active' : ''}`}
                    onClick={() => applyStudioArtwork(art)}
                    title={`${art.label} · ${art.category}`}
                  >
                    <img src={art.url} alt={art.label} loading="lazy" />
                    <span>{art.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* CAROUSEL AI CONTROLS */}
          {mode === 'carousel' && (
            <>
              <div className="cps-block">
                <span className="cps-kicker">1. ROTEIRO REAL COM IA</span>
                <div className="cps-topic-bar">
                  <input
                    type="text"
                    className="ds-input"
                    value={topicInput}
                    onChange={(e) => setTopicInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleGenerateAiCarousel(false);
                    }}
                    placeholder={`Ex.: ${segmentMeta.defaultTopic}`}
                  />
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    disabled={generatingCopy}
                    onClick={() => void handleGenerateAiCarousel(false)}
                  >
                    {generatingCopy ? <LoaderCircle size={13} className="ms-spinner" /> : <IconPulseWave size={13} />}
                    {generatingCopy ? 'Criando…' : `Criar ${slideCount} slides`}
                  </button>
                </div>
                <div className="cps-presets-row">
                  {CAROUSEL_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="cps-preset-chip"
                      onClick={() => {
                        setSlides(p.slides);
                        setTopicInput(p.topic);
                        setActiveSlideIdx(0);
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cps-block">
                <div className="cps-row-between">
                  <span className="cps-kicker">
                    2. SLIDE {activeSlideIdx + 1} DE {slides.length} · FOTO &amp; TEXTO
                  </span>
                  <div className="cps-slide-nav">
                    <button
                      type="button"
                      className="cps-icon-btn"
                      onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                      disabled={activeSlideIdx === 0}
                      aria-label="Slide anterior"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      type="button"
                      className="cps-icon-btn"
                      onClick={() => setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                      disabled={activeSlideIdx === slides.length - 1}
                      aria-label="Próximo slide"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>

                {/* Slide thumbnail strip */}
                <div className="cps-slide-dots">
                  {slides.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`cps-slide-dot${idx === activeSlideIdx ? ' is-active' : ''}`}
                      onClick={() => setActiveSlideIdx(idx)}
                      title={s.headline}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </button>
                  ))}
                </div>

                {/* Photo actions for this slide */}
                <div className="cps-photo-actions">
                  <input
                    ref={slideFileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      void handlePhotoUpload(e.target.files?.[0], false);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    disabled={generatingPhotoIdx !== null}
                    onClick={() => void handleGenerateAiPhotoForCurrent()}
                  >
                    {generatingPhotoIdx === activeSlideIdx ? (
                      <LoaderCircle size={13} className="ms-spinner" />
                    ) : (
                      <IconFrame size={13} />
                    )}
                    {generatingPhotoIdx === activeSlideIdx ? 'Gerando foto…' : 'Gerar foto IA deste slide'}
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    disabled={generatingPhotoIdx !== null}
                    onClick={() => void handleGenerateAllSlidePhotos()}
                  >
                    {generatingPhotoIdx === 'all' ? (
                      <LoaderCircle size={13} className="ms-spinner" />
                    ) : (
                      <RefreshCw size={12} />
                    )}
                    {generatingPhotoIdx === 'all' ? 'Gerando todos…' : `Gerar todas (${slides.length})`}
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => slideFileRef.current?.click()}
                  >
                    <IconUploadTray size={13} /> Subir foto
                  </button>
                  {currentSlide.imageUrl && (
                    <button
                      type="button"
                      className="cps-icon-btn"
                      title="Remover foto deste slide"
                      onClick={() => updateCurrentSlide({ imageUrl: null })}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                <label className="cps-field">
                  <span>Rótulo do slide</span>
                  <input
                    type="text"
                    className="ds-input"
                    value={currentSlide.kicker}
                    onChange={(e) => updateCurrentSlide({ kicker: e.target.value })}
                  />
                </label>
                <label className="cps-field">
                  <span>Título principal</span>
                  <input
                    type="text"
                    className="ds-input"
                    value={currentSlide.headline}
                    onChange={(e) => updateCurrentSlide({ headline: e.target.value })}
                  />
                </label>
                <label className="cps-field">
                  <span>Texto complementar</span>
                  <textarea
                    className="ds-input cps-textarea"
                    rows={2}
                    value={currentSlide.body}
                    onChange={(e) => updateCurrentSlide({ body: e.target.value })}
                  />
                </label>
              </div>
            </>
          )}

          {/* EDITORIAL AD CONTROLS */}
          {mode === 'ad' && (
            <div className="cps-block">
              <span className="cps-kicker">ANÚNCIO EDITORIAL · PRODUTO + OFERTA</span>
              <input
                ref={adFileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  void handlePhotoUpload(e.target.files?.[0], false);
                  e.target.value = '';
                }}
              />
              <div className="cps-photo-actions">
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={generatingPhotoIdx !== null}
                  onClick={() => void handleGenerateAiPhotoForCurrent()}
                >
                  {generatingPhotoIdx === 'single' ? <LoaderCircle size={13} className="ms-spinner" /> : <IconFrame size={13} />}
                  {generatingPhotoIdx === 'single' ? 'Gerando foto…' : 'Gerar foto IA'}
                </button>
                <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => adFileRef.current?.click()}>
                  <IconUploadTray size={13} /> {adImageUrl ? 'Trocar foto' : 'Subir foto do produto'}
                </button>
                {adImageUrl && (
                  <button type="button" className="cps-icon-btn" onClick={() => setAdImageUrl(null)} title="Remover foto">
                    <Trash2 size={13} />
                  </button>
                )}
              </div>

              <div className="cps-presets-row">
                {AD_BADGES.map((b) => (
                  <button
                    key={b}
                    type="button"
                    className={`cps-preset-chip${adBadge === b ? ' is-active' : ''}`}
                    onClick={() => setAdBadge(b)}
                  >
                    {b}
                  </button>
                ))}
              </div>
              <label className="cps-field">
                <span>Título da campanha</span>
                <input type="text" className="ds-input" value={adTitle} onChange={(e) => setAdTitle(e.target.value)} />
              </label>
              <label className="cps-field">
                <span>Benefício principal</span>
                <textarea className="ds-input cps-textarea" rows={2} value={adSubtitle} onChange={(e) => setAdSubtitle(e.target.value)} />
              </label>
              <div className="cps-grid-2">
                <label className="cps-field">
                  <span>Preço / Oferta (opcional)</span>
                  <input
                    type="text"
                    className="ds-input"
                    value={adPrice}
                    onChange={(e) => setAdPrice(e.target.value)}
                    placeholder="Ex.: R$ 149,90"
                  />
                </label>
                <label className="cps-field">
                  <span>Detalhe editorial (opcional)</span>
                  <input
                    type="text"
                    className="ds-input"
                    value={adEditorialNote}
                    onChange={(e) => setAdEditorialNote(e.target.value)}
                    placeholder="Sem botão · ex.: COLEÇÃO 2026"
                  />
                </label>
              </div>
            </div>
          )}

          {/* AUTHORITY QUOTE CARD CONTROLS */}
          {mode === 'quote' && (
            <div className="cps-block">
              <div className="cps-row-between">
                <span className="cps-kicker">CARD DE AUTORIDADE COM FOTO EDITORIAL</span>
                <button
                  type="button"
                  className="cps-preset-chip"
                  onClick={() => {
                    const next = (quoteIdx + 1) % MOTIVATIONAL_QUOTES.length;
                    setQuoteIdx(next);
                    setCustomQuote(MOTIVATIONAL_QUOTES[next].text);
                    setCustomAuthor(MOTIVATIONAL_QUOTES[next].author);
                    setCustomTag(MOTIVATIONAL_QUOTES[next].tag);
                    setQuotePhotoUrl(MOTIVATIONAL_QUOTES[next].imageUrl);
                  }}
                >
                  Próxima ideia →
                </button>
              </div>
              <div className="cps-photo-actions">
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={generatingPhotoIdx !== null}
                  onClick={() => void handleGenerateAiPhotoForCurrent()}
                >
                  {generatingPhotoIdx === 'single' ? <LoaderCircle size={13} className="ms-spinner" /> : <IconFrame size={13} />}
                  {generatingPhotoIdx === 'single' ? 'Gerando foto…' : 'Gerar foto IA de fundo'}
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => slideFileRef.current?.click()}
                >
                  <ImageIcon size={13} /> Subir foto
                </button>
                <input
                  ref={slideFileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    void handlePhotoUpload(e.target.files?.[0], false);
                    e.target.value = '';
                  }}
                />
              </div>
              <label className="cps-field">
                <span>Frase principal</span>
                <textarea className="ds-input cps-textarea" rows={3} value={customQuote} onChange={(e) => setCustomQuote(e.target.value)} />
              </label>
              <div className="cps-grid-2">
                <label className="cps-field">
                  <span>Selo</span>
                  <input type="text" className="ds-input" value={customTag} onChange={(e) => setCustomTag(e.target.value)} />
                </label>
                <label className="cps-field">
                  <span>Assinatura / Autor</span>
                  <input type="text" className="ds-input" value={customAuthor} onChange={(e) => setCustomAuthor(e.target.value)} />
                </label>
              </div>
            </div>
          )}

          {/* Export Actions */}
          <div className="cps-export-row">
            <button
              type="button"
              className="ds-btn ds-btn-primary"
              disabled={exporting}
              onClick={() => void handleDownloadSingle()}
            >
              <Download size={14} />
              {exporting ? 'Exportando…' : mode === 'carousel' ? `Baixar Slide ${activeSlideIdx + 1} (PNG HD)` : 'Baixar Arte 4:5 (PNG HD)'}
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-secondary"
              disabled={exporting}
              onClick={async () => {
                setExporting(true);
                setAiError('');
                try {
                  const blob = await renderEditorialCardToPng(
                    mode === 'carousel'
                      ? {
                          theme,
                          layout,
                          mode: 'carousel',
                          handle,
                          logoUrl: brandKit.logoDataUrl,
                          kicker: currentSlide.kicker,
                          headline: currentSlide.headline,
                          body: currentSlide.body,
                          photoUrl: currentSlide.imageUrl,
                          footerRight: `${String(activeSlideIdx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`,
                        }
                      : mode === 'quote'
                        ? {
                            theme,
                            layout,
                            mode: 'quote',
                            handle,
                            logoUrl: brandKit.logoDataUrl,
                            kicker: customTag,
                            headline: customQuote,
                            body: `— ${customAuthor}`,
                            photoUrl: quotePhotoUrl,
                            footerRight: 'EDITORIAL',
                          }
                        : {
                            theme,
                            layout,
                            mode: 'ad',
                            handle,
                            logoUrl: brandKit.logoDataUrl,
                            kicker: adBadge,
                            headline: adTitle,
                            body: adSubtitle,
                            priceText: adPrice,
                            ctaText: adEditorialNote,
                            photoUrl: adImageUrl,
                            footerRight: 'EDITORIAL',
                          },
                  );
                  const caption =
                    mode === 'carousel'
                      ? `${slides[0]?.headline}\n\n${slides.slice(1, 4).map((s) => `— ${s.headline}`).join('\n')}\n\n${slides[slides.length - 1]?.body}\n\n${handle}`
                      : mode === 'quote'
                        ? `“${customQuote}” — ${customAuthor}\n\n${handle}`
                        : `${adBadge}: ${adTitle}\n\n${adSubtitle}${adPrice ? `\n${adPrice}` : ''}\n\n${handle}`;
                  const res = await shareImageNatively({
                    blob,
                    filename: mode === 'carousel' ? `clauthor-slide-${activeSlideIdx + 1}.png` : 'clauthor-arte.png',
                    title: mode === 'carousel' ? currentSlide.headline : adTitle,
                    caption,
                  });
                  if (res.ok) {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 3000);
                  } else if (!res.cancelled) {
                    setAiError(res.message);
                  }
                } finally {
                  setExporting(false);
                }
              }}
            >
              <Share2 size={14} /> Compartilhar (WhatsApp / Instagram)
            </button>
            {mode === 'carousel' && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary"
                disabled={exporting}
                onClick={() => void handleDownloadAllCarousel()}
              >
                <Download size={14} /> Baixar {slides.length} slides
              </button>
            )}
            <button type="button" className="ds-btn ds-btn-ghost" onClick={() => void handleCopyCaption()}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Legenda copiada' : 'Copiar legenda'}
            </button>
          </div>
        </div>

        {/* Live 4:5 High-Craft Editorial Preview */}
        <div className="cps-preview-wrap">
          <div
            className={`cps-canvas-card is-layout-${layout}${isFullBleedPreview ? ' is-full-bleed' : ''}`}
            style={{
              background: `linear-gradient(155deg, ${theme.bg}, ${theme.bgAccent})`,
              color: previewText,
              borderColor: isFullBleedPreview
                ? isLightFullBleedPreview
                  ? 'rgba(9,9,11,0.14)'
                  : 'rgba(255,255,255,0.16)'
                : theme.border,
            }}
          >
            {/* Full-Bleed Photography / Poster Layer */}
            {isFullBleedPreview && activePhotoUrl && (
              <>
                <img src={activePhotoUrl} alt="" className="cps-card-bg-photo" />
                <div
                  className="cps-card-scrim"
                  style={{
                    background: isLightFullBleedPreview
                      ? 'linear-gradient(180deg, rgba(243,241,234,0) 54%, rgba(243,241,234,0.82) 78%, rgba(243,241,234,0.98) 100%)'
                      : EDITORIAL_ARTWORKS.some((a) => a.url === activePhotoUrl && a.isGraphicPoster)
                        ? `linear-gradient(180deg, rgba(0,0,0,0) 52%, rgba(6,6,8,0.74) 76%, ${theme.scrimBottom} 100%)`
                        : `linear-gradient(180deg, ${theme.scrimTop} 0%, rgba(0,0,0,0.06) 36%, rgba(6,6,8,0.68) 64%, ${theme.scrimBottom} 100%)`,
                  }}
                />
              </>
            )}

            <div className="cps-card-inner">
              <div className="cps-card-top">
                <span className="cps-card-brand-left" style={{ color: previewMuted }}>
                  {brandKit.logoDataUrl && (
                    <img src={brandKit.logoDataUrl} alt="" className="cps-card-brand-logo" />
                  )}
                  <span>{handle || '@suamarca'}</span>
                </span>
                <span className="cps-card-index" style={{ color: previewText }}>
                  {mode === 'carousel'
                    ? `${String(activeSlideIdx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`
                    : 'EDITORIAL'}
                </span>
              </div>

              {/* Split Gallery Photo Window */}
              {layout === 'split-gallery' && activePhotoUrl && (
                <div className="cps-card-split-photo" style={{ borderColor: theme.border }}>
                  <img src={activePhotoUrl} alt="" />
                </div>
              )}

              {/* Swiss Minimal Inset Photo */}
              {layout === 'swiss-minimal' && activePhotoUrl && (
                <div className="cps-card-swiss-photo" style={{ borderColor: theme.border }}>
                  <img src={activePhotoUrl} alt="" />
                </div>
              )}

              <div className="cps-card-main">
                <span className="cps-card-kicker-line" style={{ color: previewMuted }}>
                  <i aria-hidden="true" />
                  {(mode === 'carousel' ? currentSlide.kicker : mode === 'quote' ? customTag : adBadge).toUpperCase()}
                </span>
                <h3 className="cps-card-headline" style={{ color: previewText }}>
                  {mode === 'carousel' ? currentSlide.headline : mode === 'quote' ? `“${customQuote}”` : adTitle}
                </h3>
                <p className="cps-card-body" style={{ color: previewMuted }}>
                  {mode === 'carousel' ? currentSlide.body : mode === 'quote' ? `— ${customAuthor}` : adSubtitle}
                </p>
              </div>

              <div
                className="cps-card-foot"
                style={{
                  borderTopColor: isFullBleedPreview
                    ? isLightFullBleedPreview
                      ? 'rgba(9,9,11,0.14)'
                      : 'rgba(255,255,255,0.16)'
                    : theme.border,
                }}
              >
                {mode === 'ad' ? (
                  <>
                    {adPrice.trim() ? (
                      <strong className="cps-card-price" style={{ color: previewText }}>{adPrice}</strong>
                    ) : (
                      <span className="cps-card-foot-label" style={{ color: previewMuted }}>
                        CLAUTHOR · ESTÚDIO
                      </span>
                    )}
                    <span className="cps-card-editorial-note" style={{ color: previewMuted }}>
                      {adEditorialNote.trim() || handle || '@suamarca'}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="cps-card-foot-label" style={{ color: previewMuted }}>
                      CLAUTHOR · ESTÚDIO
                    </span>
                    <span className="cps-card-foot-arrow" style={{ color: previewText }}>
                      {mode === 'carousel' ? 'ARRASTE →' : handle || '@suamarca'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <span className="cps-preview-hint">1080 × 1350 px (4:5) · Fotografia + tipografia editorial</span>
        </div>
      </div>
    </div>
  );
}

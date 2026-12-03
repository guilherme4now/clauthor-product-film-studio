import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  LoaderCircle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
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

export type CreativeMode = 'carousel' | 'ad' | 'quote';
type ThemeId = 'obsidian-cinema' | 'porcelain-editorial' | 'noir-crimson' | 'champagne-studio';
type EditorialLayout = 'full-bleed' | 'split-gallery' | 'swiss-minimal';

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
    scrimBottom: 'rgba(6,6,8,0.94)',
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
    border: 'rgba(9,9,11,0.11)',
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
    scrimTop: 'rgba(8,6,8,0.45)',
    scrimBottom: 'rgba(8,6,8,0.95)',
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
    scrimTop: 'rgba(11,10,8,0.4)',
    scrimBottom: 'rgba(11,10,8,0.94)',
  },
];

const EDITORIAL_LAYOUTS: Array<{ id: EditorialLayout; label: string; hint: string }> = [
  { id: 'full-bleed', label: 'Foto Editorial', hint: 'Imagem em tela cheia + tipografia' },
  { id: 'split-gallery', label: 'Galeria Split', hint: 'Janela de foto no topo + texto abaixo' },
  { id: 'swiss-minimal', label: 'Suíço Minimal', hint: 'Tipografia limpa + foto em destaque' },
];

type CarouselSlide = {
  kicker: string;
  headline: string;
  body: string;
  imagePrompt: string;
  imageUrl?: string | null;
};

const DEFAULT_EDITORIAL_PHOTOS = [
  '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.webp',
  '/images/gallery/Embalagem_Funko_Casal_Natalino.webp',
  '/images/gallery/a775fcb4-7a77-4015-9d31-31bc5e0532d6.webp',
  '/images/christmas/Confronto_Natalino_na_Floresta_Nevada.webp',
  '/images/pets/pet-bengalas-neve-cachorro.jpg',
];

const CAROUSEL_PRESETS: Array<{ id: string; label: string; topic: string; slides: CarouselSlide[] }> = [
  {
    id: 'vendas',
    label: 'Vendas & Conversão',
    topic: 'Por que seu produto não vende todo dia (e como destravar em 3 passos)',
    slides: [
      {
        kicker: '01 · CAPA EDITORIAL',
        headline: 'Você não tem problema de tráfego. Você tem problema de clareza visual.',
        body: 'Arraste para ver os 3 ajustes de direção de arte que multiplicam sua conversão.',
        imagePrompt: 'Minimalist luxury product photography on obsidian pedestal with dramatic directional softbox lighting, architectural shadow lines',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[0],
      },
      {
        kicker: '02 · O ERRO COMUM',
        headline: 'Mostrar o produto sem contexto destrói o valor percebido',
        body: 'As pessoas não compram especificações técnicas. Elas compram o desejo que a cena desperta em 2 segundos.',
        imagePrompt: 'Close-up editorial photograph of luxury packaging held gently in warm golden studio light, dark moody background, 85mm shallow depth of field',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[1],
      },
      {
        kicker: '03 · A VIRADA',
        headline: 'Prova visual cinematográfica nos primeiros 3 segundos',
        body: 'Iluminação de estúdio, composição limpa e uma promessa direta elevam o clique em até 3x.',
        imagePrompt: 'High-fashion editorial studio portrait with dramatic warm rim light and architectural minimalism, clean negative space at bottom',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[2],
      },
      {
        kicker: '04 · O MÉTODO',
        headline: 'Alinhe estética, oferta clara e prova real na mesma peça',
        body: 'Quando o design comunica autoridade antes mesmo da primeira frase, o cliente confia instantaneamente.',
        imagePrompt: 'Cinematic winter luxury studio scene with soft bokeh lights and crisp focal contrast, refined editorial atmosphere',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[3],
      },
      {
        kicker: '05 · SALVE & APLIQUE',
        headline: 'Salve este guia visual e aplique na sua próxima campanha',
        body: 'Envie para o seu time ou clique no link da bio para produzir suas artes com direção de estúdio.',
        imagePrompt: 'Minimalist dark architectural studio desk with soft rim lighting, clean aesthetic atmosphere, refined luxury composition',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[4],
      },
    ],
  },
  {
    id: 'autoridade',
    label: 'Autoridade & Marca',
    topic: '5 sinais de uma marca que pode cobrar 3x mais',
    slides: [
      {
        kicker: '01 · POSICIONAMENTO',
        headline: 'Marcas comuns competem por preço. Marcas icônicas competem por desejo.',
        body: 'Os 4 pilares visuais que elevam o valor percebido da sua empresa imediatamente.',
        imagePrompt: 'Sculptural minimalist gallery architecture with crisp sunlight beams across dark stone, luxury brand editorial photography',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[2],
      },
      {
        kicker: '02 · ESTÉTICA',
        headline: 'Minimalismo cirúrgico comunica confiança antes do texto',
        body: 'Respiro visual, fotografia real e tipografia limpa fazem sua oferta parecer incomparável.',
        imagePrompt: 'Overhead editorial still life of luxury minimalist objects on matte charcoal surface, soft studio key light',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[1],
      },
      {
        kicker: '03 · CONSISTÊNCIA',
        headline: 'Cada post precisa parecer parte do mesmo universo',
        body: 'Quando logo, luz e linguagem conversam entre si, seu público reconhece sua marca sem ler o @.',
        imagePrompt: 'Minimalist studio product display on brushed obsidian glass with subtle light reflection, editorial photography',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[0],
      },
      {
        kicker: '04 · PROVA REAL',
        headline: 'Mostre detalhes reais que nenhuma promessa genérica substitui',
        body: 'Bastidores limpos, texturas nítidas e resultados concretos fecham a venda no silêncio.',
        imagePrompt: 'Macro editorial photography of refined materials and natural studio light, high-craft aesthetic',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[3],
      },
      {
        kicker: '05 · PRÓXIMO PASSO',
        headline: 'Pronto para reposicionar o visual da sua marca?',
        body: 'Salve este carrossel como referência e compartilhe com quem cuida do seu marketing.',
        imagePrompt: 'Minimalist horizon light in dark contemporary studio, calm luxury aesthetic',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[4],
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
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[0],
      },
      {
        kicker: '02 · PRIMEIRA IMPRESSÃO',
        headline: 'No fim de ano, o cliente decide em 1 segundo o que vale presente',
        body: 'Cenários aconchegantes e luz quente aumentam imediatamente o desejo de presentear.',
        imagePrompt: 'Gift box and festive luxury aesthetic with warm candlelight reflection on dark velvet, editorial photography',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[1],
      },
      {
        kicker: '03 · MULTIFORMATO',
        headline: 'Mesmo conceito no Feed, nos Stories e nos Reels 9:16',
        body: 'Consistência em todos os canais transforma visitantes curiosos em compradores.',
        imagePrompt: 'Winter festive editorial portrait with crisp snow particles and soft golden studio rim light',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[2],
      },
      {
        kicker: '04 · OFERTA DE PRESENTE',
        headline: 'Apresente combos prontos com entrega garantida',
        body: 'Facilite a escolha de quem está sem tempo: entregue o presente pronto para surpreender.',
        imagePrompt: 'Cinematic snowy pine forest at dusk with glowing warm holiday lights, luxury campaign mood',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[3],
      },
      {
        kicker: '05 · APROVEITE AGORA',
        headline: 'Comece sua campanha de Natal hoje com 1 foto',
        body: 'Salve este post ou chame no Direct para montar seu álbum de Natal personalizado.',
        imagePrompt: 'Cozy luxury holiday pet and gift scene with warm studio lighting and soft bokeh',
        imageUrl: DEFAULT_EDITORIAL_PHOTOS[4],
      },
    ],
  },
];

const MOTIVATIONAL_QUOTES: Array<{ text: string; author: string; tag: string; imageUrl: string }> = [
  {
    text: 'Consistência silenciosa constrói impérios que o barulho não consegue copiar.',
    author: 'Mentalidade de Escala',
    tag: 'DISCIPLINA',
    imageUrl: DEFAULT_EDITORIAL_PHOTOS[3],
  },
  {
    text: 'Clareza visual e velocidade vencem o perfeito que nunca sai do papel.',
    author: 'Execução Editorial',
    tag: 'AÇÃO',
    imageUrl: DEFAULT_EDITORIAL_PHOTOS[2],
  },
  {
    text: 'Seu padrão de entrega é a sua maior estratégia de marketing.',
    author: 'Direção de Marca',
    tag: 'EXCELÊNCIA',
    imageUrl: DEFAULT_EDITORIAL_PHOTOS[0],
  },
  {
    text: 'Quem resolve dores reais nunca precisa implorar por atenção.',
    author: 'Negócios',
    tag: 'VALOR',
    imageUrl: DEFAULT_EDITORIAL_PHOTOS[1],
  },
];

const AD_BADGES = ['EDIÇÃO LIMITADA', 'LANÇAMENTO', 'COLEÇÃO NATAL', 'MAIS VENDIDO', 'FRETE GRÁTIS'] as const;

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

  // Photo composition per layout
  if (isFullBleed && loadedPhoto) {
    drawCoverImage(ctx, loadedPhoto, 0, 0, W, H, 0);
    // Top subtle readability scrim
    const topScrim = ctx.createLinearGradient(0, 0, 0, 320);
    topScrim.addColorStop(0, theme.scrimTop);
    topScrim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, W, 320);
    // Cinema bottom gradient scrim for razor-sharp typography legibility
    const botScrim = ctx.createLinearGradient(0, H * 0.34, 0, H);
    botScrim.addColorStop(0, 'rgba(0,0,0,0)');
    botScrim.addColorStop(0.55, 'rgba(6,6,8,0.72)');
    botScrim.addColorStop(1, theme.scrimBottom);
    ctx.fillStyle = botScrim;
    ctx.fillRect(0, H * 0.34, W, H * 0.66);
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
  ctx.strokeStyle = isFullBleed ? 'rgba(255,255,255,0.16)' : theme.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(36, 36, W - 72, H - 72, 28);
  ctx.stroke();

  const textPrimary = isFullBleed ? '#ffffff' : theme.text;
  const textMuted = isFullBleed ? 'rgba(255,255,255,0.76)' : theme.muted;
  const accentColor = isFullBleed ? '#ffffff' : theme.accent;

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

  // Bottom editorial bar
  ctx.strokeStyle = isFullBleed ? 'rgba(255,255,255,0.16)' : theme.border;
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
    }
    const cta = (options.ctaText?.trim() || 'SAIBA MAIS').toUpperCase();
    ctx.font = '600 22px "Geist", system-ui, sans-serif';
    const btnW = Math.max(240, ctx.measureText(cta).width + 68);
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(W - 84 - btnW, H - 146, btnW, 68, 999);
    ctx.fill();
    ctx.fillStyle = accentColor === '#ffffff' ? '#09090b' : theme.isLight ? '#ffffff' : '#09090b';
    ctx.textAlign = 'center';
    ctx.fillText(cta, W - 84 - btnW / 2, H - 104);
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

export function CreativePostStudio({ mode: initialMode = 'carousel' }: { mode?: CreativeMode }) {
  const runCarouselCopy = useServerFn(generateCarouselCopy);
  const runEditorialVisual = useServerFn(generateEditorialVisual);

  const [mode, setMode] = useState<CreativeMode>(initialMode);
  const [themeId, setThemeId] = useState<ThemeId>('obsidian-cinema');
  const [layout, setLayout] = useState<EditorialLayout>('full-bleed');
  const [brandKit, setBrandKit] = useState(() => loadGlobalBrandKit());
  const [handle, setHandle] = useState<string>(() => loadGlobalBrandKit().handle || '@suamarca');

  const [topicInput, setTopicInput] = useState('');
  const [slides, setSlides] = useState<CarouselSlide[]>(CAROUSEL_PRESETS[0].slides);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const [quoteIdx, setQuoteIdx] = useState(0);
  const [customQuote, setCustomQuote] = useState(MOTIVATIONAL_QUOTES[0].text);
  const [customAuthor, setCustomAuthor] = useState(MOTIVATIONAL_QUOTES[0].author);
  const [customTag, setCustomTag] = useState(MOTIVATIONAL_QUOTES[0].tag);
  const [quotePhotoUrl, setQuotePhotoUrl] = useState<string | null>(MOTIVATIONAL_QUOTES[0].imageUrl);

  const [adBadge, setAdBadge] = useState<string>(AD_BADGES[0]);
  const [adTitle, setAdTitle] = useState('Design de estúdio que transforma cliques em vendas');
  const [adSubtitle, setAdSubtitle] = useState('Condição exclusiva com entrega pronta para Instagram e anúncios.');
  const [adPrice, setAdPrice] = useState('R$ 149,90');
  const [adCta, setAdCta] = useState(() => loadGlobalBrandKit().defaultCta || 'Garantir agora');
  const [adImageUrl, setAdImageUrl] = useState<string | null>(DEFAULT_EDITORIAL_PHOTOS[0]);
  const [referenceDataUrl, setReferenceDataUrl] = useState<string | null>(null);

  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [generatingPhotoIdx, setGeneratingPhotoIdx] = useState<number | 'all' | 'single' | null>(null);
  const [aiError, setAiError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  const slideFileRef = useRef<HTMLInputElement>(null);
  const adFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const syncBrand = () => {
      const kit = loadGlobalBrandKit();
      setBrandKit(kit);
      if (kit.handle) setHandle(kit.handle);
      if (kit.defaultCta) setAdCta(kit.defaultCta);
    };
    window.addEventListener(BRAND_KIT_EVENT, syncBrand);
    return () => window.removeEventListener(BRAND_KIT_EVENT, syncBrand);
  }, []);

  const theme = useMemo(() => THEMES.find((t) => t.id === themeId) ?? THEMES[0], [themeId]);
  const currentSlide = slides[activeSlideIdx] ?? slides[0];

  const updateCurrentSlide = (patch: Partial<CarouselSlide>) => {
    setSlides((prev) => prev.map((s, idx) => (idx === activeSlideIdx ? { ...s, ...patch } : s)));
  };

  // Real AI Carousel Copywriter via Lovable AI Gateway
  const handleGenerateAiCarousel = async () => {
    const topic = topicInput.trim();
    if (!topic) return;
    setGeneratingCopy(true);
    setAiError('');
    try {
      const res = await runCarouselCopy({
        data: {
          topic,
          brandName: brandKit.brandName || undefined,
          slideCount: 5,
          tone: theme.label,
        },
      });
      if (!res.ok) {
        setAiError(res.error);
        return;
      }
      setSlides(
        res.slides.map((s, idx) => ({
          ...s,
          imageUrl: slides[idx]?.imageUrl ?? DEFAULT_EDITORIAL_PHOTOS[idx % DEFAULT_EDITORIAL_PHOTOS.length],
        })),
      );
      setActiveSlideIdx(0);
    } catch {
      setAiError('Não foi possível conectar com a IA agora. Tente novamente.');
    } finally {
      setGeneratingCopy(false);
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
    } catch {
      setAiError('Não foi possível gerar a fotografia editorial agora.');
    } finally {
      setGeneratingPhotoIdx(null);
    }
  };

  // Generate AI Editorial Photos for ALL slides in sequence
  const handleGenerateAllSlidePhotos = async () => {
    setAiError('');
    setGeneratingPhotoIdx('all');
    try {
      for (let i = 0; i < slides.length; i++) {
        setActiveSlideIdx(i);
        const s = slides[i];
        const res = await runEditorialVisual({
          data: {
            prompt: s.imagePrompt || `${s.headline} — minimalist luxury editorial studio photograph`,
            style: theme.id === 'porcelain-editorial' ? 'editorial-clean' : theme.id === 'champagne-studio' ? 'luxury-gold' : theme.id === 'noir-crimson' ? 'clauthor-red' : 'minimal-dark',
            referenceImage: referenceDataUrl ?? undefined,
          },
        });
        if (res.ok) {
          setSlides((prev) => prev.map((item, idx) => (idx === i ? { ...item, imageUrl: res.image } : item)));
        } else {
          setAiError(res.error);
          break;
        }
      }
    } catch {
      setAiError('Erro ao gerar fotos dos slides.');
    } finally {
      setGeneratingPhotoIdx(null);
    }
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
                ctaText: adCta,
                photoUrl: adImageUrl,
                footerRight: 'CAMPANHA',
              },
      );
      const name =
        mode === 'carousel'
          ? `clauthor-carrossel-slide-${activeSlideIdx + 1}.png`
          : mode === 'quote'
            ? 'clauthor-card-editorial-4x5.png'
            : 'clauthor-anuncio-editorial-4x5.png';
      triggerDownload(blob, name);
      saveCreativeItem({
        kind: mode,
        title: mode === 'carousel' ? currentSlide.headline : mode === 'quote' ? customQuote.slice(0, 64) : adTitle,
        subtitle:
          mode === 'carousel'
            ? `Carrossel IA · Slide ${activeSlideIdx + 1}/${slides.length}`
            : mode === 'quote'
              ? customAuthor
              : `${adBadge} · ${adPrice}`,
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
          : `${adBadge}: ${adTitle}\n\n${adSubtitle}${adPrice ? `\n${adPrice}` : ''}\n\n${adCta} · ${handle}`;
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
  const previewText = isFullBleedPreview ? '#ffffff' : theme.text;
  const previewMuted = isFullBleedPreview ? 'rgba(255,255,255,0.78)' : theme.muted;

  return (
    <div className="cps-editorial-wrap">
      {/* Studio Header & Mode Switcher */}
      <div className="cps-editorial-head">
        <div>
          <span className="cps-kicker">ESTÚDIO EDITORIAL IA · 1080 × 1350</span>
          <h2>Carrossel Visual, Anúncios &amp; Cards com Fotografia IA</h2>
          <p>Roteiro escrito por IA + fotografia editorial em cada slide + identidade do seu Brand Kit.</p>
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

      <div className="cps-shell">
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
                      if (e.key === 'Enter') void handleGenerateAiCarousel();
                    }}
                    placeholder="Ex.: 5 motivos para escolher nosso perfume de Natal..."
                  />
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    disabled={generatingCopy || !topicInput.trim()}
                    onClick={() => void handleGenerateAiCarousel()}
                  >
                    {generatingCopy ? <LoaderCircle size={13} className="ms-spinner" /> : <IconPulseWave size={13} />}
                    {generatingCopy ? 'Criando…' : 'Criar com IA'}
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
                  <span>Preço / Oferta</span>
                  <input type="text" className="ds-input" value={adPrice} onChange={(e) => setAdPrice(e.target.value)} />
                </label>
                <label className="cps-field">
                  <span>Botão CTA</span>
                  <input type="text" className="ds-input" value={adCta} onChange={(e) => setAdCta(e.target.value)} />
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
              borderColor: isFullBleedPreview ? 'rgba(255,255,255,0.16)' : theme.border,
            }}
          >
            {/* Full-Bleed Photography Layer */}
            {isFullBleedPreview && activePhotoUrl && (
              <>
                <img src={activePhotoUrl} alt="" className="cps-card-bg-photo" />
                <div
                  className="cps-card-scrim"
                  style={{
                    background: `linear-gradient(180deg, ${theme.scrimTop} 0%, rgba(0,0,0,0.06) 36%, rgba(6,6,8,0.72) 64%, ${theme.scrimBottom} 100%)`,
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
                    : mode === 'quote'
                      ? 'EDITORIAL'
                      : 'CAMPANHA'}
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

              <div className="cps-card-foot" style={{ borderTopColor: isFullBleedPreview ? 'rgba(255,255,255,0.16)' : theme.border }}>
                {mode === 'ad' ? (
                  <>
                    <strong className="cps-card-price" style={{ color: previewText }}>{adPrice}</strong>
                    <span
                      className="cps-card-cta-pill"
                      style={{
                        background: isFullBleedPreview ? '#ffffff' : theme.accent,
                        color: isFullBleedPreview ? '#09090b' : theme.isLight ? '#ffffff' : '#09090b',
                      }}
                    >
                      {adCta || 'Saiba mais'}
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

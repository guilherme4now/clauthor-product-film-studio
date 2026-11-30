import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Quote,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { BRAND_KIT_EVENT, loadGlobalBrandKit, saveCreativeItem } from '@/lib/brand-kit-store';

export type CreativeMode = 'carousel' | 'quote' | 'ad';

type ThemeId = 'minimal-dark' | 'clauthor-red' | 'editorial-clean' | 'luxury-gold';

type StudioTheme = {
  id: ThemeId;
  label: string;
  bg: string;
  bgAccent: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
};

const THEMES: StudioTheme[] = [
  {
    id: 'minimal-dark',
    label: 'Minimal Dark',
    bg: '#09090b',
    bgAccent: '#18181b',
    text: '#fafafa',
    muted: '#a1a1aa',
    accent: '#ff1a3a',
    border: 'rgba(255,255,255,0.12)',
  },
  {
    id: 'clauthor-red',
    label: 'Clauthor Red',
    bg: '#160408',
    bgAccent: '#380914',
    text: '#ffffff',
    muted: '#fda4af',
    accent: '#ff1a3a',
    border: 'rgba(255,26,58,0.35)',
  },
  {
    id: 'editorial-clean',
    label: 'Editorial Clean',
    bg: '#f8f8f6',
    bgAccent: '#ecece8',
    text: '#09090b',
    muted: '#52525b',
    accent: '#e11d48',
    border: 'rgba(9,9,11,0.12)',
  },
  {
    id: 'luxury-gold',
    label: 'Luxury Gold',
    bg: '#0b0a07',
    bgAccent: '#1c180f',
    text: '#faf7ee',
    muted: '#d6c79c',
    accent: '#eab308',
    border: 'rgba(234,179,8,0.32)',
  },
];

type CarouselSlide = {
  kicker: string;
  headline: string;
  body: string;
};

const CAROUSEL_PRESETS: Array<{ id: string; label: string; topic: string; slides: CarouselSlide[] }> = [
  {
    id: 'vendas',
    label: 'Vendas & Conversão',
    topic: 'Por que seu produto não vende todo dia (e como destravar em 3 passos)',
    slides: [
      { kicker: '01 · CAPA MAGNÉTICA', headline: 'Você não tem problema de tráfego. Você tem problema de clareza.', body: 'Arraste para ver os 3 ajustes que multiplicam sua conversão sem gastar 1 real a mais.' },
      { kicker: '02 · O ERRO COMUM', headline: 'Falar de características em vez do resultado real', body: 'Ninguém compra um frasco ou um curso. As pessoas compram a transformação que acontece em 7 dias.' },
      { kicker: '03 · A VIRADA', headline: 'Mostre prova visual nos primeiros 3 segundos', body: 'Antes e depois real, produto em uso e uma oferta impossível de ignorar aumentam o clique em até 3x.' },
      { kicker: '04 · O MÉTODO', headline: 'Estruture Oferta + Garantia + Urgência real', body: 'Quando o risco é zero para o cliente e o benefício é óbvio, a decisão de compra vira automática.' },
      { kicker: '05 · SALVE & APLIQUE', headline: 'Salve este carrossel e aplique na sua próxima campanha', body: 'Comente "QUERO" ou chame no Direct para receber nosso diagnóstico gratuito.' },
    ],
  },
  {
    id: 'autoridade',
    label: 'Autoridade & Posicionamento',
    topic: '5 sinais de uma marca que pode cobrar 3x mais',
    slides: [
      { kicker: '01 · POSICIONAMENTO', headline: 'Marcas comuns competem por preço. Marcas fortes competem por desejo.', body: 'Veja como elevar a percepção de valor da sua marca ainda esta semana.' },
      { kicker: '02 · ESTÉTICA', headline: 'Minimalismo comunica confiança imediata', body: 'Menos poluição visual, tipografia limpa e consistência nas cores fazem seu produto parecer premium.' },
      { kicker: '03 · NARRATIVA', headline: 'Tenha uma promessa única e memorável', body: 'Se o cliente não entende em 3 segundos o que você resolve, ele fecha a aba.' },
      { kicker: '04 · PROVA', headline: 'Transforme clientes reais no seu maior ativo', body: 'Bastidores, depoimentos curtos e resultados concretos vencem qualquer promessa genérica.' },
      { kicker: '05 · PRÓXIMO PASSO', headline: 'Pronto para elevar o nível da sua marca?', body: 'Salve este post para revisar seu perfil hoje e envie para um sócio.' },
    ],
  },
  {
    id: 'ia-produtividade',
    label: 'IA & Escala',
    topic: 'Como uma equipe enxuta produz conteúdo de agência todos os dias',
    slides: [
      { kicker: '01 · ESCALA COM IA', headline: '1 pessoa + agentes certos = produção de agência inteira', body: 'O segredo não é trabalhar 14h por dia. É automatizar o processo criativo.' },
      { kicker: '02 · GARGALO', headline: 'O tempo que você perde criando do zero custa caro', body: 'Enquanto você trava no roteiro, seu concorrente publica 10 variações testando o que vende.' },
      { kicker: '03 · SISTEMA', headline: 'Use modelos prontos de Reels, Carrossel e Ads', body: 'Estrutura validada + identidade da sua marca = velocidade com padrão de estúdio.' },
      { kicker: '04 · RESULTADO', headline: 'Mais consistência, menor CAC e margem protegida', body: 'Frequência gera familiaridade. Familiaridade gera confiança. Confiança gera caixa.' },
      { kicker: '05 · COMECE HOJE', headline: 'Salve este guia e compartilhe com seu time', body: 'Teste 1 campanha completa hoje e acompanhe o salto de produtividade.' },
    ],
  },
  {
    id: 'oferta-relampago',
    label: 'Lançamento & Oferta',
    topic: 'Checklist de lançamento que esgota estoque em 48 horas',
    slides: [
      { kicker: '01 · LANÇAMENTO', headline: 'Como criar desejo antes mesmo de abrir o carrinho', body: 'O roteiro em 4 passos para transformar seguidores em compradores no primeiro dia.' },
      { kicker: '02 · ANTECIPAÇÃO', headline: 'Mostre os bastidores 7 dias antes', body: 'Quem acompanha a construção do produto sente que faz parte da história e compra primeiro.' },
      { kicker: '03 · CONDIÇÃO ÚNICA', headline: 'Crie um bônus real para as primeiras 24h', body: 'Urgência verdadeira funciona melhor do que desconto genérico que destrói sua margem.' },
      { kicker: '04 · REMARKETING', headline: 'Responda as 3 maiores objeções em vídeo curto', body: 'Prazo, garantia e resultado: elimine a dúvida antes do cliente perguntar.' },
      { kicker: '05 · AÇÃO', headline: 'Salve para usar no seu próximo lançamento', body: 'Clique no link da bio ou chame no WhatsApp para garantir sua condição.' },
    ],
  },
];

const MOTIVATIONAL_QUOTES: Array<{ text: string; author: string; tag: string }> = [
  { text: 'Consistência silenciosa constrói impérios que o barulho não consegue copiar.', author: 'Mentalidade de Escala', tag: 'DISCIPLINA' },
  { text: 'Feito com clareza e velocidade vence o perfeito que nunca sai do papel.', author: 'Execução', tag: 'AÇÃO' },
  { text: 'Quem resolve dores reais nunca precisa implorar por atenção.', author: 'Negócios', tag: 'VALOR' },
  { text: 'Seu padrão de entrega é a sua maior estratégia de marketing.', author: 'Excelência', tag: 'MARCA' },
  { text: 'Grandes resultados são apenas pequenas decisões corretas repetidas todos os dias.', author: 'Foco', tag: 'CONSTÂNCIA' },
  { text: 'Não espere motivação para começar. Comece, e o progresso cria a motivação.', author: 'Liderança', tag: 'MINDSET' },
  { text: 'Proteja seu foco com a mesma disciplina com que você protege o seu caixa.', author: 'Estratégia', tag: 'CLAREZA' },
  { text: 'Enquanto muitos planejam o cenário ideal, os melhores executam no cenário real.', author: 'Fundadores', tag: 'CORAGEM' },
];

const AD_BADGES = ['OFERTA EXCLUSIVA', 'LANÇAMENTO', 'FRETE GRÁTIS', 'EDIÇÃO LIMITADA', 'MAIS VENDIDO'] as const;

function buildSlidesFromTopic(topic: string): CarouselSlide[] {
  const clean = topic.trim() || 'Como destacar sua marca e vender mais';
  return [
    { kicker: '01 · CAPA', headline: clean, body: 'Arraste para o lado e veja o passo a passo direto ao ponto.' },
    { kicker: '02 · O PROBLEMA', headline: 'Onde a maioria trava sem perceber', body: `Quando o assunto é "${clean}", o maior erro é agir sem método e sem clareza visual.` },
    { kicker: '03 · A ESTRATÉGIA', headline: 'O ajuste que muda o jogo imediatamente', body: 'Simplifique a mensagem, destaque o benefício real nos primeiros segundos e mostre prova.' },
    { kicker: '04 · NA PRÁTICA', headline: 'Como aplicar ainda hoje em 15 minutos', body: 'Defina 1 promessa forte, 1 oferta clara e publique com consistência visual da sua marca.' },
    { kicker: '05 · SALVE & COMPARTILHE', headline: 'Curtiu? Salve para consultar depois', body: 'Envie para alguém do seu time ou chame no Direct para começar agora.' },
  ];
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 6): string[] {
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

async function renderCardToPngBlob(options: {
  theme: StudioTheme;
  mode: CreativeMode;
  handle: string;
  kicker: string;
  headline: string;
  body: string;
  footerRight?: string;
  priceText?: string;
  ctaText?: string;
  productImgUrl?: string | null;
}): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível.');

  const { theme } = options;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, theme.bg);
  grad.addColorStop(1, theme.bgAccent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient glow
  const radial = ctx.createRadialGradient(W * 0.82, H * 0.14, 40, W * 0.82, H * 0.14, 540);
  radial.addColorStop(0, `${theme.accent}2e`);
  radial.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, W, H);

  // Minimalist inner editorial frame
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, 56, W - 112, H - 112, 36);
  ctx.stroke();

  // Top bar: handle (Safe Zone) + footerRight
  const safeHandle = options.handle.trim() || '@suamarca';
  ctx.font = '600 26px Inter, system-ui, sans-serif';
  ctx.fillStyle = theme.muted;
  ctx.textAlign = 'left';
  ctx.fillText(safeHandle, 108, 134);

  if (options.footerRight) {
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.accent;
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText(options.footerRight, W - 108, 134);
  }

  // Optional product image for Brand Ad mode
  let textStartY = 390;
  if (options.mode === 'ad' && options.productImgUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = options.productImgUrl!;
      });
      const boxX = 108;
      const boxY = 188;
      const boxW = W - 216;
      const boxH = 510;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 28);
      ctx.clip();
      const scale = Math.max(boxW / img.naturalWidth, boxH / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
      ctx.restore();
      textStartY = 768;
    } catch {
      // Fallback to typography-only ad if image fails
    }
  }

  // Kicker pill
  ctx.textAlign = 'left';
  const kickerText = options.kicker.toUpperCase();
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  const kickerW = Math.min(W - 216, ctx.measureText(kickerText).width + 44);
  ctx.fillStyle = `${theme.accent}24`;
  ctx.beginPath();
  ctx.roundRect(108, textStartY - 42, kickerW, 48, 999);
  ctx.fill();
  ctx.fillStyle = theme.accent;
  ctx.fillText(kickerText, 130, textStartY - 10);

  // Headline
  const headlineSize = options.mode === 'quote' ? 68 : options.mode === 'ad' && options.productImgUrl ? 56 : 66;
  ctx.font = `700 ${headlineSize}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = theme.text;
  const headlineLines = wrapCanvasText(
    ctx,
    options.mode === 'quote' ? `“${options.headline}”` : options.headline,
    W - 216,
    5,
  );
  let y = textStartY + 72;
  for (const line of headlineLines) {
    ctx.fillText(line, 108, y);
    y += headlineSize * 1.18;
  }

  // Body / Author
  if (options.body.trim()) {
    y += 18;
    ctx.font = '400 32px Inter, system-ui, sans-serif';
    ctx.fillStyle = theme.muted;
    const bodyLines = wrapCanvasText(ctx, options.body, W - 216, 4);
    for (const line of bodyLines) {
      ctx.fillText(line, 108, y);
      y += 46;
    }
  }

  // Bottom bar: Price + CTA (Ad) or swipe hint (Carousel)
  if (options.mode === 'ad') {
    if (options.priceText?.trim()) {
      ctx.font = '700 48px Inter, system-ui, sans-serif';
      ctx.fillStyle = theme.text;
      ctx.fillText(options.priceText.trim(), 108, H - 146);
    }
    const cta = (options.ctaText?.trim() || 'COMPRE AGORA').toUpperCase();
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    const btnW = Math.max(260, ctx.measureText(cta).width + 72);
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(W - 108 - btnW, H - 190, btnW, 74, 999);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(cta, W - 108 - btnW / 2, H - 144);
  } else {
    ctx.fillStyle = theme.accent;
    ctx.fillRect(108, H - 148, 72, 6);
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'right';
    ctx.fillText(options.mode === 'carousel' ? 'ARRASTE PARA O LADO →' : safeHandle, W - 108, H - 138);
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

export function CreativePostStudio({ mode }: { mode: CreativeMode }) {
  const [themeId, setThemeId] = useState<ThemeId>('minimal-dark');
  const [handle, setHandle] = useState<string>(() => loadGlobalBrandKit().handle || '@suamarca');
  const [topicInput, setTopicInput] = useState('');
  const [slides, setSlides] = useState<CarouselSlide[]>(CAROUSEL_PRESETS[0].slides);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const [quoteIdx, setQuoteIdx] = useState(0);
  const [customQuote, setCustomQuote] = useState(MOTIVATIONAL_QUOTES[0].text);
  const [customAuthor, setCustomAuthor] = useState(MOTIVATIONAL_QUOTES[0].author);
  const [customTag, setCustomTag] = useState(MOTIVATIONAL_QUOTES[0].tag);

  const [adBadge, setAdBadge] = useState<string>(AD_BADGES[0]);
  const [adTitle, setAdTitle] = useState('Transforme sua rotina com design e resultado real');
  const [adSubtitle, setAdSubtitle] = useState('Condição especial por tempo limitado com envio imediato.');
  const [adPrice, setAdPrice] = useState('R$ 149,90');
  const [adCta, setAdCta] = useState(() => loadGlobalBrandKit().defaultCta || 'Garantir agora');
  const [adImageUrl, setAdImageUrl] = useState<string | null>(null);

  useEffect(() => {
    const syncBrand = () => {
      const kit = loadGlobalBrandKit();
      if (kit.handle) setHandle(kit.handle);
      if (kit.defaultCta) setAdCta(kit.defaultCta);
    };
    window.addEventListener(BRAND_KIT_EVENT, syncBrand);
    return () => window.removeEventListener(BRAND_KIT_EVENT, syncBrand);
  }, []);

  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const adFileRef = useRef<HTMLInputElement>(null);

  const theme = useMemo(() => THEMES.find((t) => t.id === themeId) ?? THEMES[0], [themeId]);
  const currentSlide = slides[activeSlideIdx] ?? slides[0];

  useEffect(() => {
    try {
      localStorage.setItem('clauthor_brand_handle', handle);
    } catch {
      /* ignore */
    }
  }, [handle]);

  const handleGenerateTopicCarousel = () => {
    if (!topicInput.trim()) return;
    setSlides(buildSlidesFromTopic(topicInput));
    setActiveSlideIdx(0);
  };

  const updateCurrentSlide = (patch: Partial<CarouselSlide>) => {
    setSlides((prev) => prev.map((s, idx) => (idx === activeSlideIdx ? { ...s, ...patch } : s)));
  };

  const handleDownloadSingle = async () => {
    setExporting(true);
    try {
      const blob = await renderCardToPngBlob(
        mode === 'carousel'
          ? {
              theme,
              mode: 'carousel',
              handle,
              kicker: currentSlide.kicker,
              headline: currentSlide.headline,
              body: currentSlide.body,
              footerRight: `${String(activeSlideIdx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`,
            }
          : mode === 'quote'
            ? {
                theme,
                mode: 'quote',
                handle,
                kicker: customTag,
                headline: customQuote,
                body: `— ${customAuthor}`,
                footerRight: 'INSIGHT',
              }
            : {
                theme,
                mode: 'ad',
                handle,
                kicker: adBadge,
                headline: adTitle,
                body: adSubtitle,
                priceText: adPrice,
                ctaText: adCta,
                productImgUrl: adImageUrl,
                footerRight: 'PUBLICIDADE',
              },
      );
      const name =
        mode === 'carousel'
          ? `carrossel-slide-${activeSlideIdx + 1}.png`
          : mode === 'quote'
            ? 'frase-autoridade-4x5.png'
            : 'criativo-publicitario-4x5.png';
      triggerDownload(blob, name);
      saveCreativeItem({
        kind: mode,
        title: mode === 'carousel' ? currentSlide.headline : mode === 'quote' ? customQuote.slice(0, 64) : adTitle,
        subtitle: mode === 'carousel' ? `Carrossel · Slide ${activeSlideIdx + 1}/${slides.length}` : mode === 'quote' ? customAuthor : `${adBadge} · ${adPrice}`,
        caption: mode === 'carousel' ? `${currentSlide.headline}\n${currentSlide.body}` : mode === 'quote' ? `“${customQuote}” — ${customAuthor}` : `${adTitle} · ${adSubtitle}`,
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
        const blob = await renderCardToPngBlob({
          theme,
          mode: 'carousel',
          handle,
          kicker: slide.kicker,
          headline: slide.headline,
          body: slide.body,
          footerRight: `${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`,
        });
        triggerDownload(blob, `carrossel-slide-${i + 1}.png`);
        await new Promise((r) => setTimeout(r, 220));
      }
    } finally {
      setExporting(false);
    }
  };

  const handleCopyCaption = async () => {
    const caption =
      mode === 'carousel'
        ? `${slides[0]?.headline}\n\n${slides.slice(1, 4).map((s) => `• ${s.headline}`).join('\n')}\n\n${slides[slides.length - 1]?.body}\n\n${handle} #marketing #crescimento #clauthor`
        : mode === 'quote'
          ? `“${customQuote}” — ${customAuthor}\n\nSalve para lembrar disso hoje.\n\n${handle} #foco #execucao #empreendedorismo`
          : `${adBadge}: ${adTitle}\n\n${adSubtitle}${adPrice ? `\nValor: ${adPrice}` : ''}\n\n${adCta} pelo link da bio ou Direct!\n\n${handle} #oferta #lancamento`;
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  const handleAdImageUpload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return;
    const url = URL.createObjectURL(file);
    setAdImageUrl(url);
  };

  return (
    <div className="cps-shell">
      <div className="cps-controls">
        {/* Common Brand Handle + 4 Visual Themes */}
        <div className="cps-block">
          <div className="cps-row-between">
            <span className="cps-kicker">ESTILO VISUAL · 1 CLIQUE (1080 × 1350)</span>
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
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`cps-theme-pill${themeId === t.id ? ' is-active' : ''}`}
                onClick={() => setThemeId(t.id)}
              >
                <span className="cps-theme-dot" style={{ background: t.bg, borderColor: t.accent }} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Mode 1: Carousel 5 Slides */}
        {mode === 'carousel' && (
          <>
            <div className="cps-block">
              <span className="cps-kicker">MODELOS PRONTOS EM 1 CLIQUE</span>
              <div className="cps-preset-row">
                {CAROUSEL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="cps-preset-chip"
                    onClick={() => {
                      setSlides(preset.slides);
                      setActiveSlideIdx(0);
                    }}
                  >
                    <Layers size={12} /> {preset.label}
                  </button>
                ))}
              </div>
              <div className="cps-topic-row">
                <input
                  type="text"
                  className="cps-input"
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleGenerateTopicCarousel(); }}
                  placeholder="Ou digite seu tema e gere 5 slides na hora..."
                />
                <button type="button" className="btn-primary cps-gen-btn" onClick={handleGenerateTopicCarousel}>
                  <Zap size={14} /> Gerar 5 Slides
                </button>
              </div>
            </div>

            <div className="cps-block">
              <div className="cps-row-between">
                <span className="cps-kicker">EDITAR SLIDE {activeSlideIdx + 1} DE {slides.length}</span>
                <div className="cps-slide-nav">
                  {slides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`cps-slide-dot${idx === activeSlideIdx ? ' is-active' : ''}`}
                      onClick={() => setActiveSlideIdx(idx)}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                className="cps-input"
                value={currentSlide.kicker}
                onChange={(e) => updateCurrentSlide({ kicker: e.target.value })}
                placeholder="Etiqueta superior"
              />
              <input
                type="text"
                className="cps-input"
                value={currentSlide.headline}
                onChange={(e) => updateCurrentSlide({ headline: e.target.value })}
                placeholder="Título principal do slide"
              />
              <textarea
                className="cps-textarea"
                rows={2}
                value={currentSlide.body}
                onChange={(e) => updateCurrentSlide({ body: e.target.value })}
                placeholder="Texto complementar do slide"
              />
            </div>
          </>
        )}

        {/* Mode 2: Motivational / Authority Quotes */}
        {mode === 'quote' && (
          <>
            <div className="cps-block">
              <span className="cps-kicker">AS MELHORES FRASES EM 1 CLIQUE</span>
              <div className="cps-quotes-grid">
                {MOTIVATIONAL_QUOTES.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`cps-quote-card${quoteIdx === idx ? ' is-active' : ''}`}
                    onClick={() => {
                      setQuoteIdx(idx);
                      setCustomQuote(q.text);
                      setCustomAuthor(q.author);
                      setCustomTag(q.tag);
                    }}
                  >
                    <em>{q.tag}</em>
                    <span>“{q.text}”</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="cps-block">
              <span className="cps-kicker">PERSONALIZAR FRASE</span>
              <textarea
                className="cps-textarea"
                rows={3}
                value={customQuote}
                onChange={(e) => setCustomQuote(e.target.value)}
                placeholder="Digite sua frase..."
              />
              <div className="cps-two-col">
                <input
                  type="text"
                  className="cps-input"
                  value={customAuthor}
                  onChange={(e) => setCustomAuthor(e.target.value)}
                  placeholder="Autor ou tema"
                />
                <input
                  type="text"
                  className="cps-input"
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  placeholder="Etiqueta (ex.: FOCO)"
                />
              </div>
            </div>
          </>
        )}

        {/* Mode 3: Brand Advertising Creative */}
        {mode === 'ad' && (
          <div className="cps-block">
            <span className="cps-kicker">CRIATIVO PUBLICITÁRIO DA MARCA · 1 CLIQUE</span>
            <div className="cps-preset-row">
              {AD_BADGES.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`cps-preset-chip${adBadge === b ? ' is-active' : ''}`}
                  onClick={() => setAdBadge(b)}
                >
                  <Megaphone size={11} /> {b}
                </button>
              ))}
            </div>
            <div className="cps-ad-upload-row">
              <input
                ref={adFileRef}
                type="file"
                hidden
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  handleAdImageUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button type="button" className="btn-ghost cps-upload-btn" onClick={() => adFileRef.current?.click()}>
                <Upload size={14} /> {adImageUrl ? 'Trocar foto do produto' : 'Adicionar foto do produto (opcional)'}
              </button>
              {adImageUrl && (
                <button type="button" className="btn-ghost" onClick={() => setAdImageUrl(null)}>
                  <Trash2 size={13} /> Remover foto
                </button>
              )}
            </div>
            <input
              type="text"
              className="cps-input"
              value={adTitle}
              onChange={(e) => setAdTitle(e.target.value)}
              placeholder="Chamada principal do anúncio"
            />
            <textarea
              className="cps-textarea"
              rows={2}
              value={adSubtitle}
              onChange={(e) => setAdSubtitle(e.target.value)}
              placeholder="Benefício ou condição especial"
            />
            <div className="cps-two-col">
              <input
                type="text"
                className="cps-input"
                value={adPrice}
                onChange={(e) => setAdPrice(e.target.value)}
                placeholder="Preço (ex.: R$ 149,90)"
              />
              <input
                type="text"
                className="cps-input"
                value={adCta}
                onChange={(e) => setAdCta(e.target.value)}
                placeholder="Botão CTA (ex.: Garantir agora)"
              />
            </div>
          </div>
        )}

        {/* Export Actions */}
        <div className="cps-actions">
          <button type="button" className="btn-primary" onClick={handleDownloadSingle} disabled={exporting}>
            <Download size={15} /> {mode === 'carousel' ? `Baixar Slide ${activeSlideIdx + 1} (PNG)` : 'Baixar PNG 1080×1350'}
          </button>
          {mode === 'carousel' && (
            <button type="button" className="btn-ghost" onClick={handleDownloadAllCarousel} disabled={exporting}>
              <Layers size={14} /> Baixar todos os 5 slides
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={handleCopyCaption}>
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Legenda copiada!' : 'Copiar legenda'}
          </button>
        </div>
      </div>

      {/* Live 4:5 Preview */}
      <div className="cps-preview-col">
        <div
          className="cps-preview-card"
          style={{
            background: `linear-gradient(145deg, ${theme.bg}, ${theme.bgAccent})`,
            color: theme.text,
            borderColor: theme.border,
          }}
        >
          <div className="cps-preview-top">
            <span style={{ color: theme.muted }}>{handle || '@suamarca'}</span>
            <strong style={{ color: theme.accent }}>
              {mode === 'carousel'
                ? `${String(activeSlideIdx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`
                : mode === 'quote'
                  ? 'INSIGHT'
                  : 'PUBLICIDADE'}
            </strong>
          </div>

          {mode === 'ad' && adImageUrl && (
            <div className="cps-preview-img-wrap">
              <img src={adImageUrl} alt={adTitle} />
            </div>
          )}

          <div className="cps-preview-body">
            <span className="cps-preview-pill" style={{ background: `${theme.accent}24`, color: theme.accent }}>
              {mode === 'carousel' ? currentSlide.kicker : mode === 'quote' ? customTag : adBadge}
            </span>
            <h3>
              {mode === 'carousel'
                ? currentSlide.headline
                : mode === 'quote'
                  ? `“${customQuote}”`
                  : adTitle}
            </h3>
            <p style={{ color: theme.muted }}>
              {mode === 'carousel'
                ? currentSlide.body
                : mode === 'quote'
                  ? `— ${customAuthor}`
                  : adSubtitle}
            </p>
          </div>

          <div className="cps-preview-bottom">
            {mode === 'ad' ? (
              <>
                <strong>{adPrice}</strong>
                <span className="cps-preview-cta" style={{ background: theme.accent }}>{adCta || 'COMPRE AGORA'}</span>
              </>
            ) : (
              <>
                <span className="cps-preview-bar" style={{ background: theme.accent }} />
                <small style={{ color: theme.muted }}>
                  {mode === 'carousel' ? 'ARRASTE →' : handle || '@suamarca'}
                </small>
              </>
            )}
          </div>
        </div>

        {mode === 'carousel' && (
          <div className="cps-preview-pager">
            <button
              type="button"
              className="btn-ghost"
              disabled={activeSlideIdx === 0}
              onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={14} /> Anterior
            </button>
            <span>Slide {activeSlideIdx + 1} de {slides.length}</span>
            <button
              type="button"
              className="btn-ghost"
              disabled={activeSlideIdx === slides.length - 1}
              onClick={() => setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
            >
              Próximo <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

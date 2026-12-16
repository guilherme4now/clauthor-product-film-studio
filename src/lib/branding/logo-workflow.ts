/**
 * Two-Phase Logo Workflow — Pure Domain Module (Seção 6).
 *
 * Phase A — Symbol Exploration:
 *   Generates 4 to 8 genuinely distinct visual symbol concepts with ZERO text inside the symbol,
 *   using the platform's internal exploration prompt and curated references.
 *
 * Phase B — Refinement & 11-Variant Brand Lockup System:
 *   Refines ONLY the approved concept (silhouette, simplicity, approved palette, flat/scalable),
 *   applies brand typography SEPARATELY via deterministic SVG lockups, and derives all 11 required
 *   applications while honestly warning that AI raster outputs may need professional vectorization.
 */
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import { contrastInk } from '@/lib/brand-launch/visual-identity';

export const LOGO_VECTORIZATION_DISCLAIMER =
  'Nota técnica: uma imagem gerada por IA (raster) pode precisar ser reconstruída profissionalmente em vetor (SVG/AI) para impressão em grandes formatos ou registro. A tipografia final é aplicada separadamente para evitar distorções de texto.';

export const LOGO_EXPLORATION_MIN = 4;
export const LOGO_EXPLORATION_MAX = 8;

export type LogoExplorationBrief = {
  brandName: string;
  segment: string;
  audience: string;
  positioning: string;
  personality: string[];
  values: string[];
  sensations?: string[];
  allowedColors: string[];
  desiredElements?: string[];
  forbiddenElements?: string[];
  count?: number;
};

export type LogoDirectionAngle = {
  index: number;
  code: string;
  title: string;
  focus: string;
};

export const LOGO_EXPLORATION_DIRECTIONS: readonly LogoDirectionAngle[] = [
  {
    index: 1,
    code: 'geometric_emblem',
    title: 'Geometria Pura & Atemporal',
    focus: 'Construção geométrica minimalista com simetria nítida e leitura instantânea em 16px.',
  },
  {
    index: 2,
    code: 'editorial_monogram',
    title: 'Forma Abstrata Autoral',
    focus: 'Silhueta abstrata inspirada no segmento com equilíbrio de espaço negativo (sem letras literais).',
  },
  {
    index: 3,
    code: 'organic_precision',
    title: 'Curva Orgânica & Elegância',
    focus: 'Traço fluido e orgânico refinado, com peso uniforme de linha e acabamento plano.',
  },
  {
    index: 4,
    code: 'architectural_seal',
    title: 'Estrutura Arquitetônica Forte',
    focus: 'Forma modular de alto contraste que transmite solidez, autoridade e presença institucional.',
  },
  {
    index: 5,
    code: 'negative_space',
    title: 'Espaço Negativo Inteligente',
    focus: 'Conceito visual de dupla leitura usando figura e fundo em duas cores chapadas.',
  },
  {
    index: 6,
    code: 'continuous_stroke',
    title: 'Traço Contínuo Memorável',
    focus: 'Símbolo desenhado em gesto contínuo equilibrado, fácil de bordar, gravar e vetorizar.',
  },
  {
    index: 7,
    code: 'crest_modern',
    title: 'Selo Contemporâneo Reduzido',
    focus: 'Contorno limpo de emblema moderno sem ornamentos excessivos, escalável para avatar e favicon.',
  },
  {
    index: 8,
    code: 'dynamic_vector',
    title: 'Movimento & Direção',
    focus: 'Tensão geométrica ascendente que sugere evolução, inovação e clareza em fundo claro ou escuro.',
  },
];

export type LogoDerivationKey =
  | 'primary_symbol'
  | 'horizontal_lockup'
  | 'vertical_lockup'
  | 'isolated_symbol'
  | 'black'
  | 'white'
  | 'single_color'
  | 'square_avatar'
  | 'favicon'
  | 'light_bg'
  | 'dark_bg';

export type LogoDerivationAsset = {
  key: LogoDerivationKey;
  label: string;
  description: string;
  width: number;
  height: number;
  recommendedBg: 'light' | 'dark' | 'transparent';
  svg: string;
  usesSeparateTypography: boolean;
  requiresVectorReconstructionNote: boolean;
};

export function clampLogoConceptCount(count?: number): number {
  const n = typeof count === 'number' && Number.isFinite(count) ? Math.round(count) : 4;
  return Math.max(LOGO_EXPLORATION_MIN, Math.min(LOGO_EXPLORATION_MAX, n));
}

export function buildLogoBriefFromDna(
  dna: BrandDNA,
  overrides: Partial<LogoExplorationBrief> = {},
): LogoExplorationBrief {
  return {
    brandName: overrides.brandName || dna.brandName || dna.name,
    segment: overrides.segment || dna.segment || dna.category || 'Negócios',
    audience: overrides.audience || dna.audience || 'Público principal da marca',
    positioning: overrides.positioning || dna.positioning || 'Contemporâneo e confiável',
    personality: overrides.personality?.length ? overrides.personality : dna.personality,
    values: overrides.values?.length ? overrides.values : (dna.values ?? ['Qualidade', 'Autenticidade']),
    sensations: overrides.sensations?.length
      ? overrides.sensations
      : dna.toneOfVoiceTags?.length
        ? dna.toneOfVoiceTags
        : ['Confiança', 'Clareza'],
    allowedColors: overrides.allowedColors?.length
      ? overrides.allowedColors
      : dna.colorPalette.map((c) => `${c.name} (${c.hex})`),
    desiredElements: overrides.desiredElements ?? [],
    forbiddenElements: overrides.forbiddenElements?.length
      ? overrides.forbiddenElements
      : dna.wordsToAvoid,
    count: clampLogoConceptCount(overrides.count ?? 4),
  };
}

/**
 * Exact internal base prompt for Phase A — Symbol Exploration (Seção 6).
 */
export function buildLogoExplorationPrompt(
  brief: LogoExplorationBrief,
  direction?: LogoDirectionAngle,
  referenceDirectionSummary?: string,
): string {
  const lines = [
    `Crie uma série de conceitos visuais de símbolo para a marca "${brief.brandName}".`,
    '',
    `Segmento: ${brief.segment}`,
    `Público: ${brief.audience}`,
    `Posicionamento: ${brief.positioning}`,
    `Personalidade: ${brief.personality.join(', ') || 'Autêntica, memorável'}`,
    `Valores: ${brief.values.join(', ') || 'Qualidade, consistência'}`,
    `Sensações: ${(brief.sensations ?? []).join(', ') || 'Confiança, profissionalismo'}`,
    `Cores permitidas: ${brief.allowedColors.join(', ') || 'Paleta aprovada da marca'}`,
    `Elementos desejados: ${(brief.desiredElements ?? []).join(', ') || 'Forma simbólica original ligada ao segmento'}`,
    `Elementos proibidos: ${(brief.forbiddenElements ?? []).join(', ') || 'Clichês genéricos, texto dentro do símbolo'}`,
    '',
    'Direção:',
    '- símbolo original, simples e memorável;',
    '- formas bem resolvidas;',
    '- leitura clara em tamanho pequeno;',
    '- possibilidade de aplicação em preto e branco;',
    '- aparência profissional;',
    '- sem copiar marcas existentes;',
    '- sem mockup;',
    '- sem fundo complexo;',
    '- sem watermark;',
    '- sem efeitos 3D desnecessários;',
    '- sem texto, letras ou nome dentro do símbolo;',
    '- adequado para posterior reconstrução em vetor.',
    '',
    'Apresente conceitos com diferenças reais de direção visual, mantendo coerência com o briefing.',
  ];

  if (direction) {
    lines.push(
      '',
      `Direção específica deste conceito (#${direction.index} — ${direction.title}): ${direction.focus}`,
    );
  }
  if (referenceDirectionSummary) {
    lines.push('', `Referência de direção visual (sem cópia literal): ${referenceDirectionSummary}`);
  }

  return lines.join('\n');
}

/**
 * Exact internal base prompt for Phase B — Refinement of Approved Concept (Seção 6).
 */
export function buildLogoRefinementPrompt(input: {
  approvedConceptNumber: number;
  brandName: string;
  approvedPalette: string[];
  extraInstruction?: string;
}): string {
  const lines = [
    `Refine somente o conceito aprovado número ${input.approvedConceptNumber}.`,
    '',
    'Mantenha a ideia, a silhueta e a proporção principal.',
    'Simplifique os detalhes para facilitar a vetorização.',
    `Use somente a paleta aprovada: ${input.approvedPalette.join(', ') || 'cores aprovadas da marca'}.`,
    'Crie uma forma plana, equilibrada, escalável e memorável.',
    'Não adicione texto, letras, slogan, mockup, watermark, textura ou fundo complexo.',
    'Não copie nenhuma marca existente.',
  ];
  if (input.extraInstruction?.trim()) {
    lines.push('', `Ajuste adicional do cliente: ${input.extraInstruction.trim()}`);
  }
  return lines.join('\n');
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function symbolLayer(opts: {
  x: number;
  y: number;
  size: number;
  symbolImageUrl?: string;
  fgColor: string;
  accentColor: string;
  monochromeFilter?: 'black' | 'white' | 'single' | null;
}): string {
  if (opts.symbolImageUrl && !opts.symbolImageUrl.startsWith('data:image/svg+xml')) {
    const filterAttr =
      opts.monochromeFilter === 'black'
        ? ' filter="url(#cl-black)"'
        : opts.monochromeFilter === 'white'
          ? ' filter="url(#cl-white)"'
          : '';
    return `<image href="${escapeXml(opts.symbolImageUrl)}" x="${opts.x}" y="${opts.y}" width="${opts.size}" height="${opts.size}" preserveAspectRatio="xMidYMid meet"${filterAttr} />`;
  }

  // Clean geometric fallback mark when no raster symbol is attached yet
  const cx = opts.x + opts.size / 2;
  const cy = opts.y + opts.size / 2;
  const r = opts.size * 0.4;
  return [
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${opts.fgColor}" stroke-width="${Math.max(3, opts.size * 0.06)}" />`,
    `<polygon points="${cx},${cy - r * 0.62} ${cx + r * 0.56},${cy + r * 0.42} ${cx - r * 0.56},${cy + r * 0.42}" fill="${opts.accentColor}" />`,
  ].join('');
}

const MONO_FILTERS = `<defs>
  <filter id="cl-black"><feColorMatrix type="matrix" values="0 0 0 0 0.06  0 0 0 0 0.06  0 0 0 0 0.08  0 0 0 1 0"/></filter>
  <filter id="cl-white"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>
</defs>`;

/**
 * Generates all 11 required Phase B logo applications with typography rendered separately
 * as crisp SVG text so brand spelling is 100% accurate.
 */
export function buildLogoSystemDerivations(input: {
  dna: BrandDNA;
  refinedSymbolUrl?: string;
}): LogoDerivationAsset[] {
  const name = escapeXml(input.dna.brandName || input.dna.name);
  const slogan = escapeXml((input.dna.slogan || '').slice(0, 64));
  const headingFont = escapeXml(input.dna.typography.heading || input.dna.typography.headings || 'Space Grotesk');
  const bodyFont = escapeXml(input.dna.typography.body || 'Inter');

  const primary = input.dna.colors?.primary || input.dna.colorPalette[0]?.hex || '#111114';
  const lightBg = input.dna.colors?.background || input.dna.colorPalette[1]?.hex || '#F6F3EC';
  const accent = input.dna.colorPalette[2]?.hex || primary;
  const darkBg = '#111114';
  const inkOnLight = contrastInk(lightBg);
  const inkOnDark = '#FFFFFF';
  const hasRaster = Boolean(input.refinedSymbolUrl && !input.refinedSymbolUrl.startsWith('data:image/svg+xml'));

  const wrap = (w: number, h: number, bg: string | null, inner: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${name}">${MONO_FILTERS}${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ''}${inner}</svg>`;

  return [
    {
      key: 'primary_symbol',
      label: 'Símbolo principal',
      description: 'Marca simbólica refinada na paleta aprovada sobre fundo limpo.',
      width: 512,
      height: 512,
      recommendedBg: 'light',
      usesSeparateTypography: false,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        512,
        512,
        lightBg,
        symbolLayer({ x: 96, y: 96, size: 320, symbolImageUrl: input.refinedSymbolUrl, fgColor: primary, accentColor: accent }),
      ),
    },
    {
      key: 'horizontal_lockup',
      label: 'Logo horizontal',
      description: 'Símbolo à esquerda combinado com tipografia aplicada separadamente.',
      width: 960,
      height: 280,
      recommendedBg: 'light',
      usesSeparateTypography: true,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        960,
        280,
        lightBg,
        `${symbolLayer({ x: 56, y: 56, size: 168, symbolImageUrl: input.refinedSymbolUrl, fgColor: primary, accentColor: accent })}
         <text x="260" y="${slogan ? 144 : 162}" font-family="${headingFont}, sans-serif" font-size="68" font-weight="700" fill="${inkOnLight}" letter-spacing="1">${name}</text>
         ${slogan ? `<text x="262" y="192" font-family="${bodyFont}, sans-serif" font-size="22" fill="${primary}" opacity="0.78">${slogan}</text>` : ''}`,
      ),
    },
    {
      key: 'vertical_lockup',
      label: 'Logo vertical',
      description: 'Símbolo centralizado acima da assinatura tipográfica.',
      width: 600,
      height: 680,
      recommendedBg: 'light',
      usesSeparateTypography: true,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        600,
        680,
        lightBg,
        `${symbolLayer({ x: 160, y: 80, size: 280, symbolImageUrl: input.refinedSymbolUrl, fgColor: primary, accentColor: accent })}
         <text x="300" y="470" text-anchor="middle" font-family="${headingFont}, sans-serif" font-size="64" font-weight="700" fill="${inkOnLight}" letter-spacing="2">${name}</text>
         ${slogan ? `<text x="300" y="524" text-anchor="middle" font-family="${bodyFont}, sans-serif" font-size="22" fill="${primary}" opacity="0.75">${slogan}</text>` : ''}`,
      ),
    },
    {
      key: 'isolated_symbol',
      label: 'Símbolo isolado',
      description: 'Símbolo puro em fundo transparente para sobreposição em materiais.',
      width: 512,
      height: 512,
      recommendedBg: 'transparent',
      usesSeparateTypography: false,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        512,
        512,
        null,
        symbolLayer({ x: 64, y: 64, size: 384, symbolImageUrl: input.refinedSymbolUrl, fgColor: primary, accentColor: accent }),
      ),
    },
    {
      key: 'black',
      label: 'Versão preta',
      description: 'Aplicação monocromática em preto para documentos, carimbos e impressão P&B.',
      width: 840,
      height: 260,
      recommendedBg: 'light',
      usesSeparateTypography: true,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        840,
        260,
        '#FFFFFF',
        `${symbolLayer({ x: 48, y: 50, size: 160, symbolImageUrl: input.refinedSymbolUrl, fgColor: '#111114', accentColor: '#111114', monochromeFilter: 'black' })}
         <text x="244" y="154" font-family="${headingFont}, sans-serif" font-size="62" font-weight="700" fill="#111114">${name}</text>`,
      ),
    },
    {
      key: 'white',
      label: 'Versão branca',
      description: 'Aplicação negativa em branco para fundos escuros e fotos.',
      width: 840,
      height: 260,
      recommendedBg: 'dark',
      usesSeparateTypography: true,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        840,
        260,
        '#111114',
        `${symbolLayer({ x: 48, y: 50, size: 160, symbolImageUrl: input.refinedSymbolUrl, fgColor: '#FFFFFF', accentColor: '#FFFFFF', monochromeFilter: 'white' })}
         <text x="244" y="154" font-family="${headingFont}, sans-serif" font-size="62" font-weight="700" fill="#FFFFFF">${name}</text>`,
      ),
    },
    {
      key: 'single_color',
      label: 'Uma cor (primária)',
      description: 'Aplicação em cor institucional única para serigrafia, bordado e hot stamping.',
      width: 840,
      height: 260,
      recommendedBg: 'light',
      usesSeparateTypography: true,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        840,
        260,
        '#FFFFFF',
        `${symbolLayer({ x: 48, y: 50, size: 160, symbolImageUrl: input.refinedSymbolUrl, fgColor: primary, accentColor: primary })}
         <text x="244" y="154" font-family="${headingFont}, sans-serif" font-size="62" font-weight="700" fill="${primary}">${name}</text>`,
      ),
    },
    {
      key: 'square_avatar',
      label: 'Avatar quadrado',
      description: 'Versão 1:1 otimizada para perfil de Instagram, WhatsApp e LinkedIn.',
      width: 512,
      height: 512,
      recommendedBg: 'dark',
      usesSeparateTypography: false,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        512,
        512,
        primary,
        symbolLayer({ x: 96, y: 96, size: 320, symbolImageUrl: input.refinedSymbolUrl, fgColor: contrastInk(primary), accentColor: accent }),
      ),
    },
    {
      key: 'favicon',
      label: 'Favicon',
      description: 'Ícone reduzido 64×64 para abas de navegador e aplicativos.',
      width: 64,
      height: 64,
      recommendedBg: 'dark',
      usesSeparateTypography: false,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        64,
        64,
        primary,
        symbolLayer({ x: 10, y: 10, size: 44, symbolImageUrl: input.refinedSymbolUrl, fgColor: contrastInk(primary), accentColor: accent }),
      ),
    },
    {
      key: 'light_bg',
      label: 'Aplicação em fundo claro',
      description: 'Lockup principal aplicado sobre a cor de fundo clara da paleta.',
      width: 960,
      height: 360,
      recommendedBg: 'light',
      usesSeparateTypography: true,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        960,
        360,
        lightBg,
        `${symbolLayer({ x: 80, y: 96, size: 168, symbolImageUrl: input.refinedSymbolUrl, fgColor: primary, accentColor: accent })}
         <text x="288" y="198" font-family="${headingFont}, sans-serif" font-size="68" font-weight="700" fill="${inkOnLight}">${name}</text>`,
      ),
    },
    {
      key: 'dark_bg',
      label: 'Aplicação em fundo escuro',
      description: 'Lockup principal aplicado sobre fundo escuro com contraste seguro.',
      width: 960,
      height: 360,
      recommendedBg: 'dark',
      usesSeparateTypography: true,
      requiresVectorReconstructionNote: hasRaster,
      svg: wrap(
        960,
        360,
        darkBg,
        `${symbolLayer({ x: 80, y: 96, size: 168, symbolImageUrl: input.refinedSymbolUrl, fgColor: inkOnDark, accentColor: accent })}
         <text x="288" y="198" font-family="${headingFont}, sans-serif" font-size="68" font-weight="700" fill="${inkOnDark}">${name}</text>`,
      ),
    },
  ];
}

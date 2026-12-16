/**
 * Individual Reference Crop Visual Analyzer (Seção 8).
 *
 * Uses Clauthor's `visionAIProvider` (Lovable AI Gateway) to extract the 13 structured
 * visual language attributes of each individual post crop without ever copying literal text/logos.
 * Falls back cleanly to structured segment heuristics in offline/test environments.
 */
import { parseLenientJson, visionAIProvider } from '@/lib/ai/providers.server';
import type { CropVisualAnalysis } from './reference-library';

const ANALYSIS_SYSTEM_PROMPT = `Você é diretor de arte sênior da CLauthor analisando UMA referência visual individual (nunca uma cópia literal).
Extraia exclusivamente atributos estruturados de linguagem visual para orientar criações futuras SEM copiar textos, logos, marcas ou layouts idênticos.
Responda APENAS com um objeto JSON válido (RFC 8259) contendo exatamente as chaves:
{
  "aspectRatio": "1:1 | 4:5 | 9:16 | 16:9",
  "palette": ["#HEX1", "#HEX2", "#HEX3"],
  "structure": "descrição curta da estrutura de composição",
  "textHierarchy": "descrição da hierarquia de título, subtítulo e corpo",
  "approximateTypography": "família/estilo tipográfico aproximado",
  "logoPosition": "onde o logo costuma aparecer",
  "imageType": "fotografia editorial | produto | gráfico | flat-lay | retrato | ilustração",
  "lighting": "tipo de luz e contraste",
  "texture": "texturas ou acabamento superficial",
  "density": "baixa | media | alta",
  "ctaStyle": "estilo de chamada para ação",
  "photographicStyle": "direção fotográfica predominante",
  "recurringElements": ["elemento 1", "elemento 2"],
  "summary": "síntese de 1 frase da linguagem visual"
}`;

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function cleanStr(v: unknown, fallback: string, max = 220): string {
  if (typeof v !== 'string') return fallback;
  const s = v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return s || fallback;
}

function normalizeDensity(v: unknown): CropVisualAnalysis['density'] {
  if (typeof v === 'string') {
    const low = v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (low.includes('baix') || low === 'low') return 'baixa';
    if (low.includes('alt') || low === 'high') return 'alta';
  }
  return 'media';
}

function buildFallbackAnalysis(input: {
  segment: string;
  aspectRatio?: string;
  style?: string;
  label?: string;
}): CropVisualAnalysis {
  const segLow = input.segment.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const isBeauty = /beleza|estetica|skincare|salao|cosmet/.test(segLow);
  const isFood = /gastronom|cafe|restaur|food|padaria/.test(segLow);
  const isBarber = /barbear|barber/.test(segLow);

  const palette = isBeauty
    ? ['#F6F3EC', '#C5A059', '#111114']
    : isFood
      ? ['#FBF6EE', '#261A14', '#B4622D']
      : isBarber
        ? ['#141519', '#E6DFD3', '#9A6B42']
        : ['#141519', '#F5F4F0', '#C66B4E'];

  const typography = isBeauty
    ? 'Serifa editorial de alto contraste + sans limpa'
    : isFood
      ? 'Serifa artesanal quente + sans moderna'
      : 'Sans geométrica contemporânea com hierarquia clara';

  return {
    aspectRatio: input.aspectRatio || '4:5',
    palette,
    structure: 'Composição equilibrada com ponto focal nítido, cards organizados e espaço negativo generoso',
    textHierarchy: 'Título principal direto, subtítulo curto de apoio e CTA discreto',
    approximateTypography: typography,
    logoPosition: 'Topo central ou canto superior com margem de respiro',
    imageType: isBeauty ? 'Fotografia editorial de beleza' : 'Fotografia comercial autoral',
    lighting: isBeauty ? 'Luz natural suave com contraste elegante' : 'Luz direcional suave de estúdio',
    texture: isBeauty ? 'Superfícies creme foscas e detalhes orgânicos' : 'Acabamento limpo e tátil',
    density: 'baixa',
    ctaStyle: 'CTAs curtos e objetivos',
    photographicStyle: input.style ? `Editorial ${input.style}` : 'Editorial contemporâneo',
    recurringElements: ['espaço negativo amplo', 'linhas finas de organização', 'contraste controlado'],
    summary: `Referência visual ${input.label ? `(${input.label}) ` : ''}para ${input.segment} com foco em composição limpa e direção editorial.`,
  };
}

export function normalizeCropVisualAnalysis(
  raw: unknown,
  fallback: CropVisualAnalysis,
): CropVisualAnalysis {
  if (!raw || typeof raw !== 'object') return fallback;
  const r = raw as Record<string, unknown>;
  const palette = Array.isArray(r.palette)
    ? r.palette
        .filter((x): x is string => typeof x === 'string' && HEX_RE.test(x.trim()))
        .map((x) => x.trim().toUpperCase())
        .slice(0, 6)
    : [];
  const recurring = Array.isArray(r.recurringElements)
    ? r.recurringElements
        .map((x) => cleanStr(x, '', 60))
        .filter(Boolean)
        .slice(0, 8)
    : [];

  return {
    aspectRatio: cleanStr(r.aspectRatio, fallback.aspectRatio, 20),
    palette: palette.length > 0 ? palette : fallback.palette,
    structure: cleanStr(r.structure, fallback.structure, 240),
    textHierarchy: cleanStr(r.textHierarchy, fallback.textHierarchy, 220),
    approximateTypography: cleanStr(r.approximateTypography, fallback.approximateTypography, 180),
    logoPosition: cleanStr(r.logoPosition, fallback.logoPosition, 140),
    imageType: cleanStr(r.imageType, fallback.imageType, 120),
    lighting: cleanStr(r.lighting, fallback.lighting, 160),
    texture: cleanStr(r.texture, fallback.texture, 160),
    density: normalizeDensity(r.density),
    ctaStyle: cleanStr(r.ctaStyle, fallback.ctaStyle, 140),
    photographicStyle: cleanStr(r.photographicStyle, fallback.photographicStyle, 180),
    recurringElements: recurring.length > 0 ? recurring : fallback.recurringElements,
    summary: cleanStr(r.summary, fallback.summary ?? '', 260),
  };
}

export async function analyzeReferenceCropServer(input: {
  imageDataUrl?: string | null;
  segment: string;
  aspectRatio?: string;
  style?: string;
  label?: string;
}): Promise<{ analysis: CropVisualAnalysis; source: 'vision_ai' | 'heuristic_fallback' }> {
  const fallback = buildFallbackAnalysis(input);

  if (
    process.env.VITEST ||
    !process.env.LOVABLE_API_KEY?.trim() ||
    !input.imageDataUrl ||
    !input.imageDataUrl.startsWith('data:image/')
  ) {
    return { analysis: fallback, source: 'heuristic_fallback' };
  }

  const res = await visionAIProvider.analyzeMedia({
    systemPrompt: ANALYSIS_SYSTEM_PROMPT,
    userPrompt: `Analise esta referência individual do segmento "${input.segment}"${input.label ? ` (${input.label})` : ''}. Proporção aproximada: ${input.aspectRatio || '4:5'}. Retorne apenas JSON estruturado.`,
    images: [{ dataUrl: input.imageDataUrl, label: input.label || input.segment }],
    maxTokens: 1200,
  });

  if (!res.ok) {
    return { analysis: fallback, source: 'heuristic_fallback' };
  }

  const parsed = parseLenientJson<Record<string, unknown>>(res.text);
  if (!parsed.ok) {
    return { analysis: fallback, source: 'heuristic_fallback' };
  }

  return {
    analysis: normalizeCropVisualAnalysis(parsed.data, fallback),
    source: 'vision_ai',
  };
}

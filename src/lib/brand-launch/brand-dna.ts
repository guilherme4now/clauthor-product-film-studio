import { BRANDING_SEGMENT_PROFILES, findExactBrandingSegment } from '@/lib/branding/segment-intelligence';
/**
 * Brand DNA — pure domain schema and normalizer.
 * Central brand object reused across Logo (Phase 3), Mockups (Phase 4), Website (Phase 5) and Brand Book.
 */

export type BrandColorSwatch = {
  name: string;
  hex: string;
  role: 'primary' | 'secondary' | 'accent' | 'neutral';
};

export type BrandColorsSpec = {
  primary: string;
  secondary: string[];
  background: string;
  text: string;
  forbidden: string[];
};

export type BrandTypography = {
  headings: string;
  heading?: string;
  body: string;
  accent?: string;
  notes: string;
};

export type BrandLogoRules = {
  minSizePx?: number;
  clearSpaceRatio?: number;
  allowTextInsideSymbol?: boolean;
  backgrounds?: string[];
  notes?: string;
};

export type BrandVisualStyle = {
  aesthetic?: string;
  lighting?: string;
  texture?: string;
  composition?: string;
  photographyStyle?: string;
  illustrationStyle?: string;
  directionSummary?: string;
};

export type BrandSocialRules = {
  maxWordsPerArt?: number;
  preferredFormats?: string[];
  ctaStyle?: string;
  pillars?: string[];
  doNotInventData?: boolean;
};

export type BrandDNA = {
  name: string;
  brandName?: string;
  category: string;
  segment?: string;
  specialty?: string;
  differential?: string;
  description: string;
  audience: string;
  positioning: string;
  valueProposition: string;
  values?: string[];
  personality: string[];
  keywords?: string[];
  archetype: string;
  toneOfVoice: string;
  toneOfVoiceTags?: string[];
  wordsToUse: string[];
  wordsToAvoid: string[];
  slogan: string;
  shortManifesto: string;
  visualDirection: string;
  colorPalette: BrandColorSwatch[];
  colors?: BrandColorsSpec;
  typography: BrandTypography;
  logoDirection: string;
  logoRules?: BrandLogoRules;
  photographyStyle: string;
  illustrationStyle: string;
  visualStyle?: BrandVisualStyle;
  socialRules?: BrandSocialRules;
  approvedReferences?: string[];
  approvedAssets?: string[];
  usageRules: string[];
  generatedAt: string;
  version: number;
  changeSummary?: string;
  restoredFromVersion?: number;
};

export type BrandDnaVersionRecord = {
  version: number;
  dna: BrandDNA;
  changeSummary?: string;
  restoredFromVersion?: number;
  createdAt: string;
};

export type StructuredBrandDnaJson = {
  brandName: string;
  segment: string;
  specialty?: string;
  differential?: string;
  audience: string;
  positioning: string;
  values: string[];
  personality: string[];
  keywords: string[];
  toneOfVoice: string[];
  colors: BrandColorsSpec;
  typography: {
    heading: string;
    body: string;
    accent: string;
  };
  logoRules: BrandLogoRules;
  visualStyle: BrandVisualStyle;
  socialRules: BrandSocialRules;
  approvedReferences: string[];
  approvedAssets: string[];
};

const cleanStr = (v: unknown, max: number, fallback = ''): string => {
  if (typeof v !== 'string') return fallback;
  const s = v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return s || fallback;
};

const cleanList = (v: unknown, maxItems: number, maxLen: number): string[] =>
  Array.isArray(v) ? v.map((x) => cleanStr(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

const cleanHex = (v: unknown, fallback: string): string => {
  if (typeof v === 'string' && HEX_RE.test(v.trim())) return v.trim().toUpperCase();
  return fallback;
};

const cleanHexList = (v: unknown, maxItems: number): string[] =>
  Array.isArray(v)
    ? v
        .filter((x): x is string => typeof x === 'string' && HEX_RE.test(x.trim()))
        .map((x) => x.trim().toUpperCase())
        .slice(0, maxItems)
    : [];

type CuratedBrandStyle = {
  palette: BrandColorSwatch[];
  headings: string;
  body: string;
};

const CURATED_STYLES: Record<string, CuratedBrandStyle> = {
  fitness_moda: {
    palette: [
      { name: 'Obsidiana', hex: '#141519', role: 'primary' },
      { name: 'Areia Editorial', hex: '#F4F1EC', role: 'secondary' },
      { name: 'Terracota', hex: '#C66B4E', role: 'accent' },
      { name: 'Grafite Suave', hex: '#6B6E75', role: 'neutral' },
    ],
    headings: 'Syne',
    body: 'DM Sans',
  },
  cafe_gastronomia: {
    palette: [
      { name: 'Espresso', hex: '#261A14', role: 'primary' },
      { name: 'Creme de Aveia', hex: '#FBF6EE', role: 'secondary' },
      { name: 'Caramelo Torrado', hex: '#B4622D', role: 'accent' },
      { name: 'Cacau Suave', hex: '#7A6558', role: 'neutral' },
    ],
    headings: 'Playfair Display',
    body: 'Plus Jakarta Sans',
  },
  tech_saas: {
    palette: [
      { name: 'Noite Índigo', hex: '#0F172A', role: 'primary' },
      { name: 'Gelo Técnico', hex: '#F8FAFC', role: 'secondary' },
      { name: 'Azul Elétrico', hex: '#3B82F6', role: 'accent' },
      { name: 'Ardósia', hex: '#64748B', role: 'neutral' },
    ],
    headings: 'Space Grotesk',
    body: 'Inter',
  },
  beleza_skincare: {
    palette: [
      { name: 'Verde Botânico', hex: '#1F3A32', role: 'primary' },
      { name: 'Porcelana', hex: '#F7F5F0', role: 'secondary' },
      { name: 'Sálvia Dourada', hex: '#A68A64', role: 'accent' },
      { name: 'Pedra Clara', hex: '#7C7D76', role: 'neutral' },
    ],
    headings: 'Cormorant Garamond',
    body: 'DM Sans',
  },
  saude_clinica: {
    palette: [
      { name: 'Petróleo Calmo', hex: '#13313D', role: 'primary' },
      { name: 'Branco Clínico', hex: '#F4F8F9', role: 'secondary' },
      { name: 'Turquesa Vital', hex: '#0D9488', role: 'accent' },
      { name: 'Cinza Névoa', hex: '#5F717A', role: 'neutral' },
    ],
    headings: 'Plus Jakarta Sans',
    body: 'Inter',
  },
  luxo_boutique: {
    palette: [
      { name: 'Ébano', hex: '#111114', role: 'primary' },
      { name: 'Marfim', hex: '#F6F3EC', role: 'secondary' },
      { name: 'Ouro Velho', hex: '#C5A059', role: 'accent' },
      { name: 'Cinza Quente', hex: '#78716C', role: 'neutral' },
    ],
    headings: 'Cinzel',
    body: 'Manrope',
  },
  arquitetura_servicos: {
    palette: [
      { name: 'Concreto Escuro', hex: '#1C1E21', role: 'primary' },
      { name: 'Off-White Galeria', hex: '#F5F4F0', role: 'secondary' },
      { name: 'Bronze Urbano', hex: '#9A6B42', role: 'accent' },
      { name: 'Pedra Média', hex: '#6E7175', role: 'neutral' },
    ],
    headings: 'Outfit',
    body: 'Inter',
  },
  criativo_moderno: {
    palette: [
      { name: 'Ameixa Profunda', hex: '#1E1629', role: 'primary' },
      { name: 'Lavanda Clara', hex: '#F7F5FA', role: 'secondary' },
      { name: 'Violeta Vivo', hex: '#7C3AED', role: 'accent' },
      { name: 'Grafite Frio', hex: '#6D687A', role: 'neutral' },
    ],
    headings: 'Bricolage Grotesque',
    body: 'Inter',
  },
};

const STYLE_KEYS = Object.keys(CURATED_STYLES);

function pickCuratedStyle(brief: string, name: string): CuratedBrandStyle {
  const text = `${brief} ${name}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/\b(clinica|saude|medic|odonto|fisio|psico|nutri|terapia|hospital|bem-estar)\b/.test(text)) {
    return CURATED_STYLES.saude_clinica;
  }
  if (/\b(skincare|beleza|cosmetic|botanic|vegano|perfume|makeup|estetica|salon)\b/.test(text)) {
    return CURATED_STYLES.beleza_skincare;
  }
  if (/\b(cafe|cafeteria|gastronomia|restaurante|padaria|confeitaria|chocolate|vinho|bistro|food|artesanal)\b/.test(text)) {
    return CURATED_STYLES.cafe_gastronomia;
  }
  if (/\b(saas|software|app|tech|ia|inteligencia|fintech|startup|dados|plataforma|financeir)\b/.test(text)) {
    return CURATED_STYLES.tech_saas;
  }
  if (/\b(luxo|joia|relogio|alta costura|exclusive|boutique|atelier)\b/.test(text)) {
    return CURATED_STYLES.luxo_boutique;
  }
  if (/\b(moda|fitness|roupa|vestuario|esport|gym|activewear|fashion)\b/.test(text)) {
    return CURATED_STYLES.fitness_moda;
  }
  if (/\b(arquitetura|imobiliaria|advocacia|consultoria|engenharia|agencia|studio)\b/.test(text)) {
    return CURATED_STYLES.arquitetura_servicos;
  }
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return CURATED_STYLES[STYLE_KEYS[hash % STYLE_KEYS.length]];
}

const ROLES = new Set<BrandColorSwatch['role']>(['primary', 'secondary', 'accent', 'neutral']);

function normalizePalette(raw: unknown, fallbackPalette: BrandColorSwatch[]): BrandColorSwatch[] {
  if (!Array.isArray(raw)) return fallbackPalette;
  const out: BrandColorSwatch[] = [];
  const defaultRoles: BrandColorSwatch['role'][] = ['primary', 'secondary', 'accent', 'neutral'];
  for (let i = 0; i < raw.length && out.length < 6; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const rawHex = typeof r.hex === 'string' ? r.hex.trim() : '';
    const hex = HEX_RE.test(rawHex) ? rawHex.toUpperCase() : null;
    if (!hex) continue;
    const role = typeof r.role === 'string' && ROLES.has(r.role as BrandColorSwatch['role'])
      ? (r.role as BrandColorSwatch['role'])
      : defaultRoles[out.length % defaultRoles.length];
    out.push({
      name: cleanStr(r.name, 40, `Cor ${out.length + 1}`),
      hex,
      role,
    });
  }
  return out.length >= 2 ? out : fallbackPalette;
}

function buildColorsSpec(palette: BrandColorSwatch[], rawColors: unknown): BrandColorsSpec {
  const c = (rawColors && typeof rawColors === 'object' ? rawColors : {}) as Record<string, unknown>;
  const primarySwatch = palette.find((p) => p.role === 'primary') ?? palette[0];
  const secondarySwatches = palette.filter((p) => p.role === 'secondary' || p.role === 'accent').map((p) => p.hex);
  const bgFallback = palette.find((p) => p.role === 'secondary')?.hex ?? '#F8F7F4';
  const textFallback = primarySwatch?.hex ?? '#111114';

  const secondaryFromRaw = cleanHexList(c.secondary, 5);
  return {
    primary: cleanHex(c.primary, primarySwatch?.hex ?? '#111114'),
    secondary: secondaryFromRaw.length > 0 ? secondaryFromRaw : secondarySwatches,
    background: cleanHex(c.background, bgFallback),
    text: cleanHex(c.text, textFallback),
    forbidden: cleanHexList(c.forbidden, 6),
  };
}

export function normalizeBrandDNA(
  raw: unknown,
  fallback: {
    name: string;
    brief: string;
    segment?: string;
    specialty?: string;
    differential?: string;
    audience?: string;
    positioning?: string;
    values?: string[];
    keywords?: string[];
  },
  prevVersion = 0,
): BrandDNA | null {
  if (!raw || typeof raw !== 'object') return null;
  let r = raw as Record<string, unknown>;
  const confirmedId = fallback.segment ? findExactBrandingSegment(fallback.segment) : null;
  const specialty = cleanStr(fallback.specialty, 120, confirmedId === 'sushi' || confirmedId?.startsWith('restaurante-') ? fallback.segment : '');
  const differential = cleanStr(fallback.differential, 400);
  // If the model returned an explicitly different catalog category, its art direction and
  // claims cannot be trusted. Return the confirmed niche's deterministic direction instead.
  const modelSegment = cleanStr(r.segment ?? r.category, 120);
  const modelSegmentId = modelSegment ? findExactBrandingSegment(modelSegment) : null;
  if (specialty && confirmedId && modelSegmentId && confirmedId !== modelSegmentId) r = {};
  const typo = (r.typography && typeof r.typography === 'object' ? r.typography : {}) as Record<string, unknown>;
  const confirmedProfile = confirmedId ? BRANDING_SEGMENT_PROFILES[confirmedId] : null;
  const curated = specialty && confirmedProfile ? {
    palette: [
      { name: 'Principal', hex: confirmedProfile.palette.primary, role: 'primary' as const },
      { name: 'Secundária', hex: confirmedProfile.palette.secondary, role: 'secondary' as const },
      { name: 'Destaque', hex: confirmedProfile.palette.accent, role: 'accent' as const },
      { name: 'Neutra', hex: confirmedProfile.palette.surfaceTint, role: 'neutral' as const },
    ],
    ...confirmedProfile.typography,
  } : pickCuratedStyle(`${fallback.segment ?? ''} ${fallback.brief}`, fallback.name);
  const palette = normalizePalette(r.colorPalette, curated.palette);
  const colors = buildColorsSpec(palette, r.colors);

  const brandName = cleanStr(r.brandName ?? r.name, 60, fallback.name);
  const segment = (specialty || confirmedId) && fallback.segment ? cleanStr(fallback.segment, 120) : cleanStr(r.segment ?? r.category, 100, fallback.segment || 'Marca');
  const headings = cleanStr(typo.headings ?? typo.heading, 60, curated.headings);
  const body = cleanStr(typo.body, 60, curated.body);
  const accent = cleanStr(typo.accent, 60, headings);

  const rawToneStr = Array.isArray(r.toneOfVoice)
    ? cleanList(r.toneOfVoice, 6, 40).join(', ')
    : cleanStr(r.toneOfVoice, 300, 'Claro, autêntico e coerente com o posicionamento.');
  const toneTagsFromRaw = Array.isArray(r.toneOfVoiceTags)
    ? cleanList(r.toneOfVoiceTags, 6, 40)
    : Array.isArray(r.toneOfVoice)
      ? cleanList(r.toneOfVoice, 6, 40)
      : rawToneStr
          .split(/[,;·/]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2 && t.length <= 36)
          .slice(0, 6);

  const wordsToUse = cleanList(r.wordsToUse, 10, 40);
  const keywordsRaw = cleanList(r.keywords, 12, 40);
  const keywords = keywordsRaw.length > 0 ? keywordsRaw : (fallback.keywords?.length ? fallback.keywords : wordsToUse);

  const valuesRaw = cleanList(r.values, 8, 40);
  const values = valuesRaw.length > 0 ? valuesRaw : (fallback.values?.length ? fallback.values : ['Qualidade', 'Consistência', 'Autenticidade']);

  const rawLogoRules = (r.logoRules && typeof r.logoRules === 'object' ? r.logoRules : {}) as Record<string, unknown>;
  const rawVisualStyle = (r.visualStyle && typeof r.visualStyle === 'object' ? r.visualStyle : {}) as Record<string, unknown>;
  const rawSocialRules = (r.socialRules && typeof r.socialRules === 'object' ? r.socialRules : {}) as Record<string, unknown>;

  const nicheDirection = specialty ? `Especialidade confirmada: ${specialty}. ${confirmedProfile ? `Referências conceituais possíveis: ${confirmedProfile.visualMotifs.join(', ')}; usar somente o que corresponder ao negócio informado. ` : ''}Não representar produtos ou serviços não informados; evitar clichês e referências de outros nichos.` : '';
  const visualDirection = cleanStr([nicheDirection, cleanStr(r.visualDirection, 500)].filter(Boolean).join(' '), 500);
  const logoDirection = cleanStr([specialty ? `Identidade para ${specialty}, sem símbolos genéricos de outros negócios.` : '', cleanStr(r.logoDirection, 400)].filter(Boolean).join(' '), 400);
  const photographyStyle = cleanStr([specialty ? `Fotografia coerente com ${specialty}; respeitar produtos reais e evitar misturar especialidades.` : '', cleanStr(r.photographyStyle, 400)].filter(Boolean).join(' '), 400);
  const illustrationStyle = cleanStr(r.illustrationStyle, 400);

  return {
    name: brandName,
    brandName,
    category: segment,
    segment,
    ...(specialty ? { specialty } : {}),
    ...(differential ? { differential } : {}),
    description: cleanStr([specialty ? `Especialidade: ${specialty}.` : '', differential ? `Diferencial informado: ${differential}.` : '', cleanStr(r.description, 500, fallback.brief.slice(0, 500))].filter(Boolean).join(' '), 500),
    audience: cleanStr(r.audience, 300, fallback.audience || 'Público principal da marca'),
    positioning: cleanStr(r.positioning, 400, fallback.positioning || ''),
    valueProposition: cleanStr(r.valueProposition, 400),
    values,
    personality: cleanList(r.personality, 6, 40),
    keywords,
    archetype: cleanStr(r.archetype, 80, 'Criador'),
    toneOfVoice: rawToneStr,
    toneOfVoiceTags: toneTagsFromRaw,
    wordsToUse,
    wordsToAvoid: cleanList(r.wordsToAvoid, 10, 40),
    slogan: cleanStr(r.slogan, 140),
    shortManifesto: cleanStr(r.shortManifesto, 800),
    visualDirection,
    colorPalette: palette,
    colors,
    typography: {
      headings,
      heading: headings,
      body,
      accent,
      notes: cleanStr(typo.notes, 240, 'Hierarquia limpa com bom contraste para leitura em desktop e celular.'),
    },
    logoDirection,
    logoRules: {
      minSizePx: typeof rawLogoRules.minSizePx === 'number' ? rawLogoRules.minSizePx : 24,
      clearSpaceRatio: typeof rawLogoRules.clearSpaceRatio === 'number' ? rawLogoRules.clearSpaceRatio : 0.25,
      allowTextInsideSymbol: typeof rawLogoRules.allowTextInsideSymbol === 'boolean' ? rawLogoRules.allowTextInsideSymbol : false,
      backgrounds: cleanList(rawLogoRules.backgrounds, 4, 40).length
        ? cleanList(rawLogoRules.backgrounds, 4, 40)
        : ['fundo claro', 'fundo escuro', 'monocromático'],
      notes: cleanStr(rawLogoRules.notes, 240, logoDirection || 'Preservar proporção do símbolo e área de respiro.'),
    },
    photographyStyle,
    illustrationStyle,
    visualStyle: {
      aesthetic: cleanStr(rawVisualStyle.aesthetic, 120, visualDirection.slice(0, 120) || 'Editorial contemporâneo'),
      lighting: cleanStr(rawVisualStyle.lighting, 120, 'Luz natural suave com contraste equilibrado'),
      texture: cleanStr(rawVisualStyle.texture, 120, 'Superfícies limpas e acabamento tátil refinado'),
      composition: cleanStr(rawVisualStyle.composition, 160, 'Espaço negativo generoso e hierarquia visual clara'),
      photographyStyle: photographyStyle || cleanStr(rawVisualStyle.photographyStyle, 240),
      illustrationStyle: illustrationStyle || cleanStr(rawVisualStyle.illustrationStyle, 240),
      directionSummary: specialty ? cleanStr([nicheDirection, cleanStr(rawVisualStyle.directionSummary, 400)].filter(Boolean).join(' '), 400) : cleanStr(rawVisualStyle.directionSummary, 400, visualDirection),
    },
    socialRules: {
      maxWordsPerArt: typeof rawSocialRules.maxWordsPerArt === 'number' ? rawSocialRules.maxWordsPerArt : 18,
      preferredFormats: cleanList(rawSocialRules.preferredFormats, 4, 30).length
        ? cleanList(rawSocialRules.preferredFormats, 4, 30)
        : ['feed-4-5', 'feed-1-1', 'stories', 'reels'],
      ctaStyle: cleanStr(rawSocialRules.ctaStyle, 120, 'Direto, elegante e sem exageros promocionais'),
      pillars: cleanList(rawSocialRules.pillars, 6, 40).length
        ? cleanList(rawSocialRules.pillars, 6, 40)
        : ['Institucional', 'Educativo', 'Produto/Serviço', 'Prova Social', 'Chamada para Ação', 'Promocional'],
      doNotInventData: rawSocialRules.doNotInventData !== false,
    },
    approvedReferences: cleanList(r.approvedReferences, 32, 80),
    approvedAssets: cleanList(r.approvedAssets, 32, 80),
    usageRules: cleanList(r.usageRules, 8, 220),
    generatedAt: new Date().toISOString(),
    version: prevVersion + 1,
    changeSummary: cleanStr(r.changeSummary, 200) || undefined,
  };
}

/** Exports the canonical structured Brand DNA JSON contract for downstream AI generators and APIs. */
export function toStructuredBrandDnaJson(dna: BrandDNA): StructuredBrandDnaJson {
  const colors = dna.colors ?? buildColorsSpec(dna.colorPalette, undefined);
  return {
    brandName: dna.brandName || dna.name,
    segment: dna.segment || dna.category,
    ...(dna.specialty ? { specialty: dna.specialty } : {}),
    ...(dna.differential ? { differential: dna.differential } : {}),
    audience: dna.audience,
    positioning: dna.positioning,
    values: dna.values ?? [],
    personality: dna.personality ?? [],
    keywords: dna.keywords ?? dna.wordsToUse ?? [],
    toneOfVoice:
      dna.toneOfVoiceTags && dna.toneOfVoiceTags.length > 0
        ? dna.toneOfVoiceTags
        : dna.toneOfVoice
          ? [dna.toneOfVoice]
          : [],
    colors,
    typography: {
      heading: dna.typography.heading || dna.typography.headings,
      body: dna.typography.body,
      accent: dna.typography.accent || dna.typography.headings,
    },
    logoRules: dna.logoRules ?? {},
    visualStyle: dna.visualStyle ?? {
      photographyStyle: dna.photographyStyle,
      illustrationStyle: dna.illustrationStyle,
      directionSummary: dna.visualDirection,
    },
    socialRules: dna.socialRules ?? { doNotInventData: true },
    approvedReferences: dna.approvedReferences ?? [],
    approvedAssets: dna.approvedAssets ?? [],
  };
}

/** Creates a new incremented Brand DNA version from a partial user/admin edit. */
export function patchBrandDna(
  current: BrandDNA,
  patch: Partial<BrandDNA>,
  changeSummary = 'Edição manual do Brand DNA',
): BrandDNA {
  const mergedPalette = patch.colorPalette && patch.colorPalette.length >= 2 ? patch.colorPalette : current.colorPalette;
  const mergedColors = patch.colors ? { ...(current.colors ?? buildColorsSpec(mergedPalette, undefined)), ...patch.colors } : buildColorsSpec(mergedPalette, current.colors);
  const headings = patch.typography?.headings ?? patch.typography?.heading ?? current.typography.headings;
  const body = patch.typography?.body ?? current.typography.body;
  const accent = patch.typography?.accent ?? current.typography.accent ?? headings;

  return {
    ...current,
    ...patch,
    name: patch.brandName ?? patch.name ?? current.name,
    brandName: patch.brandName ?? patch.name ?? current.brandName ?? current.name,
    category: patch.segment ?? patch.category ?? current.category,
    segment: patch.segment ?? patch.category ?? current.segment ?? current.category,
    colorPalette: mergedPalette,
    colors: mergedColors,
    typography: {
      ...current.typography,
      ...(patch.typography ?? {}),
      headings,
      heading: headings,
      body,
      accent,
    },
    version: current.version + 1,
    generatedAt: new Date().toISOString(),
    changeSummary,
    restoredFromVersion: undefined,
  };
}

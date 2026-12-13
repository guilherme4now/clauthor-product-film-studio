/**
 * Brand DNA — pure domain schema and normalizer.
 * Central brand object reused across Logo (Phase 3), Mockups (Phase 4), Website (Phase 5) and Brand Book.
 */

export type BrandColorSwatch = {
  name: string;
  hex: string;
  role: 'primary' | 'secondary' | 'accent' | 'neutral';
};

export type BrandTypography = {
  headings: string;
  body: string;
  notes: string;
};

export type BrandDNA = {
  name: string;
  category: string;
  description: string;
  audience: string;
  positioning: string;
  valueProposition: string;
  personality: string[];
  archetype: string;
  toneOfVoice: string;
  wordsToUse: string[];
  wordsToAvoid: string[];
  slogan: string;
  shortManifesto: string;
  visualDirection: string;
  colorPalette: BrandColorSwatch[];
  typography: BrandTypography;
  logoDirection: string;
  photographyStyle: string;
  illustrationStyle: string;
  usageRules: string[];
  generatedAt: string;
  version: number;
};

const cleanStr = (v: unknown, max: number, fallback = ''): string => {
  if (typeof v !== 'string') return fallback;
  const s = v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return s || fallback;
};

const cleanList = (v: unknown, maxItems: number, maxLen: number): string[] =>
  Array.isArray(v) ? v.map((x) => cleanStr(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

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

export function normalizeBrandDNA(
  raw: unknown,
  fallback: { name: string; brief: string; audience?: string; positioning?: string },
  prevVersion = 0,
): BrandDNA | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const typo = (r.typography && typeof r.typography === 'object' ? r.typography : {}) as Record<string, unknown>;
  const curated = pickCuratedStyle(fallback.brief, fallback.name);

  return {
    name: cleanStr(r.name, 60, fallback.name),
    category: cleanStr(r.category, 100, 'Marca'),
    description: cleanStr(r.description, 500, fallback.brief.slice(0, 500)),
    audience: cleanStr(r.audience, 300, fallback.audience || 'Público principal da marca'),
    positioning: cleanStr(r.positioning, 400, fallback.positioning || ''),
    valueProposition: cleanStr(r.valueProposition, 400),
    personality: cleanList(r.personality, 6, 40),
    archetype: cleanStr(r.archetype, 80, 'Criador'),
    toneOfVoice: cleanStr(r.toneOfVoice, 300),
    wordsToUse: cleanList(r.wordsToUse, 10, 40),
    wordsToAvoid: cleanList(r.wordsToAvoid, 10, 40),
    slogan: cleanStr(r.slogan, 140),
    shortManifesto: cleanStr(r.shortManifesto, 800),
    visualDirection: cleanStr(r.visualDirection, 500),
    colorPalette: normalizePalette(r.colorPalette, curated.palette),
    typography: {
      headings: cleanStr(typo.headings, 60, curated.headings),
      body: cleanStr(typo.body, 60, curated.body),
      notes: cleanStr(typo.notes, 240, 'Hierarquia limpa com bom contraste para leitura em desktop e celular.'),
    },
    logoDirection: cleanStr(r.logoDirection, 400),
    photographyStyle: cleanStr(r.photographyStyle, 400),
    illustrationStyle: cleanStr(r.illustrationStyle, 400),
    usageRules: cleanList(r.usageRules, 8, 220),
    generatedAt: new Date().toISOString(),
    version: prevVersion + 1,
  };
}

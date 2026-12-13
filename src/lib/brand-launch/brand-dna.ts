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

const DEFAULT_PALETTE: BrandColorSwatch[] = [
  { name: 'Primária', hex: '#18181B', role: 'primary' },
  { name: 'Secundária', hex: '#F4F4F5', role: 'secondary' },
  { name: 'Destaque', hex: '#E5484D', role: 'accent' },
  { name: 'Neutra', hex: '#71717A', role: 'neutral' },
];

const ROLES = new Set<BrandColorSwatch['role']>(['primary', 'secondary', 'accent', 'neutral']);

function normalizePalette(raw: unknown): BrandColorSwatch[] {
  if (!Array.isArray(raw)) return DEFAULT_PALETTE;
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
  return out.length >= 2 ? out : DEFAULT_PALETTE;
}

export function normalizeBrandDNA(
  raw: unknown,
  fallback: { name: string; brief: string; audience?: string; positioning?: string },
  prevVersion = 0,
): BrandDNA | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const typo = (r.typography && typeof r.typography === 'object' ? r.typography : {}) as Record<string, unknown>;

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
    colorPalette: normalizePalette(r.colorPalette),
    typography: {
      headings: cleanStr(typo.headings, 60, 'Plus Jakarta Sans'),
      body: cleanStr(typo.body, 60, 'Inter'),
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

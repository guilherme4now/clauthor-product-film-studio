/**
 * Visual Identity generator (pure, deterministic vector SVG — no deformed AI text).
 * Driven directly by BrandDNA: produces 6 structured SVG logo variants, primary & secondary
 * color palettes, typography specimen metadata and application preview tokens.
 */
import type { BrandColorSwatch, BrandDNA } from './brand-dna';

export const SYMBOL_STYLES = ['prism', 'monogram_circle', 'arch', 'spark', 'shield'] as const;
export type SymbolStyle = (typeof SYMBOL_STYLES)[number];

export const SYMBOL_STYLE_LABELS: Record<SymbolStyle, string> = {
  prism: 'Prisma geométrico',
  monogram_circle: 'Monograma circular',
  arch: 'Arco editorial',
  spark: 'Estrela / Faísca',
  shield: 'Emblema / Escudo',
};

export type LogoVariantKey = 'primary' | 'secondary' | 'icon' | 'horizontal' | 'vertical' | 'monochrome';

export type LogoVariant = {
  key: LogoVariantKey;
  label: string;
  description: string;
  width: number;
  height: number;
  svg: string;
  recommendedBg: 'light' | 'dark';
};

export type LogoProposal = {
  id: string;
  conceptTitle: string;
  rationale: string;
  direction: 'monogram' | 'emblem' | 'wordmark' | 'refinement';
  imageUrl: string;
  engine: string;
  prompt: string;
  createdAt: string;
  parentVersionId?: string;
  refinementInstruction?: string;
  versionNumber: number;
};

export type VisualIdentity = {
  brandName: string;
  symbolStyle: SymbolStyle;
  logos: Record<LogoVariantKey, LogoVariant>;
  primaryPalette: BrandColorSwatch[];
  secondaryPalette: BrandColorSwatch[];
  typography: {
    headings: string;
    body: string;
    notes: string;
    googleFontsUrl: string;
  };
  generatedAt: string;
  version: number;
  aiLogoShowcaseUrl?: string;
  aiLogoEngine?: string;
  aiLogoNotice?: string;
  logoProposals?: LogoProposal[];
  activeLogoProposalId?: string;
  logoHistory?: LogoProposal[];
};

/* ───────────── Color helpers ───────────── */

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 6 ? clean : '18181B', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

function mixHex(a: string, b: string, weightB: number): string {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const w = Math.max(0, Math.min(1, weightB));
  return toHex(r1 * (1 - w) + r2 * w, g1 * (1 - w) + g2 * w, b1 * (1 - w) + b2 * w);
}

/** Relative luminance (0 = black, 1 = white) for accessible foreground choice. */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastInk(bgHex: string): string {
  return luminance(bgHex) > 0.45 ? '#111113' : '#FFFFFF';
}

/* ───────────── SVG helpers ───────────── */

export function escapeXml(s: string | undefined | null): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function monogramFromName(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (words[0] ?? 'M').slice(0, 2).toUpperCase();
}

function pickSymbolStyle(dna: BrandDNA, override?: SymbolStyle): SymbolStyle {
  if (override && SYMBOL_STYLES.includes(override)) return override;
  const hay = `${dna.archetype} ${dna.logoDirection} ${dna.personality.join(' ')}`.toLowerCase();
  if (/escudo|forca|força|heroi|herói|segur|prote/.test(hay)) return 'shield';
  if (/estrela|brilh|energi|criad|inov|spark|luz/.test(hay)) return 'spark';
  if (/arco|eleg|luxo|editorial|sofi|moda/.test(hay)) return 'arch';
  if (/prisma|tech|geom|modern|futur/.test(hay)) return 'prism';
  return 'monogram_circle';
}

function renderSymbolInner(
  style: SymbolStyle,
  initials: string,
  primary: string,
  accent: string,
  ink: string,
  fontHeading: string,
): string {
  const safeInit = escapeXml(initials);
  const safeFont = escapeXml(fontHeading);
  switch (style) {
    case 'prism':
      return `<rect x="4" y="4" width="72" height="72" rx="18" fill="${primary}"/>
  <polygon points="40,14 64,58 16,58" fill="none" stroke="${accent}" stroke-width="3.5" stroke-linejoin="round"/>
  <circle cx="40" cy="43" r="6" fill="${ink}"/>`;
    case 'arch':
      return `<rect x="4" y="4" width="72" height="72" rx="18" fill="${primary}"/>
  <path d="M22 60 V36 A18 18 0 0 1 58 36 V60" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
  <text x="40" y="54" text-anchor="middle" font-family="${safeFont}, system-ui, sans-serif" font-size="22" font-weight="700" fill="${ink}">${safeInit}</text>`;
    case 'spark':
      return `<rect x="4" y="4" width="72" height="72" rx="20" fill="${primary}"/>
  <path d="M40 14 L46 34 L66 40 L46 46 L40 66 L34 46 L14 40 L34 34 Z" fill="${accent}"/>
  <circle cx="40" cy="40" r="6" fill="${ink}"/>`;
    case 'shield':
      return `<path d="M40 8 L68 18 V41 C68 57 55 68 40 73 C25 68 12 57 12 41 V18 Z" fill="${primary}" stroke="${accent}" stroke-width="3"/>
  <text x="40" y="49" text-anchor="middle" font-family="${safeFont}, system-ui, sans-serif" font-size="24" font-weight="700" letter-spacing="1" fill="${ink}">${safeInit}</text>`;
    case 'monogram_circle':
    default:
      return `<circle cx="40" cy="40" r="35" fill="${primary}"/>
  <circle cx="40" cy="40" r="29" fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.9"/>
  <text x="40" y="48" text-anchor="middle" font-family="${safeFont}, system-ui, sans-serif" font-size="25" font-weight="700" letter-spacing="1" fill="${ink}">${safeInit}</text>`;
  }
}

function buildGoogleFontsUrl(headings: string, body: string): string {
  const uniq = [...new Set([headings.trim(), body.trim()].filter(Boolean))];
  const families = uniq.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;600;700`).join('&');
  return `https://fonts.googleapis.com/css2?${families}&display=swap`;
}

export function generateVisualIdentity(
  dna: BrandDNA,
  opts: { symbolStyle?: SymbolStyle; prevVersion?: number } = {},
): VisualIdentity {
  const symbolStyle = pickSymbolStyle(dna, opts.symbolStyle);
  const primarySwatch = dna.colorPalette.find((c) => c.role === 'primary') ?? dna.colorPalette[0] ?? { name: 'Primária', hex: '#18181B', role: 'primary' as const };
  const accentSwatch = dna.colorPalette.find((c) => c.role === 'accent') ?? dna.colorPalette[2] ?? { name: 'Destaque', hex: '#E5484D', role: 'accent' as const };
  const secondarySwatch = dna.colorPalette.find((c) => c.role === 'secondary') ?? dna.colorPalette[1] ?? { name: 'Secundária', hex: '#F4F4F5', role: 'secondary' as const };
  const neutralSwatch = dna.colorPalette.find((c) => c.role === 'neutral') ?? dna.colorPalette[3] ?? { name: 'Neutra', hex: '#71717A', role: 'neutral' as const };

  const primaryHex = primarySwatch.hex;
  const accentHex = accentSwatch.hex;
  const inkOnPrimary = contrastInk(primaryHex);
  const wordmarkDark = luminance(primaryHex) > 0.7 ? '#111113' : primaryHex;
  const subtextDark = mixHex(wordmarkDark, '#71717A', 0.45);

  const initials = monogramFromName(dna.name);
  const safeName = escapeXml(dna.name);
  const safeSlogan = escapeXml((dna.slogan || dna.category).slice(0, 48));
  const hFont = escapeXml(dna.typography.headings || 'Plus Jakarta Sans');
  const bFont = escapeXml(dna.typography.body || 'Inter');
  const wordSize = dna.name.length > 14 ? 32 : dna.name.length > 10 ? 38 : 44;

  const iconInner = renderSymbolInner(symbolStyle, initials, primaryHex, accentHex, inkOnPrimary, dna.typography.headings);
  const monoInner = renderSymbolInner(symbolStyle, initials, '#111113', '#FFFFFF', '#FFFFFF', dna.typography.headings);

  const logos: Record<LogoVariantKey, LogoVariant> = {
    primary: {
      key: 'primary',
      label: 'Logo principal',
      description: 'Uso principal em site, apresentações e materiais oficiais.',
      width: 480,
      height: 160,
      recommendedBg: 'light',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 160" width="480" height="160" role="img" aria-label="${safeName}">
  <g transform="translate(28, 40)">${iconInner}</g>
  <text x="128" y="88" font-family="${hFont}, system-ui, sans-serif" font-size="${wordSize}" font-weight="700" letter-spacing="-0.5" fill="${wordmarkDark}">${safeName}</text>
  <text x="130" y="114" font-family="${bFont}, system-ui, sans-serif" font-size="13" font-weight="500" letter-spacing="1.2" fill="${subtextDark}">${safeSlogan.toUpperCase()}</text>
</svg>`,
    },
    secondary: {
      key: 'secondary',
      label: 'Logo secundária',
      description: 'Versão em selo compacto para etiquetas, embalagens e assinaturas.',
      width: 360,
      height: 120,
      recommendedBg: 'dark',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 120" width="360" height="120" role="img" aria-label="${safeName}">
  <rect x="8" y="8" width="344" height="104" rx="22" fill="${primaryHex}" stroke="${accentHex}" stroke-width="2.5"/>
  <text x="180" y="62" text-anchor="middle" font-family="${hFont}, system-ui, sans-serif" font-size="${Math.max(24, wordSize - 6)}" font-weight="700" letter-spacing="1.5" fill="${inkOnPrimary}">${safeName}</text>
  <line x1="120" y1="76" x2="240" y2="76" stroke="${accentHex}" stroke-width="2" stroke-linecap="round"/>
  <text x="180" y="94" text-anchor="middle" font-family="${bFont}, system-ui, sans-serif" font-size="11" font-weight="500" letter-spacing="1.8" fill="${inkOnPrimary}" opacity="0.82">${escapeXml(dna.category.slice(0, 32).toUpperCase())}</text>
</svg>`,
    },
    icon: {
      key: 'icon',
      label: 'Símbolo / Ícone',
      description: 'Para favicon, avatar de redes sociais e aplicativo.',
      width: 120,
      height: 120,
      recommendedBg: 'light',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="120" height="120" role="img" aria-label="Ícone ${safeName}">
  ${iconInner}
</svg>`,
    },
    horizontal: {
      key: 'horizontal',
      label: 'Versão horizontal',
      description: 'Ideal para barra superior do site e rodapés.',
      width: 440,
      height: 100,
      recommendedBg: 'light',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 100" width="440" height="100" role="img" aria-label="${safeName} horizontal">
  <g transform="translate(14, 18) scale(0.8)">${iconInner}</g>
  <text x="94" y="62" font-family="${hFont}, system-ui, sans-serif" font-size="${Math.max(26, wordSize - 4)}" font-weight="700" letter-spacing="-0.4" fill="${wordmarkDark}">${safeName}</text>
</svg>`,
    },
    vertical: {
      key: 'vertical',
      label: 'Versão vertical',
      description: 'Ideal para sacolas, fachadas verticais e capas.',
      width: 280,
      height: 220,
      recommendedBg: 'light',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 220" width="280" height="220" role="img" aria-label="${safeName} vertical">
  <g transform="translate(100, 26)">${iconInner}</g>
  <text x="140" y="152" text-anchor="middle" font-family="${hFont}, system-ui, sans-serif" font-size="${Math.max(24, wordSize - 6)}" font-weight="700" letter-spacing="-0.3" fill="${wordmarkDark}">${safeName}</text>
  <text x="140" y="178" text-anchor="middle" font-family="${bFont}, system-ui, sans-serif" font-size="12" font-weight="500" letter-spacing="1.4" fill="${subtextDark}">${escapeXml(dna.category.slice(0, 28).toUpperCase())}</text>
</svg>`,
    },
    monochrome: {
      key: 'monochrome',
      label: 'Versão monocromática',
      description: 'Uma cor só — ideal para carimbos, bordados, gravação e impressão P&amp;B.',
      width: 440,
      height: 110,
      recommendedBg: 'light',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 110" width="440" height="110" role="img" aria-label="${safeName} monocromática">
  <g transform="translate(18, 21) scale(0.85)">${monoInner}</g>
  <text x="102" y="68" font-family="${hFont}, system-ui, sans-serif" font-size="${Math.max(26, wordSize - 4)}" font-weight="700" letter-spacing="-0.3" fill="#111113">${safeName}</text>
</svg>`,
    },
  };

  const secondaryPalette: BrandColorSwatch[] = [
    { name: 'Superfície suave', hex: mixHex(primaryHex, '#FFFFFF', 0.9), role: 'secondary' },
    { name: 'Destaque suave', hex: mixHex(accentHex, '#FFFFFF', 0.82), role: 'accent' },
    { name: 'Tom profundo', hex: mixHex(primaryHex, '#000000', 0.35), role: 'primary' },
    { name: 'Borda neutra', hex: mixHex(neutralSwatch.hex, '#FFFFFF', 0.65), role: 'neutral' },
  ];

  return {
    brandName: dna.name,
    symbolStyle,
    logos,
    primaryPalette: [primarySwatch, secondarySwatch, accentSwatch, neutralSwatch],
    secondaryPalette,
    typography: {
      headings: dna.typography.headings,
      body: dna.typography.body,
      notes: dna.typography.notes,
      googleFontsUrl: buildGoogleFontsUrl(dna.typography.headings, dna.typography.body),
    },
    generatedAt: new Date().toISOString(),
    version: (opts.prevVersion ?? 0) + 1,
  };
}

export function nextSymbolStyle(current: SymbolStyle): SymbolStyle {
  const idx = SYMBOL_STYLES.indexOf(current);
  return SYMBOL_STYLES[(idx + 1) % SYMBOL_STYLES.length];
}

/** Canonical selected logo; do not substitute a different concept in derivative assets. */
export function resolveApprovedLogoUrl(identity: VisualIdentity | null | undefined): string | undefined {
  return identity?.logoProposals?.find(logo => logo.id === identity.activeLogoProposalId)?.imageUrl ?? identity?.logoHistory?.find(logo => logo.id === identity.activeLogoProposalId)?.imageUrl ?? identity?.aiLogoShowcaseUrl;
}

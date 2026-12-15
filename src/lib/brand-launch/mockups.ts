/**
 * Deterministic Brand Mockup Generator (pure, no I/O).
 * Renders 8 controlled vector mockups using BrandDNA + VisualIdentity so text and logo
 * are never distorted, with 3 visual variations per mockup for individual regeneration.
 */
import type { BrandDNA } from './brand-dna';
import { contrastInk, escapeXml, type VisualIdentity } from './visual-identity';

export const MOCKUP_KINDS = [
  'business_card',
  'storefront',
  'mobile',
  'laptop',
  'packaging',
  'tshirt',
  'totebag',
  'instagram_post',
] as const;
export type MockupKind = (typeof MOCKUP_KINDS)[number];

export const MOCKUP_META: Record<MockupKind, { label: string; description: string; width: number; height: number }> = {
  business_card: {
    label: 'Cartão de visita',
    description: 'Frente e verso em papel fosco com a paleta e tipografia da marca.',
    width: 960,
    height: 640,
  },
  storefront: {
    label: 'Fachada',
    description: 'Aplicação arquitetônica da logo principal em letreiro luminoso.',
    width: 960,
    height: 640,
  },
  mobile: {
    label: 'Celular',
    description: 'Tela inicial do app / site mobile com o posicionamento da marca.',
    width: 960,
    height: 640,
  },
  laptop: {
    label: 'Notebook',
    description: 'Apresentação da landing page em tela desktop.',
    width: 960,
    height: 640,
  },
  packaging: {
    label: 'Embalagem / Produto',
    description: 'Caixa premium com selo da marca e acabamento editorial.',
    width: 960,
    height: 640,
  },
  tshirt: {
    label: 'Camiseta / Uniforme',
    description: 'Aplicação frontal da marca em peça de algodão.',
    width: 960,
    height: 640,
  },
  totebag: {
    label: 'Sacola',
    description: 'Sacola de papel / tecido para entregas e ponto de venda.',
    width: 960,
    height: 640,
  },
  instagram_post: {
    label: 'Post de Instagram',
    description: 'Peça quadrada 1:1 pronta para feed com slogan e identidade.',
    width: 800,
    height: 800,
  },
};

export type BrandMockup = {
  id: string;
  kind: MockupKind;
  label: string;
  description: string;
  width: number;
  height: number;
  svg: string;
  aiImageUrl?: string;
  /** Optional ID of one of the 9 official agency Mockup Board templates ('board-01'..'board-09'). */
  boardId?: string;
  /** Optional static template URL used to generate this board ('/brand-mockups/board-01.jpg'). */
  templateImageUrl?: string;
  variant: number;
  inKit: boolean;
  generatedAt: string;
};

function monogram(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return w.length >= 2 ? `${w[0][0]}${w[1][0]}`.toUpperCase() : (w[0] ?? 'M').slice(0, 2).toUpperCase();
}

function slug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '') || 'marca'
  );
}

type Theme = {
  bg1: string;
  bg2: string;
  surface: string;
  surfaceInk: string;
  primary: string;
  primaryInk: string;
  accent: string;
  accentInk: string;
  soft: string;
  hFont: string;
  bFont: string;
};

function buildTheme(identity: VisualIdentity, variant: number): Theme {
  const primary = identity.primaryPalette[0]?.hex ?? '#18181B';
  const secondary = identity.primaryPalette[1]?.hex ?? '#F4F4F5';
  const accent = identity.primaryPalette[2]?.hex ?? '#E5484D';
  const soft = identity.secondaryPalette[0]?.hex ?? '#F4F4F5';
  const deep = identity.secondaryPalette[2]?.hex ?? '#111113';

  const v = ((variant % 3) + 3) % 3;
  const backdrops: Array<[string, string, string]> = [
    [soft, secondary, '#FFFFFF'], // 0: Light studio
    [deep, '#0B0B0F', primary], // 1: Dark editorial
    [primary, accent, '#FFFFFF'], // 2: Brand gradient
  ];
  const [bg1, bg2, surface] = backdrops[v];

  return {
    bg1,
    bg2,
    surface,
    surfaceInk: contrastInk(surface),
    primary,
    primaryInk: contrastInk(primary),
    accent,
    accentInk: contrastInk(accent),
    soft,
    hFont: escapeXml(identity.typography.headings || 'Plus Jakarta Sans'),
    bFont: escapeXml(identity.typography.body || 'Inter'),
  };
}

function renderBadge(x: number, y: number, size: number, initials: string, t: Theme): string {
  const r = size / 2;
  return `<g transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="${size}" height="${size}" rx="${Math.round(size * 0.24)}" fill="${t.primary}" stroke="${t.accent}" stroke-width="2.5"/>
    <text x="${r}" y="${Math.round(r * 1.24)}" text-anchor="middle" font-family="${t.hFont}, system-ui, sans-serif" font-size="${Math.round(size * 0.4)}" font-weight="700" fill="${t.primaryInk}">${escapeXml(initials)}</text>
  </g>`;
}

export function renderMockupSvg(
  dna: BrandDNA,
  identity: VisualIdentity,
  kind: MockupKind,
  variant = 0,
): string {
  const meta = MOCKUP_META[kind];
  const t = buildTheme(identity, variant);
  const name = escapeXml(dna.name);
  const slogan = escapeXml((dna.slogan || dna.positioning || dna.category).slice(0, 56));
  const category = escapeXml(dna.category.slice(0, 32).toUpperCase());
  const domain = escapeXml(`${slug(dna.name)}.com.br`);
  const handle = escapeXml(`@${slug(dna.name)}`);
  const init = monogram(dna.name);
  const nameSize = dna.name.length > 14 ? 28 : 36;

  const defs = `<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.bg1}"/>
      <stop offset="100%" stop-color="${t.bg2}"/>
    </linearGradient>
    <filter id="sh" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#000000" flood-opacity="0.28"/>
    </filter>
  </defs>
  <rect width="${meta.width}" height="${meta.height}" fill="url(#bg)"/>`;

  let body = '';
  switch (kind) {
    case 'business_card':
      body = `
      <g filter="url(#sh)" transform="translate(110, 120) rotate(-4 220 130)">
        <rect width="430" height="250" rx="18" fill="${t.primary}"/>
        ${renderBadge(36, 36, 54, init, { ...t, primary: t.accent, primaryInk: t.accentInk, accent: t.primaryInk })}
        <text x="36" y="154" font-family="${t.hFont}, system-ui, sans-serif" font-size="${nameSize}" font-weight="700" fill="${t.primaryInk}">${name}</text>
        <text x="36" y="182" font-family="${t.bFont}, system-ui, sans-serif" font-size="13" letter-spacing="1.6" fill="${t.primaryInk}" opacity="0.78">${category}</text>
        <rect x="36" y="210" width="90" height="4" rx="2" fill="${t.accent}"/>
      </g>
      <g filter="url(#sh)" transform="translate(420, 260) rotate(3 220 130)">
        <rect width="430" height="250" rx="18" fill="#FFFFFF"/>
        <rect x="0" y="0" width="12" height="250" rx="6" fill="${t.accent}"/>
        <text x="42" y="76" font-family="${t.hFont}, system-ui, sans-serif" font-size="22" font-weight="700" fill="#111113">${name}</text>
        <text x="42" y="102" font-family="${t.bFont}, system-ui, sans-serif" font-size="13" fill="#52525B">${slogan}</text>
        <line x1="42" y1="136" x2="386" y2="136" stroke="#E4E4E7" stroke-width="1.5"/>
        <text x="42" y="172" font-family="${t.bFont}, system-ui, sans-serif" font-size="13" fill="#27272A">contato@${domain}</text>
        <text x="42" y="198" font-family="${t.bFont}, system-ui, sans-serif" font-size="13" fill="#27272A">${domain}</text>
        <text x="42" y="224" font-family="${t.bFont}, system-ui, sans-serif" font-size="12" fill="#71717A">${handle}</text>
      </g>`;
      break;

    case 'storefront':
      body = `
      <rect x="90" y="80" width="780" height="480" rx="16" fill="#1E1E24" filter="url(#sh)"/>
      <rect x="130" y="120" width="700" height="170" rx="12" fill="${t.primary}" stroke="${t.accent}" stroke-width="3"/>
      ${renderBadge(170, 165, 80, init, { ...t, primary: t.accent, primaryInk: t.accentInk, accent: t.primaryInk })}
      <text x="275" y="212" font-family="${t.hFont}, system-ui, sans-serif" font-size="44" font-weight="700" letter-spacing="2" fill="${t.primaryInk}">${name}</text>
      <text x="277" y="246" font-family="${t.bFont}, system-ui, sans-serif" font-size="14" letter-spacing="2.4" fill="${t.primaryInk}" opacity="0.8">${category}</text>
      <rect x="140" y="325" width="310" height="235" rx="6" fill="#2C2C35" opacity="0.85"/>
      <rect x="475" y="325" width="160" height="235" rx="6" fill="#141419" stroke="${t.accent}" stroke-width="2"/>
      <rect x="660" y="325" width="160" height="235" rx="6" fill="#2C2C35" opacity="0.85"/>
      <circle cx="612" cy="445" r="5" fill="${t.accent}"/>
      <rect x="60" y="560" width="840" height="22" rx="6" fill="#0F0F13" opacity="0.45"/>`;
      break;

    case 'mobile':
      body = `
      <g filter="url(#sh)" transform="translate(335, 50)">
        <rect width="290" height="540" rx="42" fill="#111114" stroke="#3F3F46" stroke-width="4"/>
        <rect x="14" y="14" width="262" height="512" rx="32" fill="#FFFFFF"/>
        <rect x="100" y="24" width="90" height="16" rx="8" fill="#111114"/>
        <rect x="14" y="54" width="262" height="235" fill="${t.primary}"/>
        ${renderBadge(117, 78, 56, init, { ...t, primary: t.accent, primaryInk: t.accentInk, accent: t.primaryInk })}
        <text x="145" y="172" text-anchor="middle" font-family="${t.hFont}, system-ui, sans-serif" font-size="24" font-weight="700" fill="${t.primaryInk}">${name}</text>
        <text x="145" y="198" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="11" fill="${t.primaryInk}" opacity="0.82">${slogan.slice(0, 34)}</text>
        <rect x="65" y="222" width="160" height="36" rx="18" fill="${t.accent}"/>
        <text x="145" y="245" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="12" font-weight="700" fill="${t.accentInk}">Conhecer agora</text>
        <rect x="32" y="312" width="226" height="72" rx="14" fill="${t.soft}"/>
        <text x="48" y="342" font-family="${t.hFont}, system-ui, sans-serif" font-size="13" font-weight="700" fill="#111113">${category}</text>
        <text x="48" y="364" font-family="${t.bFont}, system-ui, sans-serif" font-size="11" fill="#52525B">${domain}</text>
        <rect x="32" y="398" width="106" height="92" rx="14" fill="${t.primary}" opacity="0.12"/>
        <rect x="152" y="398" width="106" height="92" rx="14" fill="${t.accent}" opacity="0.18"/>
      </g>`;
      break;

    case 'laptop':
      body = `
      <g filter="url(#sh)" transform="translate(130, 75)">
        <rect x="30" y="0" width="640" height="410" rx="18" fill="#18181B" stroke="#3F3F46" stroke-width="3"/>
        <rect x="48" y="20" width="604" height="370" rx="8" fill="#FFFFFF"/>
        <rect x="48" y="20" width="604" height="52" fill="${t.primary}"/>
        ${renderBadge(68, 30, 32, init, { ...t, primary: t.accent, primaryInk: t.accentInk, accent: t.primaryInk })}
        <text x="112" y="52" font-family="${t.hFont}, system-ui, sans-serif" font-size="18" font-weight="700" fill="${t.primaryInk}">${name}</text>
        <rect x="530" y="33" width="100" height="26" rx="13" fill="${t.accent}"/>
        <text x="580" y="50" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="11" font-weight="700" fill="${t.accentInk}">Começar</text>
        <text x="84" y="150" font-family="${t.hFont}, system-ui, sans-serif" font-size="34" font-weight="700" fill="#111113">${name}</text>
        <text x="84" y="186" font-family="${t.bFont}, system-ui, sans-serif" font-size="15" fill="#52525B">${slogan}</text>
        <rect x="84" y="214" width="150" height="38" rx="10" fill="${t.accent}"/>
        <text x="159" y="238" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="13" font-weight="700" fill="${t.accentInk}">Explorar marca</text>
        <rect x="415" y="102" width="205" height="245" rx="16" fill="${t.primary}"/>
        ${renderBadge(484, 155, 68, init, { ...t, primary: t.accent, primaryInk: t.accentInk, accent: t.primaryInk })}
        <text x="518" y="264" text-anchor="middle" font-family="${t.hFont}, system-ui, sans-serif" font-size="20" font-weight="700" fill="${t.primaryInk}">${name}</text>
        <text x="518" y="288" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="10" letter-spacing="1.4" fill="${t.primaryInk}" opacity="0.75">${category}</text>
        <path d="M0 415 H700 L670 445 H30 Z" fill="#27272A"/>
        <rect x="295" y="415" width="110" height="8" rx="4" fill="#52525B"/>
      </g>`;
      break;

    case 'packaging':
      body = `
      <g filter="url(#sh)" transform="translate(275, 95)">
        <polygon points="40,85 205,20 370,85 205,150" fill="${t.accent}"/>
        <polygon points="40,85 205,150 205,430 40,365" fill="${t.primary}"/>
        <polygon points="370,85 205,150 205,430 370,365" fill="${t.primary}" opacity="0.82"/>
        <rect x="115" y="180" width="180" height="175" rx="14" fill="#FFFFFF"/>
        ${renderBadge(179, 200, 52, init, t)}
        <text x="205" y="286" text-anchor="middle" font-family="${t.hFont}, system-ui, sans-serif" font-size="22" font-weight="700" fill="#111113">${name}</text>
        <text x="205" y="310" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="10" letter-spacing="1.5" fill="#71717A">${category}</text>
        <line x1="155" y1="328" x2="255" y2="328" stroke="${t.accent}" stroke-width="3" stroke-linecap="round"/>
      </g>`;
      break;

    case 'tshirt':
      body = `
      <g filter="url(#sh)" transform="translate(230, 60)">
        <path d="M165 40 L210 20 Q250 55 290 20 L335 40 L455 125 L405 210 L355 175 V495 H145 V175 L95 210 L45 125 Z" fill="${t.primary}" stroke="#FFFFFF" stroke-opacity="0.15" stroke-width="2"/>
        ${renderBadge(214, 155, 72, init, { ...t, primary: t.accent, primaryInk: t.accentInk, accent: t.primaryInk })}
        <text x="250" y="268" text-anchor="middle" font-family="${t.hFont}, system-ui, sans-serif" font-size="30" font-weight="700" letter-spacing="1.5" fill="${t.primaryInk}">${name}</text>
        <text x="250" y="294" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="11" letter-spacing="2" fill="${t.primaryInk}" opacity="0.78">${category}</text>
      </g>`;
      break;

    case 'totebag':
      body = `
      <g filter="url(#sh)" transform="translate(295, 70)">
        <path d="M115 140 V75 A70 70 0 0 1 255 75 V140" fill="none" stroke="${t.accent}" stroke-width="14" stroke-linecap="round"/>
        <rect x="35" y="135" width="300" height="365" rx="18" fill="#FAF8F5" stroke="#E4E4E7" stroke-width="2"/>
        <rect x="35" y="458" width="300" height="42" rx="12" fill="${t.primary}"/>
        ${renderBadge(149, 200, 72, init, t)}
        <text x="185" y="316" text-anchor="middle" font-family="${t.hFont}, system-ui, sans-serif" font-size="30" font-weight="700" fill="#111113">${name}</text>
        <text x="185" y="346" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="12" letter-spacing="1.6" fill="#52525B">${category}</text>
        <text x="185" y="484" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="12" fill="${t.primaryInk}">${domain}</text>
      </g>`;
      break;

    case 'instagram_post':
      body = `
      <g filter="url(#sh)" transform="translate(70, 70)">
        <rect width="660" height="660" rx="28" fill="${t.primary}"/>
        <circle cx="560" cy="110" r="140" fill="${t.accent}" opacity="0.22"/>
        <circle cx="90" cy="590" r="110" fill="${t.accent}" opacity="0.16"/>
        ${renderBadge(54, 54, 68, init, { ...t, primary: t.accent, primaryInk: t.accentInk, accent: t.primaryInk })}
        <text x="140" y="96" font-family="${t.hFont}, system-ui, sans-serif" font-size="24" font-weight="700" fill="${t.primaryInk}">${name}</text>
        <text x="140" y="120" font-family="${t.bFont}, system-ui, sans-serif" font-size="13" fill="${t.primaryInk}" opacity="0.72">${handle}</text>
        <text x="54" y="320" font-family="${t.hFont}, system-ui, sans-serif" font-size="46" font-weight="700" fill="${t.primaryInk}">${name}</text>
        <text x="54" y="372" font-family="${t.bFont}, system-ui, sans-serif" font-size="22" fill="${t.primaryInk}" opacity="0.88">${slogan.slice(0, 42)}</text>
        <rect x="54" y="420" width="120" height="6" rx="3" fill="${t.accent}"/>
        <text x="54" y="468" font-family="${t.bFont}, system-ui, sans-serif" font-size="16" fill="${t.primaryInk}" opacity="0.78">${escapeXml(dna.valueProposition.slice(0, 58) || category)}</text>
        <rect x="54" y="554" width="230" height="48" rx="24" fill="${t.accent}"/>
        <text x="169" y="584" text-anchor="middle" font-family="${t.bFont}, system-ui, sans-serif" font-size="15" font-weight="700" fill="${t.accentInk}">${domain}</text>
      </g>`;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${meta.width} ${meta.height}" width="${meta.width}" height="${meta.height}" role="img" aria-label="Mockup ${meta.label} — ${name}">
  ${defs}
  ${body}
</svg>`;
}

export function buildMockup(
  dna: BrandDNA,
  identity: VisualIdentity,
  kind: MockupKind,
  opts: { id?: string; variant?: number; inKit?: boolean } = {},
): BrandMockup {
  const meta = MOCKUP_META[kind];
  const variant = opts.variant ?? 0;
  return {
    id: opts.id ?? crypto.randomUUID(),
    kind,
    label: meta.label,
    description: meta.description,
    width: meta.width,
    height: meta.height,
    svg: renderMockupSvg(dna, identity, kind, variant),
    variant,
    inKit: opts.inKit ?? false,
    generatedAt: new Date().toISOString(),
  };
}

export function generateMockupGallery(dna: BrandDNA, identity: VisualIdentity): BrandMockup[] {
  return MOCKUP_KINDS.map((kind, i) => buildMockup(dna, identity, kind, { variant: i % 3 }));
}

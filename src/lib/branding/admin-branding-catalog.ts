/**
 * Admin Branding Studio Catalog (Pure Types, Defaults & Helpers).
 *
 * Mirrors the ergonomics of AdminAlbumsPanel (`src/lib/studio/albums-catalog.ts`),
 * tailored specifically for Branding:
 *  - Visual Arts (Artes Visuais)
 *  - Visual References (Referências)
 *  - Videos (Vídeos MP4/WebM)
 *  - Logos (Logotipos)
 *  - Site Templates & HTML (Sites e HTML com prévia ao vivo)
 */
import {
  BRANDING_SEGMENT_PROFILES,
  type BrandingSegmentId,
} from './segment-intelligence';

import { PREMIUM_SOCIAL_BOARDS, premiumCollectionId, premiumAssetId, premiumAssetUrl } from './premium-social-directions';

export const ADMIN_BRANDING_ASSET_KINDS = [
  'visual_art',
  'reference',
  'video',
  'logo',
  'site_template',
  'html_snippet',
] as const;
export type AdminBrandingAssetKind = (typeof ADMIN_BRANDING_ASSET_KINDS)[number];

export const ADMIN_BRANDING_ASSET_KIND_LABELS: Record<AdminBrandingAssetKind, string> = {
  visual_art: 'Arte Visual',
  reference: 'Referência Visual',
  video: 'Vídeo',
  logo: 'Logo',
  site_template: 'Template de Site',
  html_snippet: 'Código HTML',
};

export const ADMIN_BRANDING_CATEGORIES = [
  'artes_visuais',
  'referencias',
  'videos',
  'logos',
  'sites_html',
] as const;
export type AdminBrandingCategory = (typeof ADMIN_BRANDING_CATEGORIES)[number];

export const ADMIN_BRANDING_CATEGORY_LABELS: Record<AdminBrandingCategory, string> = {
  artes_visuais: 'Artes Visuais',
  referencias: 'Referências',
  videos: 'Vídeos',
  logos: 'Logos',
  sites_html: 'Sites & HTML',
};

export const ADMIN_BRANDING_FORMATS = [
  'feed',
  'story',
  'reels',
  'carrossel',
  'logo',
  'site',
  'video',
  'html',
] as const;
export type AdminBrandingFormat = (typeof ADMIN_BRANDING_FORMATS)[number];

export type AdminBrandingAsset = {
  id: string;
  title: string;
  description: string;
  kind: AdminBrandingAssetKind;
  segment: BrandingSegmentId;
  format: AdminBrandingFormat;
  style: string;
  campaign: string;
  theme: string;
  prompt: string;
  src: string;
  storagePath?: string;
  mimeType?: string;
  /** Optional raw HTML5 markup for site templates / HTML blocks. */
  htmlCode?: string;
  license: string;
  sourceName: string;
  sourceUrl: string;
  usageAuthorization: string;
  observation: string;
  isPublished: boolean;
  createdAt: string;
};

export type AdminBrandingCollection = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  segment: BrandingSegmentId;
  category: AdminBrandingCategory;
  badge?: string;
  coverSrc: string;
  showInBranding: boolean;
  showInSocial: boolean;
  showInWebsite: boolean;
  isPublished: boolean;
  isBuiltIn?: boolean;
  items: AdminBrandingAsset[];
  updatedAt: string;
};

export type AdminBrandingCatalogStore = {
  version: 1;
  collections: AdminBrandingCollection[];
  deletedCollectionIds: string[];
  deletedAssetIds: string[];
};

export const EMPTY_ADMIN_BRANDING_STORE: AdminBrandingCatalogStore = {
  version: 1,
  collections: [],
  deletedCollectionIds: [],
  deletedAssetIds: [],
};

export function slugifyBrandingTitle(title: string): string {
  return (
    title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'colecao-branding'
  );
}

export function buildDefaultBrandingPrompt(input: {
  title: string;
  kind: AdminBrandingAssetKind;
  segment: BrandingSegmentId;
  format: AdminBrandingFormat;
  style?: string;
}): string {
  const seg = BRANDING_SEGMENT_PROFILES[input.segment];
  return [
    `${ADMIN_BRANDING_ASSET_KIND_LABELS[input.kind]} para ${seg.label} (${input.format.toUpperCase()}): ${input.title}.`,
    `Motivos visuais coerentes: ${seg.visualMotifs.slice(0, 4).join(', ')}.`,
    `Paleta sugerida: ${seg.palette.primary}, ${seg.palette.secondary}, ${seg.palette.accent}.`,
    input.style ? `Estilo: ${input.style}.` : '',
    `Evitar elementos fora do segmento (${seg.forbiddenElements.slice(0, 3).join(', ')}) e nunca copiar marcas ou textos de terceiros.`,
  ]
    .filter(Boolean)
    .join(' ');
}

const identityBoards = [
  ['restaurante', 'Brasa 27', 'Gastronômico premium'],
  ['imobiliaria', 'Vértice Morada', 'Editorial sofisticado'],
  ['clinica', 'Aureva', 'Clean e acolhedor'],
  ['moda', 'Lunera', 'Editorial contemporâneo'],
  ['barbearia', 'Navalha 08', 'Clássico urbano'],
  ['pet', 'Patuzu', 'Criativo e afetivo'],
  ['tech', 'Nexori', 'Tecnológico moderno'],
  ['produtos', 'Velluna', 'Produtos premium'],
] as const satisfies readonly (readonly [BrandingSegmentId, string, string])[];

export const BRAND_IDENTITY_BOARD_COLLECTIONS: AdminBrandingCollection[] = identityBoards.map(([segment, brand, style]) => {
  const id = `builtin-brand-board-${segment}`;
  const src = `/brand-references/identity-boards/${segment}.webp`;
  const title = `${brand} · Identidade visual`;
  const description = 'Marca conceitual fictícia, com paleta e aplicações de identidade visual. Referência de estilo, não copiar a marca.';
  const createdAt = '2026-12-25T00:00:00.000Z';
  return {
    id, slug: `identidade-visual-${segment}`, title, subtitle: description, segment,
    category: 'referencias', coverSrc: src,
    showInBranding: true, showInSocial: true, showInWebsite: true,
    isPublished: true, isBuiltIn: true, updatedAt: createdAt,
    items: [{
      id: `${id}-ref`, title, description, kind: 'reference', segment, format: 'feed', style,
      campaign: 'Identidade visual', theme: 'Brand board',
      prompt: buildDefaultBrandingPrompt({ title, kind: 'reference', segment, format: 'feed', style }),
      src, mimeType: 'image/webp', license: 'Referência conceitual gerada para CLauthor',
      sourceName: 'CLauthor · Arte original gerada por IA', sourceUrl: src,
      usageAuthorization: 'Referência de direção visual; não reproduzir logotipos ou nomes',
      observation: 'Nome fictício, sem consulta de registro de marca.', isPublished: true, createdAt,
    }],
  };
});

export const PREMIUM_SOCIAL_CATALOG: AdminBrandingCollection[] = PREMIUM_SOCIAL_BOARDS.map(board => ({
  id: premiumCollectionId(board), slug: premiumCollectionId(board),
  title: board.title, subtitle: 'Direção de arte social 3D · peças autorais individuais',
  segment: board.segment, category: 'referencias', coverSrc: premiumAssetUrl(board, 0),
  showInBranding: true, showInSocial: true, showInWebsite: false, isPublished: true, isBuiltIn: true,
  updatedAt: '2026-12-27T00:00:00.000Z',
  items: board.posts.slice(0, board.referenceCount).map((post, i) => ({
    id: premiumAssetId(board, i), title: post.title, description: post.support,
    segment: board.segment, kind: 'reference', format: 'feed', style: board.direction,
    campaign: board.title, theme: post.scene, prompt: post.scene + '. ' + board.direction,
    src: premiumAssetUrl(board, i), mimeType: 'image/webp',
    sourceName: 'Clauthor · criação original', sourceUrl: '',
    license: 'Criação visual original Clauthor, referência de direção de arte',
    usageAuthorization: 'Uso como inspiração; não reproduzir literalmente imagem, textos ou composição',
    observation: post.support, isPublished: true, createdAt: '2026-12-27T00:00:00.000Z',
  })),
}));

export const BUILTIN_BRANDING_COLLECTIONS: AdminBrandingCollection[] = [
  ...PREMIUM_SOCIAL_CATALOG,
  ...BRAND_IDENTITY_BOARD_COLLECTIONS,
  {
    id: 'builtin-branding-segments-refs',
    slug: 'referencias-por-segmento',
    title: 'Referências Visuais por Segmento',
    subtitle: 'Acervo curado com cafeteria, padaria, sushi, salão, maquiagem, barbearia e spa',
    segment: 'cafeteria',
    category: 'referencias',
    badge: 'Acervo Curado',
    coverSrc: '/brand-references/segments/01-cafe.png',
    showInBranding: true,
    showInSocial: true,
    showInWebsite: true,
    isPublished: true,
    isBuiltIn: true,
    updatedAt: '2026-12-17T00:00:00.000Z',
    items: [
      {
        id: 'bi-ref-cafe',
        title: 'Cafeteria Artesanal · Grãos & Xícara',
        description: 'Tons quentes, café especial e atmosfera acolhedora.',
        kind: 'reference',
        segment: 'cafeteria',
        format: 'feed',
        style: 'Editorial quente',
        campaign: 'Cardápio & Torra',
        theme: 'Cafeteria',
        prompt: buildDefaultBrandingPrompt({ title: 'Cafeteria Artesanal', kind: 'reference', segment: 'cafeteria', format: 'feed' }),
        src: '/brand-references/segments/01-cafe.png',
        mimeType: 'image/png',
        license: 'Próprio / Uso comercial liberado',
        sourceName: 'Acervo CLauthor (upload do proprietário)',
        sourceUrl: '/brand-references/segments/01-cafe.png',
        usageAuthorization: 'Autorizado pelo proprietário',
        observation: 'Referência de cafeteria com grãos, xícara e luz quente.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'bi-ref-padaria',
        title: 'Padaria Artesanal · Fornada Dourada',
        description: 'Fermentação natural, crosta crocante e luz de vitrine.',
        kind: 'reference',
        segment: 'padaria',
        format: 'feed',
        style: 'Artesanal acolhedor',
        campaign: 'Fornada do Dia',
        theme: 'Padaria',
        prompt: buildDefaultBrandingPrompt({ title: 'Padaria Artesanal', kind: 'reference', segment: 'padaria', format: 'feed' }),
        src: '/brand-references/segments/02-padaria.png',
        mimeType: 'image/png',
        license: 'Próprio / Uso comercial liberado',
        sourceName: 'Acervo CLauthor (upload do proprietário)',
        sourceUrl: '/brand-references/segments/02-padaria.png',
        usageAuthorization: 'Autorizado pelo proprietário',
        observation: 'Referência para padarias e confeitarias artesanais.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'bi-ref-sushi',
        title: 'Sushi & Culinária Japonesa · Dark Minimal',
        description: 'Combinados frescos em louça minimalista escura.',
        kind: 'reference',
        segment: 'sushi',
        format: 'carrossel',
        style: 'Minimalista dark',
        campaign: 'Jantar Especial',
        theme: 'Restaurante Japonês',
        prompt: buildDefaultBrandingPrompt({ title: 'Sushi Dark Minimal', kind: 'reference', segment: 'sushi', format: 'carrossel' }),
        src: '/brand-references/segments/04-sushi.png',
        mimeType: 'image/png',
        license: 'Próprio / Uso comercial liberado',
        sourceName: 'Acervo CLauthor (upload do proprietário)',
        sourceUrl: '/brand-references/segments/04-sushi.png',
        usageAuthorization: 'Autorizado pelo proprietário',
        observation: 'Excelente direção visual para restaurantes orientais e gastronomia noturna.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'bi-ref-salao',
        title: 'Salão de Beleza · Hair Studio Editorial',
        description: 'Iluminação limpa de beleza e acabamento editorial.',
        kind: 'reference',
        segment: 'salao',
        format: 'story',
        style: 'Editorial luminoso',
        campaign: 'Agenda Aberta',
        theme: 'Salão de Beleza',
        prompt: buildDefaultBrandingPrompt({ title: 'Salão Editorial', kind: 'reference', segment: 'salao', format: 'story' }),
        src: '/brand-references/segments/07-salao.png',
        mimeType: 'image/png',
        license: 'Próprio / Uso comercial liberado',
        sourceName: 'Acervo CLauthor (upload do proprietário)',
        sourceUrl: '/brand-references/segments/07-salao.png',
        usageAuthorization: 'Autorizado pelo proprietário',
        observation: 'Referência para salões de beleza e hair studios.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'bi-ref-maquiagem',
        title: 'Maquiagem Profissional · Beauty Artist',
        description: 'Paleta cosmética refinada e pele iluminada.',
        kind: 'reference',
        segment: 'maquiagem',
        format: 'reels',
        style: 'Beauty editorial',
        campaign: 'Produção & Noivas',
        theme: 'Maquiagem',
        prompt: buildDefaultBrandingPrompt({ title: 'Maquiagem Beauty', kind: 'reference', segment: 'maquiagem', format: 'reels' }),
        src: '/brand-references/segments/08-maquiagem.png',
        mimeType: 'image/png',
        license: 'Próprio / Uso comercial liberado',
        sourceName: 'Acervo CLauthor (upload do proprietário)',
        sourceUrl: '/brand-references/segments/08-maquiagem.png',
        usageAuthorization: 'Autorizado pelo proprietário',
        observation: 'Direção para maquiadoras, cosméticos e skincare.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'bi-ref-barbearia',
        title: 'Barbearia Club · Navalha & Grooming',
        description: 'Contraste masculino clássico, cobre, cadeira e barba.',
        kind: 'reference',
        segment: 'barbearia',
        format: 'feed',
        style: 'Clássico masculino dark',
        campaign: 'Combo Corte + Barba',
        theme: 'Barbearia',
        prompt: buildDefaultBrandingPrompt({ title: 'Barbearia Club', kind: 'reference', segment: 'barbearia', format: 'feed' }),
        src: '/brand-references/segments/09-barbearia.png',
        mimeType: 'image/png',
        license: 'Próprio / Uso comercial liberado',
        sourceName: 'Acervo CLauthor (upload do proprietário)',
        sourceUrl: '/brand-references/segments/09-barbearia.png',
        usageAuthorization: 'Autorizado pelo proprietário',
        observation: 'Referência direta para barbearias e clubes masculinos.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'bi-ref-spa',
        title: 'Spa & Bem-Estar · Atmosfera Zen',
        description: 'Limpeza visual, tons orgânicos e confiança clínica.',
        kind: 'reference',
        segment: 'spa',
        format: 'story',
        style: 'Orgânico clean',
        campaign: 'Day Spa & Relaxamento',
        theme: 'Spa e Clínica',
        prompt: buildDefaultBrandingPrompt({ title: 'Spa Bem-Estar', kind: 'reference', segment: 'spa', format: 'story' }),
        src: '/brand-references/segments/10-spa.png',
        mimeType: 'image/png',
        license: 'Próprio / Uso comercial liberado',
        sourceName: 'Acervo CLauthor (upload do proprietário)',
        sourceUrl: '/brand-references/segments/10-spa.png',
        usageAuthorization: 'Autorizado pelo proprietário',
        observation: 'Aplicável a spas, clínicas estéticas e saúde.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
    ],
  },
  {
    id: 'builtin-branding-logos',
    slug: 'modelos-de-logos-e-marcas',
    title: 'Logos & Direções de Marca',
    subtitle: 'Referências limpas de símbolos, tipografia e placas de marca',
    segment: 'tech',
    category: 'logos',
    badge: 'Logos',
    coverSrc: '/brand-references/logo-clean-mark.jpg',
    showInBranding: true,
    showInSocial: false,
    showInWebsite: false,
    isPublished: true,
    isBuiltIn: true,
    updatedAt: '2026-12-17T00:00:00.000Z',
    items: [
      {
        id: 'bi-logo-clean',
        title: 'Símbolo Geométrico Clean',
        description: 'Marca minimalista de alta legibilidade em fundos claros.',
        kind: 'logo',
        segment: 'tech',
        format: 'logo',
        style: 'Minimalista vetorial',
        campaign: 'Identidade Principal',
        theme: 'Logo Clean',
        prompt: buildDefaultBrandingPrompt({ title: 'Símbolo Geométrico Clean', kind: 'logo', segment: 'tech', format: 'logo' }),
        src: '/brand-references/logo-clean-mark.jpg',
        mimeType: 'image/jpeg',
        license: 'Próprio / Acervo interno CLauthor',
        sourceName: 'CLauthor Studio',
        sourceUrl: '/brand-references/logo-clean-mark.jpg',
        usageAuthorization: 'Uso interno liberado',
        observation: 'Direção para logos minimalistas e versáteis.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
      {
        id: 'bi-logo-dark',
        title: 'Logo Alto Padrão em Fundo Escuro',
        description: 'Acabamento sofisticado para marcas premium e imobiliárias.',
        kind: 'logo',
        segment: 'imobiliaria',
        format: 'logo',
        style: 'Luxo escuro',
        campaign: 'Posicionamento Premium',
        theme: 'Logo Dark',
        prompt: buildDefaultBrandingPrompt({ title: 'Logo Alto Padrão', kind: 'logo', segment: 'imobiliaria', format: 'logo' }),
        src: '/brand-references/logo-hero-dark.jpg',
        mimeType: 'image/jpeg',
        license: 'Próprio / Acervo interno CLauthor',
        sourceName: 'CLauthor Studio',
        sourceUrl: '/brand-references/logo-hero-dark.jpg',
        usageAuthorization: 'Uso interno liberado',
        observation: 'Direção para logos em fundo obsidian e metálico.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
    ],
  },
  {
    id: 'builtin-branding-sites-html',
    slug: 'templates-sites-e-html',
    title: 'Templates de Sites & HTML',
    subtitle: 'Blocos e landing pages HTML5 semânticas por segmento',
    segment: 'cafeteria',
    category: 'sites_html',
    badge: 'HTML5',
    coverSrc: '/brand-references/segments/01-cafe.png',
    showInBranding: true,
    showInSocial: false,
    showInWebsite: true,
    isPublished: true,
    isBuiltIn: true,
    updatedAt: '2026-12-17T00:00:00.000Z',
    items: [
      {
        id: 'bi-html-cafe',
        title: 'Landing Page HTML5 · Cafeteria Especial',
        description: 'Template responsivo semântico com cardápio, torra e contato.',
        kind: 'site_template',
        segment: 'cafeteria',
        format: 'site',
        style: 'Artesanal quente',
        campaign: 'Site Institucional',
        theme: 'Cafeteria',
        prompt: 'Landing page HTML5 semântica e responsiva para cafeteria especial com paleta quente, cardápio e WhatsApp.',
        src: '/brand-references/segments/01-cafe.png',
        mimeType: 'text/html',
        htmlCode: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Cafeteria Especial</title><style>body{margin:0;font-family:system-ui,sans-serif;background:#FBF6EE;color:#2B1B12;line-height:1.6}header{padding:20px 32px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(43,27,18,.12)}main{max-width:960px;margin:0 auto;padding:48px 24px}.btn{display:inline-block;background:#C47A3C;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:700}.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));margin-top:32px}.card{background:#fff;padding:20px;border-radius:16px;border:1px solid rgba(43,27,18,.1)}</style></head><body><header><strong>Sua Cafeteria</strong><a class="btn" href="#cardapio">Ver cardápio</a></header><main><h1>Grãos selecionados e torra fresca todos os dias</h1><p>Espressos, métodos filtrados e confeitaria artesanal preparados na hora.</p><section id="cardapio" class="grid"><article class="card"><h2>Espressos & Filtrados</h2><p>Microlotes extraídos na hora em espresso, V60 e prensa francesa.</p></article><article class="card"><h2>Bebidas Cremosas</h2><p>Cappuccinos aveludados e lattes especiais com leite tradicional ou vegetal.</p></article><article class="card"><h2>Confeitaria da Casa</h2><p>Croissants folhados, bolos caseiros e pães artesanais quentinhos.</p></article></section></main></body></html>`,
        license: 'Próprio / Código-fonte CLauthor',
        sourceName: 'CLauthor Web Studio',
        sourceUrl: '/brand-references/segments/01-cafe.png',
        usageAuthorization: 'Uso comercial livre para clientes CLauthor',
        observation: 'Template HTML5 limpo e acessível para cafeteria.',
        isPublished: true,
        createdAt: '2026-12-17T00:00:00.000Z',
      },
    ],
  },
];

export function mergeAdminBrandingCatalog(
  store: AdminBrandingCatalogStore,
  builtIns: AdminBrandingCollection[] = BUILTIN_BRANDING_COLLECTIONS,
): AdminBrandingCollection[] {
  const deletedCols = new Set(store.deletedCollectionIds ?? []);
  const deletedAssets = new Set(store.deletedAssetIds ?? []);
  const customMap = new Map<string, AdminBrandingCollection>();

  for (const col of store.collections ?? []) {
    if (!deletedCols.has(col.id)) {
      customMap.set(col.id, {
        ...col,
        items: (col.items ?? []).filter((it) => !deletedAssets.has(it.id)),
      });
    }
  }

  const merged: AdminBrandingCollection[] = [];
  for (const bi of builtIns) {
    if (deletedCols.has(bi.id)) continue;
    const override = customMap.get(bi.id);
    if (override) {
      merged.push(override);
      customMap.delete(bi.id);
    } else {
      merged.push({
        ...bi,
        items: bi.items.filter((it) => !deletedAssets.has(it.id)),
      });
    }
  }
  for (const custom of customMap.values()) {
    merged.push(custom);
  }
  return merged;
}

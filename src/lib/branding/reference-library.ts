/**
 * Clauthor Persistent Reference & Asset Library — Pure Domain Module.
 *
 * Implements the 3-area architecture:
 *  1. `platform_reference` (managedBy: 'admin') — Curated Clauthor library for logos, print, social & campaigns.
 *  2. `client_private` (managedBy: 'client') — Optional client-owned brand assets, strictly tenant-isolated.
 *  3. `generated_result` (managedBy: 'system') — Generated outputs, approved versions & variations
 *     (only eligible as `shared_with_consent` when `consentForPlatformLibrary === true` — opt-in, default false).
 */

export const REFERENCE_VISIBILITIES = [
  'platform_reference',
  'client_private',
  'shared_with_consent',
  'generated_result',
] as const;
export type ReferenceVisibility = (typeof REFERENCE_VISIBILITIES)[number];

export const REFERENCE_MANAGED_BY = ['admin', 'client', 'system'] as const;
export type ReferenceManagedBy = (typeof REFERENCE_MANAGED_BY)[number];

export const LICENSE_STATUSES = [
  'inspiration_only',
  'commercial_cleared',
  'client_private',
  'authorized_platform',
  'unknown_license',
] as const;
export type LicenseStatus = (typeof LICENSE_STATUSES)[number];

export const ASSET_APPROVAL_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'needs_revision',
] as const;
export type AssetApprovalStatus = (typeof ASSET_APPROVAL_STATUSES)[number];

export const ASSET_USAGE_STATUSES = ['active', 'draft', 'archived', 'blocked'] as const;
export type AssetUsageStatus = (typeof ASSET_USAGE_STATUSES)[number];

export const REFERENCE_ROLES = [
  'composition',
  'palette',
  'typography',
  'mockup',
  'material',
  'photography',
] as const;
export type ReferenceRole = (typeof REFERENCE_ROLES)[number];

export const REFERENCE_ROLE_LABELS: Record<ReferenceRole, string> = {
  composition: 'Referência de composição',
  palette: 'Referência de paleta',
  typography: 'Referência de tipografia',
  mockup: 'Referência de mockup',
  material: 'Referência de material',
  photography: 'Referência de direção fotográfica',
};

export const REFERENCE_ASSET_TYPES = [
  'logo',
  'symbol',
  'business_card',
  'letterhead',
  'envelope',
  'email_signature',
  'facade',
  'packaging',
  'uniform',
  'menu',
  'presentation',
  'social_post',
  'carousel',
  'reel_cover',
  'ad',
  'highlight_cover',
  'mockup',
  'stationery',
  'product_photo',
  'team_photo',
  'brand_manual',
] as const;
export type ReferenceAssetType = (typeof REFERENCE_ASSET_TYPES)[number];

export const REFERENCE_ASSET_TYPE_LABELS: Record<ReferenceAssetType, string> = {
  logo: 'Logo de referência',
  symbol: 'Símbolo',
  business_card: 'Cartão de visita',
  letterhead: 'Papel timbrado',
  envelope: 'Envelope',
  email_signature: 'Assinatura de e-mail',
  facade: 'Fachada',
  packaging: 'Embalagem',
  uniform: 'Uniforme',
  menu: 'Cardápio',
  presentation: 'Apresentação',
  social_post: 'Post social',
  carousel: 'Carrossel',
  reel_cover: 'Capa de Reel',
  ad: 'Anúncio',
  highlight_cover: 'Capa de destaque',
  mockup: 'Mockup',
  stationery: 'Papelaria',
  product_photo: 'Foto de produto (cliente)',
  team_photo: 'Foto da equipe (cliente)',
  brand_manual: 'Manual de marca',
};

export const GRAPHIC_MATERIAL_TYPES: readonly ReferenceAssetType[] = [
  'business_card',
  'letterhead',
  'envelope',
  'email_signature',
  'facade',
  'packaging',
  'uniform',
  'menu',
  'presentation',
  'social_post',
  'ad',
  'highlight_cover',
  'mockup',
];

export type CropRect = {
  /** Normalized 0..1 coordinates relative to original image */
  x: number;
  y: number;
  w: number;
  h: number;
  row?: number;
  col?: number;
};

export type CropVisualAnalysis = {
  aspectRatio: string;
  palette: string[];
  structure: string;
  textHierarchy: string;
  approximateTypography: string;
  logoPosition: string;
  imageType: string;
  lighting: string;
  texture: string;
  density: 'baixa' | 'media' | 'alta';
  ctaStyle: string;
  photographicStyle: string;
  recurringElements: string[];
  summary?: string;
};

export type BrandReferenceAsset = {
  id: string;
  projectId: string | null;
  clientUserId: string | null;
  collectionId: string | null;
  title: string;
  type: ReferenceAssetType;
  category: string;
  referenceRoles: ReferenceRole[];
  tags: string[];
  segment: string;
  style: string;
  predominantColors: string[];
  format: string;
  purpose: string;
  origin: string;
  author: string;
  license: string;
  licenseStatus: LicenseStatus;
  usageStatus: AssetUsageStatus;
  promptUsed: string | null;
  provider: string | null;
  model: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  contentHash: string;
  embedding: number[] | null;
  semanticKeywords: string[];
  approvalStatus: AssetApprovalStatus;
  visibility: ReferenceVisibility;
  managedBy: ReferenceManagedBy;
  /** Opt-in explicit consent for including a generated client asset in the general platform library (default false). */
  consentForPlatformLibrary: boolean;
  storagePath: string | null;
  previewUrl: string | null;
  cropRect?: CropRect | null;
  analysis?: CropVisualAnalysis | null;
  metadata?: Record<string, string | number | boolean | null>;
};

export type BrandReferenceCollection = {
  id: string;
  title: string;
  segment: string;
  description: string;
  originalStoragePath: string | null;
  originalUrl: string | null;
  rows: number;
  cols: number;
  status: 'draft' | 'reviewing' | 'published' | 'archived';
  visualDirectionDoc: string;
  visualAttributes: {
    dominantPalette: string[];
    recurringTypography: string[];
    recurringLighting: string[];
    recurringElements: string[];
    formats: string[];
  };
  assetIds: string[];
  createdBy: string;
  confirmedByAdmin: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReferenceSearchFilters = {
  query?: string;
  queryEmbedding?: number[];
  segment?: string;
  style?: string;
  color?: string;
  type?: ReferenceAssetType;
  format?: string;
  purpose?: string;
  approvalStatus?: AssetApprovalStatus;
  license?: string;
  licenseStatus?: LicenseStatus;
  origin?: string;
  visibility?: ReferenceVisibility;
  referenceRole?: ReferenceRole;
  projectId?: string;
  limit?: number;
};

export type ReferenceViewerContext = {
  userId: string;
  isAdmin: boolean;
  projectId?: string | null;
};

export type RankedReferenceAsset = {
  asset: BrandReferenceAsset;
  score: number;
  matchReasons: string[];
};

const STOP_WORDS = new Set([
  'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'para', 'por',
  'com', 'sem', 'um', 'uma', 'the', 'and', 'for', 'with', 'from', 'que', 'seu', 'sua',
]);

export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function extractSemanticTokens(text: string, limit = 24): string[] {
  const words = normalizeSearchText(text)
    .replace(/[^a-z0-9#\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w);
}

/** Deterministic FNV-1a 32-bit hex content fingerprint for deduplication & integrity tracking. */
export function createAssetContentHash(seed: string): string {
  const clean = normalizeSearchText(seed).replace(/\s+/g, ' ');
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `ref_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Privacy & License Safety Guard (Seção 15):
 * Never treats an arbitrary internet URL or unverified upload as commercial_cleared.
 */
export function classifyLicenseStatus(input: {
  origin: string;
  license?: string;
  visibility: ReferenceVisibility;
  consentForPlatformLibrary?: boolean;
  explicitStatus?: LicenseStatus;
}): LicenseStatus {
  const originLow = normalizeSearchText(input.origin);
  const licenseLow = normalizeSearchText(input.license ?? '');

  if (input.visibility === 'client_private') {
    return 'client_private';
  }
  if (input.visibility === 'shared_with_consent') {
    return input.consentForPlatformLibrary ? 'authorized_platform' : 'client_private';
  }
  if (input.visibility === 'generated_result') {
    return input.consentForPlatformLibrary ? 'authorized_platform' : 'client_private';
  }

  // External internet / scraped / unknown sources are NEVER commercial_cleared automatically
  const isUntrustedWeb =
    originLow.includes('internet') ||
    originLow.includes('web') ||
    originLow.includes('pinterest') ||
    originLow.includes('instagram') ||
    originLow.includes('google') ||
    originLow.includes('unknown');

  if (isUntrustedWeb) {
    return licenseLow.includes('inspir') ? 'inspiration_only' : 'unknown_license';
  }

  if (input.explicitStatus) {
    return input.explicitStatus;
  }

  if (
    originLow.includes('clauthor') ||
    licenseLow.includes('clauthor') ||
    licenseLow.includes('cc0') ||
    licenseLow.includes('commercial') ||
    licenseLow.includes('licenciada')
  ) {
    return 'commercial_cleared';
  }

  return 'inspiration_only';
}

/**
 * Strict multi-tenant privacy check:
 * - Admins see all `platform_reference` and approved `shared_with_consent` assets, plus their own private assets.
 * - Regular clients NEVER see another client's `client_private` or non-consented `generated_result`.
 * - Clients see active & approved `platform_reference` and `shared_with_consent` (when consented & approved),
 *   plus all of their own assets (`clientUserId === viewer.userId`).
 */
export function canAccessReferenceAsset(
  asset: BrandReferenceAsset,
  viewer: ReferenceViewerContext,
): boolean {
  if (asset.usageStatus === 'blocked') return viewer.isAdmin;

  if (asset.visibility === 'platform_reference') {
    if (viewer.isAdmin) return true;
    return asset.usageStatus === 'active' && asset.approvalStatus === 'approved';
  }

  if (asset.visibility === 'shared_with_consent') {
    if (asset.clientUserId === viewer.userId) return true;
    return (
      asset.consentForPlatformLibrary === true &&
      asset.approvalStatus === 'approved' &&
      asset.usageStatus === 'active'
    );
  }

  // client_private or generated_result — strictly owner-scoped!
  return Boolean(asset.clientUserId && asset.clientUserId === viewer.userId);
}

/** Whether an asset is legally & privately eligible to be reused across unrelated clients. */
export function canIncludeInGeneralLibrary(asset: BrandReferenceAsset): boolean {
  if (asset.usageStatus !== 'active' || asset.approvalStatus !== 'approved') return false;
  if (asset.licenseStatus === 'unknown_license') return false;
  if (asset.visibility === 'platform_reference') {
    return (
      asset.managedBy === 'admin' &&
      (asset.licenseStatus === 'commercial_cleared' ||
        asset.licenseStatus === 'authorized_platform' ||
        asset.licenseStatus === 'inspiration_only')
    );
  }
  if (asset.visibility === 'shared_with_consent') {
    return asset.consentForPlatformLibrary === true && asset.licenseStatus === 'authorized_platform';
  }
  return false;
}

/** Filters and semantically ranks references accessible to the viewer. */
export function filterAndRankReferences(
  assets: readonly BrandReferenceAsset[],
  viewer: ReferenceViewerContext,
  filters: ReferenceSearchFilters = {},
): RankedReferenceAsset[] {
  const queryTokens = filters.query ? extractSemanticTokens(filters.query, 16) : [];
  const segNorm = filters.segment ? normalizeSearchText(filters.segment) : '';
  const styleNorm = filters.style ? normalizeSearchText(filters.style) : '';
  const colorNorm = filters.color ? normalizeSearchText(filters.color) : '';
  const formatNorm = filters.format ? normalizeSearchText(filters.format) : '';
  const purposeNorm = filters.purpose ? normalizeSearchText(filters.purpose) : '';
  const licenseNorm = filters.license ? normalizeSearchText(filters.license) : '';
  const originNorm = filters.origin ? normalizeSearchText(filters.origin) : '';

  const ranked: RankedReferenceAsset[] = [];

  for (const asset of assets) {
    if (!canAccessReferenceAsset(asset, viewer)) continue;
    if (filters.visibility && asset.visibility !== filters.visibility) continue;
    if (filters.type && asset.type !== filters.type) continue;
    if (filters.approvalStatus && asset.approvalStatus !== filters.approvalStatus) continue;
    if (filters.licenseStatus && asset.licenseStatus !== filters.licenseStatus) continue;
    if (filters.referenceRole && !asset.referenceRoles.includes(filters.referenceRole)) continue;
    if (filters.projectId && asset.projectId && asset.projectId !== filters.projectId && asset.visibility !== 'platform_reference') {
      continue;
    }

    if (segNorm && !normalizeSearchText(asset.segment).includes(segNorm)) continue;
    if (styleNorm && !normalizeSearchText(asset.style).includes(styleNorm)) continue;
    if (
      colorNorm &&
      !asset.predominantColors.some((c) => normalizeSearchText(c).includes(colorNorm))
    ) {
      continue;
    }
    if (formatNorm && !normalizeSearchText(asset.format).includes(formatNorm)) continue;
    if (purposeNorm && !normalizeSearchText(asset.purpose).includes(purposeNorm)) continue;
    if (licenseNorm && !normalizeSearchText(asset.license).includes(licenseNorm)) continue;
    if (originNorm && !normalizeSearchText(asset.origin).includes(originNorm)) continue;

    let score = 0;
    const matchReasons: string[] = [];

    if (asset.visibility === 'platform_reference') {
      score += 12;
      matchReasons.push('Biblioteca curada Clauthor');
    } else if (asset.visibility === 'client_private') {
      score += 15;
      matchReasons.push('Asset privado da marca');
    }

    // Embedding similarity when both vectors exist
    if (filters.queryEmbedding?.length && asset.embedding?.length) {
      const sim = cosineSimilarity(filters.queryEmbedding, asset.embedding);
      if (sim > 0.25) {
        score += Math.round(sim * 60);
        matchReasons.push(`Similaridade semântica (${Math.round(sim * 100)}%)`);
      }
    }

    // Lexical / tag semantic matching
    if (queryTokens.length > 0) {
      const haystack = new Set([
        ...asset.semanticKeywords,
        ...asset.tags.map(normalizeSearchText),
        ...extractSemanticTokens(`${asset.title} ${asset.segment} ${asset.style} ${asset.category} ${asset.purpose}`),
      ]);
      let hits = 0;
      for (const tok of queryTokens) {
        if (haystack.has(tok) || [...haystack].some((h) => h.includes(tok))) {
          hits++;
        }
      }
      if (hits === 0 && !(filters.queryEmbedding?.length && asset.embedding?.length)) {
        continue;
      }
      score += hits * 14;
      if (hits > 0) matchReasons.push(`${hits} tag(s)/termo(s) compatíveis`);
    } else {
      score += 10;
    }

    if (asset.approvalStatus === 'approved') score += 5;

    ranked.push({ asset, score, matchReasons });
  }

  ranked.sort((a, b) => b.score - a.score || b.asset.updatedAt.localeCompare(a.asset.updatedAt));
  return filters.limit ? ranked.slice(0, filters.limit) : ranked;
}

/**
 * Curated Starter Platform Reference Library (Seção 7):
 * Clauthor-owned structured design-direction references covering all 13 graphic material types
 * plus logo/symbol directions. Never used as direct visual copy — always extracted into attributes.
 */
const SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

function makeSeedRef(
  id: string,
  spec: {
    title: string;
    type: ReferenceAssetType;
    category: string;
    segment: string;
    style: string;
    format: string;
    purpose: string;
    predominantColors: string[];
    tags: string[];
    referenceRoles: ReferenceRole[];
    previewUrl?: string | null;
    analysis: CropVisualAnalysis;
  },
): BrandReferenceAsset {
  const semanticKeywords = extractSemanticTokens(
    `${spec.title} ${spec.segment} ${spec.style} ${spec.category} ${spec.tags.join(' ')} ${spec.analysis.summary ?? ''}`,
  );
  return {
    id,
    projectId: null,
    clientUserId: null,
    collectionId: null,
    title: spec.title,
    type: spec.type,
    category: spec.category,
    referenceRoles: spec.referenceRoles,
    tags: spec.tags,
    segment: spec.segment,
    style: spec.style,
    predominantColors: spec.predominantColors,
    format: spec.format,
    purpose: spec.purpose,
    origin: 'clauthor_curated',
    author: 'Clauthor Design Studio',
    license: 'clauthor_proprietary_cleared',
    licenseStatus: 'commercial_cleared',
    usageStatus: 'active',
    promptUsed: null,
    provider: null,
    model: null,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    version: 1,
    contentHash: createAssetContentHash(`${id}:${spec.title}:${spec.segment}`),
    embedding: null,
    semanticKeywords,
    approvalStatus: 'approved',
    visibility: 'platform_reference',
    managedBy: 'admin',
    consentForPlatformLibrary: true,
    storagePath: null,
    previewUrl: spec.previewUrl ?? null,
    cropRect: null,
    analysis: spec.analysis,
  };
}

export const PLATFORM_SEED_REFERENCES: readonly BrandReferenceAsset[] = [
  makeSeedRef('seed-ref-beauty-editorial-posts', {
    title: 'Estética Editorial Beleza Premium (Creme, Dourado e Preto)',
    type: 'social_post',
    category: 'Redes Sociais',
    segment: 'Beleza & Estética',
    style: 'editorial premium',
    format: '4:5',
    purpose: 'campanha_social',
    predominantColors: ['#F6F3EC', '#C5A059', '#111114'],
    tags: ['beleza', 'estética', 'premium', 'creme', 'dourado', 'preto', 'editorial', 'skincare', 'clínica'],
    referenceRoles: ['composition', 'palette', 'typography', 'photography'],
    analysis: {
      aspectRatio: '4:5',
      palette: ['#F6F3EC', '#C5A059', '#111114'],
      structure: 'Cards organizados com amplo espaço negativo, foto editorial em destaque e bloco de texto limpo',
      textHierarchy: 'Título serifado de alto contraste, subtítulo breve e CTA objetivo',
      approximateTypography: 'Serifa editorial de alto contraste (Cormorant Garamond / Playfair) + sans limpa (DM Sans)',
      logoPosition: 'Topo central ou rodapé discreto com respiro amplo',
      imageType: 'Fotografia editorial de beleza com pele real e detalhes orgânicos',
      lighting: 'Luz natural suave lateral com contraste elegante',
      texture: 'Papel creme fosco, detalhes dourados sutis e superfície limpa',
      density: 'baixa',
      ctaStyle: 'CTAs curtos e sofisticados em pílula ou linha fina',
      photographicStyle: 'Editorial de revista de beleza, profundidade rasa e foco natural',
      recurringElements: ['arcos suaves', 'linhas finas douradas', 'espaço negativo generoso'],
      summary: 'Estética premium de beleza em creme, dourado e preto com luz suave, serifas de alto contraste e CTAs curtos.',
    },
  }),
  makeSeedRef('seed-ref-business-card-minimal', {
    title: 'Cartão de Visita 3D Minimalista com Acabamento Fosco',
    type: 'business_card',
    category: 'Papelaria',
    segment: 'Geral',
    style: 'minimalista sofisticado 3d',
    format: '4:3',
    purpose: 'papelaria_corporativa',
    predominantColors: ['#141519', '#F4F1EC', '#C5A059'],
    tags: ['cartão de visita', 'papelaria', 'minimalista', 'hot stamping', 'corporativo', '3d'],
    referenceRoles: ['composition', 'material', 'mockup'],
    previewUrl: '/brand-references/business-card-3d.jpg',
    analysis: {
      aspectRatio: '16:9',
      palette: ['#141519', '#F4F1EC', '#C5A059'],
      structure: 'Frente com símbolo centralizado e verso com grid assimétrico de contatos',
      textHierarchy: 'Nome em destaque, cargo sutil e bloco compacto de contato',
      approximateTypography: 'Sans geométrica limpa com tracking aberto',
      logoPosition: 'Centro absoluto na frente e topo esquerdo no verso',
      imageType: 'Mockup fotográfico sobre pedra natural clara',
      lighting: 'Luz difusa lateral destacando relevo e gramatura do papel',
      texture: 'Papel algodão 400g fosco com detalhe metálico discreto',
      density: 'baixa',
      ctaStyle: 'QR Code minimalista ou URL curta',
      photographicStyle: 'Still life arquitetônico de estúdio',
      recurringElements: ['margem ampla', 'alinhamento rígido', 'papel tátil'],
      summary: 'Cartão de visita minimalista em papel algodão fosco com foco em respiro e legibilidade.',
    },
  }),
  makeSeedRef('seed-ref-letterhead-editorial', {
    title: 'Papel Timbrado Editorial Limpo',
    type: 'letterhead',
    category: 'Papelaria',
    segment: 'Serviços & Consultoria',
    style: 'editorial institucional',
    format: '3:4',
    purpose: 'documentos_oficiais',
    predominantColors: ['#FFFFFF', '#1C1E21', '#9A6B42'],
    tags: ['papel timbrado', 'institucional', 'documento', 'advocacia', 'clínica', 'arquitetura'],
    referenceRoles: ['composition', 'typography'],
    previewUrl: '/brand-references/stationery-3d.jpg',
    analysis: {
      aspectRatio: '3:4',
      palette: ['#FFFFFF', '#1C1E21', '#9A6B42'],
      structure: 'Cabeçalho estreito com logo à esquerda, corpo limpo e rodapé técnico de 1 linha',
      textHierarchy: 'Assinatura institucional discreta preservando área útil de leitura',
      approximateTypography: 'Sans humanista limpa para leitura longa',
      logoPosition: 'Topo esquerdo com linha divisória fina',
      imageType: 'Layout vetorial de papelaria A4',
      lighting: 'Iluminação uniforme de estúdio',
      texture: 'Papel offset branco 120g',
      density: 'baixa',
      ctaStyle: 'Dados de contato discretos no rodapé',
      photographicStyle: 'Apresentação plana de papelaria',
      recurringElements: ['filete fino de destaque', 'margem generosa'],
      summary: 'Papel timbrado A4 limpo com foco em clareza institucional.',
    },
  }),
  makeSeedRef('seed-ref-envelope-executive', {
    title: 'Envelope Executivo com Forro em Cor da Marca',
    type: 'envelope',
    category: 'Papelaria',
    segment: 'Geral',
    style: 'executivo moderno',
    format: '16:9',
    purpose: 'papelaria_corporativa',
    predominantColors: ['#F5F4F0', '#1C1E21', '#C5A059'],
    tags: ['envelope', 'papelaria', 'executivo', 'correspondência'],
    referenceRoles: ['material', 'mockup'],
    previewUrl: '/brand-references/stationery-3d.jpg',
    analysis: {
      aspectRatio: '16:9',
      palette: ['#F5F4F0', '#1C1E21', '#C5A059'],
      structure: 'Aba triangular com monograma interno e frente ultra limpa',
      textHierarchy: 'Logo pequeno no canto superior esquerdo e endereço discreto',
      approximateTypography: 'Sans geométrica em caixa alta pequena',
      logoPosition: 'Canto superior esquerdo e selo interno da aba',
      imageType: 'Still de papelaria sobre mesa fosca',
      lighting: 'Luz natural oblíqua suave',
      texture: 'Papel kraft fino ou off-white texturizado',
      density: 'baixa',
      ctaStyle: 'Sem CTA promocional',
      photographicStyle: 'Still minimalista zenital',
      recurringElements: ['selo de fechamento', 'contraste interno/externo'],
      summary: 'Envelope corporativo limpo com detalhe de marca na aba.',
    },
  }),
  makeSeedRef('seed-ref-email-signature', {
    title: 'Assinatura de E-mail Compacta e Responsiva',
    type: 'email_signature',
    category: 'Digital',
    segment: 'Tech & Serviços',
    style: 'limpo corporativo',
    format: '16:9',
    purpose: 'comunicacao_diaria',
    predominantColors: ['#0F172A', '#FFFFFF', '#3B82F6'],
    tags: ['assinatura de e-mail', 'digital', 'corporativo', 'contato'],
    referenceRoles: ['composition', 'typography'],
    analysis: {
      aspectRatio: '16:9',
      palette: ['#0F172A', '#FFFFFF', '#3B82F6'],
      structure: 'Duas colunas compactas: símbolo/avatar à esquerda e dados hierarquizados à direita',
      textHierarchy: 'Nome em negrito, cargo em cinza médio, links essenciais em 1 bloco',
      approximateTypography: 'Inter / sans de alta legibilidade em tela',
      logoPosition: 'Coluna esquerda separada por linha vertical fina',
      imageType: 'Layout digital limpo',
      lighting: 'Interface plana de alto contraste',
      texture: 'Flat digital sem sombras pesadas',
      density: 'baixa',
      ctaStyle: 'Link de agendamento ou WhatsApp discreto',
      photographicStyle: 'UI limpa',
      recurringElements: ['divisor vertical na cor primária'],
      summary: 'Assinatura de e-mail minimalista de 2 colunas com leitura imediata em desktop e celular.',
    },
  }),
  makeSeedRef('seed-ref-facade-architectural', {
    title: 'Fachada Comercial Arquitetônica 3D com Letreiro Iluminado',
    type: 'facade',
    category: 'Ponto de Venda',
    segment: 'Varejo, Beleza & Gastronomia',
    style: 'arquitetônico contemporâneo 3d',
    format: '4:3',
    purpose: 'sinalizacao_fisica',
    predominantColors: ['#1C1E21', '#F5F4F0', '#B4622D'],
    tags: ['fachada', 'loja', 'clínica', 'cafeteria', 'letreiro', 'arquitetura', '3d'],
    referenceRoles: ['mockup', 'material', 'photography'],
    previewUrl: '/brand-references/facade-sign-3d.jpg',
    analysis: {
      aspectRatio: '16:9',
      palette: ['#1C1E21', '#F5F4F0', '#B4622D'],
      structure: 'Letreiro caixa alta centralizado acima de vitrine limpa com iluminação quente',
      textHierarchy: 'Somente nome e símbolo da marca, sem poluição visual',
      approximateTypography: 'Letras caixa recortadas com espaçamento generoso',
      logoPosition: 'Faixa superior central da fachada',
      imageType: 'Fotografia arquitetônica externa ao entardecer',
      lighting: 'Backlight suave nas letras com luz ambiente de fim de tarde',
      texture: 'Concreto aparente, madeira natural e metal escovado',
      density: 'baixa',
      ctaStyle: 'Vitrine convidativa sem poluição de cartazes',
      photographicStyle: 'Fotografia arquitetônica retilínea',
      recurringElements: ['iluminação indireta quente', 'materiais naturais'],
      summary: 'Fachada limpa com letreiro arquitetônico e destaque para o símbolo da marca.',
    },
  }),
  makeSeedRef('seed-ref-packaging-boutique', {
    title: 'Embalagem Boutique Tátil 3D com Acabamento Dourado',
    type: 'packaging',
    category: 'Embalagem',
    segment: 'Beleza, Gastronomia & Moda',
    style: 'boutique artesanal 3d',
    format: '4:5',
    purpose: 'embalagem_produto',
    predominantColors: ['#FBF6EE', '#261A14', '#A68A64'],
    tags: ['embalagem', 'caixa', 'rótulo', 'sacola', 'skincare', 'café', 'produto', '3d'],
    referenceRoles: ['material', 'mockup', 'palette'],
    previewUrl: '/brand-references/packaging-box-3d.jpg',
    analysis: {
      aspectRatio: '4:5',
      palette: ['#FBF6EE', '#261A14', '#A68A64'],
      structure: 'Rótulo frontal com respiro de 40%, nome no terço superior e especificações no rodapé',
      textHierarchy: 'Marca > nome do produto > peso/volume em fonte pequena',
      approximateTypography: 'Serifa refinada combinada com mono/sans técnica',
      logoPosition: 'Terço superior centralizado',
      imageType: 'Fotografia de produto em pedestal fosco',
      lighting: 'Luz lateral suave modelando volume da embalagem',
      texture: 'Vidro fosco, papel rígido texturizado e detalhes metálicos sutis',
      density: 'baixa',
      ctaStyle: 'Sem CTA promocional — foco em desejo',
      photographicStyle: 'Still comercial editorial',
      recurringElements: ['rótulo com borda limpa', 'sombras suaves'],
      summary: 'Embalagem boutique de estética limpa com foco tátil e hierarquia clara.',
    },
  }),
  makeSeedRef('seed-ref-uniform-studio', {
    title: 'Uniforme Profissional 3D com Bordado no Peito + Ecobag',
    type: 'uniform',
    category: 'Vestuário',
    segment: 'Barbearia, Gastronomia & Saúde',
    style: 'profissional contemporâneo 3d',
    format: '1:1',
    purpose: 'identidade_equipe',
    predominantColors: ['#141519', '#F4F1EC', '#6B6E75'],
    tags: ['uniforme', 'avental', 'camiseta', 'polo', 'ecobag', 'barbearia', 'cafeteria', 'clínica', '3d'],
    referenceRoles: ['mockup', 'material'],
    previewUrl: '/brand-references/uniform-polo-3d.jpg',
    analysis: {
      aspectRatio: '4:5',
      palette: ['#141519', '#F4F1EC', '#6B6E75'],
      structure: 'Peça de corte limpo com símbolo bordado discreto no peito esquerdo',
      textHierarchy: 'Apenas símbolo ou assinatura minimalista sem poluição',
      approximateTypography: 'Monograma ou wordmark compacto bordado',
      logoPosition: 'Peito esquerdo em proporção contida (6-8cm)',
      imageType: 'Fotografia de estúdio de vestuário',
      lighting: 'Luz difusa natural evidenciando trama do tecido',
      texture: 'Algodão pesado ou sarja fosca de alta durabilidade',
      density: 'baixa',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Lookbook minimalista',
      recurringElements: ['bordado tonal', 'corte contemporâneo'],
      summary: 'Uniforme profissional com aplicação discreta do símbolo em bordado de alto padrão.',
    },
  }),
  makeSeedRef('seed-ref-menu-gastronomy', {
    title: 'Cardápio Editorial de Gastronomia & Cafeteria',
    type: 'menu',
    category: 'Editorial',
    segment: 'Gastronomia',
    style: 'artesanal elegante',
    format: '3:4',
    purpose: 'cardapio_catalogo',
    predominantColors: ['#FBF6EE', '#261A14', '#B4622D'],
    tags: ['cardápio', 'menu', 'cafeteria', 'restaurante', 'gastronomia', 'serviços'],
    referenceRoles: ['composition', 'typography', 'palette'],
    analysis: {
      aspectRatio: '3:4',
      palette: ['#FBF6EE', '#261A14', '#B4622D'],
      structure: 'Duas colunas equilibradas com categorias marcadas por filetes finos',
      textHierarchy: 'Categoria serifada > nome do item em destaque > descrição breve',
      approximateTypography: 'Playfair Display para seções + Plus Jakarta Sans para itens',
      logoPosition: 'Topo centralizado com emblema discreto',
      imageType: 'Editorial impresso sobre mesa de madeira',
      lighting: 'Luz natural de cafeteria',
      texture: 'Papel creme texturizado com textura de grão leve',
      density: 'media',
      ctaStyle: 'Destaque sutil para assinatura da casa',
      photographicStyle: 'Editorial gastronômico',
      recurringElements: ['filetes divisórios finos', 'alinhamento limpo'],
      summary: 'Cardápio editorial em papel creme com leitura fluida e seções bem respiradas.',
    },
  }),
  makeSeedRef('seed-ref-presentation-deck', {
    title: 'Apresentação Institucional & Proposta Comercial',
    type: 'presentation',
    category: 'Corporativo',
    segment: 'Tech, Imobiliário & Construção',
    style: 'suíço executivo',
    format: '16:9',
    purpose: 'apresentacao_vendas',
    predominantColors: ['#0F172A', '#F8FAFC', '#3B82F6'],
    tags: ['apresentação', 'pitch deck', 'proposta', 'slides', 'corporativo', 'imobiliário'],
    referenceRoles: ['composition', 'typography'],
    analysis: {
      aspectRatio: '16:9',
      palette: ['#0F172A', '#F8FAFC', '#3B82F6'],
      structure: 'Grid de 12 colunas com 1 mensagem principal por slide e área visual dedicada',
      textHierarchy: 'Headline forte à esquerda, dado-chave destacado e texto de apoio curto',
      approximateTypography: 'Space Grotesk para títulos + Inter para corpo e números',
      logoPosition: 'Rodapé esquerdo discreto e capa centralizada',
      imageType: 'Slide widescreen de design editorial',
      lighting: 'Contraste alto limpo',
      texture: 'Superfícies foscas digitais com cards sutis',
      density: 'media',
      ctaStyle: 'Slide final com próximo passo claro',
      photographicStyle: 'Fotografia corporativa autêntica em recorte limpo',
      recurringElements: ['numeração de página', 'cards métricos limpos'],
      summary: 'Deck institucional 16:9 com grid suíço e 1 foco principal por lâmina.',
    },
  }),
  makeSeedRef('seed-ref-ad-performance', {
    title: 'Anúncio de Performance com Foco em Produto e CTA Claro',
    type: 'ad',
    category: 'Anúncios',
    segment: 'Geral',
    style: 'comercial limpo',
    format: '4:5',
    purpose: 'anuncio_pago',
    predominantColors: ['#111114', '#F6F3EC', '#E5484D'],
    tags: ['anúncio', 'tráfego pago', 'conversão', 'meta ads', 'instagram ads'],
    referenceRoles: ['composition', 'typography', 'photography'],
    analysis: {
      aspectRatio: '4:5',
      palette: ['#111114', '#F6F3EC', '#E5484D'],
      structure: 'Terço superior com headline de 5 palavras, centro com sujeito/produto, base com CTA',
      textHierarchy: 'Promessa clara > benefício rápido > botão CTA legível',
      approximateTypography: 'Sans moderna em peso bold para leitura em 1 segundo no mobile',
      logoPosition: 'Canto superior discreto',
      imageType: 'Foto comercial de alto contraste com fundo controlado',
      lighting: 'Luz direcional realçando produto/serviço',
      texture: 'Acabamento nítido sem ruído visual',
      density: 'media',
      ctaStyle: 'Botão pílula com contraste AA/AAA',
      photographicStyle: 'Publicitário contemporâneo',
      recurringElements: ['zona limpa para texto', 'foco imediato no produto'],
      summary: 'Anúncio mobile-first com leitura em 1 segundo e separação limpa entre imagem e CTA.',
    },
  }),
  makeSeedRef('seed-ref-highlight-covers', {
    title: 'Capas de Destaque Instagram Minimalistas em Ícone Único',
    type: 'highlight_cover',
    category: 'Redes Sociais',
    segment: 'Beleza, Moda & Serviços',
    style: 'minimalista coeso',
    format: '9:16',
    purpose: 'perfil_instagram',
    predominantColors: ['#F6F3EC', '#111114', '#C5A059'],
    tags: ['destaques', 'capas de destaque', 'instagram', 'ícones', 'stories'],
    referenceRoles: ['composition', 'palette'],
    analysis: {
      aspectRatio: '9:16',
      palette: ['#F6F3EC', '#111114', '#C5A059'],
      structure: 'Ícone linear ou palavra curta perfeitamente centralizada na área circular segura',
      textHierarchy: 'Apenas 1 ícone ou 1 palavra centralizada',
      approximateTypography: 'Traço fino consistente com o peso do logo',
      logoPosition: 'Substituído pelo ícone temático da marca',
      imageType: 'Gráfico vetorial minimalista',
      lighting: 'Cor sólida uniforme ou degradê sutil da paleta',
      texture: 'Fundo fosco limpo',
      density: 'baixa',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Gráfico minimalista',
      recurringElements: ['margem circular segura de 35%'],
      summary: 'Capas de destaque coesas mantendo a mesma espessura de traço e paleta da marca.',
    },
  }),
  makeSeedRef('seed-ref-mockup-showcase', {
    title: 'Mockup de Sistema de Marca Completo (Prancha Editorial 3D)',
    type: 'mockup',
    category: 'Apresentação de Marca',
    segment: 'Geral',
    style: 'agência editorial 3d',
    format: '1:1',
    purpose: 'apresentacao_identidade',
    predominantColors: ['#141519', '#F4F1EC', '#C66B4E'],
    tags: ['mockup', 'prancha', 'brand showcase', 'identidade visual', 'aplicações', '3d'],
    referenceRoles: ['mockup', 'composition', 'material'],
    previewUrl: '/brand-mockups/board-01.jpg',
    analysis: {
      aspectRatio: '1:1',
      palette: ['#141519', '#F4F1EC', '#C66B4E'],
      structure: 'Composição equilibrada mostrando símbolo em aplicações físicas e digitais',
      textHierarchy: 'A marca protagoniza sem textos explicativos excessivos',
      approximateTypography: 'Consistente com o sistema tipográfico do Brand DNA',
      logoPosition: 'Aplicado em perspectiva real sobre cada suporte',
      imageType: 'Fotografia de estúdio de aplicações de marca',
      lighting: 'Luz suave de softbox com sombras suaves e coerentes',
      texture: 'Materiais autênticos (papel, tecido, metal, vidro)',
      density: 'media',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Editorial de portfólio de estúdio de design',
      recurringElements: ['harmonia cromática entre peças'],
      summary: 'Prancha de mockup editorial com materiais táteis e consistência total de luz.',
    },
  }),
  makeSeedRef('seed-ref-logo-geometric-symbol', {
    title: 'Referência de Símbolo Geométrico Puro e Vetorizável',
    type: 'symbol',
    category: 'Logos & Símbolos',
    segment: 'Geral',
    style: 'geométrico atemporal',
    format: '1:1',
    purpose: 'exploracao_logo',
    predominantColors: ['#111114', '#FFFFFF'],
    tags: ['logo', 'símbolo', 'monograma', 'vetor', 'minimalista', 'preto e branco'],
    referenceRoles: ['composition', 'material'],
    previewUrl: '/brand-references/logo-clean-mark.jpg',
    analysis: {
      aspectRatio: '1:1',
      palette: ['#111114', '#FFFFFF'],
      structure: 'Forma plana única centrada com excelente leitura em 16px (favicon) e aplicação P&B',
      textHierarchy: 'Zero texto dentro do símbolo',
      approximateTypography: 'Tipografia aplicada separadamente do símbolo',
      logoPosition: 'Centro absoluto sobre fundo liso',
      imageType: 'Símbolo gráfico plano de alto contraste',
      lighting: 'Sem efeitos 3D ou sombras complexas',
      texture: 'Flat limpo',
      density: 'baixa',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Gráfico vetorial puro',
      recurringElements: ['silhueta memorável', 'simetria ou tensão geométrica clara'],
      summary: 'Direção de símbolo plano sem texto, legível em tamanho mínimo e pronto para reconstrução vetorial.',
    },
  }),
  makeSeedRef('seed-ref-logo-3d-plaque', {
    title: 'Logo em Relevo 3D Arquitetônico com Acabamento Metálico',
    type: 'logo',
    category: 'Logos & Símbolos',
    segment: 'Geral',
    style: '3d luxo arquitetônico',
    format: '4:5',
    purpose: 'apresentacao_logo',
    predominantColors: ['#0F2E22', '#D4B26E', '#E53935'],
    tags: ['logo', '3d', 'relevo', 'dourado', 'placa', 'luxo', 'apresentação'],
    referenceRoles: ['material', 'mockup', 'photography'],
    previewUrl: '/brand-references/logo-3d-plaque.jpg',
    analysis: {
      aspectRatio: '4:5',
      palette: ['#0F2E22', '#D4B26E', '#E53935'],
      structure: 'Símbolo e wordmark centralizados em relevo 3D metálico sobre placa fosca arquitetônica',
      textHierarchy: 'Símbolo acima em destaque e nome limpo logo abaixo',
      approximateTypography: 'Sans geométrica limpa com espaçamento aberto',
      logoPosition: 'Centro absoluto com margens generosas',
      imageType: 'Render 3D de placa corporativa de luxo',
      lighting: 'Luz lateral de estúdio revelando profundidade e brilho metálico suave',
      texture: 'Metal escovado dourado sobre superfície fosca',
      density: 'baixa',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Still arquitetônico 3D de estúdio',
      recurringElements: ['relevo tátil', 'moldura minimalista'],
      summary: 'Apresentação de logo em relevo 3D metálico para marcas premium e institucionais.',
    },
  }),
  makeSeedRef('seed-ref-tumbler-stanley-3d', {
    title: 'Copo Térmico 3D (estilo Stanley) com Gravação a Laser',
    type: 'mockup',
    category: 'Brindes & Merchandising 3D',
    segment: 'Geral',
    style: 'produto 3d estúdio premium',
    format: '4:3',
    purpose: 'brindes_corporativos',
    predominantColors: ['#111114', '#C5B091', '#4A4844'],
    tags: ['copo térmico', 'stanley', 'brinde', 'inox', 'laser', 'mockup', '3d'],
    referenceRoles: ['mockup', 'material', 'photography'],
    previewUrl: '/brand-references/tumbler-stanley-3d.jpg',
    analysis: {
      aspectRatio: '4:3',
      palette: ['#111114', '#C5B091', '#4A4844'],
      structure: 'Copo térmico inox com alça lateral e canudo posicionado no centro sobre pedestal de concreto',
      textHierarchy: 'Apenas símbolo ou monograma gravado a laser centralizado no corpo',
      approximateTypography: 'Monograma ou símbolo limpo de alto contraste',
      logoPosition: 'Centro frontal superior do copo',
      imageType: 'Fotografia 3D de estúdio de produto promocional',
      lighting: 'Luz lateral dramática suave modelando metal fosco e aço escovado',
      texture: 'Pintura eletrostática fosca + gravação laser metálica',
      density: 'baixa',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Still comercial 3D de alto padrão',
      recurringElements: ['pedestal arquitetônico', 'acabamento fosco'],
      summary: 'Mockup 3D de copo térmico estilo Stanley gravado a laser em estúdio premium.',
    },
  }),
  makeSeedRef('seed-ref-mug-ceramic-3d', {
    title: 'Caneca Cerâmica Fosca 3D em Estúdio Natural',
    type: 'mockup',
    category: 'Brindes & Merchandising 3D',
    segment: 'Gastronomia, Escritórios & Geral',
    style: 'editorial natural 3d',
    format: '4:3',
    purpose: 'brindes_corporativos',
    predominantColors: ['#1E2C42', '#D8B27A', '#FFFFFF'],
    tags: ['caneca', 'cerâmica', 'café', 'brinde', 'escritório', 'mockup', '3d'],
    referenceRoles: ['mockup', 'material', 'photography'],
    previewUrl: '/brand-references/mug-3d.jpg',
    analysis: {
      aspectRatio: '4:3',
      palette: ['#1E2C42', '#D8B27A', '#FFFFFF'],
      structure: 'Caneca cerâmica fosca sobre mesa de madeira iluminada por luz natural de janela',
      textHierarchy: 'Logo frontal centralizado com excelente contraste',
      approximateTypography: 'Wordmark + símbolo limpo',
      logoPosition: 'Centro da face frontal da caneca',
      imageType: 'Fotografia lifestyle de estúdio 3D',
      lighting: 'Luz natural lateral suave com sombras quentes',
      texture: 'Cerâmica acetinada fosca e madeira natural',
      density: 'baixa',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Lifestyle corporativo editorial',
      recurringElements: ['luz de janela', 'materiais quentes'],
      summary: 'Caneca cerâmica fosca 3D com aplicação limpa de marca em ambiente natural.',
    },
  }),
  makeSeedRef('seed-ref-backpack-exec-3d', {
    title: 'Mochila Executiva Urbana 3D com Emblema Metálico',
    type: 'mockup',
    category: 'Brindes & Merchandising 3D',
    segment: 'Tech, Corporativo & Moda',
    style: 'minimalista executivo 3d',
    format: '4:3',
    purpose: 'brindes_corporativos',
    predominantColors: ['#0E0F12', '#26282E', '#B8BCC4'],
    tags: ['mochila', 'executiva', 'corporativo', 'brinde', 'tech', 'mockup', '3d'],
    referenceRoles: ['mockup', 'material', 'photography'],
    previewUrl: '/brand-references/backpack-3d.jpg',
    analysis: {
      aspectRatio: '4:3',
      palette: ['#0E0F12', '#26282E', '#B8BCC4'],
      structure: 'Mochila estruturada preta fosca em pé sobre bloco escuro com pin metálico no bolso superior',
      textHierarchy: 'Apenas emblema metálico discreto — máxima sofisticação',
      approximateTypography: 'Sem texto excessivo; símbolo puro',
      logoPosition: 'Centro superior do bolso frontal',
      imageType: 'Render 3D de produto em estúdio escuro',
      lighting: 'Rim lighting suave destacando costura e trama do nylon balístico',
      texture: 'Nylon balístico fosco, couro liso e metal escovado',
      density: 'baixa',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Still de produto 3D estilo industrial design',
      recurringElements: ['monocromático escuro', 'emblema metálico'],
      summary: 'Mochila executiva 3D com emblema metálico discreto em iluminação de estúdio.',
    },
  }),
  makeSeedRef('seed-ref-cap-embroidered-3d', {
    title: 'Boné Estruturado 3D com Bordado em Relevo',
    type: 'mockup',
    category: 'Vestuário & Merchandising 3D',
    segment: 'Moda, Esporte, Barbearia & Geral',
    style: 'editorial produto 3d',
    format: '1:1',
    purpose: 'vestuario_promocional',
    predominantColors: ['#184E3B', '#F2E2B6', '#E53935'],
    tags: ['boné', 'bordado', 'merch', 'vestuário', 'uniforme', 'mockup', '3d'],
    referenceRoles: ['mockup', 'material'],
    previewUrl: '/brand-references/cap-3d.jpg',
    analysis: {
      aspectRatio: '1:1',
      palette: ['#184E3B', '#F2E2B6', '#E53935'],
      structure: 'Boné dad hat em três quartos sobre fundo limpo destacando bordado central',
      textHierarchy: 'Símbolo bordado limpo sem poluição',
      approximateTypography: 'Símbolo ou monograma compacto ideal para bordado',
      logoPosition: 'Painel frontal centralizado',
      imageType: 'Fotografia 3D de estúdio de vestuário',
      lighting: 'Luz difusa suave com sombra de contato realista',
      texture: 'Sarja de algodão pesada com bordado em alto-relevo',
      density: 'baixa',
      ctaStyle: 'Sem CTA',
      photographicStyle: 'Still de e-commerce / lookbook premium',
      recurringElements: ['fundo neutro', 'bordado nítido'],
      summary: 'Boné estruturado 3D com bordado frontal em alto-relevo sobre fundo limpo.',
    },
  }),
];

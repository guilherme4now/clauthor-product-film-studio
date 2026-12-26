import rawCatalog from '@/data/catalogo-templates.json';
import { RETIRED_SITE_MODEL_IDS } from './imported-site-templates';

export const TEMPLATES_STORAGE_BUCKET_DEFAULT = 'templates';

export interface TemplateCatalogItem {
  name: string;
  slug: string;
  category: string;
  description_pt_br: string;
  source_segment?: string;
  provider: string;
  source_repository: string;
  source_url: string;
  preview_url: string;
  download_file: string;
  original_download_file?: string;
  license: string;
  license_url: string;
  source_license_page?: string;
  attribution_required: boolean;
  required_attribution?: string;
  included_notices?: string;
  technology: string;
  technical_warning?: string;
  responsive?: boolean;
  independent_template: boolean;
  build_step_required_to_preview?: boolean;
  backend_included: boolean;
  archive_size_bytes: number;
  files_in_archive: number;
  notes_pt_br: string;
  collection_id: string;
  archive_path: string;
}

export const TEMPLATES_CATALOG: readonly TemplateCatalogItem[] =
  rawCatalog as TemplateCatalogItem[];

// Keep issued downloads valid while excluding retired designs from discovery.
export const VISIBLE_TEMPLATES_CATALOG = TEMPLATES_CATALOG.filter(
  item => !RETIRED_SITE_MODEL_IDS.has(item.slug),
);

export function normalizeTemplateStoragePath(archivePath: string): string {
  return archivePath.replace(/^\/+/, '').trim();
}

export function findTemplateByCollectionId(collectionId: string): TemplateCatalogItem | undefined {
  const clean = collectionId.trim();
  return TEMPLATES_CATALOG.find(
    (item) => item.collection_id === clean || item.slug === clean,
  );
}

export function getTemplateSegments(
  items: readonly TemplateCatalogItem[] = TEMPLATES_CATALOG,
): Array<{ segment: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([segment, count]) => ({ segment, count }))
    .sort((a, b) => a.segment.localeCompare(b.segment, 'pt-BR'));
}

export function getTemplateProviders(
  items: readonly TemplateCatalogItem[] = TEMPLATES_CATALOG,
): Array<{ provider: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(item.provider, (counts.get(item.provider) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([provider, count]) => ({ provider, count }))
    .sort((a, b) => a.provider.localeCompare(b.provider, 'pt-BR'));
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface TemplateFilterInput {
  query?: string;
  segment?: string;
  provider?: string;
  onlyWithPreview?: boolean;
}

export function filterTemplatesCatalog(
  items: readonly TemplateCatalogItem[],
  filters: TemplateFilterInput,
): TemplateCatalogItem[] {
  const q = normalizeSearch(filters.query ?? '');
  const segment = filters.segment && filters.segment !== 'all' ? filters.segment : null;
  const provider = filters.provider && filters.provider !== 'all' ? filters.provider : null;
  const onlyWithPreview = Boolean(filters.onlyWithPreview);

  return items.filter((item) => {
    if (segment && item.category !== segment) return false;
    if (provider && item.provider !== provider) return false;
    if (onlyWithPreview && !item.preview_url) return false;
    if (!q) return true;

    const haystack = normalizeSearch(
      [
        item.name,
        item.slug,
        item.category,
        item.source_segment ?? '',
        item.description_pt_br,
        item.provider,
        item.license,
        item.technology,
        item.collection_id,
      ].join(' '),
    );
    return haystack.includes(q);
  });
}

export function formatArchiveSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(2).replace('.', ',')} MB`;
}

export function getEffectiveAttributionText(item: TemplateCatalogItem): string | null {
  if (!item.attribution_required) return null;
  if (item.required_attribution?.trim()) return item.required_attribution.trim();
  return `Design template: ${item.name} by ${item.provider} (${item.source_repository}) — ${item.license}.`;
}

/**
 * Maps Portuguese & English business-segment keywords to catalog categories so
 * Brand Launch ("Criar Marca") automatically recommends templates matching the
 * user's brand segment.
 */
const SEGMENT_KEYWORD_RULES: Array<{ categories: string[]; keywords: string[] }> = [
  {
    categories: ['Restaurantes e alimentação'],
    keywords: [
      'restaurante', 'gastronomia', 'cafe', 'cafeteria', 'pizzaria', 'padaria', 'confeitaria',
      'hamburgueria', 'doceria', 'comida', 'alimento', 'bebida', 'bar', 'bistro', 'delivery',
      'chef', 'culinaria', 'acougue', 'sorveteria', 'marmita', 'restaurant', 'food',
    ],
  },
  {
    categories: ['Saúde e clínicas'],
    keywords: [
      'clinica', 'saude', 'medico', 'medicina', 'dentista', 'odonto', 'odontologia', 'psicologo',
      'psicologia', 'fisioterapia', 'estetica', 'dermato', 'hospital', 'laboratorio', 'nutricao',
      'nutricionista', 'farmacia', 'terapia', 'veterinaria', 'medical', 'clinic', 'health',
    ],
  },
  {
    categories: ['E-commerce'],
    keywords: [
      'ecommerce', 'e-commerce', 'loja', 'roupa', 'moda', 'vestuario', 'calcado', 'cosmetico',
      'perfume', 'perfumaria', 'joia', 'semijoia', 'acessorio', 'varejo', 'produto', 'beleza',
      'skincare', 'maquiagem', 'petshop', 'pet shop', 'presente', 'suplemento', 'store', 'shop',
    ],
  },
  {
    categories: ['Academia e fitness'],
    keywords: [
      'academia', 'fitness', 'pilates', 'crossfit', 'personal', 'treino', 'esporte', 'musculacao',
      'yoga', 'corrida', 'luta', 'bem-estar', 'gym', 'workout',
    ],
  },
  {
    categories: ['Jurídico e contabilidade'],
    keywords: [
      'advocacia', 'advogado', 'juridico', 'direito', 'contabilidade', 'contador', 'contabil',
      'tributario', 'escritorio', 'consultoria juridica', 'law', 'legal', 'accountancy',
    ],
  },
  {
    categories: ['Imóveis'],
    keywords: [
      'imovel', 'imoveis', 'imobiliaria', 'corretor', 'apartamento', 'casa', 'condominio',
      'loteamento', 'aluguel', 'real estate', 'property',
    ],
  },
  {
    categories: ['Arquitetura e interiores'],
    keywords: [
      'arquitetura', 'arquiteto', 'interiores', 'decoracao', 'moveis', 'marcenaria', 'paisagismo',
      'design de interiores', 'architecture', 'interior',
    ],
  },
  {
    categories: ['Construção e engenharia'],
    keywords: [
      'construcao', 'construtora', 'engenharia', 'engenheiro', 'obra', 'reforma', 'terraplenagem',
      'energia solar', 'industrial', 'construction', 'engineering',
    ],
  },
  {
    categories: ['Serviços residenciais'],
    keywords: [
      'manutencao', 'reparo', 'eletricista', 'encanador', 'limpeza', 'dedetizacao', 'ar condicionado',
      'jardinagem', 'pintura', 'servicos residenciais', 'handyman', 'home services',
    ],
  },
  {
    categories: ['Fintech e SaaS', 'SaaS e software', 'Startup e produto digital', 'Startup e aplicativo'],
    keywords: [
      'saas', 'software', 'startup', 'aplicativo', 'app', 'tecnologia', 'tech', 'fintech',
      'financeiro', 'financas', 'pagamento', 'banco', 'credito', 'investimento', 'inteligencia artificial',
      'ia', 'automacao', 'plataforma', 'sistema', 'erp', 'crm',
    ],
  },
  {
    categories: ['Painel administrativo'],
    keywords: ['dashboard', 'painel', 'admin', 'analytics', 'bi', 'gestao', 'backoffice'],
  },
  {
    categories: ['Agência criativa', 'Agência e tecnologia', 'Portfólio', 'Portfólio e criativo'],
    keywords: [
      'agencia', 'marketing', 'publicidade', 'branding', 'design', 'estudio', 'criativo',
      'portfolio', 'social media', 'trafego', 'comunicacao', 'produtora', 'agency',
    ],
  },
  {
    categories: ['Educação e escolas', 'Cursos e e-learning'],
    keywords: [
      'escola', 'educacao', 'curso', 'mentoria', 'ensino', 'faculdade', 'idioma', 'ingles',
      'infoproduto', 'treinamento', 'e-learning', 'ead', 'professor', 'school', 'course',
    ],
  },
  {
    categories: ['Hotelaria e turismo'],
    keywords: [
      'hotel', 'pousada', 'resort', 'turismo', 'viagem', 'hospedagem', 'agencia de viagens',
      'chale', 'airbnb', 'travel',
    ],
  },
  {
    categories: ['Casamento e eventos', 'Conferências e eventos'],
    keywords: [
      'casamento', 'evento', 'buffet', 'cerimonial', 'festa', 'congresso', 'conferencia',
      'palestra', 'summit', 'feira', 'wedding', 'conference',
    ],
  },
  {
    categories: ['Fotografia', 'Fotografia e galeria'],
    keywords: ['fotografia', 'fotografo', 'ensaio', 'foto', 'galeria', 'audiovisual', 'photography'],
  },
  {
    categories: ['Automóveis'],
    keywords: [
      'carro', 'veiculo', 'automovel', 'concessionaria', 'oficina', 'mecanica', 'estetica automotiva',
      'moto', 'autopecas', 'dealership', 'car',
    ],
  },
  {
    categories: ['Blog e revista', 'Institucional e editorial'],
    keywords: ['blog', 'revista', 'jornal', 'portal', 'noticia', 'editorial', 'conteudo', 'podcast', 'magazine'],
  },
  {
    categories: ['Música e bandas'],
    keywords: ['musica', 'banda', 'cantor', 'dj', 'gravadora', 'show', 'instrumento', 'music'],
  },
  {
    categories: ['ONG e causas sociais', 'Comunidade e igreja'],
    keywords: ['ong', 'social', 'instituto', 'caridade', 'doacao', 'igreja', 'comunidade', 'ngo', 'church'],
  },
  {
    categories: ['Empregos e recrutamento'],
    keywords: ['emprego', 'vaga', 'recrutamento', 'rh', 'recursos humanos', 'carreira', 'job'],
  },
  {
    categories: ['Diretório e catálogo'],
    keywords: ['diretorio', 'catalogo', 'guia', 'classificados', 'marketplace', 'directory'],
  },
  {
    categories: ['Lançamento e lista de espera', 'Landing page e campanha'],
    keywords: ['lancamento', 'pre-lancamento', 'lista de espera', 'campanha', 'landing', 'coming soon'],
  },
  {
    categories: ['Institucional e serviços'],
    keywords: ['empresa', 'servicos', 'consultoria', 'b2b', 'corporativo', 'institucional', 'negocio'],
  },
];

const VERSATILE_FALLBACK_SLUGS = [
  'forty',
  'story',
  'stellar',
  'stratos',
  'commerce',
  'solid-state',
];

export interface BrandSegmentRecommendation {
  templates: TemplateCatalogItem[];
  matchedSegments: string[];
  isFallback: boolean;
}

/**
 * Recommends website templates from the official catalog that best match the
 * brand's segment, brief, or positioning.
 */
export function recommendTemplatesForBrandSegment(
  segmentContext: string,
  limit = 6,
  items: readonly TemplateCatalogItem[] = VISIBLE_TEMPLATES_CATALOG,
): BrandSegmentRecommendation {
  const normalized = normalizeSearch(segmentContext);
  if (!normalized) {
    const fallback = VERSATILE_FALLBACK_SLUGS.map((slug) =>
      items.find((t) => t.slug === slug),
    ).filter((t): t is TemplateCatalogItem => Boolean(t));
    return {
      templates: fallback.slice(0, limit),
      matchedSegments: [],
      isFallback: true,
    };
  }

  const categoryScores = new Map<string, number>();

  for (const rule of SEGMENT_KEYWORD_RULES) {
    let ruleHits = 0;
    for (const kw of rule.keywords) {
      const cleanKw = normalizeSearch(kw);
      if (!cleanKw) continue;
      if (normalized.includes(cleanKw)) {
        ruleHits += cleanKw.length >= 6 ? 3 : 2;
      }
    }
    if (ruleHits > 0) {
      for (const cat of rule.categories) {
        categoryScores.set(cat, (categoryScores.get(cat) ?? 0) + ruleHits);
      }
    }
  }

  // Also check direct overlap with each template's own category / source_segment / name
  const scored: Array<{ item: TemplateCatalogItem; score: number }> = [];
  for (const item of items) {
    let score = categoryScores.get(item.category) ?? 0;
    const catNorm = normalizeSearch(item.category);
    const segNorm = normalizeSearch(item.source_segment ?? '');
    if (catNorm && normalized.includes(catNorm)) score += 5;
    if (segNorm && normalized.includes(segNorm)) score += 4;
    if (score > 0) {
      scored.push({ item, score });
    }
  }

  if (scored.length === 0) {
    const fallback = VERSATILE_FALLBACK_SLUGS.map((slug) =>
      items.find((t) => t.slug === slug),
    ).filter((t): t is TemplateCatalogItem => Boolean(t));
    return {
      templates: fallback.slice(0, limit),
      matchedSegments: [],
      isFallback: true,
    };
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    // Prefer templates with live preview when tied
    if (Boolean(b.item.preview_url) !== Boolean(a.item.preview_url)) {
      return b.item.preview_url ? 1 : -1;
    }
    return a.item.name.localeCompare(b.item.name, 'pt-BR');
  });

  const top = scored.slice(0, limit).map((s) => s.item);
  const matchedSegments = Array.from(new Set(top.map((t) => t.category)));
  return {
    templates: top,
    matchedSegments,
    isFallback: false,
  };
}

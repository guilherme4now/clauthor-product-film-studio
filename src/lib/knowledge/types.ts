export type KnowledgeCategoryId =
  | 'minha_empresa'
  | 'marcas'
  | 'produtos'
  | 'servicos'
  | 'publico_alvo'
  | 'personas'
  | 'tom_de_voz'
  | 'identidade_visual'
  | 'concorrentes'
  | 'campanhas'
  | 'conteudos'
  | 'documentos_internos'
  | 'vendas'
  | 'atendimento'
  | 'marketing'
  | 'videos_referencias'
  | 'imagens_assets'
  | 'regras_restricoes'
  | 'conhecimento_personalizado'
  | string;

export type KnowledgeCategory = {
  id: KnowledgeCategoryId;
  label: string;
  description: string;
  isCustom?: boolean;
};

export const DEFAULT_KNOWLEDGE_CATEGORIES: KnowledgeCategory[] = [
  { id: 'minha_empresa', label: 'Minha empresa', description: 'História, cultura, operação e dados oficiais' },
  { id: 'marcas', label: 'Marcas', description: 'Arquitetura de marca, posicionamento e diretrizes' },
  { id: 'produtos', label: 'Produtos', description: 'Catálogos, fichas técnicas, diferenciais e preços' },
  { id: 'servicos', label: 'Serviços', description: 'Escopos, entregáveis, SLAs e pacotes' },
  { id: 'publico_alvo', label: 'Público-alvo', description: 'Segmentos, dados demográficos e comportamentais' },
  { id: 'personas', label: 'Personas', description: 'Perfis detalhados, dores, desejos e objeções' },
  { id: 'tom_de_voz', label: 'Tom de voz', description: 'Guias de linguagem, vocabulário e estilo' },
  { id: 'identidade_visual', label: 'Identidade visual', description: 'Paletas, tipografia, logos e manuais visuais' },
  { id: 'concorrentes', label: 'Concorrentes', description: 'Benchmarks, comparativos e diferenciação' },
  { id: 'campanhas', label: 'Campanhas', description: 'Briefings, resultados e campanhas anteriores' },
  { id: 'conteudos', label: 'Conteúdos', description: 'Posts, roteiros, artigos e materiais editoriais' },
  { id: 'documentos_internos', label: 'Documentos internos', description: 'Manuais, políticas, contratos e processos' },
  { id: 'vendas', label: 'Vendas', description: 'Playbooks comerciais, objeções e propostas' },
  { id: 'atendimento', label: 'Atendimento', description: 'FAQs, scripts de suporte e políticas de troca' },
  { id: 'marketing', label: 'Marketing', description: 'Pesquisas, funis, anúncios e ofertas' },
  { id: 'videos_referencias', label: 'Vídeos e referências', description: 'Referências audiovisuais, comerciais e estilos' },
  { id: 'imagens_assets', label: 'Imagens e assets', description: 'Fotos de produtos, packs e materiais visuais' },
  { id: 'regras_restricoes', label: 'Regras e restrições', description: 'Compliance, claims proibidos e regras legais' },
  { id: 'conhecimento_personalizado', label: 'Conhecimento personalizado', description: 'Notas, pesquisas e bases customizadas' },
];

export type KnowledgeDocumentStatus =
  | 'aguardando_processamento'
  | 'processando'
  | 'processado'
  | 'parcialmente_processado'
  | 'erro'
  | 'aguardando_revisao'
  | 'arquivado';

export const KNOWLEDGE_STATUS_LABEL: Record<KnowledgeDocumentStatus, string> = {
  aguardando_processamento: 'Aguardando processamento',
  processando: 'Processando',
  processado: 'Processado',
  parcialmente_processado: 'Parcialmente processado',
  erro: 'Erro',
  aguardando_revisao: 'Aguardando revisão',
  arquivado: 'Arquivado',
};

export type KnowledgeVisibility = 'private' | 'team' | 'brand' | 'project' | 'agents';

export type KnowledgePermissions = {
  visibility: KnowledgeVisibility;
  brandId?: string | null;
  projectId?: string | null;
  allowedAgents?: string[];
};

export type KnowledgeDocumentVersion = {
  version: number;
  updatedAt: string;
  summary: string;
  note: string;
  extractedTextLength: number;
};

export type KnowledgeDocument = {
  id: string;
  userId: string;
  title: string;
  sourceType: 'upload' | 'url' | 'text' | 'form';
  sourceUrl?: string;
  fileName?: string;
  mimeType: string;
  sizeBytes: number;
  storagePath?: string;
  categoryId: KnowledgeCategoryId;
  brandId?: string | null;
  projectId?: string | null;
  author?: string;
  status: KnowledgeDocumentStatus;
  summary: string;
  extractedText: string;
  entities: string[];
  detectedProducts: string[];
  detectedBrands: string[];
  tags: string[];
  warnings: string[];
  contentHash: string;
  version: number;
  versions: KnowledgeDocumentVersion[];
  isFavorite: boolean;
  usageCount: number;
  lastUsedAt?: string | null;
  permissions: KnowledgePermissions;
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeChunk = {
  id: string;
  documentId: string;
  documentTitle: string;
  categoryId: KnowledgeCategoryId;
  brandId?: string | null;
  projectId?: string | null;
  index: number;
  sectionLabel: string;
  content: string;
  keywords: string[];
  embedding?: number[];
  updatedAt: string;
};

export type KnowledgeProduct = {
  id: string;
  userId: string;
  name: string;
  images: Array<{ path?: string; url?: string; name: string }>;
  videos: Array<{ path?: string; url?: string; name: string }>;
  description: string;
  benefits: string[];
  features: string[];
  price: string;
  audience: string;
  differentials: string[];
  category: string;
  brandId?: string | null;
  forbiddenWords: string[];
  requiredWords: string[];
  visualInstructions: string;
  buyUrl: string;
  stock?: string;
  technicalInfo: string;
  communicationRestrictions: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeBrand = {
  id: string;
  /** Explicit owner-verified link to the Brand Studio project, not a name match. */
  brandProjectId?: string | null;
  userId: string;
  name: string;
  logoPath?: string | null;
  logoUrl?: string | null;
  colors: string[];
  fonts: string[];
  slogan: string;
  positioning: string;
  mission: string;
  values: string[];
  audience: string;
  toneOfVoice: string;
  preferredWords: string[];
  forbiddenWords: string[];
  communicationExamples: string[];
  visualRules: string;
  legalRules: string;
  defaultCta: string;
  officialChannels: string[];
  usageCount: number;
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeHistoryEvent = {
  id: string;
  type:
    | 'document_added'
    | 'document_updated'
    | 'document_deleted'
    | 'product_saved'
    | 'brand_saved'
    | 'rag_query'
    | 'access_denied'
    | 'error';
  actorUserId: string;
  agentName?: string;
  targetTitle: string;
  detail: string;
  sourcesCount?: number;
  createdAt: string;
};

export type KnowledgeStore = {
  version: number;
  customCategories: KnowledgeCategory[];
  documents: KnowledgeDocument[];
  chunks: KnowledgeChunk[];
  products: KnowledgeProduct[];
  brands: KnowledgeBrand[];
  history: KnowledgeHistoryEvent[];
};

export type KnowledgeSourceCitation = {
  documentId: string;
  documentTitle: string;
  categoryId: KnowledgeCategoryId;
  sectionLabel: string;
  snippet: string;
  updatedAt: string;
  relevanceScore: number;
};

export type KnowledgeRetrievalResult = {
  found: boolean;
  message: string;
  sources: KnowledgeSourceCitation[];
  matchedBrand: KnowledgeBrand | null;
  matchedProduct: KnowledgeProduct | null;
  gaps: string[];
  conflicts: string[];
  recommendations: string[];
  compiledContext: string;
  projectMemoryNotes?: Array<{ title: string; text: string }>;
};

export const EMPTY_KNOWLEDGE_STORE: KnowledgeStore = {
  version: 1,
  customCategories: [],
  documents: [],
  chunks: [],
  products: [],
  brands: [],
  history: [],
};

export const NOT_FOUND_IN_LIBRARY_MESSAGE = 'Não encontrei essa informação na sua biblioteca.';

import {
  NOT_FOUND_IN_LIBRARY_MESSAGE,
  type KnowledgeBrand,
  type KnowledgeCategoryId,
  type KnowledgeChunk,
  type KnowledgeDocument,
  type KnowledgeProduct,
  type KnowledgeRetrievalResult,
  type KnowledgeSourceCitation,
  type KnowledgeStore,
} from './types';

const STOP_WORDS = new Set([
  'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'uns', 'umas', 'para', 'por', 'com', 'sem', 'sob', 'sobre', 'que',
  'como', 'mais', 'menos', 'muito', 'muitos', 'seu', 'sua', 'seus', 'suas', 'meu',
  'minha', 'nossa', 'nosso', 'este', 'esta', 'isso', 'esse', 'essa', 'aqui', 'ali',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'our',
]);

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function extractKeywords(text: string, limit = 24): string[] {
  const words = normalizeText(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  const counts = new Map<string, number>();
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w);
}

/** Deterministic lightweight content fingerprint for duplicate detection. */
export function computeContentHash(text: string): string {
  const clean = normalizeText(text).replace(/\s+/g, ' ').trim();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `h${(hash >>> 0).toString(16)}`;
}

/** Splits extracted document text into overlapping semantic chunks preserving section headers. */
export function chunkDocumentText(input: {
  documentId: string;
  documentTitle: string;
  categoryId: KnowledgeCategoryId;
  brandId?: string | null;
  projectId?: string | null;
  text: string;
  updatedAt: string;
  maxChunkChars?: number;
  overlapChars?: number;
}): KnowledgeChunk[] {
  const maxChars = input.maxChunkChars ?? 780;
  const overlap = input.overlapChars ?? 120;
  const raw = input.text.replace(/\r\n/g, '\n').trim();
  if (!raw) return [];

  const paragraphs = raw.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: KnowledgeChunk[] = [];
  let buffer = '';
  let sectionLabel = 'Seção 1';
  let chunkIndex = 0;

  const flush = () => {
    const content = buffer.trim();
    if (!content) return;
    chunks.push({
      id: `${input.documentId}-chunk-${chunkIndex}`,
      documentId: input.documentId,
      documentTitle: input.documentTitle,
      categoryId: input.categoryId,
      brandId: input.brandId ?? null,
      projectId: input.projectId ?? null,
      index: chunkIndex,
      sectionLabel,
      content,
      keywords: extractKeywords(content, 16),
      updatedAt: input.updatedAt,
    });
    chunkIndex += 1;
  };

  for (const para of paragraphs) {
    const headingMatch = para.match(/^(?:#{1,3}\s+|p[áa]gina\s+\d+[:.\-\s]*|se[çc][ãa]o\s+\d+[:.\-\s]*)(.+)?/i);
    if (headingMatch && para.length < 110) {
      if (buffer.trim()) {
        flush();
        buffer = '';
      }
      sectionLabel = para.replace(/^#{1,3}\s*/, '').slice(0, 64);
    }

    if (buffer.length + para.length + 2 > maxChars && buffer.trim()) {
      flush();
      const tail = buffer.slice(Math.max(0, buffer.length - overlap)).trim();
      buffer = tail ? `${tail}\n\n${para}` : para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  flush();

  return chunks.slice(0, 80);
}

export function cosineSimilarity(a?: number[], b?: number[]): number {
  if (!a?.length || !b?.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function canAccessDocument(
  doc: KnowledgeDocument,
  scope: {
    userId: string;
    brandId?: string | null;
    projectId?: string | null;
    agentId?: string | null;
    categoryId?: KnowledgeCategoryId | null;
    includeArchived?: boolean;
    strictScope?: boolean;
  },
): boolean {
  if (doc.userId !== scope.userId) return false;
  if (!scope.includeArchived && doc.status === 'arquivado') return false;
  if (scope.categoryId && doc.categoryId !== scope.categoryId) return false;

  const perm = doc.permissions;
  // Restrictions fail closed when the caller has not established the required scope.
  if (perm.visibility === 'brand' && (!perm.brandId || perm.brandId !== scope.brandId)) return false;
  if (perm.visibility === 'project' && (!perm.projectId || perm.projectId !== scope.projectId)) return false;
  if (perm.visibility === 'agents' && (!scope.agentId || !perm.allowedAgents?.includes(scope.agentId))) return false;
  // In a brand-aware workflow, association itself also limits retrieval: a document
  // assigned to a different business cannot become context merely by matching text.
  if (doc.brandId && (scope.strictScope || scope.brandId) && doc.brandId !== scope.brandId) return false;
  if (doc.projectId && (scope.strictScope || scope.projectId) && doc.projectId !== scope.projectId) return false;
  return true;
}

export function isDocumentOutdated(doc: KnowledgeDocument, nowMs = Date.now()): boolean {
  const updated = new Date(doc.updatedAt).getTime();
  if (Number.isNaN(updated)) return false;
  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  return nowMs - updated > ninetyDaysMs;
}

export function findDuplicateDocumentIds(documents: KnowledgeDocument[]): Set<string> {
  const byHash = new Map<string, string[]>();
  for (const doc of documents) {
    if (doc.status === 'arquivado' || !doc.contentHash) continue;
    const list = byHash.get(doc.contentHash) ?? [];
    list.push(doc.id);
    byHash.set(doc.contentHash, list);
  }
  const dupes = new Set<string>();
  for (const ids of byHash.values()) {
    if (ids.length > 1) ids.forEach((id) => dupes.add(id));
  }
  return dupes;
}

/** Hybrid semantic + lexical retrieval with strict anti-hallucination citations, conflict & gap detection. */
export function retrieveKnowledgeFromStore(
  store: KnowledgeStore,
  params: {
    userId: string;
    query: string;
    queryEmbedding?: number[];
    brandId?: string | null;
    productId?: string | null;
    projectId?: string | null;
    categoryId?: KnowledgeCategoryId | null;
    agentId?: string | null;
    topK?: number;
    strictScope?: boolean;
  },
): KnowledgeRetrievalResult {
  const topK = params.topK ?? 6;
  const queryNorm = normalizeText(params.query);
  const queryTerms = extractKeywords(params.query, 18);

  const ownBrands = store.brands.filter(b => b.userId === params.userId);
  const matchedBrand: KnowledgeBrand | null = params.brandId
    ? ownBrands.find(b => b.id === params.brandId) ?? null
    : params.strictScope ? null
      : ownBrands.find(b => Boolean(normalizeText(b.name)) && queryNorm.includes(normalizeText(b.name)))
        ?? (ownBrands.length === 1 ? ownBrands[0] : null);

  const effectiveBrandId = params.brandId ?? matchedBrand?.id ?? null;
  const ownProducts = store.products.filter(p => p.userId === params.userId &&
    (params.strictScope && params.projectId ? Boolean(effectiveBrandId && p.brandId === effectiveBrandId) :
      (!p.brandId || (!(params.strictScope || effectiveBrandId)) || p.brandId === effectiveBrandId)));
  const matchedProduct: KnowledgeProduct | null = params.productId
    ? ownProducts.find(p => p.id === params.productId) ?? null
    : ownProducts.find(p => Boolean(normalizeText(p.name)) && queryNorm.includes(normalizeText(p.name))) ?? null;

  const accessibleDocs = new Map<string, KnowledgeDocument>();
  for (const doc of store.documents) {
    if (
      canAccessDocument(doc, {
        userId: params.userId,
        brandId: params.brandId ?? matchedBrand?.id ?? null,
        projectId: params.projectId ?? null,
        agentId: params.agentId ?? null,
        categoryId: params.categoryId ?? null,
        strictScope: params.strictScope,
      })
    ) {
      accessibleDocs.set(doc.id, doc);
    }
  }

  const scored: Array<{ chunk: KnowledgeChunk; doc: KnowledgeDocument; score: number }> = [];

  for (const chunk of store.chunks) {
    const doc = accessibleDocs.get(chunk.documentId);
    if (!doc) continue;

    const semantic = cosineSimilarity(params.queryEmbedding, chunk.embedding);
    const chunkNorm = normalizeText(`${doc.title} ${chunk.sectionLabel} ${chunk.content} ${doc.tags.join(' ')}`);

    let lexicalHits = 0;
    for (const term of queryTerms) {
      if (chunkNorm.includes(term)) lexicalHits += 1;
    }
    const lexical = queryTerms.length > 0 ? lexicalHits / queryTerms.length : 0;

    // Priority rules: exact brand/rules/product match gets gentle priority boost
    let priorityBoost = 0;
    if (matchedBrand && doc.brandId === matchedBrand.id) priorityBoost += 0.12;
    if (doc.categoryId === 'regras_restricoes' || doc.categoryId === 'tom_de_voz') priorityBoost += 0.08;
    if (doc.isFavorite) priorityBoost += 0.04;

    const combined = semantic > 0 ? semantic * 0.62 + lexical * 0.38 + priorityBoost : lexical * 0.85 + priorityBoost;
    if (combined >= 0.16 || (queryTerms.length === 0 && priorityBoost > 0)) {
      scored.push({ chunk, doc, score: Math.min(0.99, Number(combined.toFixed(3))) });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const topHits = scored.slice(0, topK);

  const sources: KnowledgeSourceCitation[] = topHits.map(({ chunk, doc, score }) => ({
    documentId: doc.id,
    documentTitle: doc.title,
    categoryId: doc.categoryId,
    sectionLabel: chunk.sectionLabel,
    snippet: chunk.content.slice(0, 320),
    updatedAt: doc.updatedAt,
    relevanceScore: Math.round(score * 100),
  }));

  // Detect gaps, conflicts & library recommendations
  const gaps: string[] = [];
  const conflicts: string[] = [];
  const recommendations: string[] = [];

  if (!matchedBrand) {
    gaps.push('Nenhuma marca cadastrada/associada para orientar tom de voz e regras visuais.');
    recommendations.push('Cadastre sua Marca na Biblioteca (cores, tom de voz, palavras proibidas e CTA padrão).');
  } else {
    if (!matchedBrand.toneOfVoice.trim()) gaps.push(`A marca "${matchedBrand.name}" ainda não definiu o Tom de Voz.`);
    if (matchedBrand.forbiddenWords.length === 0) {
      recommendations.push(`Adicione palavras proibidas ou regras legais na marca "${matchedBrand.name}" para evitar desvios.`);
    }
  }

  if (!matchedProduct) {
    gaps.push('Nenhum produto salvo foi vinculado diretamente a este pedido.');
  } else {
    if (matchedProduct.benefits.length === 0) gaps.push(`Produto "${matchedProduct.name}" sem benefícios cadastrados.`);
    if (!matchedProduct.audience.trim()) gaps.push(`Produto "${matchedProduct.name}" sem público-alvo definido.`);
  }

  // Check for conflicting prices across retrieved sources + product
  const detectedPrices = new Set<string>();
  const priceRegex = /R\$\s?\d{1,3}(?:\.\d{3})*(?:,\d{2})?/g;
  if (matchedProduct?.price) {
    const m = matchedProduct.price.match(priceRegex);
    m?.forEach((p) => detectedPrices.add(p.replace(/\s+/g, ' ')));
  }
  for (const s of sources) {
    const m = s.snippet.match(priceRegex);
    m?.forEach((p) => detectedPrices.add(p.replace(/\s+/g, ' ')));
  }
  if (detectedPrices.size > 1) {
    conflicts.push(
      `Foram encontrados preços diferentes entre a ficha do produto e documentos da biblioteca (${Array.from(detectedPrices).join(' vs ')}). Priorize o valor oficial mais recente.`,
    );
  }

  // Outdated source warning
  const outdatedSources = topHits.filter(({ doc }) => isDocumentOutdated(doc));
  if (outdatedSources.length > 0) {
    recommendations.push(
      `${outdatedSources.length} documento(s) consultado(s) estão há mais de 90 dias sem revisão (${outdatedSources[0].doc.title}).`,
    );
  }

  const found = sources.length > 0 || Boolean(matchedBrand) || Boolean(matchedProduct);

  if (!found) {
    return {
      found: false,
      message: NOT_FOUND_IN_LIBRARY_MESSAGE,
      sources: [],
      matchedBrand: null,
      matchedProduct: null,
      gaps: ['A biblioteca ainda não contém documentos, marcas ou produtos relacionados a este pedido.'],
      conflicts: [],
      recommendations: ['Suba documentos, catálogos ou cadastre sua Marca e Produto na aba Biblioteca.'],
      compiledContext: NOT_FOUND_IN_LIBRARY_MESSAGE,
    };
  }

  const contextBlocks: string[] = [];
  if (matchedBrand) {
    contextBlocks.push(
      [
        `[MARCA OFICIAL: ${matchedBrand.name}]`,
        matchedBrand.slogan ? `Slogan: ${matchedBrand.slogan}` : '',
        matchedBrand.positioning ? `Posicionamento: ${matchedBrand.positioning}` : '',
        matchedBrand.toneOfVoice ? `Tom de voz: ${matchedBrand.toneOfVoice}` : '',
        matchedBrand.audience ? `Público: ${matchedBrand.audience}` : '',
        matchedBrand.colors.length ? `Cores: ${matchedBrand.colors.join(', ')}` : '',
        matchedBrand.preferredWords.length ? `Palavras preferidas: ${matchedBrand.preferredWords.join(', ')}` : '',
        matchedBrand.forbiddenWords.length ? `PALAVRAS PROIBIDAS (NUNCA USAR): ${matchedBrand.forbiddenWords.join(', ')}` : '',
        matchedBrand.visualRules ? `Regras visuais: ${matchedBrand.visualRules}` : '',
        matchedBrand.legalRules ? `Regras legais: ${matchedBrand.legalRules}` : '',
        matchedBrand.defaultCta ? `CTA padrão: ${matchedBrand.defaultCta}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }

  if (matchedProduct) {
    contextBlocks.push(
      [
        `[PRODUTO OFICIAL: ${matchedProduct.name}]`,
        matchedProduct.category ? `Categoria: ${matchedProduct.category}` : '',
        matchedProduct.price ? `Preço oficial: ${matchedProduct.price}` : '',
        matchedProduct.description ? `Descrição: ${matchedProduct.description}` : '',
        matchedProduct.benefits.length ? `Benefícios: ${matchedProduct.benefits.join(' | ')}` : '',
        matchedProduct.features.length ? `Características: ${matchedProduct.features.join(' | ')}` : '',
        matchedProduct.differentials.length ? `Diferenciais: ${matchedProduct.differentials.join(' | ')}` : '',
        matchedProduct.audience ? `Público-alvo: ${matchedProduct.audience}` : '',
        matchedProduct.visualInstructions ? `Instruções visuais (PRESERVAÇÃO): ${matchedProduct.visualInstructions}` : '',
        matchedProduct.requiredWords.length ? `Palavras obrigatórias: ${matchedProduct.requiredWords.join(', ')}` : '',
        matchedProduct.forbiddenWords.length ? `Palavras proibidas: ${matchedProduct.forbiddenWords.join(', ')}` : '',
        matchedProduct.communicationRestrictions ? `Restrições: ${matchedProduct.communicationRestrictions}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }

  if (sources.length > 0) {
    contextBlocks.push(
      '[TRECHOS RECUPERADOS DA BIBLIOTECA DE CONHECIMENTO]\n' +
        sources
          .map(
            (s, i) =>
              `Fonte ${i + 1}: "${s.documentTitle}" (${s.sectionLabel} · relevância ${s.relevanceScore}%)\n${s.snippet}`,
          )
          .join('\n\n'),
    );
  }

  return {
    found: true,
    message: `${sources.length} trecho(s) relevante(s) recuperado(s) da Biblioteca de Conhecimento.`,
    sources,
    matchedBrand,
    matchedProduct,
    gaps,
    conflicts,
    recommendations,
    compiledContext: contextBlocks.join('\n\n'),
  };
}

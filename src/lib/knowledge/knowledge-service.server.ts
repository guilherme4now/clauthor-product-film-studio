import { createServiceClient } from '@/lib/backend/clients.server';
import {
  embeddingProvider,
  speechProvider,
  storageProvider,
  textAIProvider,
  visionAIProvider,
} from '@/lib/ai/providers.server';
import {
  chunkDocumentText,
  computeContentHash,
  extractKeywords,
  retrieveKnowledgeFromStore,
} from './rag-engine';
import {
  DEFAULT_KNOWLEDGE_CATEGORIES,
  EMPTY_KNOWLEDGE_STORE,
  type KnowledgeBrand,
  type KnowledgeCategory,
  type KnowledgeCategoryId,
  type KnowledgeDocument,
  type KnowledgeDocumentStatus,
  type KnowledgeHistoryEvent,
  type KnowledgePermissions,
  type KnowledgeProduct,
  type KnowledgeRetrievalResult,
  type KnowledgeStore,
} from './types';

const STORE_PATH = (userId: string) => `${userId}/knowledge/store.json`;
const FILE_PATH = (userId: string, docId: string, fileName: string) =>
  `${userId}/knowledge/files/${docId}/${fileName.replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase()}`;

function nowIso(): string {
  return new Date().toISOString();
}

function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '0.0.0.0' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function stripHtmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1]?.replace(/\s+/g, ' ').trim() ?? '';
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, text: cleaned.slice(0, 40_000) };
}

/** Extracts human-readable text runs from text/XML-based office docs or raw UTF-8 files. */
function extractReadableTextFromBuffer(bytes: Uint8Array, mimeType: string, fileName: string): {
  text: string;
  warnings: string[];
} {
  const lowerName = fileName.toLowerCase();
  const warnings: string[] = [];

  if (
    mimeType.startsWith('text/') ||
    mimeType.includes('json') ||
    mimeType.includes('csv') ||
    mimeType.includes('xml') ||
    /\.(txt|md|csv|json|html?|xml)$/i.test(lowerName)
  ) {
    const raw = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    if (lowerName.endsWith('.html') || lowerName.endsWith('.htm') || mimeType.includes('html')) {
      return { text: stripHtmlToText(raw).text, warnings };
    }
    return { text: raw.slice(0, 60_000), warnings };
  }

  // Lightweight fallback scan for printable UTF-8 text blocks inside PDF/DOCX/PPTX
  const rawLatin = new TextDecoder('latin1').decode(bytes);
  const pdfStrings = Array.from(rawLatin.matchAll(/\(([^()\\]{4,240})\)/g))
    .map((m) => m[1])
    .filter((s) => /[a-zA-ZÀ-ÿ0-9]{3,}/.test(s));
  if (lowerName.endsWith('.pdf') && pdfStrings.length >= 4) {
    const text = pdfStrings.join(' ').replace(/\s+/g, ' ').slice(0, 35_000);
    warnings.push('PDF processado por extração direta de texto. Páginas exclusivamente escaneadas podem exigir revisão manual.');
    return { text, warnings };
  }

  warnings.push(
    'Formato binário/compactado com extração parcial no servidor. Adicione um resumo complementar ou suba versão TXT/PDF pesquisável para máxima precisão.',
  );
  return { text: '', warnings };
}

async function logAuditEvent(userId: string, eventType: string, metadata: Record<string, unknown>): Promise<void> {
  try {
    const admin = createServiceClient();
    await admin.from('audit_logs').insert({
      user_id: userId,
      event_type: eventType,
      metadata: metadata as unknown as never,
    });
  } catch (err) {
    console.error('[knowledge-audit]', eventType, err);
  }
}

function appendHistory(store: KnowledgeStore, event: Omit<KnowledgeHistoryEvent, 'id' | 'createdAt'>): void {
  store.history = [
    {
      ...event,
      id: crypto.randomUUID(),
      createdAt: nowIso(),
    },
    ...store.history,
  ].slice(0, 160);
}

function selectProjectMemoryNotes(store: KnowledgeStore, userId: string, projectId: string) {
  return store.documents.filter(doc => doc.userId === userId &&
    doc.projectId === projectId && doc.permissions.visibility === 'project' &&
    doc.permissions.projectId === projectId && !doc.brandId && doc.author === 'Memória do chat' &&
    doc.status === 'processado').sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6).map(doc => ({ title: doc.title.slice(0, 120), text: doc.extractedText.slice(0, 600) }));
}

export class ClauThorKnowledgeService {
  async loadStore(userId: string): Promise<KnowledgeStore> {
    const data = await storageProvider.readJson<KnowledgeStore>(STORE_PATH(userId), EMPTY_KNOWLEDGE_STORE);
    return {
      version: data.version ?? 1,
      customCategories: Array.isArray(data.customCategories) ? data.customCategories : [],
      documents: Array.isArray(data.documents) ? data.documents : [],
      chunks: Array.isArray(data.chunks) ? data.chunks : [],
      products: Array.isArray(data.products) ? data.products : [],
      brands: Array.isArray(data.brands) ? data.brands : [],
      history: Array.isArray(data.history) ? data.history : [],
    };
  }

  async getProjectMemoryNotes(userId: string, projectId: string) {
    return selectProjectMemoryNotes(await this.loadStore(userId), userId, projectId);
  }

  async saveStore(userId: string, store: KnowledgeStore): Promise<void> {
    await storageProvider.writeJson(STORE_PATH(userId), store);
  }

  async getWorkspace(userId: string) {
    const store = await this.loadStore(userId);
    const categories: KnowledgeCategory[] = [...DEFAULT_KNOWLEDGE_CATEGORIES, ...store.customCategories];
    const mostUsed = [...store.documents]
      .filter((d) => d.status !== 'arquivado')
      .sort((a, b) => b.usageCount - a.usageCount)
      .slice(0, 6);

    // Sign image URLs for products & brands so they render securely in the browser
    const signedUrls: Record<string, string> = {};
    const pathsToSign = new Set<string>();
    for (const p of store.products) {
      p.images.forEach((img) => { if (img.path) pathsToSign.add(img.path); });
      p.videos.forEach((vid) => { if (vid.path) pathsToSign.add(vid.path); });
    }
    for (const b of store.brands) {
      if (b.logoPath) pathsToSign.add(b.logoPath);
    }
    // Image documents (e.g. a logo uploaded as a file) also need a signed URL for their thumbnail.
    for (const d of store.documents) {
      if (d.storagePath && d.mimeType?.startsWith('image/') && d.status !== 'arquivado') pathsToSign.add(d.storagePath);
    }
    await Promise.all(
      Array.from(pathsToSign).map(async (path) => {
        if (!path.startsWith(`${userId}/`)) return;
        const url = await storageProvider.createSignedUrl(path, 3600);
        if (url) signedUrls[path] = url;
      }),
    );

    return {
      categories,
      documents: store.documents,
      products: store.products,
      brands: store.brands,
      history: store.history,
      mostUsed,
      signedUrls,
      stats: {
        totalDocuments: store.documents.filter((d) => d.status !== 'arquivado').length,
        totalChunks: store.chunks.length,
        totalProducts: store.products.length,
        totalBrands: store.brands.length,
        erroredDocuments: store.documents.filter((d) => d.status === 'erro' || d.status === 'parcialmente_processado').length,
      },
    };
  }

  async ingestDocument(
    userId: string,
    input: {
      title?: string;
      sourceType: 'upload' | 'url' | 'text' | 'form';
      categoryId: KnowledgeCategoryId;
      brandId?: string | null;
      projectId?: string | null;
      author?: string;
      rawText?: string;
      sourceUrl?: string;
      fileName?: string;
      mimeType?: string;
      fileBase64?: string;
      permissions?: KnowledgePermissions;
      /** Internal deterministic index for an explicit project memory note. */
      localIndexOnly?: boolean;
    },
  ): Promise<KnowledgeDocument> {
    const store = await this.loadStore(userId);
    if (input.localIndexOnly && input.projectId && input.author === 'Memória do chat') {
      const duplicate = store.documents.find(doc => doc.userId === userId && doc.projectId === input.projectId &&
        doc.author === input.author && doc.status === 'processado' && doc.permissions.visibility === 'project' &&
        doc.permissions.projectId === input.projectId && doc.extractedText === (input.rawText ?? '').trim());
      if (duplicate) return duplicate;
    }
    const docId = crypto.randomUUID();
    const createdAt = nowIso();
    const warnings: string[] = [];
    let extractedText = (input.rawText ?? '').trim();
    let title = (input.title ?? '').trim();
    let mimeType = input.mimeType || 'text/plain';
    let sizeBytes = extractedText.length;
    let storagePath: string | undefined;
    let status: KnowledgeDocumentStatus = 'processando';

    try {
      // 1. Upload original binary file if provided
      if (input.sourceType === 'upload' && input.fileBase64 && input.fileName) {
        const cleanB64 = input.fileBase64.includes(',') ? input.fileBase64.split(',')[1] ?? '' : input.fileBase64;
        const buf = Buffer.from(cleanB64, 'base64');
        sizeBytes = buf.byteLength;
        if (sizeBytes > 15 * 1024 * 1024) {
          throw new Error('Arquivo excede o limite de 15 MB por documento.');
        }
        storagePath = FILE_PATH(userId, docId, input.fileName);
        await storageProvider.uploadBinary(storagePath, new Uint8Array(buf), mimeType);

        if (mimeType.startsWith('image/')) {
          const dataUrl = `data:${mimeType};base64,${cleanB64}`;
          const ocr = await visionAIProvider.analyzeMedia({
            systemPrompt:
              'Você é o extrator OCR e analista visual da Biblioteca ClauThor. Extraia TODO texto legível da imagem e descreva fielmente produto, cores, rótulo, preços e informações comerciais em Português.',
            userPrompt: `Extraia texto (OCR) e informações comerciais relevantes da imagem "${input.fileName}".`,
            images: [{ dataUrl, label: input.fileName }],
          });
          if (ocr.ok) {
            extractedText = [extractedText, ocr.text].filter(Boolean).join('\n\n');
          } else {
            warnings.push(`OCR parcial: ${ocr.error}`);
          }
        } else if (mimeType.startsWith('audio/') || mimeType.startsWith('video/')) {
          if (sizeBytes <= 8 * 1024 * 1024) {
            const tr = await speechProvider.transcribe({
              audioBase64: cleanB64,
              mimeType,
              fileName: input.fileName,
            });
            if (tr.ok) {
              extractedText = [extractedText, tr.text].filter(Boolean).join('\n\n');
            } else {
              warnings.push(`Transcrição indisponível: ${tr.error}`);
            }
          } else {
            warnings.push('Arquivo de áudio/vídeo salvo como referência visual/mídia (acima de 8 MB para transcrição direta).');
          }
        } else {
          const parsed = extractReadableTextFromBuffer(new Uint8Array(buf), mimeType, input.fileName);
          if (parsed.text) extractedText = [extractedText, parsed.text].filter(Boolean).join('\n\n');
          warnings.push(...parsed.warnings);
        }
      }

      // 2. Import from external URL (SSRF-protected)
      if (input.sourceType === 'url' && input.sourceUrl) {
        if (!isSafeExternalUrl(input.sourceUrl)) {
          throw new Error('URL inválida ou bloqueada por segurança.');
        }
        mimeType = 'text/html';
        const resp = await fetch(input.sourceUrl, {
          signal: AbortSignal.timeout(12000),
          headers: { 'User-Agent': 'ClauThorKnowledgeBot/1.0' },
        });
        if (!resp.ok) {
          throw new Error(`A página retornou HTTP ${resp.status}.`);
        }
        const html = await resp.text();
        sizeBytes = html.length;
        const stripped = stripHtmlToText(html);
        if (!title && stripped.title) title = stripped.title;
        extractedText = [extractedText, stripped.text].filter(Boolean).join('\n\n');
        if (!extractedText) {
          warnings.push('A página não expôs texto legível (pode exigir renderização JS). Cole o texto principal se desejar.');
        }
      }

      if (!title) {
        title = input.fileName || input.sourceUrl || 'Documento da Biblioteca';
      }

      // 3. AI Classification, Summary, Entities & Auto-tags
      let summary = extractedText.slice(0, 260) || `Arquivo "${title}" salvo na biblioteca.`;
      let entities: string[] = [];
      let detectedProducts: string[] = [];
      let detectedBrands: string[] = [];
      let tags: string[] = extractKeywords(`${title} ${extractedText}`, 8);
      let suggestedCategory: KnowledgeCategoryId = input.categoryId;

      if (!input.localIndexOnly && extractedText.length >= 25) {
        const aiMeta = await textAIProvider.generateJson<{
          summary?: string;
          entities?: string[];
          products?: string[];
          brands?: string[];
          tags?: string[];
          suggestedCategory?: string;
        }>({
          systemPrompt:
            'Você é o indexador inteligente da Biblioteca de Conhecimento ClauThor. Analise o texto e devolva JSON com: summary (até 2 frases em pt-BR), entities (até 8), products (até 6), brands (até 4), tags (até 8 curtas), suggestedCategory (id válido entre minha_empresa, marcas, produtos, servicos, publico_alvo, personas, tom_de_voz, identidade_visual, concorrentes, campanhas, conteudos, documentos_internos, vendas, atendimento, marketing, videos_referencias, imagens_assets, regras_restricoes, conhecimento_personalizado).',
          userPrompt: `Título: ${title}\nCategoria atual: ${input.categoryId}\n\nConteúdo:\n${extractedText.slice(0, 9000)}`,
          maxTokens: 700,
          temperature: 0.2,
        });

        if (aiMeta.ok) {
          if (aiMeta.data.summary?.trim()) summary = aiMeta.data.summary.trim();
          if (Array.isArray(aiMeta.data.entities)) entities = aiMeta.data.entities.map(String).slice(0, 8);
          if (Array.isArray(aiMeta.data.products)) detectedProducts = aiMeta.data.products.map(String).slice(0, 6);
          if (Array.isArray(aiMeta.data.brands)) detectedBrands = aiMeta.data.brands.map(String).slice(0, 4);
          if (Array.isArray(aiMeta.data.tags) && aiMeta.data.tags.length > 0) {
            tags = aiMeta.data.tags.map((t) => String(t).toLowerCase()).slice(0, 8);
          }
          if (
            input.categoryId === 'conhecimento_personalizado' &&
            aiMeta.data.suggestedCategory &&
            DEFAULT_KNOWLEDGE_CATEGORIES.some((c) => c.id === aiMeta.data.suggestedCategory)
          ) {
            suggestedCategory = aiMeta.data.suggestedCategory;
          }
        }
      }

      // 4. Chunking & Real Semantic Embeddings (google/gemini-embedding-001)
      const indexableText = [title, summary, extractedText].filter(Boolean).join('\n\n');
      const chunks = chunkDocumentText({
        documentId: docId,
        documentTitle: title,
        categoryId: suggestedCategory,
        brandId: input.brandId ?? null,
        projectId: input.projectId ?? null,
        text: indexableText,
        updatedAt: createdAt,
      });

      if (!input.localIndexOnly && chunks.length > 0) {
        const emb = await embeddingProvider.embedTexts(chunks.map((c) => `${title} — ${c.content}`));
        if (emb.ok) {
          chunks.forEach((chunk, idx) => {
            chunk.embedding = emb.vectors[idx];
          });
        } else {
          warnings.push('Indexado por busca lexical (embeddings semânticos indisponíveis momentaneamente).');
        }
      }

      status =
        !extractedText && warnings.length > 0
          ? 'parcialmente_processado'
          : warnings.length > 0
            ? 'parcialmente_processado'
            : 'processado';

      const doc: KnowledgeDocument = {
        id: docId,
        userId,
        title,
        sourceType: input.sourceType,
        sourceUrl: input.sourceUrl,
        fileName: input.fileName,
        mimeType,
        sizeBytes,
        storagePath,
        categoryId: suggestedCategory,
        brandId: input.brandId ?? null,
        projectId: input.projectId ?? null,
        author: input.author || 'Usuário',
        status,
        summary,
        extractedText,
        entities,
        detectedProducts,
        detectedBrands,
        tags,
        warnings,
        contentHash: computeContentHash(indexableText),
        version: 1,
        versions: [
          {
            version: 1,
            updatedAt: createdAt,
            summary,
            note: 'Versão inicial indexada',
            extractedTextLength: extractedText.length,
          },
        ],
        isFavorite: false,
        usageCount: 0,
        lastUsedAt: null,
        permissions: input.permissions ?? {
          visibility: input.brandId ? 'brand' : 'private',
          brandId: input.brandId ?? null,
          projectId: input.projectId ?? null,
        },
        createdAt,
        updatedAt: createdAt,
      };

      store.documents = [doc, ...store.documents];
      store.chunks = [...chunks, ...store.chunks];
      appendHistory(store, {
        type: 'document_added',
        actorUserId: userId,
        targetTitle: doc.title,
        detail: `${chunks.length} trecho(s) indexado(s) · status ${doc.status}`,
      });
      await this.saveStore(userId, store);
      await logAuditEvent(userId, 'knowledge_document_added', {
        documentId: doc.id,
        title: doc.title,
        categoryId: doc.categoryId,
        status: doc.status,
        chunksCount: chunks.length,
      });

      return doc;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro desconhecido ao processar documento.';
      const failedDoc: KnowledgeDocument = {
        id: docId,
        userId,
        title: title || input.fileName || input.sourceUrl || 'Documento com erro',
        sourceType: input.sourceType,
        sourceUrl: input.sourceUrl,
        fileName: input.fileName,
        mimeType,
        sizeBytes,
        storagePath,
        categoryId: input.categoryId,
        brandId: input.brandId ?? null,
        projectId: input.projectId ?? null,
        author: input.author || 'Usuário',
        status: 'erro',
        summary: msg,
        extractedText,
        entities: [],
        detectedProducts: [],
        detectedBrands: [],
        tags: [],
        warnings: [msg],
        contentHash: computeContentHash(title || docId),
        version: 1,
        versions: [],
        isFavorite: false,
        usageCount: 0,
        lastUsedAt: null,
        permissions: input.permissions ?? { visibility: 'private' },
        createdAt,
        updatedAt: createdAt,
      };
      store.documents = [failedDoc, ...store.documents];
      appendHistory(store, {
        type: 'error',
        actorUserId: userId,
        targetTitle: failedDoc.title,
        detail: msg,
      });
      await this.saveStore(userId, store);
      return failedDoc;
    }
  }

  async updateDocument(
    userId: string,
    documentId: string,
    patch: {
      title?: string;
      categoryId?: KnowledgeCategoryId;
      status?: KnowledgeDocumentStatus;
      isFavorite?: boolean;
      extractedText?: string;
      summary?: string;
      tags?: string[];
      permissions?: KnowledgePermissions;
      brandId?: string | null;
      projectId?: string | null;
      note?: string;
    },
  ): Promise<KnowledgeDocument | null> {
    const store = await this.loadStore(userId);
    const idx = store.documents.findIndex((d) => d.id === documentId && d.userId === userId);
    if (idx === -1) return null;

    const current = store.documents[idx];
    const updatedAt = nowIso();
    const textChanged = patch.extractedText !== undefined && patch.extractedText !== current.extractedText;
    const nextVersion = textChanged ? current.version + 1 : current.version;
    const nextText = patch.extractedText ?? current.extractedText;
    const nextTitle = patch.title?.trim() || current.title;
    const nextCategory = patch.categoryId ?? current.categoryId;
    const nextBrandId = patch.brandId !== undefined ? patch.brandId : current.brandId;
    const nextProjectId = patch.projectId !== undefined ? patch.projectId : current.projectId;
    const nextSummary = patch.summary ?? current.summary;

    const updated: KnowledgeDocument = {
      ...current,
      title: nextTitle,
      categoryId: nextCategory,
      status: patch.status ?? current.status,
      isFavorite: patch.isFavorite ?? current.isFavorite,
      extractedText: nextText,
      summary: nextSummary,
      tags: patch.tags ?? current.tags,
      brandId: nextBrandId,
      projectId: nextProjectId,
      permissions: patch.permissions ?? current.permissions,
      contentHash: textChanged ? computeContentHash(`${nextTitle}\n${nextText}`) : current.contentHash,
      version: nextVersion,
      versions: textChanged
        ? [
            {
              version: nextVersion,
              updatedAt,
              summary: nextSummary,
              note: patch.note || 'Conteúdo atualizado e reindexado',
              extractedTextLength: nextText.length,
            },
            ...current.versions,
          ].slice(0, 15)
        : current.versions,
      updatedAt,
    };

    store.documents[idx] = updated;

    if (textChanged || patch.title || patch.categoryId || patch.brandId !== undefined) {
      store.chunks = store.chunks.filter((c) => c.documentId !== documentId);
      const newChunks = chunkDocumentText({
        documentId: updated.id,
        documentTitle: updated.title,
        categoryId: updated.categoryId,
        brandId: updated.brandId,
        projectId: updated.projectId,
        text: [updated.title, updated.summary, updated.extractedText].filter(Boolean).join('\n\n'),
        updatedAt,
      });
      if (newChunks.length > 0) {
        const emb = await embeddingProvider.embedTexts(newChunks.map((c) => `${updated.title} — ${c.content}`));
        if (emb.ok) newChunks.forEach((c, i) => { c.embedding = emb.vectors[i]; });
      }
      store.chunks = [...newChunks, ...store.chunks];
    }

    appendHistory(store, {
      type: 'document_updated',
      actorUserId: userId,
      targetTitle: updated.title,
      detail: patch.note || `Atualizado (v${updated.version} · ${updated.status})`,
    });
    await this.saveStore(userId, store);
    await logAuditEvent(userId, 'knowledge_document_updated', {
      documentId: updated.id,
      version: updated.version,
      status: updated.status,
    });
    return updated;
  }

  async deleteDocument(userId: string, documentId: string): Promise<boolean> {
    const store = await this.loadStore(userId);
    const doc = store.documents.find((d) => d.id === documentId && d.userId === userId);
    if (!doc) return false;

    store.documents = store.documents.filter((d) => d.id !== documentId);
    store.chunks = store.chunks.filter((c) => c.documentId !== documentId);
    if (doc.storagePath && doc.storagePath.startsWith(`${userId}/`)) {
      await storageProvider.removeFiles([doc.storagePath]);
    }
    appendHistory(store, {
      type: 'document_deleted',
      actorUserId: userId,
      targetTitle: doc.title,
      detail: 'Documento e trechos indexados removidos permanentemente',
    });
    await this.saveStore(userId, store);
    await logAuditEvent(userId, 'knowledge_document_deleted', { documentId, title: doc.title });
    return true;
  }

  async saveProduct(
    userId: string,
    input: Omit<KnowledgeProduct, 'id' | 'userId' | 'usageCount' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      imageUpload?: { name: string; mimeType: string; base64: string };
    },
  ): Promise<KnowledgeProduct> {
    const store = await this.loadStore(userId);
    const now = nowIso();
    const existing = input.id ? store.products.find((p) => p.id === input.id && p.userId === userId) : null;
    const id = existing?.id ?? crypto.randomUUID();

    const images = [...(input.images ?? [])];
    if (input.imageUpload?.base64) {
      const cleanB64 = input.imageUpload.base64.includes(',')
        ? input.imageUpload.base64.split(',')[1] ?? ''
        : input.imageUpload.base64;
      const buf = Buffer.from(cleanB64, 'base64');
      const path = FILE_PATH(userId, `product-${id}`, input.imageUpload.name);
      await storageProvider.uploadBinary(path, new Uint8Array(buf), input.imageUpload.mimeType || 'image/jpeg');
      images.unshift({ path, name: input.imageUpload.name });
    }

    const product: KnowledgeProduct = {
      id,
      userId,
      name: input.name.trim(),
      images,
      videos: input.videos ?? [],
      description: input.description ?? '',
      benefits: input.benefits ?? [],
      features: input.features ?? [],
      price: input.price ?? '',
      audience: input.audience ?? '',
      differentials: input.differentials ?? [],
      category: input.category ?? '',
      brandId: input.brandId ?? null,
      forbiddenWords: input.forbiddenWords ?? [],
      requiredWords: input.requiredWords ?? [],
      visualInstructions: input.visualInstructions ?? '',
      buyUrl: input.buyUrl ?? '',
      stock: input.stock,
      technicalInfo: input.technicalInfo ?? '',
      communicationRestrictions: input.communicationRestrictions ?? '',
      usageCount: existing?.usageCount ?? 0,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    store.products = existing
      ? store.products.map((p) => (p.id === id ? product : p))
      : [product, ...store.products];

    // Index product summary into chunks so semantic search also finds products directly!
    const productDocId = `product-card-${id}`;
    const productText = [
      `Produto: ${product.name}`,
      product.category ? `Categoria: ${product.category}` : '',
      product.price ? `Preço: ${product.price}` : '',
      product.description,
      product.benefits.length ? `Benefícios: ${product.benefits.join(', ')}` : '',
      product.features.length ? `Características: ${product.features.join(', ')}` : '',
      product.differentials.length ? `Diferenciais: ${product.differentials.join(', ')}` : '',
      product.audience ? `Público: ${product.audience}` : '',
      product.technicalInfo ? `Informações técnicas: ${product.technicalInfo}` : '',
      product.visualInstructions ? `Instruções visuais: ${product.visualInstructions}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    store.chunks = store.chunks.filter((c) => c.documentId !== productDocId);
    const prodChunks = chunkDocumentText({
      documentId: productDocId,
      documentTitle: `Produto · ${product.name}`,
      categoryId: 'produtos',
      brandId: product.brandId,
      text: productText,
      updatedAt: now,
    });
    if (prodChunks.length > 0) {
      const emb = await embeddingProvider.embedTexts(prodChunks.map((c) => c.content));
      if (emb.ok) prodChunks.forEach((c, i) => { c.embedding = emb.vectors[i]; });
      store.chunks = [...prodChunks, ...store.chunks];
    }

    appendHistory(store, {
      type: 'product_saved',
      actorUserId: userId,
      targetTitle: product.name,
      detail: existing ? 'Ficha de produto atualizada e indexada' : 'Novo produto salvo na Biblioteca',
    });
    await this.saveStore(userId, store);
    await logAuditEvent(userId, 'knowledge_product_saved', { productId: product.id, name: product.name });
    return product;
  }

  async deleteProduct(userId: string, productId: string): Promise<boolean> {
    const store = await this.loadStore(userId);
    const target = store.products.find((p) => p.id === productId && p.userId === userId);
    if (!target) return false;
    store.products = store.products.filter((p) => p.id !== productId);
    store.chunks = store.chunks.filter((c) => c.documentId !== `product-card-${productId}`);
    await this.saveStore(userId, store);
    return true;
  }

  async saveBrand(
    userId: string,
    input: Omit<KnowledgeBrand, 'id' | 'userId' | 'usageCount' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      logoUpload?: { name: string; mimeType: string; base64: string };
    },
  ): Promise<KnowledgeBrand> {
    const store = await this.loadStore(userId);
    const now = nowIso();
    const existing = input.id ? store.brands.find((b) => b.id === input.id && b.userId === userId) : null;
    const id = existing?.id ?? crypto.randomUUID();
    const brandProjectId = input.brandProjectId === undefined ? existing?.brandProjectId ?? null : input.brandProjectId;
    if (brandProjectId) {
      const { getServerBrandRepository } = await import('@/lib/brand-launch/supabase-repository.server');
      const project = await getServerBrandRepository().getProject(userId, brandProjectId);
      if (!project || project.userId !== userId) throw new Error('Projeto do Brand Studio não encontrado.');
      if (store.brands.some(b => b.userId === userId && b.id !== id && b.brandProjectId === brandProjectId))
        throw new Error('Este projeto já está vinculado a outra marca na Biblioteca.');
    }

    let logoPath = input.logoPath ?? existing?.logoPath ?? null;
    if (input.logoUpload?.base64) {
      const cleanB64 = input.logoUpload.base64.includes(',')
        ? input.logoUpload.base64.split(',')[1] ?? ''
        : input.logoUpload.base64;
      const buf = Buffer.from(cleanB64, 'base64');
      logoPath = FILE_PATH(userId, `brand-${id}`, input.logoUpload.name);
      await storageProvider.uploadBinary(logoPath, new Uint8Array(buf), input.logoUpload.mimeType || 'image/png');
    }

    const brand: KnowledgeBrand = {
      id,
      userId,
      brandProjectId,
      name: input.name.trim(),
      logoPath,
      logoUrl: input.logoUrl ?? existing?.logoUrl ?? null,
      colors: input.colors ?? [],
      fonts: input.fonts ?? [],
      slogan: input.slogan ?? '',
      positioning: input.positioning ?? '',
      mission: input.mission ?? '',
      values: input.values ?? [],
      audience: input.audience ?? '',
      toneOfVoice: input.toneOfVoice ?? '',
      preferredWords: input.preferredWords ?? [],
      forbiddenWords: input.forbiddenWords ?? [],
      communicationExamples: input.communicationExamples ?? [],
      visualRules: input.visualRules ?? '',
      legalRules: input.legalRules ?? '',
      defaultCta: input.defaultCta ?? '',
      officialChannels: input.officialChannels ?? [],
      usageCount: existing?.usageCount ?? 0,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    store.brands = existing
      ? store.brands.map((b) => (b.id === id ? brand : b))
      : [brand, ...store.brands];

    appendHistory(store, {
      type: 'brand_saved',
      actorUserId: userId,
      targetTitle: brand.name,
      detail: existing ? 'Identidade da marca atualizada' : 'Nova marca cadastrada na Biblioteca',
    });
    await this.saveStore(userId, store);
    await logAuditEvent(userId, 'knowledge_brand_saved', { brandId: brand.id, name: brand.name });
    return brand;
  }

  async deleteBrand(userId: string, brandId: string): Promise<boolean> {
    const store = await this.loadStore(userId);
    const exists = store.brands.some((b) => b.id === brandId && b.userId === userId);
    if (!exists) return false;
    store.brands = store.brands.filter((b) => b.id !== brandId);
    await this.saveStore(userId, store);
    return true;
  }

  async addCustomCategory(userId: string, label: string, description: string): Promise<KnowledgeCategory> {
    const store = await this.loadStore(userId);
    const slug = label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const cat: KnowledgeCategory = {
      id: `custom_${slug || crypto.randomUUID().slice(0, 6)}`,
      label: label.trim(),
      description: description.trim() || 'Categoria personalizada',
      isCustom: true,
    };
    store.customCategories = [...store.customCategories.filter((c) => c.id !== cat.id), cat];
    await this.saveStore(userId, store);
    return cat;
  }

  async queryKnowledge(
    userId: string,
    params: {
      query: string;
      brandId?: string | null;
      productId?: string | null;
      projectId?: string | null;
      categoryId?: KnowledgeCategoryId | null;
      agentName?: string;
      agentId?: string | null;
      topK?: number;
      recordUsage?: boolean;
      strictScope?: boolean;
      useEmbeddings?: boolean;
      includeProjectMemory?: boolean;
    },
  ): Promise<KnowledgeRetrievalResult> {
    const store = await this.loadStore(userId);
    let queryEmbedding: number[] | undefined;

    if (params.useEmbeddings !== false && params.query.trim() && store.chunks.some((c) => c.embedding && c.embedding.length > 0)) {
      const emb = await embeddingProvider.embedTexts([params.query.trim()]);
      if (emb.ok && emb.vectors[0]?.length) {
        queryEmbedding = emb.vectors[0];
      }
    }

    // A Brand Studio project links to a library record only by an explicit saved association.
    const linked = params.projectId && params.strictScope
      ? store.brands.filter(b => b.userId === userId && b.brandProjectId === params.projectId)
      : [];
    const effectiveBrandId = params.brandId ?? (linked.length === 1 ? linked[0].id : undefined);
    const result = retrieveKnowledgeFromStore(store, {
      userId,
      query: params.query,
      queryEmbedding,
      brandId: effectiveBrandId,
      productId: params.productId,
      projectId: params.projectId,
      categoryId: params.categoryId,
      agentId: params.agentId,
      topK: params.topK ?? 6,
      strictScope: params.strictScope,
    });

    if (params.recordUsage !== false) {
      const now = nowIso();
      const citedDocIds = new Set(result.sources.map((s) => s.documentId));
      let touched = false;
      for (const doc of store.documents) {
        if (citedDocIds.has(doc.id)) {
          doc.usageCount += 1;
          doc.lastUsedAt = now;
          touched = true;
        }
      }
      if (result.matchedBrand) {
        const b = store.brands.find((item) => item.id === result.matchedBrand?.id);
        if (b) {
          b.usageCount += 1;
          touched = true;
        }
      }
      if (result.matchedProduct) {
        const p = store.products.find((item) => item.id === result.matchedProduct?.id);
        if (p) {
          p.usageCount += 1;
          touched = true;
        }
      }
      appendHistory(store, {
        type: 'rag_query',
        actorUserId: userId,
        agentName: params.agentName || 'ClauThor RAG',
        targetTitle: params.query.slice(0, 80) || 'Consulta à Biblioteca',
        detail: result.found
          ? `${result.sources.length} fonte(s) consultada(s)`
          : 'Nenhuma informação correspondente na biblioteca',
        sourcesCount: result.sources.length,
      });
      if (touched || store.history.length > 0) {
        await this.saveStore(userId, store);
      }
      await logAuditEvent(userId, 'knowledge_rag_query', {
        agentName: params.agentName || 'ClauThor RAG',
        queryPreview: params.query.slice(0, 120),
        found: result.found,
        sourcesCount: result.sources.length,
      });
    }

    if (params.includeProjectMemory && params.strictScope && params.projectId) {
      result.projectMemoryNotes = selectProjectMemoryNotes(store, userId, params.projectId);
    }
    return result;
  }
}

export const clauthorKnowledgeService = new ClauThorKnowledgeService();

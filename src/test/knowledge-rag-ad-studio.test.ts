import { describe, expect, it } from 'vitest';
import {
  canAccessDocument,
  chunkDocumentText,
  computeContentHash,
  cosineSimilarity,
  findDuplicateDocumentIds,
  isDocumentOutdated,
  retrieveKnowledgeFromStore,
} from '@/lib/knowledge/rag-engine';
import {
  DEFAULT_KNOWLEDGE_CATEGORIES,
  NOT_FOUND_IN_LIBRARY_MESSAGE,
  type KnowledgeDocument,
  type KnowledgeStore,
} from '@/lib/knowledge/types';
import {
  AD_FORMATS,
  AD_STUDIO_AGENTS,
  BUILTIN_AD_PRESETS,
  type AdBriefing,
} from '@/lib/ad-studio/types';
import { evaluateAdQuality } from '@/lib/ad-studio/ad-creative-service.server';

function makeDoc(overrides: Partial<KnowledgeDocument> = {}): KnowledgeDocument {
  const now = new Date().toISOString();
  const extractedText =
    overrides.extractedText ??
    'O Sérum Lumina possui ácido hialurônico triplo e vitamina C estabilizada. Preço oficial: R$ 149,90. Não usar em pele lesionada.';
  return {
    id: overrides.id ?? 'doc-1',
    userId: overrides.userId ?? 'user-a',
    title: overrides.title ?? 'Manual do Sérum Lumina',
    categoryId: overrides.categoryId ?? 'produtos',
    sourceType: overrides.sourceType ?? 'text',
    mimeType: overrides.mimeType ?? 'text/plain',
    sizeBytes: overrides.sizeBytes ?? extractedText.length,
    status: overrides.status ?? 'processado',
    summary: overrides.summary ?? 'Guia oficial do Sérum Lumina com ácido hialurônico.',
    extractedText,
    entities: overrides.entities ?? ['Sérum Lumina', 'R$ 149,90'],
    detectedProducts: overrides.detectedProducts ?? ['Sérum Lumina'],
    detectedBrands: overrides.detectedBrands ?? ['Lumina Lab'],
    tags: overrides.tags ?? ['serum', 'skincare', 'lumina'],
    warnings: overrides.warnings ?? [],
    contentHash: overrides.contentHash ?? computeContentHash(extractedText),
    permissions: overrides.permissions ?? { visibility: 'private' },
    brandId: overrides.brandId ?? null,
    projectId: overrides.projectId ?? null,
    usageCount: overrides.usageCount ?? 0,
    isFavorite: overrides.isFavorite ?? false,
    version: overrides.version ?? 1,
    versions: overrides.versions ?? [],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides,
  };
}

describe('Biblioteca de Conhecimento — RAG Engine', () => {
  it('provides all 19 default knowledge categories', () => {
    expect(DEFAULT_KNOWLEDGE_CATEGORIES.length).toBeGreaterThanOrEqual(19);
    expect(DEFAULT_KNOWLEDGE_CATEGORIES.map((c) => c.id)).toContain('produtos');
    expect(DEFAULT_KNOWLEDGE_CATEGORIES.map((c) => c.id)).toContain('identidade_visual');
    expect(DEFAULT_KNOWLEDGE_CATEGORIES.map((c) => c.id)).toContain('regras_restricoes');
  });

  it('chunks long text with overlap and preserves meaningful content', () => {
    const longText = Array.from(
      { length: 12 },
      (_, i) => `Parágrafo ${i + 1}: benefícios reais do produto número ${i + 1}. `.repeat(6),
    ).join('\n\n');
    const chunks = chunkDocumentText({
      documentId: 'doc-long',
      documentTitle: 'Manual Completo',
      categoryId: 'produtos',
      text: longText,
      updatedAt: new Date().toISOString(),
      maxChunkChars: 300,
      overlapChars: 60,
    });
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].content).toContain('Parágrafo 1');
    expect(chunks[chunks.length - 1].content).toContain('Parágrafo 12');
  });

  it('computes cosine similarity accurately', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([], [])).toBe(0);
  });

  it('enforces document visibility permissions across users, brands, and agents', () => {
    const privateDoc = makeDoc({ userId: 'user-a', permissions: { visibility: 'private' } });
    expect(canAccessDocument(privateDoc, { userId: 'user-a' })).toBe(true);
    expect(canAccessDocument(privateDoc, { userId: 'user-b' })).toBe(false);

    const brandDoc = makeDoc({
      userId: 'user-a',
      brandId: 'brand-1',
      permissions: { visibility: 'brand', brandId: 'brand-1' },
    });
    expect(canAccessDocument(brandDoc, { userId: 'user-a', brandId: 'brand-1' })).toBe(true);
    expect(canAccessDocument(brandDoc, { userId: 'user-a', brandId: 'brand-2' })).toBe(false);

    const agentDoc = makeDoc({
      userId: 'user-a',
      permissions: { visibility: 'agents', allowedAgents: ['ad-studio'] },
    });
    expect(canAccessDocument(agentDoc, { userId: 'user-a', agentId: 'ad-studio' })).toBe(true);
    expect(canAccessDocument(agentDoc, { userId: 'user-a', agentId: 'squad-juridico' })).toBe(false);
  });

  it('fails closed when brand, project or agent scope is missing', () => {
    expect(canAccessDocument(makeDoc({ permissions: { visibility: 'brand', brandId: 'brand-a' } }), { userId: 'user-a' })).toBe(false);
    expect(canAccessDocument(makeDoc({ permissions: { visibility: 'project', projectId: 'project-a' } }), { userId: 'user-a' })).toBe(false);
    expect(canAccessDocument(makeDoc({ permissions: { visibility: 'agents', allowedAgents: ['general-chat'] } }), { userId: 'user-a' })).toBe(false);
    expect(canAccessDocument(makeDoc({ permissions: { visibility: 'brand' } }), { userId: 'user-a', brandId: 'brand-a' })).toBe(false);
    expect(canAccessDocument(makeDoc({ brandId: 'brand-b' }), { userId: 'user-a', strictScope: true, brandId: 'brand-a' })).toBe(false);
    expect(canAccessDocument(makeDoc({ projectId: 'project-b' }), { userId: 'user-a', strictScope: true, projectId: 'project-a' })).toBe(false);
    expect(canAccessDocument(makeDoc(), { userId: 'user-a', strictScope: true, projectId: 'project-a' })).toBe(true);
  });

  it('retrieves only the selected project and shared unscoped documents in strict chat mode', () => {
    const documents = [
      makeDoc({id:'a', title:'Café próprio', projectId:'a', extractedText:'Café preço oito reais'}),
      makeDoc({id:'b', title:'Café outra empresa', projectId:'b', extractedText:'Café preço vinte reais'}),
      makeDoc({id:'shared', title:'Manual geral', extractedText:'Café sempre fresco'}),
    ];
    const chunks = documents.flatMap(doc => chunkDocumentText({
      documentId:doc.id, documentTitle:doc.title, categoryId:doc.categoryId, projectId:doc.projectId,
      text:doc.extractedText, updatedAt:doc.updatedAt,
    }));
    const store: KnowledgeStore = {version:1,customCategories:[],documents,chunks,products:[],brands:[],history:[]};
    const result = retrieveKnowledgeFromStore(store,{userId:'user-a',query:'Café preço',projectId:'a',strictScope:true});
    expect(result.sources.map(source=>source.documentId)).toContain('a');
    expect(result.sources.map(source=>source.documentId)).not.toContain('b');
    expect(result.compiledContext).not.toContain('vinte reais');
  });

  it('returns anti-hallucination message when no matching knowledge exists', () => {
    const emptyStore: KnowledgeStore = {
      version: 1,
      customCategories: [],
      documents: [],
      chunks: [],
      products: [],
      brands: [],
      history: [],
    };
    const result = retrieveKnowledgeFromStore(emptyStore, {
      userId: 'user-a',
      query: 'Qual a política de devolução do produto X?',
    });
    expect(result.found).toBe(false);
    expect(result.message).toBe(NOT_FOUND_IN_LIBRARY_MESSAGE);
    expect(result.sources).toHaveLength(0);
    expect(result.gaps.length).toBeGreaterThan(0);
  });

  it('retrieves relevant sources and detects conflicting prices across documents', () => {
    const doc1 = makeDoc({
      id: 'doc-price-1',
      title: 'Tabela de Preços Antiga',
      extractedText: 'Sérum Lumina 30ml preço oficial R$ 149,90 na loja online.',
    });
    const doc2 = makeDoc({
      id: 'doc-price-2',
      title: 'Oferta Campanha Atual',
      extractedText: 'Sérum Lumina 30ml preço promocional R$ 119,90 por tempo limitado.',
    });
    const now = new Date().toISOString();
    const store: KnowledgeStore = {
      version: 1,
      customCategories: [],
      documents: [doc1, doc2],
      chunks: [
        {
          id: 'c1',
          documentId: doc1.id,
          documentTitle: doc1.title,
          categoryId: doc1.categoryId,
          index: 0,
          sectionLabel: 'Seção 1',
          content: doc1.extractedText,
          keywords: ['serum', 'lumina', 'preco'],
          embedding: [0.9, 0.1],
          updatedAt: now,
        },
        {
          id: 'c2',
          documentId: doc2.id,
          documentTitle: doc2.title,
          categoryId: doc2.categoryId,
          index: 0,
          sectionLabel: 'Seção 1',
          content: doc2.extractedText,
          keywords: ['serum', 'lumina', 'preco'],
          embedding: [0.88, 0.12],
          updatedAt: now,
        },
      ],
      products: [],
      brands: [],
      history: [],
    };

    const result = retrieveKnowledgeFromStore(store, {
      userId: 'user-a',
      query: 'Qual o preço do Sérum Lumina?',
      queryEmbedding: [0.9, 0.1],
    });

    expect(result.found).toBe(true);
    expect(result.sources.length).toBe(2);
    expect(result.conflicts.some((c) => c.toLowerCase().includes('preço') || c.toLowerCase().includes('conflit'))).toBe(true);
  });

  it('detects outdated and duplicate documents accurately', () => {
    const oldDate = new Date(Date.now() - 220 * 24 * 60 * 60 * 1000).toISOString();
    const docOld = makeDoc({ id: 'old-1', title: 'Guia Antigo', extractedText: 'Texto antigo único', updatedAt: oldDate });
    const docDup1 = makeDoc({ id: 'dup-1', title: 'Guia Oficial', extractedText: 'Conteúdo idêntico do produto A.' });
    const docDup2 = makeDoc({ id: 'dup-2', title: 'Guia Oficial', extractedText: 'Conteúdo idêntico do produto A.' });

    expect(isDocumentOutdated(docOld)).toBe(true);
    const dups = findDuplicateDocumentIds([docOld, docDup1, docDup2]);
    expect(dups.has('dup-1')).toBe(true);
    expect(dups.has('dup-2')).toBe(true);
    expect(dups.has('old-1')).toBe(false);
  });
});

describe('Vídeo Publicitário — Presets, Formatos, Agentes e Controle de Qualidade', () => {
  it('registers all 15 required built-in presets led by Cinemático Neon Azul — Alta Energia', () => {
    expect(BUILTIN_AD_PRESETS).toHaveLength(15);
    const neonPreset = BUILTIN_AD_PRESETS[0];
    expect(neonPreset.name).toBe('Cinemático Neon Azul — Alta Energia');
    expect(neonPreset.defaultFormat).toBe('reels');
    expect(neonPreset.defaultDuration).toBe(10);
    expect(neonPreset.isReferencePreset).toBe(true);
    expect(neonPreset.cameraStyle).toMatch(/FPV/i);
  });

  it('exposes all 8 delivery formats with safe-area metrics and all 8 specialized agents', () => {
    expect(AD_FORMATS).toHaveLength(8);
    expect(AD_FORMATS.map((f) => f.id)).toEqual(
      expect.arrayContaining(['reels', 'stories', 'tiktok', 'feed_vertical', 'feed_square', 'youtube_horizontal', 'youtube_shorts', 'custom']),
    );
    expect(AD_STUDIO_AGENTS).toHaveLength(8);
  });

  it('blocks briefing in Quality Control when forbidden words are present and approves compliant briefings', () => {
    const baseBriefing: AdBriefing = {
      adName: 'Campanha Sérum Lumina',
      productName: 'Sérum Lumina',
      brandName: 'Lumina Lab',
      targetAudience: 'Mulheres de 25 a 40 anos',
      objective: 'vender',
      concept: 'Brilho real em 10 segundos',
      mainPromise: 'Hidratação intensa com ácido hialurônico triplo',
      visualStyle: 'Cinemático Neon Azul — Alta Energia',
      formatId: 'reels',
      durationSeconds: 10,
      productionModes: ['somente o produto', 'estilo cinematográfico'],
      hook: 'Sua pele merece luminosidade real hoje',
      script: 'Cena 1: produto em destaque. Cena 2: textura cristalina.',
      voiceover: 'Descubra o Sérum Lumina com ácido hialurônico triplo.',
      onScreenTexts: ['Hidratação real', 'Garanta o seu'],
      cta: 'Compre agora com frete grátis',
      storyboard: [
        {
          sceneNumber: 1,
          durationSeconds: 5,
          title: 'Gancho',
          action: 'Voo FPV até o frasco original',
          framing: 'Close-up',
          cameraMovement: 'FPV rápido',
          lighting: 'Azul neon + âmbar',
          composition: 'Centralizado',
          onScreenText: 'Hidratação real',
          audioCue: 'Whoosh + beat',
          transition: 'Speed ramp',
          productPresence: 'Frasco original intacto',
        },
        {
          sceneNumber: 2,
          durationSeconds: 5,
          title: 'Fechamento CTA',
          action: 'Orbit no produto com logo oficial',
          framing: 'Hero shot',
          cameraMovement: 'Órbita suave',
          lighting: 'Estúdio premium',
          composition: 'Regra dos terços',
          onScreenText: 'Garanta o seu',
          audioCue: 'Sub-bass + locução CTA',
          transition: 'Corte limpo',
          productPresence: 'Produto completo nítido',
        },
      ],
      audio: {
        voiceoverStyle: 'Confiante',
        voiceProfile: 'Feminina natural',
        accent: 'pt-BR neutro',
        musicStyle: 'Eletrônica cinematográfica',
        soundEffects: ['Whoosh'],
        syncNotes: 'Sincronizar beat com reveal',
        musicIntensity: '-18 dB durante voz',
      },
      avatarDescription: '',
      referencesUsed: ['Preset: Cinemático Neon Azul — Alta Energia'],
      videoPrompts: [
        'Cinematic 9:16 commercial showcasing the exact physical product preserving original packaging, colors and printed label.',
      ],
      productAnalysis: {
        productType: 'Cosmético',
        category: 'Skincare',
        visualFeatures: ['Frasco vidro'],
        apparentBenefits: ['Hidratação'],
        differentials: ['Ácido hialurônico triplo'],
        packagingDetails: 'Preservar rótulo original',
        dominantColors: ['#0ea5e9'],
        likelyAudience: 'Mulheres 25-40',
        usageContext: 'Rotina facial',
        interpretationRisks: ['Não distorcer rótulo'],
      },
      strategy: {
        targetAudience: 'Mulheres 25-40',
        persona: 'Mariana, 32',
        pains: ['Pele opaca'],
        desires: ['Pele radiante'],
        objections: ['Textura oleosa'],
        awarenessStage: 'Consideração',
        mainPromise: 'Hidratação sem oleosidade',
        positioning: 'Dermocosmético premium',
        campaignObjective: 'vender',
        salesArgument: 'Fórmula limpa de rápida absorção',
      },
      creativeDirection: {
        visualStyle: 'Cinemático Neon Azul — Alta Energia',
        atmosphere: 'Alta energia',
        palette: ['#0ea5e9', '#f59e0b'],
        lighting: 'Azul neon + luzes quentes',
        cameraMovements: 'FPV',
        lenses: '24mm / 50mm',
        framing: 'Reels 9:16',
        setting: 'Estúdio futurista',
        editingRhythm: 'Rápido',
        cinematicLanguage: 'Comercial premium',
      },
      quality: { score: 0, status: 'aprovado', summary: '', checks: [] },
    };

    const approved = evaluateAdQuality(baseBriefing, {
      forbiddenWords: ['milagre', 'cura'],
      requiredWords: ['Sérum Lumina'],
    });
    expect(approved.status).toBe('aprovado');
    expect(approved.score).toBe(100);

    const blocked = evaluateAdQuality(
      { ...baseBriefing, hook: 'Um milagre instantâneo para sua pele!' },
      { forbiddenWords: ['milagre'], requiredWords: ['Sérum Lumina'] },
    );
    expect(blocked.status).toBe('bloqueado');
    expect(blocked.checks.find((c) => c.key === 'brand_compliance')?.passed).toBe(false);
  });
});

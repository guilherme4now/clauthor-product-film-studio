import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Film,
  FolderPlus,
  Globe,
  Grid2x2,
  History,
  List,
  LoaderCircle,
  Lock,
  Package,
  Plus,
  Search,
  Shield,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  addCustomKnowledgeCategory,
  deleteKnowledgeBrand,
  deleteKnowledgeDocument,
  deleteKnowledgeProduct,
  getKnowledgeWorkspace,
  ingestKnowledgeDocument,
  queryKnowledgeBase,
  saveKnowledgeBrand,
  saveKnowledgeProduct,
  updateKnowledgeDocument,
} from '@/lib/knowledge/knowledge.functions';
import { findDuplicateDocumentIds, isDocumentOutdated } from '@/lib/knowledge/rag-engine';
import {
  KNOWLEDGE_STATUS_LABEL,
  type KnowledgeBrand,
  type KnowledgeCategory,
  type KnowledgeDocument,
  type KnowledgeHistoryEvent,
  type KnowledgeProduct,
  type KnowledgeRetrievalResult,
  type KnowledgeVisibility,
} from '@/lib/knowledge/types';

type LibraryTab = 'documents' | 'products' | 'brands' | 'rag' | 'insights';
type DocFilter = 'all' | 'favorites' | 'recent' | 'most_used' | 'errors' | 'outdated' | 'duplicates' | 'archived';
type AddMode = 'upload' | 'url' | 'text' | 'form';

const VISIBILITY_LABELS: Record<KnowledgeVisibility, string> = {
  private: 'Privado (somente eu)',
  team: 'Compartilhado com a equipe',
  brand: 'Disponível para uma marca',
  project: 'Somente um projeto',
  agents: 'Agentes específicos',
};

function splitList(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}

export function KnowledgeLibraryPanel({
  onCreateAdWithProduct,
}: {
  onCreateAdWithProduct?: (productId: string, brandId?: string | null) => void;
}) {
  const fetchWorkspace = useServerFn(getKnowledgeWorkspace);
  const runIngest = useServerFn(ingestKnowledgeDocument);
  const runUpdateDoc = useServerFn(updateKnowledgeDocument);
  const runDeleteDoc = useServerFn(deleteKnowledgeDocument);
  const runSaveProduct = useServerFn(saveKnowledgeProduct);
  const runDeleteProduct = useServerFn(deleteKnowledgeProduct);
  const runSaveBrand = useServerFn(saveKnowledgeBrand);
  const runDeleteBrand = useServerFn(deleteKnowledgeBrand);
  const runAddCategory = useServerFn(addCustomKnowledgeCategory);
  const runRagQuery = useServerFn(queryKnowledgeBase);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [tab, setTab] = useState<LibraryTab>('documents');

  const [categories, setCategories] = useState<KnowledgeCategory[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [products, setProducts] = useState<KnowledgeProduct[]>([]);
  const [brands, setBrands] = useState<KnowledgeBrand[]>([]);
  const [history, setHistory] = useState<KnowledgeHistoryEvent[]>([]);
  const [mostUsed, setMostUsed] = useState<KnowledgeDocument[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [stats, setStats] = useState({ totalDocuments: 0, totalChunks: 0, totalProducts: 0, totalBrands: 0, erroredDocuments: 0 });

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [docFilter, setDocFilter] = useState<DocFilter>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedDoc, setSelectedDoc] = useState<KnowledgeDocument | null>(null);
  const [editDocText, setEditDocText] = useState('');
  const [editDocVisibility, setEditDocVisibility] = useState<KnowledgeVisibility>('private');
  const [editDocBrandId, setEditDocBrandId] = useState<string>('');

  // Add knowledge state
  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddMode>('upload');
  const [dragOver, setDragOver] = useState(false);
  const [addTitle, setAddTitle] = useState('');
  const [addCategory, setAddCategory] = useState('minha_empresa');
  const [addBrandId, setAddBrandId] = useState('');
  const [addVisibility, setAddVisibility] = useState<KnowledgeVisibility>('private');
  const [addUrl, setAddUrl] = useState('');
  const [addText, setAddText] = useState('');
  const [formTopic, setFormTopic] = useState('');
  const [formFacts, setFormFacts] = useState('');
  const [formRules, setFormRules] = useState('');

  // Custom category modal state
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Product editor state (all 18 requested fields)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('');
  const [prodBrandId, setProdBrandId] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [prodBuyUrl, setProdBuyUrl] = useState('');
  const [prodAudience, setProdAudience] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodBenefits, setProdBenefits] = useState('');
  const [prodFeatures, setProdFeatures] = useState('');
  const [prodDifferentials, setProdDifferentials] = useState('');
  const [prodRequired, setProdRequired] = useState('');
  const [prodForbidden, setProdForbidden] = useState('');
  const [prodVisual, setProdVisual] = useState('');
  const [prodTechnical, setProdTechnical] = useState('');
  const [prodRestrictions, setProdRestrictions] = useState('');
  const [prodImageUpload, setProdImageUpload] = useState<{ name: string; mimeType: string; base64: string } | undefined>();

  // Brand editor state (all 17 requested fields)
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [brandFormOpen, setBrandFormOpen] = useState(false);
  const [brandName, setBrandName] = useState('');
  const [brandSlogan, setBrandSlogan] = useState('');
  const [brandColors, setBrandColors] = useState('#e11d48, #09090b, #ffffff');
  const [brandFonts, setBrandFonts] = useState('Sora, Inter');
  const [brandPositioning, setBrandPositioning] = useState('');
  const [brandMission, setBrandMission] = useState('');
  const [brandValues, setBrandValues] = useState('');
  const [brandAudience, setBrandAudience] = useState('');
  const [brandTone, setBrandTone] = useState('');
  const [brandPreferred, setBrandPreferred] = useState('');
  const [brandForbidden, setBrandForbidden] = useState('');
  const [brandExamples, setBrandExamples] = useState('');
  const [brandVisualRules, setBrandVisualRules] = useState('');
  const [brandLegalRules, setBrandLegalRules] = useState('');
  const [brandDefaultCta, setBrandDefaultCta] = useState('');
  const [brandChannels, setBrandChannels] = useState('');
  const [brandLogoUpload, setBrandLogoUpload] = useState<{ name: string; mimeType: string; base64: string } | undefined>();

  // RAG Search Console state
  const [ragInput, setRagInput] = useState('');
  const [ragBrandFilter, setRagBrandFilter] = useState('');
  const [ragCategoryFilter, setRagCategoryFilter] = useState('');
  const [ragLoading, setRagLoading] = useState(false);
  const [ragResult, setRagResult] = useState<KnowledgeRetrievalResult | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const ws = await fetchWorkspace();
      setCategories(ws.categories);
      setDocuments(ws.documents);
      setProducts(ws.products);
      setBrands(ws.brands);
      setHistory(ws.history);
      setMostUsed(ws.mostUsed);
      setSignedUrls(ws.signedUrls);
      setStats(ws.stats);
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível carregar sua Biblioteca de Conhecimento.' });
    } finally {
      setLoading(false);
    }
  }, [fetchWorkspace]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const duplicateIds = useMemo(() => findDuplicateDocumentIds(documents), [documents]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = documents.filter((doc) => {
      if (docFilter === 'archived') return doc.status === 'arquivado';
      if (doc.status === 'arquivado') return false;
      if (selectedCategory !== 'all' && doc.categoryId !== selectedCategory) return false;
      if (docFilter === 'favorites' && !doc.isFavorite) return false;
      if (docFilter === 'errors' && doc.status !== 'erro' && doc.status !== 'parcialmente_processado') return false;
      if (docFilter === 'outdated' && !isDocumentOutdated(doc)) return false;
      if (docFilter === 'duplicates' && !duplicateIds.has(doc.id)) return false;
      if (q) {
        const hay = `${doc.title} ${doc.summary} ${doc.tags.join(' ')} ${doc.entities.join(' ')} ${doc.extractedText.slice(0, 800)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (docFilter === 'most_used') {
      list = [...list].sort((a, b) => b.usageCount - a.usageCount);
    } else if (docFilter === 'recent') {
      list = [...list].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    }
    return list;
  }, [documents, docFilter, selectedCategory, searchQuery, duplicateIds]);

  const handleUploadFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setNotice(null);
    let processedCount = 0;
    try {
      for (const file of Array.from(files).slice(0, 5)) {
        const base64 = await readFileAsBase64(file);
        await runIngest({
          data: {
            title: addTitle.trim() || file.name,
            sourceType: 'upload',
            categoryId: addCategory,
            brandId: addBrandId || null,
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            fileBase64: base64,
            permissions: {
              visibility: addVisibility,
              brandId: addBrandId || null,
            },
          },
        });
        processedCount += 1;
      }
      setNotice({ type: 'success', text: `${processedCount} arquivo(s) enviado(s), analisado(s) e indexado(s) para os agentes.` });
      setAddTitle('');
      setAddOpen(false);
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao processar arquivo.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAdd = async () => {
    setBusy(true);
    setNotice(null);
    try {
      if (addMode === 'url') {
        if (!addUrl.trim()) return;
        await runIngest({
          data: {
            title: addTitle.trim() || undefined,
            sourceType: 'url',
            sourceUrl: addUrl.trim(),
            categoryId: addCategory,
            brandId: addBrandId || null,
            permissions: { visibility: addVisibility, brandId: addBrandId || null },
          },
        });
        setAddUrl('');
      } else if (addMode === 'text') {
        if (!addText.trim()) return;
        await runIngest({
          data: {
            title: addTitle.trim() || 'Nota de Conhecimento',
            sourceType: 'text',
            rawText: addText.trim(),
            categoryId: addCategory,
            brandId: addBrandId || null,
            permissions: { visibility: addVisibility, brandId: addBrandId || null },
          },
        });
        setAddText('');
      } else if (addMode === 'form') {
        const compiled = [
          formTopic ? `# ${formTopic}` : '',
          formFacts ? `## Informações oficiais\n${formFacts}` : '',
          formRules ? `## Regras e restrições\n${formRules}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');
        if (!compiled) return;
        await runIngest({
          data: {
            title: addTitle.trim() || formTopic || 'Registro estruturado',
            sourceType: 'form',
            rawText: compiled,
            categoryId: addCategory,
            brandId: addBrandId || null,
            permissions: { visibility: addVisibility, brandId: addBrandId || null },
          },
        });
        setFormTopic('');
        setFormFacts('');
        setFormRules('');
      }
      setAddTitle('');
      setAddOpen(false);
      setNotice({ type: 'success', text: 'Conhecimento salvo e indexado com embeddings semânticos.' });
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Falha ao adicionar conhecimento.' });
    } finally {
      setBusy(false);
    }
  };

  const openInspector = (doc: KnowledgeDocument) => {
    setSelectedDoc(doc);
    setEditDocText(doc.extractedText);
    setEditDocVisibility(doc.permissions.visibility);
    setEditDocBrandId(doc.brandId ?? '');
  };

  const handleSaveDocEdits = async () => {
    if (!selectedDoc) return;
    setBusy(true);
    try {
      const updated = await runUpdateDoc({
        data: {
          documentId: selectedDoc.id,
          extractedText: editDocText,
          brandId: editDocBrandId || null,
          permissions: {
            ...selectedDoc.permissions,
            visibility: editDocVisibility,
            brandId: editDocBrandId || null,
          },
          note: 'Edição manual de conteúdo e permissões',
        },
      });
      if (updated) setSelectedDoc(updated);
      setNotice({ type: 'success', text: 'Documento atualizado e reindexado com nova versão.' });
      await loadWorkspace();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDocument = async (doc: KnowledgeDocument) => {
    if (!window.confirm(`Excluir permanentemente "${doc.title}" e todos os seus trechos indexados?`)) return;
    setBusy(true);
    try {
      await runDeleteDoc({ data: { documentId: doc.id } });
      if (selectedDoc?.id === doc.id) setSelectedDoc(null);
      setNotice({ type: 'success', text: 'Documento removido da biblioteca.' });
      await loadWorkspace();
    } finally {
      setBusy(false);
    }
  };

  const openProductEditor = (prod?: KnowledgeProduct) => {
    setEditingProductId(prod?.id ?? null);
    setProdName(prod?.name ?? '');
    setProdCategory(prod?.category ?? '');
    setProdBrandId(prod?.brandId ?? '');
    setProdPrice(prod?.price ?? '');
    setProdStock(prod?.stock ?? '');
    setProdBuyUrl(prod?.buyUrl ?? '');
    setProdAudience(prod?.audience ?? '');
    setProdDesc(prod?.description ?? '');
    setProdBenefits((prod?.benefits ?? []).join(', '));
    setProdFeatures((prod?.features ?? []).join(', '));
    setProdDifferentials((prod?.differentials ?? []).join(', '));
    setProdRequired((prod?.requiredWords ?? []).join(', '));
    setProdForbidden((prod?.forbiddenWords ?? []).join(', '));
    setProdVisual(prod?.visualInstructions ?? '');
    setProdTechnical(prod?.technicalInfo ?? '');
    setProdRestrictions(prod?.communicationRestrictions ?? '');
    setProdImageUpload(undefined);
    setProductFormOpen(true);
  };

  const handleSaveProduct = async () => {
    if (!prodName.trim()) return;
    setBusy(true);
    try {
      const existing = products.find((p) => p.id === editingProductId);
      await runSaveProduct({
        data: {
          id: editingProductId ?? undefined,
          name: prodName.trim(),
          images: existing?.images ?? [],
          videos: existing?.videos ?? [],
          category: prodCategory.trim(),
          brandId: prodBrandId || null,
          price: prodPrice.trim(),
          stock: prodStock.trim() || undefined,
          buyUrl: prodBuyUrl.trim(),
          audience: prodAudience.trim(),
          description: prodDesc.trim(),
          benefits: splitList(prodBenefits),
          features: splitList(prodFeatures),
          differentials: splitList(prodDifferentials),
          requiredWords: splitList(prodRequired),
          forbiddenWords: splitList(prodForbidden),
          visualInstructions: prodVisual.trim(),
          technicalInfo: prodTechnical.trim(),
          communicationRestrictions: prodRestrictions.trim(),
          imageUpload: prodImageUpload,
        },
      });
      setProductFormOpen(false);
      setNotice({ type: 'success', text: `Produto "${prodName.trim()}" salvo e indexado para todos os agentes.` });
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar produto.' });
    } finally {
      setBusy(false);
    }
  };

  const openBrandEditor = (b?: KnowledgeBrand) => {
    setEditingBrandId(b?.id ?? null);
    setBrandName(b?.name ?? '');
    setBrandSlogan(b?.slogan ?? '');
    setBrandColors((b?.colors ?? ['#e11d48', '#09090b', '#ffffff']).join(', '));
    setBrandFonts((b?.fonts ?? ['Sora', 'Inter']).join(', '));
    setBrandPositioning(b?.positioning ?? '');
    setBrandMission(b?.mission ?? '');
    setBrandValues((b?.values ?? []).join(', '));
    setBrandAudience(b?.audience ?? '');
    setBrandTone(b?.toneOfVoice ?? '');
    setBrandPreferred((b?.preferredWords ?? []).join(', '));
    setBrandForbidden((b?.forbiddenWords ?? []).join(', '));
    setBrandExamples((b?.communicationExamples ?? []).join('\n'));
    setBrandVisualRules(b?.visualRules ?? '');
    setBrandLegalRules(b?.legalRules ?? '');
    setBrandDefaultCta(b?.defaultCta ?? '');
    setBrandChannels((b?.officialChannels ?? []).join(', '));
    setBrandLogoUpload(undefined);
    setBrandFormOpen(true);
  };

  const handleSaveBrand = async () => {
    if (!brandName.trim()) return;
    setBusy(true);
    try {
      await runSaveBrand({
        data: {
          id: editingBrandId ?? undefined,
          name: brandName.trim(),
          colors: splitList(brandColors),
          fonts: splitList(brandFonts),
          slogan: brandSlogan.trim(),
          positioning: brandPositioning.trim(),
          mission: brandMission.trim(),
          values: splitList(brandValues),
          audience: brandAudience.trim(),
          toneOfVoice: brandTone.trim(),
          preferredWords: splitList(brandPreferred),
          forbiddenWords: splitList(brandForbidden),
          communicationExamples: brandExamples
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          visualRules: brandVisualRules.trim(),
          legalRules: brandLegalRules.trim(),
          defaultCta: brandDefaultCta.trim(),
          officialChannels: splitList(brandChannels),
          logoUpload: brandLogoUpload,
        },
      });
      setBrandFormOpen(false);
      setNotice({ type: 'success', text: `Marca "${brandName.trim()}" salva na Biblioteca de Conhecimento.` });
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar marca.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRunRagSearch = async () => {
    if (!ragInput.trim()) return;
    setRagLoading(true);
    try {
      const res = await runRagQuery({
        data: {
          query: ragInput.trim(),
          brandId: ragBrandFilter || null,
          categoryId: ragCategoryFilter || null,
          agentName: 'Consulta Manual na Biblioteca',
          topK: 6,
        },
      });
      setRagResult(res);
      await loadWorkspace();
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível executar a busca semântica agora.' });
    } finally {
      setRagLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="ds-empty" style={{ minHeight: 360 }}>
        <LoaderCircle size={24} className="ms-spinner" />
        <p>Carregando Biblioteca de Conhecimento…</p>
      </div>
    );
  }

  return (
    <div className="kb-shell">
      <input
        ref={fileInputRef}
        type="file"
        hidden
        multiple
        accept=".pdf,.doc,.docx,.txt,.md,.csv,.json,.xls,.xlsx,.ppt,.pptx,image/*,video/*,audio/*"
        onChange={(e) => {
          void handleUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Executive Header + KPIs */}
      <header className="kb-hero">
        <div>
          <span className="kb-eyebrow">
            <BookOpen size={12} /> BASE DE CONHECIMENTO INTELIGENTE · RAG
          </span>
          <h2>O cérebro da sua empresa alimentando todos os agentes do ClauThor.</h2>
          <p>
            Suba documentos, URLs, produtos e marcas. Todos os agentes consultam esta biblioteca com busca semântica e citam exatamente as fontes utilizadas.
          </p>
        </div>
        <div className="kb-hero-actions">
          <button type="button" className="ds-btn ds-btn-primary" onClick={() => { setTab('documents'); setAddOpen(true); }}>
            <Plus size={14} /> Adicionar conhecimento
          </button>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={() => { setTab('products'); openProductEditor(); }}>
            <Package size={14} /> Novo produto
          </button>
        </div>
      </header>

      <div className="kb-kpi-strip">
        <div className="kb-kpi">
          <span>Documentos ativos</span>
          <strong>{stats.totalDocuments}</strong>
        </div>
        <div className="kb-kpi">
          <span>Trechos indexados (RAG)</span>
          <strong>{stats.totalChunks}</strong>
        </div>
        <div className="kb-kpi">
          <span>Produtos cadastrados</span>
          <strong>{stats.totalProducts}</strong>
        </div>
        <div className="kb-kpi">
          <span>Marcas oficiais</span>
          <strong>{stats.totalBrands}</strong>
        </div>
        <div className="kb-kpi">
          <span>Atenção / Revisão</span>
          <strong style={{ color: stats.erroredDocuments > 0 ? '#f59e0b' : '#34d399' }}>{stats.erroredDocuments}</strong>
        </div>
      </div>

      {notice && (
        <div className={`reels-notice ${notice.type}`} role="status">
          {notice.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Fechar aviso">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Primary Section Tabs */}
      <div className="kb-tabs" role="tablist" aria-label="Seções da Biblioteca">
        {(
          [
            { id: 'documents', label: `Documentos (${stats.totalDocuments})`, icon: FileText },
            { id: 'products', label: `Produtos (${stats.totalProducts})`, icon: Package },
            { id: 'brands', label: `Marcas (${stats.totalBrands})`, icon: Building2 },
            { id: 'rag', label: 'Busca Semântica (RAG)', icon: Sparkles },
            { id: 'insights', label: 'Mais Usados & Histórico', icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`kb-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={14} /> {item.label}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: DOCUMENTS & KNOWLEDGE ── */}
      {tab === 'documents' && (
        <div className="kb-docs-layout">
          {/* Categories Rail (19 built-in + custom) */}
          <aside className="kb-cat-rail" aria-label="Categorias da Biblioteca">
            <div className="kb-cat-rail-head">
              <span>CATEGORIAS ({categories.length})</span>
              <button type="button" className="kb-mini-btn" onClick={() => setNewCatOpen((v) => !v)} title="Nova categoria personalizada">
                <FolderPlus size={13} />
              </button>
            </div>
            {newCatOpen && (
              <div className="kb-new-cat-box">
                <input
                  className="ds-input"
                  value={newCatLabel}
                  onChange={(e) => setNewCatLabel(e.target.value)}
                  placeholder="Nome da categoria"
                />
                <input
                  className="ds-input"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Descrição curta"
                />
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={!newCatLabel.trim() || busy}
                  onClick={async () => {
                    await runAddCategory({ data: { label: newCatLabel.trim(), description: newCatDesc.trim() } });
                    setNewCatLabel('');
                    setNewCatDesc('');
                    setNewCatOpen(false);
                    await loadWorkspace();
                  }}
                >
                  Criar categoria
                </button>
              </div>
            )}
            <div className="kb-cat-list">
              <button
                type="button"
                className={`kb-cat-item ${selectedCategory === 'all' ? 'is-active' : ''}`}
                onClick={() => setSelectedCategory('all')}
              >
                <span>Todas as categorias</span>
                <em>{documents.filter((d) => d.status !== 'arquivado').length}</em>
              </button>
              {categories.map((cat) => {
                const count = documents.filter((d) => d.categoryId === cat.id && d.status !== 'arquivado').length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`kb-cat-item ${selectedCategory === cat.id ? 'is-active' : ''}`}
                    onClick={() => setSelectedCategory(cat.id)}
                    title={cat.description}
                  >
                    <span>{cat.label}</span>
                    {count > 0 && <em>{count}</em>}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Documents Area */}
          <div className="kb-docs-main">
            {/* Multi-mode Ingestion Box */}
            {addOpen && (
              <section className="kb-ingest-card">
                <div className="kb-ingest-head">
                  <div className="kb-ingest-modes">
                    {(
                      [
                        { id: 'upload', label: 'Upload de Arquivo', icon: Upload },
                        { id: 'url', label: 'Importar URL', icon: Globe },
                        { id: 'text', label: 'Colar Texto', icon: FileText },
                        { id: 'form', label: 'Formulário Guiado', icon: Plus },
                      ] as const
                    ).map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          className={`kb-pill ${addMode === m.id ? 'is-active' : ''}`}
                          onClick={() => setAddMode(m.id)}
                        >
                          <Icon size={12} /> {m.label}
                        </button>
                      );
                    })}
                  </div>
                  <button type="button" className="kb-mini-btn" onClick={() => setAddOpen(false)} aria-label="Fechar">
                    <X size={14} />
                  </button>
                </div>

                <div className="kb-ingest-meta-row">
                  <input
                    className="ds-input"
                    value={addTitle}
                    onChange={(e) => setAddTitle(e.target.value)}
                    placeholder="Título (opcional — a IA identifica automaticamente)"
                  />
                  <select className="ds-select" value={addCategory} onChange={(e) => setAddCategory(e.target.value)}>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <select className="ds-select" value={addBrandId} onChange={(e) => setAddBrandId(e.target.value)}>
                    <option value="">Todas as marcas</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        Marca: {b.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="ds-select"
                    value={addVisibility}
                    onChange={(e) => setAddVisibility(e.target.value as KnowledgeVisibility)}
                  >
                    {Object.entries(VISIBILITY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                {addMode === 'upload' && (
                  <div
                    role="button"
                    tabIndex={0}
                    className={`kb-dropzone ${dragOver ? 'is-dragover' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click(); }}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      void handleUploadFiles(e.dataTransfer.files);
                    }}
                  >
                    {busy ? <LoaderCircle size={22} className="ms-spinner" /> : <Upload size={22} />}
                    <strong>{busy ? 'Extraindo texto, OCR, tags e gerando embeddings…' : 'Arraste arquivos aqui ou clique para enviar'}</strong>
                    <span>PDF, DOCX, planilhas, apresentações, TXT/MD, imagens (OCR automático), áudios e vídeos (até 15 MB)</span>
                  </div>
                )}

                {addMode === 'url' && (
                  <div className="kb-ingest-stack">
                    <input
                      className="ds-input"
                      type="url"
                      value={addUrl}
                      onChange={(e) => setAddUrl(e.target.value)}
                      placeholder="https://suaempresa.com.br/sobre ou página de produto..."
                    />
                    <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={busy || !addUrl.trim()} onClick={() => void handleSubmitAdd()}>
                      {busy ? <LoaderCircle size={13} className="ms-spinner" /> : <Globe size={13} />} Importar e indexar página
                    </button>
                  </div>
                )}

                {addMode === 'text' && (
                  <div className="kb-ingest-stack">
                    <textarea
                      className="ds-textarea"
                      rows={5}
                      value={addText}
                      onChange={(e) => setAddText(e.target.value)}
                      placeholder="Cole briefings, FAQs, scripts de vendas, guias de tom de voz, objeções ou políticas internas..."
                    />
                    <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={busy || !addText.trim()} onClick={() => void handleSubmitAdd()}>
                      {busy ? <LoaderCircle size={13} className="ms-spinner" /> : <Check size={13} />} Processar e indexar texto
                    </button>
                  </div>
                )}

                {addMode === 'form' && (
                  <div className="kb-ingest-stack">
                    <input className="ds-input" value={formTopic} onChange={(e) => setFormTopic(e.target.value)} placeholder="Assunto (ex.: Política de garantia e devolução)" />
                    <textarea className="ds-textarea" rows={3} value={formFacts} onChange={(e) => setFormFacts(e.target.value)} placeholder="Fatos oficiais, preços, condições e diferenciais..." />
                    <textarea className="ds-textarea" rows={2} value={formRules} onChange={(e) => setFormRules(e.target.value)} placeholder="O que os agentes NUNCA podem prometer ou dizer..." />
                    <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={busy || (!formTopic.trim() && !formFacts.trim())} onClick={() => void handleSubmitAdd()}>
                      {busy ? <LoaderCircle size={13} className="ms-spinner" /> : <Check size={13} />} Salvar conhecimento estruturado
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Toolbar: Search + Smart Filters + Grid/List */}
            <div className="kb-toolbar">
              <div className="kb-search-box">
                <Search size={14} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por título, tag, entidade ou trecho..."
                />
              </div>
              <div className="kb-view-toggle">
                <button type="button" className={`kb-mini-btn ${viewMode === 'grid' ? 'is-active' : ''}`} onClick={() => setViewMode('grid')} aria-label="Grade">
                  <Grid2x2 size={14} />
                </button>
                <button type="button" className={`kb-mini-btn ${viewMode === 'list' ? 'is-active' : ''}`} onClick={() => setViewMode('list')} aria-label="Lista">
                  <List size={14} />
                </button>
              </div>
            </div>

            <div className="kb-filter-chips">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'favorites', label: 'Favoritos' },
                  { id: 'recent', label: 'Recentes' },
                  { id: 'most_used', label: 'Mais usados' },
                  { id: 'errors', label: 'Com atenção/erro' },
                  { id: 'outdated', label: 'Desatualizados (>90d)' },
                  { id: 'duplicates', label: `Duplicados (${duplicateIds.size})` },
                  { id: 'archived', label: 'Arquivados' },
                ] as Array<{ id: DocFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`kb-pill ${docFilter === f.id ? 'is-active' : ''}`}
                  onClick={() => setDocFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Documents Grid / List */}
            {filteredDocuments.length === 0 ? (
              <div className="kb-empty">
                <BookOpen size={26} />
                <strong>Nenhum documento encontrado neste filtro</strong>
                <p>Adicione PDFs, links, catálogos, guias de tom de voz ou briefings para a IA responder com precisão cirúrgica.</p>
                <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => setAddOpen(true)}>
                  <Plus size={13} /> Adicionar primeiro conhecimento
                </button>
              </div>
            ) : (
              <div className={viewMode === 'grid' ? 'kb-doc-grid' : 'kb-doc-list'}>
                {filteredDocuments.map((doc) => {
                  const catLabel = categories.find((c) => c.id === doc.categoryId)?.label ?? doc.categoryId;
                  return (
                    <article
                      key={doc.id}
                      className={`kb-doc-card ${selectedDoc?.id === doc.id ? 'is-selected' : ''}`}
                      onClick={() => openInspector(doc)}
                    >
                      <div className="kb-doc-top">
                        <span className={`kb-status-badge status-${doc.status}`}>
                          {KNOWLEDGE_STATUS_LABEL[doc.status]}
                        </span>
                        <div className="kb-doc-top-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className={`kb-star-btn ${doc.isFavorite ? 'is-fav' : ''}`}
                            aria-label="Favoritar"
                            onClick={async () => {
                              await runUpdateDoc({ data: { documentId: doc.id, isFavorite: !doc.isFavorite } });
                              await loadWorkspace();
                            }}
                          >
                            <Star size={13} fill={doc.isFavorite ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      </div>
                      <strong>{doc.title}</strong>
                      <p>{doc.summary}</p>
                      {doc.tags.length > 0 && (
                        <div className="kb-tag-row">
                          {doc.tags.slice(0, 4).map((t) => (
                            <span key={t} className="kb-tag">
                              <Tag size={9} /> {t}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="kb-doc-foot">
                        <span>{catLabel}</span>
                        <span>v{doc.version} · {doc.usageCount} uso(s)</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Document Inspector Drawer */}
            {selectedDoc && (
              <section className="kb-inspector">
                <div className="kb-inspector-head">
                  <div>
                    <span className={`kb-status-badge status-${selectedDoc.status}`}>{KNOWLEDGE_STATUS_LABEL[selectedDoc.status]}</span>
                    <h3>{selectedDoc.title}</h3>
                    <small>
                      Versão {selectedDoc.version} · Atualizado em {formatDate(selectedDoc.updatedAt)} · Usado {selectedDoc.usageCount}x pelos agentes
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      onClick={async () => {
                        await runUpdateDoc({
                          data: {
                            documentId: selectedDoc.id,
                            status: selectedDoc.status === 'arquivado' ? 'processado' : 'arquivado',
                          },
                        });
                        setSelectedDoc(null);
                        await loadWorkspace();
                      }}
                    >
                      <Archive size={13} /> {selectedDoc.status === 'arquivado' ? 'Restaurar' : 'Arquivar'}
                    </button>
                    <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => void handleDeleteDocument(selectedDoc)}>
                      <Trash2 size={13} /> Excluir
                    </button>
                    <button type="button" className="kb-mini-btn" onClick={() => setSelectedDoc(null)} aria-label="Fechar inspetor">
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {selectedDoc.warnings.length > 0 && (
                  <div className="kb-warning-box">
                    <AlertTriangle size={14} />
                    <div>
                      <strong>Avisos de processamento:</strong>
                      {selectedDoc.warnings.map((w) => (
                        <p key={w}>{w}</p>
                      ))}
                    </div>
                  </div>
                )}

                <div className="kb-inspector-meta">
                  <div>
                    <span><Lock size={11} /> Permissão de acesso</span>
                    <select
                      className="ds-select"
                      value={editDocVisibility}
                      onChange={(e) => setEditDocVisibility(e.target.value as KnowledgeVisibility)}
                    >
                      {Object.entries(VISIBILITY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <span><Building2 size={11} /> Marca associada</span>
                    <select className="ds-select" value={editDocBrandId} onChange={(e) => setEditDocBrandId(e.target.value)}>
                      <option value="">Geral (todas as marcas)</option>
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedDoc.entities.length > 0 && (
                  <div className="kb-entities-row">
                    <span>Entidades detectadas:</span>
                    {selectedDoc.entities.map((e) => (
                      <em key={e}>{e}</em>
                    ))}
                  </div>
                )}

                <label className="kb-field">
                  <span>Conteúdo extraído e indexado (edite para atualizar e gerar nova versão)</span>
                  <textarea
                    className="ds-textarea"
                    rows={7}
                    value={editDocText}
                    onChange={(e) => setEditDocText(e.target.value)}
                  />
                </label>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                    {selectedDoc.versions.length} versão(ões) registrada(s) no histórico
                  </span>
                  <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={busy} onClick={() => void handleSaveDocEdits()}>
                    {busy ? <LoaderCircle size={13} className="ms-spinner" /> : <Check size={13} />} Salvar alterações e reindexar
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: PRODUCTS (18 FIELDS) ── */}
      {tab === 'products' && (
        <div className="kb-stack">
          <div className="kb-section-bar">
            <div>
              <h3>Produtos da Biblioteca</h3>
              <p>Cadastre uma vez e reutilize em Vídeos Publicitários, Reels, Pacote de Natal, anúncios e atendimento.</p>
            </div>
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => openProductEditor()}>
              <Plus size={14} /> Novo produto
            </button>
          </div>

          {productFormOpen && (
            <section className="kb-form-card">
              <div className="kb-section-bar">
                <strong>{editingProductId ? 'Editar produto' : 'Cadastrar produto completo'}</strong>
                <button type="button" className="kb-mini-btn" onClick={() => setProductFormOpen(false)}>
                  <X size={14} />
                </button>
              </div>
              <div className="kb-form-grid">
                <label className="kb-field"><span>Nome do produto *</span><input className="ds-input" value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="Ex.: Sérum Vitamina C 20%" /></label>
                <label className="kb-field"><span>Categoria</span><input className="ds-input" value={prodCategory} onChange={(e) => setProdCategory(e.target.value)} placeholder="Ex.: Cosméticos / Skincare" /></label>
                <label className="kb-field">
                  <span>Marca</span>
                  <select className="ds-select" value={prodBrandId} onChange={(e) => setProdBrandId(e.target.value)}>
                    <option value="">Sem marca vinculada</option>
                    {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
                <label className="kb-field"><span>Preço oficial</span><input className="ds-input" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} placeholder="Ex.: R$ 149,90" /></label>
                <label className="kb-field"><span>Público-alvo</span><input className="ds-input" value={prodAudience} onChange={(e) => setProdAudience(e.target.value)} placeholder="Ex.: Mulheres de 25 a 40 anos" /></label>
                <label className="kb-field"><span>Link de compra</span><input className="ds-input" value={prodBuyUrl} onChange={(e) => setProdBuyUrl(e.target.value)} placeholder="https://..." /></label>
                <label className="kb-field"><span>Estoque (opcional)</span><input className="ds-input" value={prodStock} onChange={(e) => setProdStock(e.target.value)} placeholder="Ex.: Em estoque / Edição limitada" /></label>
                <label className="kb-field">
                  <span>Foto real do produto (preservada em vídeos)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="ds-input"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const b64 = await readFileAsBase64(f);
                      setProdImageUpload({ name: f.name, mimeType: f.type, base64: b64 });
                    }}
                  />
                </label>
                <label className="kb-field is-wide"><span>Descrição</span><textarea className="ds-textarea" rows={2} value={prodDesc} onChange={(e) => setProdDesc(e.target.value)} placeholder="O que é o produto e como funciona..." /></label>
                <label className="kb-field"><span>Benefícios (separados por vírgula)</span><textarea className="ds-textarea" rows={2} value={prodBenefits} onChange={(e) => setProdBenefits(e.target.value)} placeholder="Pele iluminada em 7 dias, toque seco..." /></label>
                <label className="kb-field"><span>Características</span><textarea className="ds-textarea" rows={2} value={prodFeatures} onChange={(e) => setProdFeatures(e.target.value)} placeholder="30ml, frasco conta-gotas âmbar..." /></label>
                <label className="kb-field"><span>Diferenciais</span><textarea className="ds-textarea" rows={2} value={prodDifferentials} onChange={(e) => setProdDifferentials(e.target.value)} placeholder="Vegano, dermatologicamente testado..." /></label>
                <label className="kb-field"><span>Informações técnicas</span><textarea className="ds-textarea" rows={2} value={prodTechnical} onChange={(e) => setProdTechnical(e.target.value)} placeholder="Ativos, dimensões, garantia..." /></label>
                <label className="kb-field"><span>Palavras obrigatórias</span><input className="ds-input" value={prodRequired} onChange={(e) => setProdRequired(e.target.value)} placeholder="Ex.: Vitamina C pura" /></label>
                <label className="kb-field"><span>Palavras proibidas</span><input className="ds-input" value={prodForbidden} onChange={(e) => setProdForbidden(e.target.value)} placeholder="Ex.: milagroso, cura garantida" /></label>
                <label className="kb-field is-wide"><span>Instruções visuais (preservação do produto)</span><input className="ds-input" value={prodVisual} onChange={(e) => setProdVisual(e.target.value)} placeholder="Ex.: Manter o rótulo dourado frontal 100% legível e tampa preta original" /></label>
                <label className="kb-field is-wide"><span>Restrições de comunicação</span><input className="ds-input" value={prodRestrictions} onChange={(e) => setProdRestrictions(e.target.value)} placeholder="Ex.: Não fazer promessas médicas (ANVISA)" /></label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setProductFormOpen(false)}>Cancelar</button>
                <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={busy || !prodName.trim()} onClick={() => void handleSaveProduct()}>
                  {busy ? <LoaderCircle size={13} className="ms-spinner" /> : <Check size={13} />} Salvar produto
                </button>
              </div>
            </section>
          )}

          {products.length === 0 ? (
            <div className="kb-empty">
              <Package size={26} />
              <strong>Nenhum produto cadastrado ainda</strong>
              <p>Cadastre seus produtos com foto, benefícios, preço e regras de comunicação para criar anúncios em 1 clique.</p>
            </div>
          ) : (
            <div className="kb-entity-grid">
              {products.map((prod) => {
                const imgPath = prod.images[0]?.path;
                const imgUrl = imgPath ? signedUrls[imgPath] : prod.images[0]?.url;
                const brandNameLabel = brands.find((b) => b.id === prod.brandId)?.name;
                return (
                  <article key={prod.id} className="kb-entity-card">
                    <div className="kb-entity-head">
                      {imgUrl ? (
                        <img src={imgUrl} alt={prod.name} className="kb-entity-thumb" />
                      ) : (
                        <span className="kb-entity-thumb-fallback"><Package size={18} /></span>
                      )}
                      <div>
                        <strong>{prod.name}</strong>
                        <span>{[brandNameLabel, prod.category, prod.price].filter(Boolean).join(' · ') || 'Produto'}</span>
                      </div>
                    </div>
                    {prod.description && <p>{prod.description}</p>}
                    {prod.benefits.length > 0 && (
                      <div className="kb-tag-row">
                        {prod.benefits.slice(0, 3).map((b) => <span key={b} className="kb-tag">{b}</span>)}
                      </div>
                    )}
                    <div className="kb-entity-actions">
                      {onCreateAdWithProduct && (
                        <button
                          type="button"
                          className="ds-btn ds-btn-primary ds-btn-sm"
                          onClick={() => onCreateAdWithProduct(prod.id, prod.brandId)}
                        >
                          <Film size={12} /> Criar Vídeo Publicitário
                        </button>
                      )}
                      <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => openProductEditor(prod)}>
                        Editar
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        onClick={async () => {
                          if (!window.confirm(`Excluir produto "${prod.name}"?`)) return;
                          await runDeleteProduct({ data: { productId: prod.id } });
                          await loadWorkspace();
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: BRANDS (17 FIELDS) ── */}
      {tab === 'brands' && (
        <div className="kb-stack">
          <div className="kb-section-bar">
            <div>
              <h3>Marcas Oficiais</h3>
              <p>Tom de voz, cores, palavras proibidas, regras visuais/legais e CTA padrão usados por todos os agentes.</p>
            </div>
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => openBrandEditor()}>
              <Plus size={14} /> Nova marca
            </button>
          </div>

          {brandFormOpen && (
            <section className="kb-form-card">
              <div className="kb-section-bar">
                <strong>{editingBrandId ? 'Editar marca' : 'Cadastrar marca completa'}</strong>
                <button type="button" className="kb-mini-btn" onClick={() => setBrandFormOpen(false)}><X size={14} /></button>
              </div>
              <div className="kb-form-grid">
                <label className="kb-field"><span>Nome da marca *</span><input className="ds-input" value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Ex.: Lumière Derm" /></label>
                <label className="kb-field"><span>Slogan</span><input className="ds-input" value={brandSlogan} onChange={(e) => setBrandSlogan(e.target.value)} placeholder="Ciência que ilumina sua pele" /></label>
                <label className="kb-field"><span>Cores (hex separadas por vírgula)</span><input className="ds-input" value={brandColors} onChange={(e) => setBrandColors(e.target.value)} /></label>
                <label className="kb-field"><span>Fontes</span><input className="ds-input" value={brandFonts} onChange={(e) => setBrandFonts(e.target.value)} /></label>
                <label className="kb-field"><span>Tom de voz</span><input className="ds-input" value={brandTone} onChange={(e) => setBrandTone(e.target.value)} placeholder="Sofisticado, próximo, confiante" /></label>
                <label className="kb-field"><span>CTA padrão</span><input className="ds-input" value={brandDefaultCta} onChange={(e) => setBrandDefaultCta(e.target.value)} placeholder="Compre no site oficial" /></label>
                <label className="kb-field"><span>Público</span><input className="ds-input" value={brandAudience} onChange={(e) => setBrandAudience(e.target.value)} /></label>
                <label className="kb-field">
                  <span>Logotipo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="ds-input"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const b64 = await readFileAsBase64(f);
                      setBrandLogoUpload({ name: f.name, mimeType: f.type, base64: b64 });
                    }}
                  />
                </label>
                <label className="kb-field is-wide"><span>Posicionamento</span><textarea className="ds-textarea" rows={2} value={brandPositioning} onChange={(e) => setBrandPositioning(e.target.value)} /></label>
                <label className="kb-field"><span>Missão</span><textarea className="ds-textarea" rows={2} value={brandMission} onChange={(e) => setBrandMission(e.target.value)} /></label>
                <label className="kb-field"><span>Valores</span><textarea className="ds-textarea" rows={2} value={brandValues} onChange={(e) => setBrandValues(e.target.value)} placeholder="Transparência, eficácia, sustentabilidade" /></label>
                <label className="kb-field"><span>Palavras preferidas</span><input className="ds-input" value={brandPreferred} onChange={(e) => setBrandPreferred(e.target.value)} /></label>
                <label className="kb-field"><span>Palavras proibidas</span><input className="ds-input" value={brandForbidden} onChange={(e) => setBrandForbidden(e.target.value)} /></label>
                <label className="kb-field is-wide"><span>Exemplos de comunicação (1 por linha)</span><textarea className="ds-textarea" rows={2} value={brandExamples} onChange={(e) => setBrandExamples(e.target.value)} /></label>
                <label className="kb-field"><span>Regras visuais</span><input className="ds-input" value={brandVisualRules} onChange={(e) => setBrandVisualRules(e.target.value)} /></label>
                <label className="kb-field"><span>Regras legais</span><input className="ds-input" value={brandLegalRules} onChange={(e) => setBrandLegalRules(e.target.value)} /></label>
                <label className="kb-field is-wide"><span>Canais oficiais</span><input className="ds-input" value={brandChannels} onChange={(e) => setBrandChannels(e.target.value)} placeholder="@suamarca, suaempresa.com.br, WhatsApp" /></label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setBrandFormOpen(false)}>Cancelar</button>
                <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={busy || !brandName.trim()} onClick={() => void handleSaveBrand()}>
                  {busy ? <LoaderCircle size={13} className="ms-spinner" /> : <Check size={13} />} Salvar marca
                </button>
              </div>
            </section>
          )}

          {brands.length === 0 ? (
            <div className="kb-empty">
              <Building2 size={26} />
              <strong>Nenhuma marca cadastrada ainda</strong>
              <p>Cadastre sua marca para que todos os vídeos, roteiros e campanhas sigam exatamente seu tom de voz e regras.</p>
            </div>
          ) : (
            <div className="kb-entity-grid">
              {brands.map((b) => {
                const logoSrc = b.logoPath ? signedUrls[b.logoPath] : b.logoUrl;
                return (
                  <article key={b.id} className="kb-entity-card">
                    <div className="kb-entity-head">
                      {logoSrc ? (
                        <img src={logoSrc} alt={b.name} className="kb-entity-thumb" />
                      ) : (
                        <span className="kb-entity-thumb-fallback"><Building2 size={18} /></span>
                      )}
                      <div>
                        <strong>{b.name}</strong>
                        <span>{b.slogan || b.toneOfVoice || 'Marca oficial'}</span>
                      </div>
                    </div>
                    {b.colors.length > 0 && (
                      <div className="kb-swatches">
                        {b.colors.slice(0, 6).map((hex) => (
                          <span key={hex} className="kb-swatch" style={{ background: hex }} title={hex} />
                        ))}
                      </div>
                    )}
                    {b.positioning && <p>{b.positioning}</p>}
                    <div className="kb-entity-actions">
                      <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => openBrandEditor(b)}>
                        Editar marca
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        onClick={async () => {
                          if (!window.confirm(`Excluir marca "${b.name}"?`)) return;
                          await runDeleteBrand({ data: { brandId: b.id } });
                          await loadWorkspace();
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: SEMANTIC RAG SEARCH & SOURCES CONSOLE ── */}
      {tab === 'rag' && (
        <div className="kb-stack">
          <section className="kb-form-card">
            <div className="kb-section-bar">
              <div>
                <h3>Busca Semântica &amp; Verificação de Fontes (RAG)</h3>
                <p>Teste exatamente o que os agentes recuperam da sua biblioteca — sem invenções e com citação das fontes.</p>
              </div>
            </div>
            <div className="kb-rag-bar">
              <input
                className="ds-input"
                value={ragInput}
                onChange={(e) => setRagInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void handleRunRagSearch(); }}
                placeholder="Pergunte algo sobre sua empresa, produto, regras, público ou ofertas..."
              />
              <select className="ds-select" value={ragBrandFilter} onChange={(e) => setRagBrandFilter(e.target.value)}>
                <option value="">Todas as marcas</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select className="ds-select" value={ragCategoryFilter} onChange={(e) => setRagCategoryFilter(e.target.value)}>
                <option value="">Todas as categorias</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <button type="button" className="ds-btn ds-btn-primary" disabled={ragLoading || !ragInput.trim()} onClick={() => void handleRunRagSearch()}>
                {ragLoading ? <LoaderCircle size={14} className="ms-spinner" /> : <Search size={14} />} Consultar
              </button>
            </div>

            {ragResult && (
              <div className="kb-rag-results">
                <div className={`kb-rag-status ${ragResult.found ? 'is-found' : 'is-empty'}`}>
                  {ragResult.found ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                  <strong>{ragResult.message}</strong>
                </div>

                {ragResult.sources.length > 0 && (
                  <div className="kb-sources-block">
                    <h4>Fontes utilizadas nesta resposta ({ragResult.sources.length})</h4>
                    {ragResult.sources.map((src, idx) => (
                      <div key={`${src.documentId}-${idx}`} className="kb-source-card">
                        <div className="kb-source-head">
                          <strong>{src.documentTitle}</strong>
                          <span>{src.sectionLabel} · Relevância {src.relevanceScore}%</span>
                        </div>
                        <p>{src.snippet}</p>
                        <small>Atualizado em {formatDate(src.updatedAt)}</small>
                      </div>
                    ))}
                  </div>
                )}

                {(ragResult.gaps.length > 0 || ragResult.conflicts.length > 0 || ragResult.recommendations.length > 0) && (
                  <div className="kb-diagnostics-grid">
                    {ragResult.conflicts.length > 0 && (
                      <div className="kb-diag-card is-conflict">
                        <strong>Conflitos encontrados</strong>
                        {ragResult.conflicts.map((c) => <p key={c}>{c}</p>)}
                      </div>
                    )}
                    {ragResult.gaps.length > 0 && (
                      <div className="kb-diag-card">
                        <strong>Lacunas encontradas</strong>
                        {ragResult.gaps.map((g) => <p key={g}>{g}</p>)}
                      </div>
                    )}
                    {ragResult.recommendations.length > 0 && (
                      <div className="kb-diag-card">
                        <strong>Recomendações de atualização</strong>
                        {ragResult.recommendations.map((r) => <p key={r}>{r}</p>)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── TAB 5: MOST USED & HISTORY ── */}
      {tab === 'insights' && (
        <div className="kb-insights-grid">
          <section className="kb-form-card">
            <h3>Conhecimento mais utilizado pelo ClauThor</h3>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-3)' }}>
              Documentos e informações mais consultados pelos agentes durante criações e respostas.
            </p>
            {mostUsed.length === 0 ? (
              <p style={{ fontSize: 12.5, color: 'var(--text-3)' }}>Nenhum documento consultado ainda.</p>
            ) : (
              <div className="kb-rank-list">
                {mostUsed.map((doc, idx) => (
                  <div key={doc.id} className="kb-rank-row">
                    <span className="kb-rank-num">#{idx + 1}</span>
                    <div>
                      <strong>{doc.title}</strong>
                      <small>{doc.summary.slice(0, 90)}</small>
                    </div>
                    <em className="kb-rank-count">{doc.usageCount} consulta(s)</em>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="kb-form-card">
            <h3><Shield size={14} style={{ display: 'inline', marginRight: 6 }} />Histórico de acessos e alterações</h3>
            {history.length === 0 ? (
              <p style={{ fontSize: 12.5, color: 'var(--text-3)' }}>Sem eventos registrados ainda.</p>
            ) : (
              <div className="kb-history-list">
                {history.slice(0, 25).map((ev) => (
                  <div key={ev.id} className="kb-history-item">
                    <div>
                      <strong>{ev.targetTitle}</strong>
                      <span>{ev.agentName ? `${ev.agentName} · ` : ''}{ev.detail}</span>
                    </div>
                    <time><Clock size={10} /> {formatDate(ev.createdAt)}</time>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

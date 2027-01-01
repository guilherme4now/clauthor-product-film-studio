import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { listBrandProjectsFn } from '@/lib/brand-launch/brand-launch.functions';
import {
  Archive,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  LoaderCircle,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Aperture,
  Bookmark,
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

type PrimaryTab = 'all' | 'products' | 'brands' | 'documents' | 'references' | 'clauthor';
type QuickStatusFilter = 'all' | 'favorites' | 'most_used' | 'outdated' | 'duplicates' | 'errors' | 'archived';
type AddKind = 'upload' | 'url' | 'text' | 'product' | 'brand';

type UnifiedListItem = {
  id: string;
  kind: 'product' | 'brand' | 'document' | 'reference';
  name: string;
  typeLabel: string;
  updatedAt: string;
  statusLabel: string;
  statusTone: 'ok' | 'warn' | 'err' | 'muted';
  thumbUrl?: string | null;
  isFavorite?: boolean;
  usageCount: number;
  categoryId?: string;
  searchHaystack: string;
  doc?: KnowledgeDocument;
  product?: KnowledgeProduct;
  brand?: KnowledgeBrand;
};

const REFERENCE_CATEGORIES = new Set(['videos_referencias', 'imagens_assets', 'campanhas']);
const PAGE_SIZE = 10;

const VISIBILITY_LABELS: Record<KnowledgeVisibility, string> = {
  private: 'Privado',
  team: 'Equipe',
  brand: 'Marca específica',
  project: 'Projeto específico',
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

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(d);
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
  const listBrandProjects = useServerFn(listBrandProjectsFn);
  const runDeleteBrand = useServerFn(deleteKnowledgeBrand);
  const runAddCategory = useServerFn(addCustomKnowledgeCategory);
  const runRagQuery = useServerFn(queryKnowledgeBase);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadLock = useRef(false);

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const hasLoaded = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Server data
  const [categories, setCategories] = useState<KnowledgeCategory[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [products, setProducts] = useState<KnowledgeProduct[]>([]);
  const [brands, setBrands] = useState<KnowledgeBrand[]>([]);
  const [history, setHistory] = useState<KnowledgeHistoryEvent[]>([]);
  const [mostUsed, setMostUsed] = useState<KnowledgeDocument[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  // Minimalist first-layer controls
  const [tab, setTab] = useState<PrimaryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [moreCategoriesOpen, setMoreCategoriesOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<QuickStatusFilter>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // New category inline input inside "Mais categorias"
  const [newCatLabel, setNewCatLabel] = useState('');

  // On-demand detail drawer
  const [detailItem, setDetailItem] = useState<UnifiedListItem | null>(null);
  const [detailTechOpen, setDetailTechOpen] = useState(false);
  const [editDocText, setEditDocText] = useState('');
  const [editDocVisibility, setEditDocVisibility] = useState<KnowledgeVisibility>('private');
  const [editDocBrandId, setEditDocBrandId] = useState('');

  // On-demand Add Knowledge modal
  const [addOpen, setAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<AddKind>('upload');
  const [addAdvancedOpen, setAddAdvancedOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [addTitle, setAddTitle] = useState('');
  const [addCategory, setAddCategory] = useState('documentos_internos');
  const [addBrandId, setAddBrandId] = useState('');
  const [addVisibility, setAddVisibility] = useState<KnowledgeVisibility>('private');
  const [addUrl, setAddUrl] = useState('');
  const [addText, setAddText] = useState('');

  // Product form (essential fields first; advanced fields collapsed)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('');
  const [prodBrandId, setProdBrandId] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodAudience, setProdAudience] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodBenefits, setProdBenefits] = useState('');
  const [prodDifferentials, setProdDifferentials] = useState('');
  const [prodFeatures, setProdFeatures] = useState('');
  const [prodRequired, setProdRequired] = useState('');
  const [prodForbidden, setProdForbidden] = useState('');
  const [prodVisual, setProdVisual] = useState('');
  const [prodBuyUrl, setProdBuyUrl] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [prodTechnical, setProdTechnical] = useState('');
  const [prodRestrictions, setProdRestrictions] = useState('');
  const [prodImageUpload, setProdImageUpload] = useState<{ name: string; mimeType: string; base64: string } | undefined>();

  // Brand form (essential fields first; advanced fields collapsed)
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandProjectId, setBrandProjectId] = useState('');
  const [brandProjects, setBrandProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [brandProjectsError, setBrandProjectsError] = useState(false);
  useEffect(() => {
    let active = true;
    void listBrandProjects().then(result => {
      if (active) setBrandProjects(result.items.flatMap(({ project, approvedName }) => approvedName ? [{ id: project.id, name: approvedName }] : []));
    }).catch(() => { if (active) setBrandProjectsError(true); });
    return () => { active = false; };
  }, [listBrandProjects]);
  const [brandSlogan, setBrandSlogan] = useState('');
  const [brandPositioning, setBrandPositioning] = useState('');
  const [brandTone, setBrandTone] = useState('');
  const [brandColors, setBrandColors] = useState('#e11d48, #09090b, #ffffff');
  const [brandFonts, setBrandFonts] = useState('');
  const [brandMission, setBrandMission] = useState('');
  const [brandValues, setBrandValues] = useState('');
  const [brandAudience, setBrandAudience] = useState('');
  const [brandPreferred, setBrandPreferred] = useState('');
  const [brandForbidden, setBrandForbidden] = useState('');
  const [brandExamples, setBrandExamples] = useState('');
  const [brandVisualRules, setBrandVisualRules] = useState('');
  const [brandLegalRules, setBrandLegalRules] = useState('');
  const [brandDefaultCta, setBrandDefaultCta] = useState('');
  const [brandChannels, setBrandChannels] = useState('');
  const [brandLogoUpload, setBrandLogoUpload] = useState<{ name: string; mimeType: string; base64: string } | undefined>();

  // RAG tab state ("Conhecimento do ClauThor")
  const [ragInput, setRagInput] = useState('');
  const [ragLoading, setRagLoading] = useState(false);
  const [ragResult, setRagResult] = useState<KnowledgeRetrievalResult | null>(null);
  const [showRagHistory, setShowRagHistory] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!hasLoaded.current) setLoading(true);
    try {
      const ws = await fetchWorkspace();
      setCategories(ws.categories);
      setDocuments(ws.documents);
      setProducts(ws.products);
      setBrands(ws.brands);
      setHistory(ws.history);
      setMostUsed(ws.mostUsed);
      setSignedUrls(ws.signedUrls);
      hasLoaded.current = true;
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [fetchWorkspace]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [openMenuId]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [tab, searchQuery, selectedCategory, statusFilter]);

  const duplicateIds = useMemo(() => findDuplicateDocumentIds(documents), [documents]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.label));
    return map;
  }, [categories]);

  const unifiedItems = useMemo<UnifiedListItem[]>(() => {
    const items: UnifiedListItem[] = [];

    for (const p of products) {
      const firstImg = p.images[0];
      const thumbUrl = (firstImg?.path && signedUrls[firstImg.path]) || firstImg?.url || null;
      items.push({
        id: `prod-${p.id}`,
        kind: 'product',
        name: p.name,
        typeLabel: p.category ? `Produto · ${p.category}` : 'Produto',
        updatedAt: p.updatedAt,
        statusLabel: p.price || 'Ativo',
        statusTone: 'ok',
        thumbUrl,
        usageCount: p.usageCount,
        categoryId: 'produtos',
        searchHaystack: `${p.name} ${p.category} ${p.description} ${p.audience} ${p.benefits.join(' ')} ${p.price}`.toLowerCase(),
        product: p,
      });
    }

    for (const b of brands) {
      const thumbUrl = (b.logoPath && signedUrls[b.logoPath]) || b.logoUrl || null;
      items.push({
        id: `brand-${b.id}`,
        kind: 'brand',
        name: b.name,
        typeLabel: 'Marca',
        updatedAt: b.updatedAt,
        statusLabel: b.slogan ? 'Identidade pronta' : 'Ativa',
        statusTone: 'ok',
        thumbUrl,
        usageCount: b.usageCount,
        categoryId: 'marcas',
        searchHaystack: `${b.name} ${b.slogan} ${b.positioning} ${b.toneOfVoice} ${b.audience}`.toLowerCase(),
        brand: b,
      });
    }

    for (const doc of documents) {
      const isRef = REFERENCE_CATEGORIES.has(doc.categoryId);
      const thumbUrl = doc.storagePath && doc.mimeType.startsWith('image/') ? signedUrls[doc.storagePath] ?? null : null;
      const statusTone: UnifiedListItem['statusTone'] =
        doc.status === 'processado'
          ? 'ok'
          : doc.status === 'erro'
            ? 'err'
            : doc.status === 'arquivado'
              ? 'muted'
              : 'warn';

      items.push({
        id: `doc-${doc.id}`,
        kind: isRef ? 'reference' : 'document',
        name: doc.title,
        typeLabel: categoryLabelMap.get(doc.categoryId) ?? (isRef ? 'Referência' : 'Documento'),
        updatedAt: doc.updatedAt,
        statusLabel: KNOWLEDGE_STATUS_LABEL[doc.status] ?? doc.status,
        statusTone,
        thumbUrl,
        isFavorite: doc.isFavorite,
        usageCount: doc.usageCount,
        categoryId: doc.categoryId,
        searchHaystack: `${doc.title} ${doc.summary} ${doc.tags.join(' ')} ${doc.entities.join(' ')} ${doc.extractedText.slice(0, 600)}`.toLowerCase(),
        doc,
      });
    }

    return items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [products, brands, documents, signedUrls, categoryLabelMap]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    let list = unifiedItems.filter((item) => {
      if (item.doc) {
        if (statusFilter === 'archived') {
          if (item.doc.status !== 'arquivado') return false;
        } else if (item.doc.status === 'arquivado') {
          return false;
        }
      } else if (statusFilter === 'archived') {
        return false;
      }

      if (tab === 'products' && item.kind !== 'product') return false;
      if (tab === 'brands' && item.kind !== 'brand') return false;
      if (tab === 'documents' && item.kind !== 'document') return false;
      if (tab === 'references' && item.kind !== 'reference') return false;

      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;

      if (statusFilter === 'favorites' && !item.isFavorite) return false;
      if (statusFilter === 'errors' && (!item.doc || (item.doc.status !== 'erro' && item.doc.status !== 'parcialmente_processado'))) return false;
      if (statusFilter === 'outdated' && (!item.doc || !isDocumentOutdated(item.doc))) return false;
      if (statusFilter === 'duplicates' && (!item.doc || !duplicateIds.has(item.doc.id))) return false;

      if (q && !item.searchHaystack.includes(q)) return false;
      return true;
    });

    if (statusFilter === 'most_used') {
      list = [...list].sort((a, b) => b.usageCount - a.usageCount);
    }

    return list;
  }, [unifiedItems, tab, selectedCategory, statusFilter, duplicateIds, searchQuery]);

  const paginatedItems = filteredItems.slice(0, visibleCount);
  const hasMore = filteredItems.length > visibleCount;

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setStatusFilter('all');
  };
  const hasFilters = Boolean(searchQuery.trim()) || selectedCategory !== 'all' || statusFilter !== 'all';
  const openAdd = () => {
    resetProductForm();
    resetBrandForm();
    setAddKind(tab === 'products' ? 'product' : tab === 'brands' ? 'brand' : 'upload');
    setAddCategory(tab === 'references' ? 'videos_referencias' : 'documentos_internos');
    setAddAdvancedOpen(false);
    setNotice(null);
    setAddOpen(true);
  };

  const openDetails = (item: UnifiedListItem) => {
    setDetailItem(item);
    setDetailTechOpen(false);
    if (item.doc) {
      setEditDocText(item.doc.extractedText);
      setEditDocVisibility(item.doc.permissions.visibility);
      setEditDocBrandId(item.doc.brandId ?? '');
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProdName('');
    setProdCategory('');
    setProdBrandId('');
    setProdPrice('');
    setProdAudience('');
    setProdDesc('');
    setProdBenefits('');
    setProdDifferentials('');
    setProdFeatures('');
    setProdRequired('');
    setProdForbidden('');
    setProdVisual('');
    setProdBuyUrl('');
    setProdStock('');
    setProdTechnical('');
    setProdRestrictions('');
    setProdImageUpload(undefined);
  };

  const startEditProduct = (p: KnowledgeProduct) => {
    setEditingProductId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdBrandId(p.brandId ?? '');
    setProdPrice(p.price);
    setProdAudience(p.audience);
    setProdDesc(p.description);
    setProdBenefits(p.benefits.join(', '));
    setProdDifferentials(p.differentials.join(', '));
    setProdFeatures(p.features.join(', '));
    setProdRequired(p.requiredWords.join(', '));
    setProdForbidden(p.forbiddenWords.join(', '));
    setProdVisual(p.visualInstructions);
    setProdBuyUrl(p.buyUrl);
    setProdStock(p.stock ?? '');
    setProdTechnical(p.technicalInfo);
    setProdRestrictions(p.communicationRestrictions);
    setProdImageUpload(undefined);
    setAddKind('product');
    setAddAdvancedOpen(false);
    setDetailItem(null);
    setAddOpen(true);
  };

  const resetBrandForm = () => {
    setEditingBrandId(null);
    setBrandName('');
    setBrandProjectId('');
    setBrandSlogan('');
    setBrandPositioning('');
    setBrandTone('');
    setBrandColors('#e11d48, #09090b, #ffffff');
    setBrandFonts('');
    setBrandMission('');
    setBrandValues('');
    setBrandAudience('');
    setBrandPreferred('');
    setBrandForbidden('');
    setBrandExamples('');
    setBrandVisualRules('');
    setBrandLegalRules('');
    setBrandDefaultCta('');
    setBrandChannels('');
    setBrandLogoUpload(undefined);
  };

  const startEditBrand = (b: KnowledgeBrand) => {
    setEditingBrandId(b.id);
    setBrandName(b.name);
    setBrandProjectId(b.brandProjectId ?? '');
    setBrandSlogan(b.slogan);
    setBrandPositioning(b.positioning);
    setBrandTone(b.toneOfVoice);
    setBrandColors(b.colors.join(', '));
    setBrandFonts(b.fonts.join(', '));
    setBrandMission(b.mission);
    setBrandValues(b.values.join(', '));
    setBrandAudience(b.audience);
    setBrandPreferred(b.preferredWords.join(', '));
    setBrandForbidden(b.forbiddenWords.join(', '));
    setBrandExamples(b.communicationExamples.join('\n'));
    setBrandVisualRules(b.visualRules);
    setBrandLegalRules(b.legalRules);
    setBrandDefaultCta(b.defaultCta);
    setBrandChannels(b.officialChannels.join(', '));
    setBrandLogoUpload(undefined);
    setAddKind('brand');
    setAddAdvancedOpen(false);
    setDetailItem(null);
    setAddOpen(true);
  };

  const handleFileIngest = async (files: FileList | null) => {
    if (!files || files.length === 0 || uploadLock.current) return;
    uploadLock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const selected = Array.from(files);
      let indexed = 0;
      const issues: string[] = [];
      if (selected.length > 3) issues.push('Envie no máximo 3 arquivos por vez; os demais não foram enviados.');
      for (const file of selected.slice(0, 3)) {
        if (file.size > 15 * 1024 * 1024) {
          issues.push(`"${file.name}" ultrapassa 15 MB.`);
          continue;
        }
        try {
          const base64 = await readFileAsBase64(file);
          const doc = await runIngest({
            data: {
              title: addTitle.trim() || file.name,
              sourceType: 'upload',
              categoryId: addCategory,
              brandId: addBrandId || null,
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
              fileBase64: base64,
              permissions: { visibility: addVisibility, brandId: addBrandId || null },
            },
          });
          if (doc.status === 'processado') indexed++;
          else issues.push(`"${file.name}": ${doc.warnings?.[0] || 'Processamento incompleto. Consulte o documento na Biblioteca.'}`);
        } catch (err) {
          issues.push(`"${file.name}": ${err instanceof Error ? err.message : 'Não foi possível enviar.'}`);
        }
      }
      if (!issues.length) {
        setAddTitle('');
        setAddOpen(false);
        setNotice({ type: 'success', text: `${indexed} arquivo(s) adicionado(s) e indexado(s) na Biblioteca.` });
      } else {
        setNotice({ type: 'error', text: `${indexed} de ${selected.length} arquivo(s) indexado(s). ${issues.join(' ')}` });
      }
      await loadWorkspace();
    } finally {
      uploadLock.current = false;
      setBusy(false);
    }
  };

  const handleUrlOrTextIngest = async () => {
    if (addKind === 'url' && !addUrl.trim()) {
      setNotice({ type: 'error', text: 'Informe uma URL válida.' });
      return;
    }
    if (addKind === 'text' && !addText.trim()) {
      setNotice({ type: 'error', text: 'Cole ou escreva o texto que deseja salvar.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const doc = await runIngest({
        data: {
          title: addTitle.trim() || (addKind === 'url' ? addUrl.trim() : 'Nota da Biblioteca'),
          sourceType: addKind === 'url' ? 'url' : 'text',
          categoryId: addCategory,
          brandId: addBrandId || null,
          sourceUrl: addKind === 'url' ? addUrl.trim() : undefined,
          rawText: addKind === 'text' ? addText.trim() : undefined,
          permissions: { visibility: addVisibility, brandId: addBrandId || null },
        },
      });
      if (doc.status !== 'processado') {
        setNotice({ type: 'error', text: doc.warnings?.[0] || 'Conteúdo salvo com processamento incompleto. Revise na Biblioteca.' });
        await loadWorkspace();
        return;
      }
      setAddTitle('');
      setAddUrl('');
      setAddText('');
      setAddOpen(false);
      setNotice({ type: 'success', text: 'Conteúdo salvo e indexado para os agentes.' });
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao processar conteúdo.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProduct = async () => {
    if (!prodName.trim()) {
      setNotice({ type: 'error', text: 'Informe o nome do produto.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const existing = editingProductId ? products.find((p) => p.id === editingProductId) : null;
      await runSaveProduct({
        data: {
          id: editingProductId ?? undefined,
          name: prodName.trim(),
          category: prodCategory.trim(),
          brandId: prodBrandId || null,
          price: prodPrice.trim(),
          audience: prodAudience.trim(),
          description: prodDesc.trim(),
          benefits: splitList(prodBenefits),
          features: splitList(prodFeatures),
          differentials: splitList(prodDifferentials),
          requiredWords: splitList(prodRequired),
          forbiddenWords: splitList(prodForbidden),
          visualInstructions: prodVisual.trim(),
          buyUrl: prodBuyUrl.trim(),
          stock: prodStock.trim() || undefined,
          technicalInfo: prodTechnical.trim(),
          communicationRestrictions: prodRestrictions.trim(),
          images: existing?.images ?? [],
          videos: existing?.videos ?? [],
          imageUpload: prodImageUpload,
        },
      });
      resetProductForm();
      setAddOpen(false);
      setNotice({ type: 'success', text: 'Produto salvo na Biblioteca.' });
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar produto.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBrand = async () => {
    if (!brandName.trim()) {
      setNotice({ type: 'error', text: 'Informe o nome da marca.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const existing = editingBrandId ? brands.find((b) => b.id === editingBrandId) : null;
      await runSaveBrand({
        data: {
          id: editingBrandId ?? undefined,
          name: brandName.trim(),
          brandProjectId: brandProjectId || null,
          slogan: brandSlogan.trim(),
          positioning: brandPositioning.trim(),
          toneOfVoice: brandTone.trim(),
          colors: splitList(brandColors),
          fonts: splitList(brandFonts),
          mission: brandMission.trim(),
          values: splitList(brandValues),
          audience: brandAudience.trim(),
          preferredWords: splitList(brandPreferred),
          forbiddenWords: splitList(brandForbidden),
          communicationExamples: splitList(brandExamples),
          visualRules: brandVisualRules.trim(),
          legalRules: brandLegalRules.trim(),
          defaultCta: brandDefaultCta.trim(),
          officialChannels: splitList(brandChannels),
          logoPath: existing?.logoPath ?? null,
          logoUrl: existing?.logoUrl ?? null,
          logoUpload: brandLogoUpload,
        },
      });
      resetBrandForm();
      setAddOpen(false);
      setNotice({ type: 'success', text: 'Marca salva na Biblioteca.' });
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar marca.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async () => {
    if (!newCatLabel.trim()) return;
    setBusy(true);
    try {
      const created = await runAddCategory({ data: { label: newCatLabel.trim(), description: '' } });
      setNewCatLabel('');
      setSelectedCategory(created.id);
      setMoreCategoriesOpen(false);
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao criar categoria.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDocDetails = async () => {
    if (!detailItem?.doc) return;
    setBusy(true);
    try {
      await runUpdateDoc({
        data: {
          documentId: detailItem.doc.id,
          extractedText: editDocText,
          brandId: editDocBrandId || null,
          permissions: { visibility: editDocVisibility, brandId: editDocBrandId || null },
          note: 'Atualizado via detalhes da Biblioteca',
        },
      });
      setNotice({ type: 'success', text: 'Documento atualizado.' });
      setDetailItem(null);
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao atualizar documento.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteItem = async (item: UnifiedListItem) => {
    setBusy(true);
    try {
      if (item.doc) await runDeleteDoc({ data: { documentId: item.doc.id } });
      else if (item.product) await runDeleteProduct({ data: { productId: item.product.id } });
      else if (item.brand) await runDeleteBrand({ data: { brandId: item.brand.id } });
      if (detailItem?.id === item.id) setDetailItem(null);
      setNotice({ type: 'success', text: `"${item.name}" removido.` });
      await loadWorkspace();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Não foi possível excluir.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFavorite = async (doc: KnowledgeDocument) => {
    try {
      await runUpdateDoc({ data: { documentId: doc.id, isFavorite: !doc.isFavorite } });
      await loadWorkspace();
    } catch {
      /* ignore */
    }
  };

  const handleArchiveDoc = async (doc: KnowledgeDocument) => {
    try {
      await runUpdateDoc({
        data: { documentId: doc.id, status: doc.status === 'arquivado' ? 'processado' : 'arquivado' },
      });
      if (detailItem?.doc?.id === doc.id) setDetailItem(null);
      await loadWorkspace();
    } catch {
      /* ignore */
    }
  };

  const handleRunRag = async () => {
    if (!ragInput.trim()) return;
    setRagLoading(true);
    try {
      const res = await runRagQuery({ data: { query: ragInput.trim(), topK: 6 } });
      setRagResult(res);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro na consulta semântica.' });
    } finally {
      setRagLoading(false);
    }
  };

  const renderIcon = (item: UnifiedListItem) => {
    if (item.thumbUrl) {
      return <img src={item.thumbUrl} alt={item.name} className="kbm-thumb" />;
    }
    const Icon =
      item.kind === 'product'
        ? Package
        : item.kind === 'brand'
          ? Building2
          : item.kind === 'reference'
            ? ImageIcon
            : FileText;
    return (
      <span className="kbm-thumb-icon" aria-hidden="true">
        <Icon size={15} strokeWidth={1.65} />
      </span>
    );
  };

  if (loading) {
    return (
      <div className="kbm-shell kbm-loading">
        <LoaderCircle size={20} className="ms-spinner" />
        <p>Carregando Biblioteca…</p>
      </div>
    );
  }

  if (loadFailed && !hasLoaded.current) return (
    <div className="kbm-shell">
      <div className="kbm-empty" role="alert">
        <BookOpen size={24} />
        <strong>Não foi possível carregar sua Biblioteca</strong>
        <p>A falha de acesso não significa que seus arquivos foram apagados. Tente novamente.</p>
        <button type="button" className="kbm-btn-primary" onClick={() => void loadWorkspace()}>Tentar novamente</button>
      </div>
    </div>
  );

  return (
    <div className="kbm-shell">
      {/* Minimalist Top Bar: Title + Search + Single Primary CTA */}
      <header className="kbm-header">
        <div>
          <h2>Biblioteca</h2>
          <p>Produtos, marcas, documentos e referências que alimentam o ClauThor.</p>
        </div>
        <div className="kbm-header-controls">
          <div className="kbm-search">
            <Search size={14} strokeWidth={1.65} aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar na Biblioteca..."
              aria-label="Buscar na Biblioteca"
            />
            {searchQuery && (
              <button type="button" className="kbm-clear" aria-label="Limpar busca" onClick={() => setSearchQuery('')}>
                <X size={13} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="kbm-btn-primary"
            onClick={openAdd}
          >
            <Plus size={15} /> Adicionar conhecimento
          </button>
        </div>
      </header>

      {loadFailed && <div className="adv-notice is-error" role="alert"><span>Não foi possível atualizar a Biblioteca. Os dados exibidos podem estar desatualizados.</span><button type="button" className="kbm-ghost-btn" onClick={() => void loadWorkspace()}>Atualizar</button></div>}
      {notice && !addOpen && (
        <div className={`adv-notice is-${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>
          <span>{notice.text}</span>
          <button type="button" aria-label="Fechar" onClick={() => setNotice(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* 6 Essential First-Layer Tabs + Collapsible Filters & More Categories */}
      <div className="kbm-nav-row">
        <div className="kbm-tabs" role="tablist" aria-label="Seções da Biblioteca">
          {[
            { id: 'all' as const, label: 'Tudo' },
            { id: 'products' as const, label: 'Produtos' },
            { id: 'brands' as const, label: 'Marcas' },
            { id: 'documents' as const, label: 'Documentos' },
            { id: 'references' as const, label: 'Referências' },
            { id: 'clauthor' as const, label: 'Conhecimento do ClauThor' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`kbm-tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => {
                setTab(item.id);
                setSelectedCategory('all');
                setStatusFilter('all');
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== 'clauthor' && (
          <div className="kbm-utility-btns">
            <button
              type="button"
              className={`kbm-ghost-btn ${moreCategoriesOpen || selectedCategory !== 'all' ? 'is-active' : ''}`}
              onClick={() => {
                setMoreCategoriesOpen((v) => !v);
                setFiltersOpen(false);
              }}
              aria-expanded={moreCategoriesOpen}
            >
              {selectedCategory === 'all' ? 'Mais categorias' : categoryLabelMap.get(selectedCategory) ?? 'Categoria'}
              <ChevronDown size={13} />
            </button>
            <button
              type="button"
              className={`kbm-ghost-btn ${filtersOpen || statusFilter !== 'all' ? 'is-active' : ''}`}
              onClick={() => {
                setFiltersOpen((v) => !v);
                setMoreCategoriesOpen(false);
              }}
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontal size={13} /> Filtros
            </button>
          </div>
        )}
      </div>

      {/* Collapsible: Mais categorias (all 19+ categories on demand) */}
      {moreCategoriesOpen && tab !== 'clauthor' && (
        <div className="kbm-drawer-bar">
          <div className="kbm-chip-wrap">
            <button
              type="button"
              className={`kbm-chip ${selectedCategory === 'all' ? 'is-active' : ''}`}
              onClick={() => {
                setSelectedCategory('all');
                setMoreCategoriesOpen(false);
              }}
            >
              Todas as categorias
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`kbm-chip ${selectedCategory === cat.id ? 'is-active' : ''}`}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setMoreCategoriesOpen(false);
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <div className="kbm-new-cat-row">
            <input
              type="text"
              value={newCatLabel}
              onChange={(e) => setNewCatLabel(e.target.value)}
              placeholder="Criar categoria personalizada..."
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreateCategory();
              }}
            />
            <button type="button" className="kbm-ghost-btn" disabled={busy || !newCatLabel.trim()} onClick={() => void handleCreateCategory()}>
              <Plus size={13} /> Criar
            </button>
          </div>
        </div>
      )}

      {/* Collapsible: Filters */}
      {filtersOpen && tab !== 'clauthor' && (
        <div className="kbm-drawer-bar">
          <div className="kbm-chip-wrap">
            {[
              { id: 'all' as const, label: 'Recentes' },
              { id: 'most_used' as const, label: 'Mais relevantes' },
              { id: 'favorites' as const, label: 'Favoritos' },
              { id: 'outdated' as const, label: 'Desatualizados' },
              { id: 'duplicates' as const, label: 'Duplicados' },
              { id: 'errors' as const, label: 'Com atenção' },
              { id: 'archived' as const, label: 'Arquivados' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`kbm-chip ${statusFilter === f.id ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ──────────────── TAB: CONHECIMENTO DO CLAUTHOR (RAG) ──────────────── */}
      {tab === 'clauthor' ? (
        <div className="kbm-rag-stack">
          <section className="kbm-panel">
            <div className="kbm-panel-head">
              <h3>Perguntar à Biblioteca (RAG)</h3>
              <span>Verifica o que o ClauThor encontra e cita antes de responder.</span>
            </div>
            <div className="kbm-rag-row">
              <input
                type="text"
                value={ragInput}
                onChange={(e) => setRagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleRunRag();
                }}
                placeholder="Ex: Qual o preço e os diferenciais do meu produto principal?"
              />
              <button type="button" className="kbm-btn-primary" disabled={ragLoading || !ragInput.trim()} onClick={() => void handleRunRag()}>
                {ragLoading ? <LoaderCircle size={14} className="ms-spinner" /> : <Aperture size={14} />} Consultar
              </button>
            </div>

            {ragResult && (
              <div className="kbm-rag-out">
                <p className="kbm-rag-msg">{ragResult.message}</p>
                {ragResult.sources.length > 0 && (
                  <div className="kbm-rag-sources">
                    <strong>Fontes utilizadas nesta resposta</strong>
                    {ragResult.sources.map((src, idx) => (
                      <div key={`${src.documentId}-${idx}`} className="kbm-rag-source-row">
                        <div>
                          <strong>{src.documentTitle}</strong>
                          <span>{src.sectionLabel} · {Math.round(src.relevanceScore * 100)}%</span>
                        </div>
                        <p>{src.snippet}</p>
                      </div>
                    ))}
                  </div>
                )}
                {(ragResult.conflicts.length > 0 || ragResult.gaps.length > 0) && (
                  <div className="kbm-rag-notes">
                    {ragResult.conflicts.map((c, idx) => <p key={`c-${idx}`}>Conflito: {c}</p>)}
                    {ragResult.gaps.map((g, idx) => <p key={`g-${idx}`}>Lacuna: {g}</p>)}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="kbm-panel">
            <div className="kbm-panel-head">
              <h3>Mais utilizados pelo ClauThor</h3>
              <span>{mostUsed.length} item(ns) com uso recente</span>
            </div>
            {mostUsed.length === 0 ? (
              <p className="kbm-muted">Os itens consultados pelos agentes aparecerão aqui.</p>
            ) : (
              <div className="kbm-compact-list">
                {mostUsed.slice(0, 6).map((doc) => (
                  <div
                    key={doc.id}
                    className="kbm-row"
                    onClick={() => {
                      const match = unifiedItems.find((u) => u.doc?.id === doc.id);
                      if (match) openDetails(match);
                    }}
                  >
                    <span className="kbm-thumb-icon"><FileText size={14} strokeWidth={1.65} /></span>
                    <div className="kbm-row-main">
                      <strong>{doc.title}</strong>
                      <span>{categoryLabelMap.get(doc.categoryId) ?? doc.categoryId}</span>
                    </div>
                    <span className="kbm-row-meta">{doc.usageCount}x usado</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="kbm-panel">
            <button
              type="button"
              className="kbm-accordion-head"
              onClick={() => setShowRagHistory((v) => !v)}
              aria-expanded={showRagHistory}
            >
              <span>Histórico de consultas e alterações ({history.length})</span>
              {showRagHistory ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            {showRagHistory && (
              <div className="kbm-history-compact">
                {history.slice(0, 12).map((ev) => (
                  <div key={ev.id} className="kbm-history-row">
                    <span>
                      <strong>{ev.targetTitle}</strong> — {ev.detail}
                    </span>
                    <small>{formatShortDate(ev.createdAt)}</small>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* ──────────────── COMPACT ITEM LIST (MINIMAL SCROLL) ──────────────── */
        <section className="kbm-list-wrap">
          {paginatedItems.length === 0 ? (
            <div className="kbm-empty">
              <BookOpen size={22} strokeWidth={1.5} />
              <strong>{hasFilters ? 'Nenhum resultado encontrado' : 'Nada cadastrado nesta seção'}</strong>
              <p>{hasFilters ? 'Tente outro termo ou limpe os filtros.' : 'Adicione conteúdo para o Clauthor consultar nas próximas criações.'}</p>
              <button type="button" className="kbm-btn-primary" onClick={hasFilters ? clearFilters : openAdd}>{hasFilters ? 'Limpar filtros' : 'Adicionar primeiro item'}</button>
            </div>
          ) : (
            <div className="kbm-compact-list" role="list">
              {paginatedItems.map((item) => (
                <div
                  key={item.id}
                  role="listitem"
                  className="kbm-row"
                  onClick={() => openDetails(item)}
                >
                  {renderIcon(item)}
                  <button type="button" className="kbm-row-main kbm-row-detail" onClick={e => { e.stopPropagation(); openDetails(item); }} aria-label={`Ver detalhes de ${item.name}`}>
                    <strong>{item.name}</strong>
                    <span>{item.typeLabel}</span>
                  </button>
                  <span className="kbm-row-date">{formatShortDate(item.updatedAt)}</span>
                  <span className={`kbm-row-status is-${item.statusTone}`}>{item.statusLabel}</span>
                  <div
                    className="kbm-row-menu-wrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="kbm-icon-action"
                      aria-label={`Ações para ${item.name}`}
                      title="Mais ações"
                      onClick={() => setOpenMenuId((cur) => (cur === item.id ? null : item.id))}
                    >
                      <MoreHorizontal size={15} />
                    </button>
                    {openMenuId === item.id && (
                      <div className="kbm-menu" role="menu">
                        <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); openDetails(item); }}>
                          Ver detalhes
                        </button>
                        {item.product && onCreateAdWithProduct && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              onCreateAdWithProduct(item.product!.id, item.product!.brandId);
                            }}
                          >
                            <Film size={13} /> Criar vídeo no Chat
                          </button>
                        )}
                        {item.product && (
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); startEditProduct(item.product!); }}>
                            Editar produto
                          </button>
                        )}
                        {item.brand && (
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); startEditBrand(item.brand!); }}>
                            Editar marca
                          </button>
                        )}
                        {item.doc && (
                          <>
                            <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); void handleToggleFavorite(item.doc!); }}>
                              <Bookmark size={13} /> {item.doc.isFavorite ? 'Remover favorito' : 'Favoritar'}
                            </button>
                            <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); void handleArchiveDoc(item.doc!); }}>
                              <Archive size={13} /> {item.doc.status === 'arquivado' ? 'Restaurar' : 'Arquivar'}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          className="is-danger"
                          onClick={() => {
                            setOpenMenuId(null);
                            void handleDeleteItem(item);
                          }}
                        >
                          <Trash2 size={13} /> Excluir
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {hasMore && (
            <div className="kbm-pagination">
              <button
                type="button"
                className="kbm-ghost-btn"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                Mostrar mais ({filteredItems.length - visibleCount} restantes)
              </button>
            </div>
          )}
        </section>
      )}

      {/* ──────────────── ON-DEMAND DETAIL DRAWER ──────────────── */}
      {detailItem && (
        <div className="kbm-overlay" role="dialog" aria-modal="true" aria-label={`Detalhes de ${detailItem.name}`} onClick={() => setDetailItem(null)}>
          <aside className="kbm-detail-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="kbm-drawer-head">
              <div>
                <span className="kbm-drawer-type">{detailItem.typeLabel}</span>
                <h3>{detailItem.name}</h3>
              </div>
              <button type="button" className="kbm-icon-action" aria-label="Fechar detalhes" onClick={() => setDetailItem(null)}>
                <X size={16} />
              </button>
            </div>

            {detailItem.doc && (
              <div className="kbm-drawer-body">
                {detailItem.thumbUrl && <img src={detailItem.thumbUrl} alt={detailItem.name} className="kbm-detail-img" />}
                <section className="kbm-detail-block">
                  <span>Resumo</span>
                  <p>{detailItem.doc.summary || 'Sem resumo gerado.'}</p>
                </section>

                <section className="kbm-detail-block">
                  <span>Conteúdo</span>
                  <textarea
                    rows={6}
                    value={editDocText}
                    onChange={(e) => setEditDocText(e.target.value)}
                  />
                </section>

                <div className="kbm-detail-meta">
                  <div>
                    <span>Categoria</span>
                    <strong>{categoryLabelMap.get(detailItem.doc.categoryId) ?? detailItem.doc.categoryId}</strong>
                  </div>
                  <div>
                    <span>Uso pelo ClauThor</span>
                    <strong>{detailItem.doc.usageCount}x consultado</strong>
                  </div>
                  <div>
                    <span>Status</span>
                    <strong>{KNOWLEDGE_STATUS_LABEL[detailItem.doc.status]}</strong>
                  </div>
                </div>

                {detailItem.doc.tags.length > 0 && (
                  <section className="kbm-detail-block">
                    <span>Fontes e tags</span>
                    <div className="kbm-chip-wrap">
                      {detailItem.doc.tags.map((t) => <span key={t} className="kbm-chip is-static">{t}</span>)}
                    </div>
                  </section>
                )}

                <button
                  type="button"
                  className="kbm-accordion-head"
                  onClick={() => setDetailTechOpen((v) => !v)}
                  aria-expanded={detailTechOpen}
                >
                  <span>Permissões e detalhes técnicos</span>
                  {detailTechOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>

                {detailTechOpen && (
                  <div className="kbm-tech-box">
                    <label className="adv-field">
                      <span>Visibilidade</span>
                      <select
                        value={editDocVisibility}
                        onChange={(e) => setEditDocVisibility(e.target.value as KnowledgeVisibility)}
                      >
                        {(Object.keys(VISIBILITY_LABELS) as KnowledgeVisibility[]).map((v) => (
                          <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>
                        ))}
                      </select>
                    </label>
                    <label className="adv-field">
                      <span>Marca vinculada</span>
                      <select value={editDocBrandId} onChange={(e) => setEditDocBrandId(e.target.value)}>
                        <option value="">Nenhuma</option>
                        {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </label>
                    <small className="kbm-muted">
                      Versão v{detailItem.doc.version} · Tipo: {detailItem.doc.mimeType} · Atualizado em {formatShortDate(detailItem.doc.updatedAt)}
                    </small>
                  </div>
                )}

                <div className="kbm-drawer-foot">
                  <button type="button" className="kbm-ghost-btn" onClick={() => setDetailItem(null)}>Fechar</button>
                  <button type="button" className="kbm-btn-primary" disabled={busy} onClick={() => void handleSaveDocDetails()}>
                    Salvar alterações
                  </button>
                </div>
              </div>
            )}

            {detailItem.product && (
              <div className="kbm-drawer-body">
                {detailItem.thumbUrl && <img src={detailItem.thumbUrl} alt={detailItem.product.name} className="kbm-detail-img" />}
                <section className="kbm-detail-block">
                  <span>Descrição</span>
                  <p>{detailItem.product.description || 'Sem descrição.'}</p>
                </section>
                <div className="kbm-detail-meta">
                  <div><span>Preço</span><strong>{detailItem.product.price || '—'}</strong></div>
                  <div><span>Público</span><strong>{detailItem.product.audience || '—'}</strong></div>
                  <div><span>Uso pelo ClauThor</span><strong>{detailItem.product.usageCount}x</strong></div>
                </div>
                {detailItem.product.benefits.length > 0 && (
                  <section className="kbm-detail-block">
                    <span>Benefícios</span>
                    <p>{detailItem.product.benefits.join(' · ')}</p>
                  </section>
                )}
                {detailItem.product.forbiddenWords.length > 0 && (
                  <section className="kbm-detail-block">
                    <span>Palavras proibidas</span>
                    <p>{detailItem.product.forbiddenWords.join(', ')}</p>
                  </section>
                )}
                <div className="kbm-drawer-foot">
                  <button type="button" className="kbm-ghost-btn" onClick={() => startEditProduct(detailItem.product!)}>
                    Editar
                  </button>
                  {onCreateAdWithProduct && (
                    <button
                      type="button"
                      className="kbm-btn-primary"
                      onClick={() => {
                        const prod = detailItem.product!;
                        setDetailItem(null);
                        onCreateAdWithProduct(prod.id, prod.brandId);
                      }}
                    >
                      <Film size={14} /> Criar vídeo no Chat
                    </button>
                  )}
                </div>
              </div>
            )}

            {detailItem.brand && (
              <div className="kbm-drawer-body">
                {detailItem.thumbUrl && <img src={detailItem.thumbUrl} alt={`Logo ${detailItem.name}`} className="kbm-detail-img" />}
                <section className="kbm-detail-block">
                  <span>Posicionamento &amp; Slogan</span>
                  <p>{detailItem.brand.slogan || detailItem.brand.positioning || 'Sem posicionamento cadastrado.'}</p>
                </section>
                <div className="kbm-detail-meta">
                  <div><span>Tom de voz</span><strong>{detailItem.brand.toneOfVoice || '—'}</strong></div>
                  <div><span>CTA padrão</span><strong>{detailItem.brand.defaultCta || '—'}</strong></div>
                  <div><span>Uso pelo ClauThor</span><strong>{detailItem.brand.usageCount}x</strong></div>
                </div>
                {detailItem.brand.colors.length > 0 && (
                  <section className="kbm-detail-block">
                    <span>Paleta</span>
                    <div className="kb-swatches">
                      {detailItem.brand.colors.map((c) => (
                        <span key={c} className="kb-swatch" style={{ background: c }} title={c} />
                      ))}
                    </div>
                  </section>
                )}
                {detailItem.brand.forbiddenWords.length > 0 && (
                  <section className="kbm-detail-block">
                    <span>Palavras proibidas</span>
                    <p>{detailItem.brand.forbiddenWords.join(', ')}</p>
                  </section>
                )}
                <div className="kbm-drawer-foot">
                  <button type="button" className="kbm-ghost-btn" onClick={() => setDetailItem(null)}>Fechar</button>
                  <button type="button" className="kbm-btn-primary" onClick={() => startEditBrand(detailItem.brand!)}>
                    Editar marca
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* ──────────────── ON-DEMAND ADD KNOWLEDGE MODAL ──────────────── */}
      {addOpen && (
        <div className="kbm-overlay" role="dialog" aria-modal="true" aria-label="Adicionar conhecimento" onClick={() => { if (!busy) setAddOpen(false); }}>
          <div className="kbm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="kbm-drawer-head">
              <h3>{editingProductId ? 'Editar produto' : editingBrandId ? 'Editar marca' : 'Adicionar conhecimento'}</h3>
              <button type="button" className="kbm-icon-action" aria-label="Fechar" disabled={busy} onClick={() => setAddOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {notice && <div className={`adv-notice is-${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}><span>{notice.text}</span><button type="button" aria-label="Fechar aviso" onClick={() => setNotice(null)}><X size={13}/></button></div>}

            {!editingProductId && !editingBrandId && (
              <div className="kbm-chip-wrap" style={{ marginBottom: 12 }}>
                {[
                  { id: 'upload' as const, label: 'Arquivo', icon: Upload },
                  { id: 'url' as const, label: 'Link / URL', icon: Globe },
                  { id: 'text' as const, label: 'Texto', icon: FileText },
                  { id: 'product' as const, label: 'Produto', icon: Package },
                  { id: 'brand' as const, label: 'Marca', icon: Building2 },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`kbm-chip ${addKind === opt.id ? 'is-active' : ''}`}
                      onClick={() => setAddKind(opt.id)}
                    >
                      <Icon size={12} /> {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {(addKind === 'upload' || addKind === 'url' || addKind === 'text') && (
              <div className="kbm-form-stack">
                <div className="adv-input-row">
                  <label className="adv-field">
                    <span>Título</span>
                    <input value={addTitle} onChange={(e) => setAddTitle(e.target.value)} placeholder="Nome do conteúdo" />
                  </label>
                  <label className="adv-field">
                    <span>Categoria</span>
                    <select value={addCategory} onChange={(e) => setAddCategory(e.target.value)}>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </label>
                </div>

                {addKind === 'upload' && (
                  <div
                    className={`kb-dropzone ${dragOver ? 'is-dragover' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => { e.preventDefault(); setDragOver(false); void handleFileIngest(e.dataTransfer.files); }}
                    role="button" tabIndex={busy ? -1 : 0} aria-disabled={busy}
                    onKeyDown={e => { if (!busy && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fileInputRef.current?.click(); } }}
                    onClick={() => { if (!busy) fileInputRef.current?.click(); }}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      hidden
                      multiple
                      disabled={busy}
                      onClick={e => e.stopPropagation()}
                      onChange={(e) => { void handleFileIngest(e.target.files); e.target.value = ''; }}
                    />
                    <Upload size={18} />
                    <strong>{busy ? 'Processando arquivos…' : 'Clique ou arraste arquivos aqui'}</strong>
                    <span>Até 3 arquivos · 15 MB cada · PDF, TXT, CSV, imagens, áudio ou vídeo</span>
                  </div>
                )}

                {addKind === 'url' && (
                  <label className="adv-field">
                    <span>Endereço da página</span>
                    <input value={addUrl} onChange={(e) => setAddUrl(e.target.value)} placeholder="https://suaempresa.com.br/produto" />
                  </label>
                )}

                {addKind === 'text' && (
                  <label className="adv-field">
                    <span>Conteúdo</span>
                    <textarea rows={5} value={addText} onChange={(e) => setAddText(e.target.value)} placeholder="Cole informações oficiais, FAQ, roteiros ou regras..." />
                  </label>
                )}

                <button type="button" className="kbm-accordion-head" onClick={() => setAddAdvancedOpen((v) => !v)}>
                  <span>Opções avançadas (marca e permissão)</span>
                  {addAdvancedOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {addAdvancedOpen && (
                  <div className="adv-input-row">
                    <label className="adv-field">
                      <span>Marca</span>
                      <select value={addBrandId} onChange={(e) => setAddBrandId(e.target.value)}>
                        <option value="">Opcional</option>
                        {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </label>
                    <label className="adv-field">
                      <span>Visibilidade</span>
                      <select value={addVisibility} onChange={(e) => setAddVisibility(e.target.value as KnowledgeVisibility)}>
                        {(Object.keys(VISIBILITY_LABELS) as KnowledgeVisibility[]).map((v) => (
                          <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {addKind !== 'upload' && (
                  <div className="kbm-drawer-foot">
                    <button type="button" className="kbm-ghost-btn" disabled={busy} onClick={() => setAddOpen(false)}>Cancelar</button>
                    <button type="button" className="kbm-btn-primary" disabled={busy} onClick={() => void handleUrlOrTextIngest()}>
                      {busy ? 'Salvando…' : 'Salvar na Biblioteca'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {addKind === 'product' && (
              <div className="kbm-form-stack">
                <div className="adv-input-row">
                  <label className="adv-field">
                    <span>Nome do produto *</span>
                    <input value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="Ex: Sérum Lumina 30ml" />
                  </label>
                  <label className="adv-field">
                    <span>Preço</span>
                    <input value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} placeholder="Ex: R$ 149,90" />
                  </label>
                </div>
                <label className="adv-field">
                  <span>Descrição</span>
                  <textarea rows={2} value={prodDesc} onChange={(e) => setProdDesc(e.target.value)} placeholder="O que o produto faz e qual seu principal benefício" />
                </label>
                <div className="adv-input-row">
                  <label className="adv-field">
                    <span>Público-alvo</span>
                    <input value={prodAudience} onChange={(e) => setProdAudience(e.target.value)} placeholder="Ex: Mulheres 25-40 anos" />
                  </label>
                  <label className="adv-field">
                    <span>Foto do produto</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const base64 = await readFileAsBase64(f);
                        setProdImageUpload({ name: f.name, mimeType: f.type, base64 });
                      }}
                    />
                  </label>
                </div>

                <button type="button" className="kbm-accordion-head" onClick={() => setAddAdvancedOpen((v) => !v)}>
                  <span>Campos avançados (regras, benefícios, diferenciais, link)</span>
                  {addAdvancedOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {addAdvancedOpen && (
                  <div className="kbm-form-stack">
                    <div className="adv-input-row">
                      <label className="adv-field">
                        <span>Categoria</span>
                        <input value={prodCategory} onChange={(e) => setProdCategory(e.target.value)} />
                      </label>
                      <label className="adv-field">
                        <span>Marca</span>
                        <select value={prodBrandId} onChange={(e) => setProdBrandId(e.target.value)}>
                          <option value="">Nenhuma</option>
                          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="adv-input-row">
                      <label className="adv-field">
                        <span>Benefícios (vírgula)</span>
                        <input value={prodBenefits} onChange={(e) => setProdBenefits(e.target.value)} />
                      </label>
                      <label className="adv-field">
                        <span>Diferenciais (vírgula)</span>
                        <input value={prodDifferentials} onChange={(e) => setProdDifferentials(e.target.value)} />
                      </label>
                    </div>
                    <div className="adv-input-row">
                      <label className="adv-field">
                        <span>Palavras obrigatórias</span>
                        <input value={prodRequired} onChange={(e) => setProdRequired(e.target.value)} />
                      </label>
                      <label className="adv-field">
                        <span>Palavras proibidas</span>
                        <input value={prodForbidden} onChange={(e) => setProdForbidden(e.target.value)} />
                      </label>
                    </div>
                    <div className="adv-input-row">
                      <label className="adv-field">
                        <span>Link de compra</span>
                        <input value={prodBuyUrl} onChange={(e) => setProdBuyUrl(e.target.value)} />
                      </label>
                      <label className="adv-field">
                        <span>Instruções visuais</span>
                        <input value={prodVisual} onChange={(e) => setProdVisual(e.target.value)} />
                      </label>
                    </div>
                  </div>
                )}

                <div className="kbm-drawer-foot">
                  <button type="button" className="kbm-ghost-btn" disabled={busy} onClick={() => setAddOpen(false)}>Cancelar</button>
                  <button type="button" className="kbm-btn-primary" disabled={busy} onClick={() => void handleSaveProduct()}>
                    {busy ? 'Salvando…' : 'Salvar produto'}
                  </button>
                </div>
              </div>
            )}

            {addKind === 'brand' && (
              <div className="kbm-form-stack">
                <div className="adv-input-row">
                  <label className="adv-field">
                    <span>Nome da marca *</span>
                    <input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Ex: Lumina Lab" />
                  </label>
                  <label className="adv-field">
                    <span>Slogan</span>
                    <input value={brandSlogan} onChange={(e) => setBrandSlogan(e.target.value)} />
                  </label>
                </div>
                <label className="adv-field">
                  <span>Vincular ao Brand Studio</span>
                  <select value={brandProjectId} onChange={event => setBrandProjectId(event.target.value)}>
                    <option value="">Sem vínculo</option>
                    {brandProjects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
                    {brandProjectId && !brandProjects.some(project => project.id === brandProjectId) && <option value={brandProjectId}>Projeto vinculado</option>}
                  </select>
                  <small>{brandProjectsError ? 'Não foi possível carregar projetos agora; o vínculo atual foi mantido.' : 'Documentos e produtos desta marca ficam disponíveis no chat quando o projeto correspondente está selecionado.'}</small>
                </label>
                <div className="adv-input-row">
                  <label className="adv-field">
                    <span>Tom de voz</span>
                    <input value={brandTone} onChange={(e) => setBrandTone(e.target.value)} placeholder="Ex: Sofisticado, direto e acolhedor" />
                  </label>
                  <label className="adv-field">
                    <span>CTA padrão</span>
                    <input value={brandDefaultCta} onChange={(e) => setBrandDefaultCta(e.target.value)} placeholder="Ex: Garanta o seu agora" />
                  </label>
                </div>
                <label className="adv-field">
                  <span>Posicionamento</span>
                  <textarea rows={2} value={brandPositioning} onChange={(e) => setBrandPositioning(e.target.value)} />
                </label>

                <button type="button" className="kbm-accordion-head" onClick={() => setAddAdvancedOpen((v) => !v)}>
                  <span>Campos avançados (paleta, logo, palavras proibidas, regras legais)</span>
                  {addAdvancedOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {addAdvancedOpen && (
                  <div className="kbm-form-stack">
                    <div className="adv-input-row">
                      <label className="adv-field">
                        <span>Cores (hex)</span>
                        <input value={brandColors} onChange={(e) => setBrandColors(e.target.value)} />
                      </label>
                      <label className="adv-field">
                        <span>Logo</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const base64 = await readFileAsBase64(f);
                            setBrandLogoUpload({ name: f.name, mimeType: f.type, base64 });
                          }}
                        />
                      </label>
                    </div>
                    <div className="adv-input-row">
                      <label className="adv-field">
                        <span>Palavras preferidas</span>
                        <input value={brandPreferred} onChange={(e) => setBrandPreferred(e.target.value)} />
                      </label>
                      <label className="adv-field">
                        <span>Palavras proibidas</span>
                        <input value={brandForbidden} onChange={(e) => setBrandForbidden(e.target.value)} />
                      </label>
                    </div>
                    <label className="adv-field">
                      <span>Regras visuais / legais</span>
                      <input value={brandLegalRules} onChange={(e) => setBrandLegalRules(e.target.value)} />
                    </label>
                  </div>
                )}

                <div className="kbm-drawer-foot">
                  <button type="button" className="kbm-ghost-btn" disabled={busy} onClick={() => setAddOpen(false)}>Cancelar</button>
                  <button type="button" className="kbm-btn-primary" disabled={busy} onClick={() => void handleSaveBrand()}>
                    {busy ? 'Salvando…' : 'Salvar marca'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

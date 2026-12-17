/**
 * Admin Branding Studio Panel — mirrors AdminAlbumsPanel for Branding:
 * Upload & organize Visual Arts, Visual References, Videos (MP4/WebM), Logos,
 * Site Templates, and HTML snippets by segment, with live HTML iframe preview,
 * batch multi-file upload, license metadata, publish toggles, and inline editing.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  Film,
  ImagePlus,
  Images,
  LoaderCircle,
  Palette,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ADMIN_BRANDING_ASSET_KINDS,
  ADMIN_BRANDING_ASSET_KIND_LABELS,
  ADMIN_BRANDING_CATEGORIES,
  ADMIN_BRANDING_CATEGORY_LABELS,
  ADMIN_BRANDING_FORMATS,
  buildDefaultBrandingPrompt,
  type AdminBrandingAsset,
  type AdminBrandingAssetKind,
  type AdminBrandingCategory,
  type AdminBrandingCollection,
  type AdminBrandingFormat,
} from '@/lib/branding/admin-branding-catalog';
import {
  deleteAdminBrandingAssetFn,
  deleteAdminBrandingCollectionFn,
  listAdminBrandingCatalogFn,
  updateAdminBrandingAssetFn,
  uploadAdminBrandingAssetFn,
  upsertAdminBrandingCollectionFn,
} from '@/lib/branding/admin-branding-catalog.functions';
import {
  BRANDING_SEGMENT_IDS,
  BRANDING_SEGMENT_PROFILES,
  detectSegmentFromFilenameOrText,
  type BrandingSegmentId,
} from '@/lib/branding/segment-intelligence';

type UploadMode = 'batch_images' | 'video' | 'site_html';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo HTML.'));
    reader.readAsText(file);
  });
}

export function AdminBrandingStudioPanel() {
  const listCatalog = useServerFn(listAdminBrandingCatalogFn);
  const upsertCollection = useServerFn(upsertAdminBrandingCollectionFn);
  const deleteCollection = useServerFn(deleteAdminBrandingCollectionFn);
  const uploadAsset = useServerFn(uploadAdminBrandingAssetFn);
  const updateAsset = useServerFn(updateAdminBrandingAssetFn);
  const deleteAsset = useServerFn(deleteAdminBrandingAssetFn);

  const [collections, setCollections] = useState<AdminBrandingCollection[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<AdminBrandingCategory | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Create collection modal/inline drawer
  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newSegment, setNewSegment] = useState<BrandingSegmentId>('cafeteria');
  const [newCategory, setNewCategory] = useState<AdminBrandingCategory>('artes_visuais');
  const [newBadge, setNewBadge] = useState('');

  // Upload tabs
  const [uploadMode, setUploadMode] = useState<UploadMode>('batch_images');
  const [uploadKind, setUploadKind] = useState<AdminBrandingAssetKind>('visual_art');
  const [uploadSegment, setUploadSegment] = useState<BrandingSegmentId>('cafeteria');
  const [uploadFormat, setUploadFormat] = useState<AdminBrandingFormat>('feed');
  const [uploadStyle, setUploadStyle] = useState('Editorial');
  const [uploadCampaign, setUploadCampaign] = useState('Campanha Principal');
  const [uploadLicense, setUploadLicense] = useState('Próprio / Uso comercial liberado');
  const [uploadSource, setUploadSource] = useState('Admin CLauthor Branding');
  const [uploadObs, setUploadObs] = useState('');

  // Video upload draft
  const [videoTitle, setVideoTitle] = useState('');
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [videoMime, setVideoMime] = useState('video/mp4');

  // HTML / Site Template upload draft
  const [htmlTitle, setHtmlTitle] = useState('');
  const [htmlDescription, setHtmlDescription] = useState('');
  const [htmlCode, setHtmlCode] = useState('');

  // Preview & edit modal
  const [previewAsset, setPreviewAsset] = useState<AdminBrandingAsset | null>(null);
  const [editingAsset, setEditingAsset] = useState<AdminBrandingAsset | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [editHtml, setEditHtml] = useState('');
  const [editLicense, setEditLicense] = useState('');

  const batchImgRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);
  const htmlFileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listCatalog();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCollections(res.collections);
      setSelectedId((prev) =>
        prev && res.collections.some((c) => c.id === prev)
          ? prev
          : (res.collections[0]?.id ?? ''),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar acervo de Branding.');
    } finally {
      setLoading(false);
    }
  }, [listCatalog]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredCollections = useMemo(
    () =>
      categoryFilter === 'all'
        ? collections
        : collections.filter((c) => c.category === categoryFilter),
    [collections, categoryFilter],
  );

  const selected = useMemo(
    () => collections.find((c) => c.id === selectedId) ?? filteredCollections[0] ?? null,
    [collections, selectedId, filteredCollections],
  );

  useEffect(() => {
    if (selected) {
      setUploadSegment(selected.segment);
    }
  }, [selected?.id]);

  const handleCreateCollection = async () => {
    if (newTitle.trim().length < 2) {
      setError('Informe um título para a nova coleção de Branding.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await upsertCollection({
        data: {
          title: newTitle.trim(),
          subtitle: newSubtitle.trim() || undefined,
          segment: newSegment,
          category: newCategory,
          badge: newBadge.trim() || undefined,
          showInBranding: true,
          showInSocial: newCategory === 'artes_visuais' || newCategory === 'referencias' || newCategory === 'videos',
          showInWebsite: newCategory === 'sites_html' || newCategory === 'referencias',
          isPublished: true,
        },
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCollections(res.collections);
      setSelectedId(res.collection.id);
      setNewTitle('');
      setNewSubtitle('');
      setNewBadge('');
      setShowNewForm(false);
      setNotice(`Coleção "${res.collection.title}" criada e pronta para receber uploads.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao criar coleção.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCollectionFlag = async (
    col: AdminBrandingCollection,
    patch: Partial<Pick<AdminBrandingCollection, 'isPublished' | 'showInBranding' | 'showInSocial' | 'showInWebsite'>>,
  ) => {
    setBusy(true);
    setError('');
    try {
      const res = await upsertCollection({
        data: {
          id: col.id,
          title: col.title,
          subtitle: col.subtitle,
          segment: col.segment,
          category: col.category,
          badge: col.badge,
          showInBranding: patch.showInBranding ?? col.showInBranding,
          showInSocial: patch.showInSocial ?? col.showInSocial,
          showInWebsite: patch.showInWebsite ?? col.showInWebsite,
          isPublished: patch.isPublished ?? col.isPublished,
        },
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCollections(res.collections);
      setNotice('Configuração de publicação atualizada.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao atualizar coleção.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCollection = async (col: AdminBrandingCollection) => {
    setBusy(true);
    setError('');
    try {
      const res = await deleteCollection({ data: { collectionId: col.id } });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCollections(res.collections);
      setSelectedId(res.collections[0]?.id ?? '');
      setNotice(`Coleção "${col.title}" removida.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao remover coleção.');
    } finally {
      setBusy(false);
    }
  };

  const handleBatchImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !selected) return;
    setBusy(true);
    setError('');
    setNotice('');
    let uploaded = 0;
    try {
      let latestCols = collections;
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await readFileAsDataUrl(file);
        const title = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Arte Branding';
        const detectedSeg = detectSegmentFromFilenameOrText(file.name) ?? uploadSegment;
        const res = await uploadAsset({
          data: {
            collectionId: selected.id,
            title,
            kind: uploadKind,
            segment: detectedSeg,
            format: uploadFormat,
            style: uploadStyle,
            campaign: uploadCampaign,
            prompt: buildDefaultBrandingPrompt({
              title,
              kind: uploadKind,
              segment: detectedSeg,
              format: uploadFormat,
              style: uploadStyle,
            }),
            fileDataUrl: dataUrl,
            mimeType: file.type,
            license: uploadLicense,
            sourceName: uploadSource,
            observation: uploadObs,
            isPublished: true,
          },
        });
        if (res.ok) {
          latestCols = res.collections;
          uploaded++;
        } else {
          setError(res.error);
        }
      }
      setCollections(latestCols);
      if (uploaded > 0) {
        setNotice(`${uploaded} arquivo(s) enviado(s) com sucesso para "${selected.title}".`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro no upload em lote.');
    } finally {
      setBusy(false);
      if (batchImgRef.current) batchImgRef.current.value = '';
    }
  };

  const handleSelectVideoFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setError('Selecione um arquivo de vídeo válido (MP4, WebM ou MOV).');
      return;
    }
    if (file.size > 18_000_000) {
      setError('O vídeo deve ter no máximo 18 MB.');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setVideoPreviewUrl(dataUrl);
    setVideoMime(file.type || 'video/mp4');
    if (!videoTitle.trim()) {
      setVideoTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
    }
  };

  const handleUploadVideo = async () => {
    if (!selected || !videoPreviewUrl || videoTitle.trim().length < 2) {
      setError('Selecione um vídeo e informe um título antes de enviar.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await uploadAsset({
        data: {
          collectionId: selected.id,
          title: videoTitle.trim(),
          kind: 'video',
          segment: uploadSegment,
          format: 'video',
          style: uploadStyle,
          campaign: uploadCampaign,
          prompt: videoPrompt.trim() || undefined,
          fileDataUrl: videoPreviewUrl,
          mimeType: videoMime,
          license: uploadLicense,
          sourceName: uploadSource,
          observation: uploadObs,
          isPublished: true,
        },
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCollections(res.collections);
      setVideoTitle('');
      setVideoPrompt('');
      setVideoPreviewUrl('');
      setNotice('Vídeo enviado e publicado no acervo de Branding.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao enviar vídeo.');
    } finally {
      setBusy(false);
      if (videoFileRef.current) videoFileRef.current.value = '';
    }
  };

  const handleUploadHtmlFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await readFileAsText(file);
    setHtmlCode(text);
    if (!htmlTitle.trim()) {
      setHtmlTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
    }
  };

  const handleSaveHtmlTemplate = async () => {
    if (!selected || htmlTitle.trim().length < 2 || htmlCode.trim().length < 15) {
      setError('Informe um título e cole ou envie um arquivo HTML válido.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await uploadAsset({
        data: {
          collectionId: selected.id,
          title: htmlTitle.trim(),
          description: htmlDescription.trim() || undefined,
          kind: uploadKind === 'html_snippet' ? 'html_snippet' : 'site_template',
          segment: uploadSegment,
          format: uploadKind === 'html_snippet' ? 'html' : 'site',
          style: uploadStyle,
          campaign: uploadCampaign,
          htmlCode,
          mimeType: 'text/html',
          license: uploadLicense,
          sourceName: uploadSource,
          observation: uploadObs,
          isPublished: true,
        },
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCollections(res.collections);
      setHtmlTitle('');
      setHtmlDescription('');
      setHtmlCode('');
      setNotice('Template de Site / HTML salvo e publicado no acervo de Branding.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar template HTML.');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (asset: AdminBrandingAsset) => {
    setEditingAsset(asset);
    setEditTitle(asset.title);
    setEditPrompt(asset.prompt);
    setEditHtml(asset.htmlCode || '');
    setEditLicense(asset.license);
  };

  const handleSaveEditAsset = async () => {
    if (!selected || !editingAsset) return;
    setBusy(true);
    setError('');
    try {
      const res = await updateAsset({
        data: {
          collectionId: selected.id,
          assetId: editingAsset.id,
          title: editTitle.trim(),
          prompt: editPrompt.trim(),
          htmlCode: editingAsset.htmlCode !== undefined ? editHtml : undefined,
          license: editLicense.trim(),
        },
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCollections(res.collections);
      setEditingAsset(null);
      setNotice('Item atualizado com sucesso.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao atualizar item.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAsset = async (asset: AdminBrandingAsset) => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const res = await deleteAsset({ data: { collectionId: selected.id, assetId: asset.id } });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCollections(res.collections);
      setNotice(`Item "${asset.title}" removido.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao remover item.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="admin-branding-studio-panel">
      {/* Header */}
      <div className="ds-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Palette size={17} />
            Admin Branding Studio — Artes Visuais, Referências, Vídeos, Logos, Sites & HTML
          </h2>
          <p className="mt-0.5 text-xs opacity-70">
            Mesmo fluxo do Admin de Álbuns, dedicado exclusivamente ao Branding: organize coleções por segmento,
            suba artes em lote, vídeos MP4/WebM, logos e templates HTML com prévia ao vivo.
          </p>
        </div>
        <button
          type="button"
          className="ds-btn ds-btn-primary ds-btn-sm"
          onClick={() => setShowNewForm((v) => !v)}
        >
          <Plus size={14} /> Nova coleção de Branding
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {/* New Collection Form */}
      {showNewForm && (
        <div className="ds-card space-y-3 p-4">
          <h3 className="text-sm font-semibold">Criar nova coleção de Branding</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              className="ds-input"
              placeholder="Título (ex.: Cafeterias · Artes & Sites)"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <select
              className="ds-input"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as AdminBrandingCategory)}
            >
              {ADMIN_BRANDING_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {ADMIN_BRANDING_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
            <select
              className="ds-input"
              value={newSegment}
              onChange={(e) => setNewSegment(e.target.value as BrandingSegmentId)}
            >
              {BRANDING_SEGMENT_IDS.map((s) => (
                <option key={s} value={s}>
                  {BRANDING_SEGMENT_PROFILES[s].label}
                </option>
              ))}
            </select>
            <input
              className="ds-input"
              placeholder="Selo opcional (ex.: Novo, 2026)"
              value={newBadge}
              onChange={(e) => setNewBadge(e.target.value)}
            />
            <input
              className="ds-input sm:col-span-2 lg:col-span-4"
              placeholder="Subtítulo / descrição do uso"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() => void handleCreateCollection()}
            >
              {busy ? <LoaderCircle size={13} className="ds-spinner" /> : <Check size={13} />}
              Salvar coleção
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => setShowNewForm(false)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Main Split Layout (just like AdminAlbumsPanel: Sidebar List + Right Workspace) */}
      <div className="grid gap-4 lg:grid-cols-[290px_1fr]">
        {/* Left Sidebar */}
        <div className="ds-card flex flex-col gap-3 p-3">
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                categoryFilter === 'all' ? 'bg-[#E5484D] text-white' : 'bg-white/5 opacity-75 hover:opacity-100'
              }`}
            >
              Tudo ({collections.length})
            </button>
            {ADMIN_BRANDING_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategoryFilter(c)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  categoryFilter === c ? 'bg-[#E5484D] text-white' : 'bg-white/5 opacity-75 hover:opacity-100'
                }`}
              >
                {ADMIN_BRANDING_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs opacity-60">Carregando coleções…</div>
          ) : (
            <div className="space-y-1.5">
              {filteredCollections.map((col) => {
                const isSel = selected?.id === col.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setSelectedId(col.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                      isSel
                        ? 'border-[#E5484D] bg-[#E5484D]/15'
                        : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.06]'
                    }`}
                  >
                    {col.coverSrc ? (
                      <img src={col.coverSrc} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10">
                        <Images size={16} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{col.title}</p>
                      <p className="truncate text-[10.5px] opacity-65">
                        {ADMIN_BRANDING_CATEGORY_LABELS[col.category]} · {col.items.length} item(ns)
                      </p>
                      <span className="text-[10px] opacity-55">
                        {col.isPublished ? 'Publicado' : 'Rascunho'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Collection Detail + Uploader + Grid */}
        {selected ? (
          <div className="space-y-4">
            {/* Collection Header & Visibility Toggles */}
            <div className="ds-card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold">{selected.title}</h3>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10.5px]">
                    {BRANDING_SEGMENT_PROFILES[selected.segment].label}
                  </span>
                  <span className="rounded-full bg-[#E5484D]/20 px-2 py-0.5 text-[10.5px] text-red-200">
                    {ADMIN_BRANDING_CATEGORY_LABELS[selected.category]}
                  </span>
                </div>
                <p className="mt-0.5 text-xs opacity-70">{selected.subtitle}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => void handleToggleCollectionFlag(selected, { isPublished: !selected.isPublished })}
                >
                  {selected.isPublished ? <Eye size={13} /> : <EyeOff size={13} />}
                  {selected.isPublished ? 'Publicado' : 'Rascunho'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => void handleToggleCollectionFlag(selected, { showInBranding: !selected.showInBranding })}
                >
                  {selected.showInBranding ? '✓ Branding' : 'Branding'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => void handleToggleCollectionFlag(selected, { showInSocial: !selected.showInSocial })}
                >
                  {selected.showInSocial ? '✓ Social' : 'Social'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => void handleToggleCollectionFlag(selected, { showInWebsite: !selected.showInWebsite })}
                >
                  {selected.showInWebsite ? '✓ Sites' : 'Sites'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => void handleDeleteCollection(selected)}
                  title="Excluir coleção"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            {/* Complete Upload Hub: Batch Images/Arts/Logos/Refs | Videos | Site & HTML */}
            <div className="ds-card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setUploadMode('batch_images')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      uploadMode === 'batch_images' ? 'bg-[#E5484D] text-white' : 'bg-white/5 opacity-80'
                    }`}
                  >
                    <ImagePlus size={13} /> Subir Artes, Referências & Logos
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode('video')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      uploadMode === 'video' ? 'bg-[#E5484D] text-white' : 'bg-white/5 opacity-80'
                    }`}
                  >
                    <Film size={13} /> Subir Vídeo (MP4/WebM)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode('site_html')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      uploadMode === 'site_html' ? 'bg-[#E5484D] text-white' : 'bg-white/5 opacity-80'
                    }`}
                  >
                    <FileCode2 size={13} /> Subir Site / Template HTML
                  </button>
                </div>
              </div>

              {/* Shared Metadata Row */}
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] opacity-70">Segmento</label>
                  <select
                    className="ds-input"
                    value={uploadSegment}
                    onChange={(e) => setUploadSegment(e.target.value as BrandingSegmentId)}
                  >
                    {BRANDING_SEGMENT_IDS.map((s) => (
                      <option key={s} value={s}>
                        {BRANDING_SEGMENT_PROFILES[s].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] opacity-70">Formato</label>
                  <select
                    className="ds-input"
                    value={uploadFormat}
                    onChange={(e) => setUploadFormat(e.target.value as AdminBrandingFormat)}
                  >
                    {ADMIN_BRANDING_FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {f.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] opacity-70">Estilo / Campanha</label>
                  <input
                    className="ds-input"
                    value={uploadStyle}
                    onChange={(e) => setUploadStyle(e.target.value)}
                    placeholder="Editorial, Minimalista, Luxo…"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] opacity-70">Licença / Autorização</label>
                  <input
                    className="ds-input"
                    value={uploadLicense}
                    onChange={(e) => setUploadLicense(e.target.value)}
                    placeholder="Próprio / CC0 / Banco liberado"
                  />
                </div>
              </div>

              {uploadMode === 'batch_images' && (
                <div className="space-y-3 rounded-xl border border-dashed border-white/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium">Tipo de arquivo:</span>
                      {(['visual_art', 'reference', 'logo'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setUploadKind(k)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            uploadKind === k ? 'bg-white text-black' : 'bg-white/10 opacity-80'
                          }`}
                        >
                          {ADMIN_BRANDING_ASSET_KIND_LABELS[k]}
                        </button>
                      ))}
                    </div>
                    <input
                      ref={batchImgRef}
                      data-testid="admin-branding-batch-image-input"
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => void handleBatchImageUpload(e.target.files)}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      onClick={() => batchImgRef.current?.click()}
                    >
                      {busy ? <LoaderCircle size={13} className="ds-spinner" /> : <Upload size={13} />}
                      Selecionar várias imagens (lote)
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      className="ds-input"
                      value={uploadCampaign}
                      onChange={(e) => setUploadCampaign(e.target.value)}
                      placeholder="Campanha / tema (ex.: Lançamento, Cardápio)"
                    />
                    <input
                      className="ds-input"
                      value={uploadObs}
                      onChange={(e) => setUploadObs(e.target.value)}
                      placeholder="Observação / fonte (opcional)"
                    />
                  </div>
                </div>
              )}

              {uploadMode === 'video' && (
                <div className="space-y-3 rounded-xl border border-dashed border-white/20 p-4">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      className="ds-input"
                      value={videoTitle}
                      onChange={(e) => setVideoTitle(e.target.value)}
                      placeholder="Título do vídeo (ex.: Reels Cafeteria Extração)"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        ref={videoFileRef}
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={(e) => void handleSelectVideoFile(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => videoFileRef.current?.click()}
                      >
                        <Film size={13} /> Escolher vídeo (MP4/WebM)
                      </button>
                      <button
                        type="button"
                        disabled={busy || !videoPreviewUrl}
                        className="ds-btn ds-btn-primary ds-btn-sm"
                        onClick={() => void handleUploadVideo()}
                      >
                        <Upload size={13} /> Enviar vídeo
                      </button>
                    </div>
                  </div>
                  <input
                    className="ds-input"
                    value={videoPrompt}
                    onChange={(e) => setVideoPrompt(e.target.value)}
                    placeholder="Direção / prompt de referência do vídeo (opcional)"
                  />
                  {videoPreviewUrl && (
                    <video
                      src={videoPreviewUrl}
                      controls
                      className="max-h-56 w-full rounded-xl border border-white/10 bg-black"
                    />
                  )}
                </div>
              )}

              {uploadMode === 'site_html' && (
                <div className="space-y-3 rounded-xl border border-dashed border-white/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      {(['site_template', 'html_snippet'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setUploadKind(k)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            uploadKind === k ? 'bg-white text-black' : 'bg-white/10 opacity-80'
                          }`}
                        >
                          {ADMIN_BRANDING_ASSET_KIND_LABELS[k]}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        ref={htmlFileRef}
                        type="file"
                        accept=".html,.htm,text/html"
                        className="hidden"
                        onChange={(e) => void handleUploadHtmlFile(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => htmlFileRef.current?.click()}
                      >
                        <Upload size={13} /> Carregar arquivo .html
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="ds-btn ds-btn-primary ds-btn-sm"
                        onClick={() => void handleSaveHtmlTemplate()}
                      >
                        <Save size={13} /> Publicar Site / HTML
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      className="ds-input"
                      value={htmlTitle}
                      onChange={(e) => setHtmlTitle(e.target.value)}
                      placeholder="Título do Site / Template HTML"
                    />
                    <input
                      className="ds-input"
                      value={htmlDescription}
                      onChange={(e) => setHtmlDescription(e.target.value)}
                      placeholder="Descrição curta (seções, propósito, segmento)"
                    />
                  </div>
                  <div className="grid gap-3 lg:grid-cols-2">
                    <textarea
                      rows={8}
                      className="ds-input font-mono text-xs"
                      value={htmlCode}
                      onChange={(e) => setHtmlCode(e.target.value)}
                      placeholder="<!doctype html><html><body>...</body></html>"
                    />
                    <div className="overflow-hidden rounded-xl border border-white/15 bg-white">
                      {htmlCode.trim() ? (
                        <iframe
                          title="Prévia ao vivo do HTML"
                          srcDoc={htmlCode}
                          sandbox="allow-scripts"
                          className="h-52 w-full border-0"
                        />
                      ) : (
                        <div className="flex h-52 items-center justify-center bg-[#0D0D11] text-xs text-white/50">
                          Prévia ao vivo do HTML aparecerá aqui
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Assets Grid */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {selected.items.map((asset) => (
                <div key={asset.id} className="ds-card flex flex-col overflow-hidden">
                  <div className="relative h-44 bg-black/40">
                    {asset.kind === 'video' ? (
                      <video src={asset.src} controls className="h-full w-full object-cover" />
                    ) : asset.htmlCode ? (
                      <iframe
                        title={asset.title}
                        srcDoc={asset.htmlCode}
                        sandbox=""
                        className="pointer-events-none h-full w-full border-0 bg-white"
                      />
                    ) : (
                      <img src={asset.src} alt={asset.title} className="h-full w-full object-cover" />
                    )}
                    <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                      {ADMIN_BRANDING_ASSET_KIND_LABELS[asset.kind]} · {asset.format.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <strong className="line-clamp-1">{asset.title}</strong>
                      <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                        {BRANDING_SEGMENT_PROFILES[asset.segment].label}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[11px] opacity-70">{asset.prompt || asset.description}</p>
                    <p className="text-[10px] opacity-55">Licença: {asset.license}</p>
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => setPreviewAsset(asset)}
                      >
                        <Eye size={11} /> Ver
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => openEditModal(asset)}
                      >
                        <Pencil size={11} /> Editar
                      </button>
                      {asset.htmlCode && (
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary ds-btn-sm"
                          onClick={() => {
                            void navigator.clipboard?.writeText(asset.htmlCode!);
                            setNotice('Código HTML copiado!');
                          }}
                        >
                          <Copy size={11} /> HTML
                        </button>
                      )}
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => void handleDeleteAsset(asset)}
                        aria-label={`Remover ${asset.title}`}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {selected.items.length === 0 && (
                <div className="ds-card col-span-full p-8 text-center text-xs opacity-65">
                  Nenhum item nesta coleção ainda. Use o painel acima para subir artes visuais, referências,
                  vídeos, logos ou templates HTML.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="ds-card p-8 text-center text-xs opacity-65">
            Selecione ou crie uma coleção de Branding ao lado.
          </div>
        )}
      </div>

      {/* Preview Modal via Body Portal */}
      {previewAsset && typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setPreviewAsset(null)}
          >
            <div
              className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#121216] p-5 text-white shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div>
                  <strong className="text-sm">{previewAsset.title}</strong>
                  <p className="text-xs text-white/60">
                    {ADMIN_BRANDING_ASSET_KIND_LABELS[previewAsset.kind]} ·{' '}
                    {BRANDING_SEGMENT_PROFILES[previewAsset.segment].label} · Licença: {previewAsset.license}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewAsset(null)}
                  className="rounded-lg border border-white/15 p-1.5"
                >
                  <X size={15} />
                </button>
              </div>
              {previewAsset.kind === 'video' ? (
                <video src={previewAsset.src} controls className="max-h-[65vh] w-full rounded-xl bg-black" />
              ) : previewAsset.htmlCode ? (
                <iframe
                  title={previewAsset.title}
                  srcDoc={previewAsset.htmlCode}
                  sandbox="allow-scripts"
                  className="h-[65vh] w-full rounded-xl border border-white/15 bg-white"
                />
              ) : (
                <img
                  src={previewAsset.src}
                  alt={previewAsset.title}
                  className="mx-auto max-h-[65vh] rounded-xl object-contain"
                />
              )}
              <p className="rounded-xl bg-white/5 p-3 text-xs text-white/80">
                <Sparkles size={12} className="mr-1 inline" />
                {previewAsset.prompt}
              </p>
            </div>
          </div>,
          document.body,
        )}

      {/* Edit Modal via Body Portal */}
      {editingAsset && typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setEditingAsset(null)}
          >
            <div
              className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#121216] p-5 text-white shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <strong className="flex items-center gap-1.5 text-sm">
                  <Code2 size={14} /> Editar item — {editingAsset.title}
                </strong>
                <button
                  type="button"
                  onClick={() => setEditingAsset(null)}
                  className="rounded-lg border border-white/15 p-1.5"
                >
                  <X size={15} />
                </button>
              </div>
              <input
                className="ds-input w-full"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Título"
              />
              <textarea
                rows={3}
                className="ds-input w-full"
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                placeholder="Prompt / direção visual"
              />
              {editingAsset.htmlCode !== undefined && (
                <textarea
                  rows={6}
                  className="ds-input w-full font-mono text-xs"
                  value={editHtml}
                  onChange={(e) => setEditHtml(e.target.value)}
                  placeholder="Código HTML"
                />
              )}
              <input
                className="ds-input w-full"
                value={editLicense}
                onChange={(e) => setEditLicense(e.target.value)}
                placeholder="Licença / fonte"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => setEditingAsset(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => void handleSaveEditAsset()}
                >
                  <Save size={13} /> Salvar alterações
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

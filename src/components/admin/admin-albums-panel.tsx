import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  Copy,
  ExternalLink,
  Edit3,
  Eye,
  EyeOff,
  FolderPlus,
  Globe,
  Images,
  LoaderCircle,
  MessageSquare,
  PawPrint,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BUILTIN_STUDIO_ALBUMS,
  buildDefaultSwapPrompt,
  type AlbumSubjectType,
  type PetSpeciesTag,
  type StudioAlbum,
  type StudioAlbumScene,
} from '@/lib/studio/albums-catalog';
import {
  deleteStudioAlbum,
  deleteStudioAlbumScene,
  getAdminStudioAlbums,
  suggestStudioScenePrompt,
  updateStudioAlbumScene,
  uploadStudioAlbumScene,
  upsertStudioAlbum,
} from '@/lib/studio/albums-catalog.functions';
import { allocatePublicAlbumSlug, describePublicAlbumPage } from '@/lib/studio/public-album-route';
import { SINGLE_ALBUM_OFFER } from '@/lib/billing/pricing-catalog';

const PUBLIC_PAGE_REFERENCE_COUNT = SINGLE_ALBUM_OFFER.postsCount;
const PUBLIC_PAGE_PRICE = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(SINGLE_ALBUM_OFFER.priceBrl);

const SUBJECT_LABELS: Record<AlbumSubjectType, string> = {
  pet: 'Pets (Gato & Cachorro)',
  produto: 'Produto / Marca',
  mulher: 'Mulher',
  homem: 'Homem',
  familia: 'Família / Casal',
  bebe: 'Bebê / Infantil',
};

const SPECIES_LABELS: Record<PetSpeciesTag, string> = {
  both: 'Gato e Cachorro',
  dog: 'Cachorro',
  cat: 'Gato',
};

function fileToBase64WithDimensions(
  file: File,
): Promise<{ base64: string; mimeType: string; dataUrl: string; width?: number; height?: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Não foi possível ler ${file.name}.`));
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const base64 = dataUrl.split(',')[1] ?? '';
      const img = new Image();
      img.onload = () => {
        resolve({
          base64,
          mimeType: file.type || 'image/jpeg',
          dataUrl,
          width: img.naturalWidth || undefined,
          height: img.naturalHeight || undefined,
        });
      };
      img.onerror = () => {
        resolve({
          base64,
          mimeType: file.type || 'image/jpeg',
          dataUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function titleFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'Nova cena de estúdio';
}

export function AdminAlbumsPanel() {
  const fetchAlbums = useServerFn(getAdminStudioAlbums);
  const saveAlbumFn = useServerFn(upsertStudioAlbum);
  const removeAlbumFn = useServerFn(deleteStudioAlbum);
  const uploadSceneFn = useServerFn(uploadStudioAlbumScene);
  const updateSceneFn = useServerFn(updateStudioAlbumScene);
  const removeSceneFn = useServerFn(deleteStudioAlbumScene);
  const suggestPromptFn = useServerFn(suggestStudioScenePrompt);

  const [albums, setAlbums] = useState<StudioAlbum[]>(BUILTIN_STUDIO_ALBUMS);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>(BUILTIN_STUDIO_ALBUMS[0]?.id ?? '');
  const [loading, setLoading] = useState(true);
  const [catalogReady, setCatalogReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Create/edit album form
  const [albumFormOpen, setAlbumFormOpen] = useState(false);
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [albumDraft, setAlbumDraft] = useState({
    title: '',
    subtitle: '',
    theme: '',
    badge: '',
    subjectType: 'pet' as AlbumSubjectType,
    showInEstudio: true,
    showInChat: true,
    isPublished: false,
  });

  // Upload single/batch scenes
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingUpload, setPendingUpload] = useState<{
    base64: string;
    mimeType: string;
    dataUrl: string;
    width?: number;
    height?: number;
    title: string;
    alt: string;
    swapPrompt: string;
    petSpecies: PetSpeciesTag;
    referenceSpecies: 'dog' | 'cat';
  } | null>(null);
  const [suggestingPrompt, setSuggestingPrompt] = useState(false);
  const [batchUploadProgress, setBatchUploadProgress] = useState<{ current: number; total: number } | null>(null);

  // Edit existing scene modal
  const [editingScene, setEditingScene] = useState<StudioAlbumScene | null>(null);
  const [sceneEditDraft, setSceneEditDraft] = useState({
    title: '',
    alt: '',
    swapPrompt: '',
    petSpecies: 'both' as PetSpeciesTag,
  });

  const loadAlbums = useCallback(async () => {
    setLoading(true);
    setCatalogReady(false);
    setError('');
    try {
      const res = await fetchAlbums();
      if (!res.ok) {
        setError(res.error);
      } else {
        setAlbums(res.albums);
        setCatalogReady(true);
        setSelectedAlbumId((prev) =>
          res.albums.some((a) => a.id === prev) ? prev : res.albums[0]?.id ?? '',
        );
      }
    } catch {
      setError('Não foi possível carregar os álbuns do servidor.');
    } finally {
      setLoading(false);
    }
  }, [fetchAlbums]);

  useEffect(() => {
    void loadAlbums();
  }, [loadAlbums]);

  const activeAlbum = useMemo(
    () => albums.find((a) => a.id === selectedAlbumId) ?? albums[0] ?? null,
    [albums, selectedAlbumId],
  );

  const activePage = useMemo(() => activeAlbum ? describePublicAlbumPage(activeAlbum, albums) : null, [activeAlbum, albums]);
  const pageReady = Boolean(activePage && activePage.references.length >= PUBLIC_PAGE_REFERENCE_COUNT);
  const editingPage = editingAlbumId ? albums.find(album => album.id === editingAlbumId) : undefined;
  const draftPagePath = editingPage
    ? describePublicAlbumPage(editingPage, albums).path
    : albumDraft.title.trim().length >= 2 ? `/album/${allocatePublicAlbumSlug(albumDraft.title, albums)}` : '';

  const openNewAlbumForm = () => {
    setEditingAlbumId(null);
    setAlbumDraft({
      title: '',
      subtitle: '',
      theme: '',
      badge: '',
      subjectType: 'pet',
      showInEstudio: true,
      showInChat: true,
      isPublished: false,
    });
    setAlbumFormOpen(true);
  };

  const openEditAlbumForm = (album: StudioAlbum) => {
    setEditingAlbumId(album.id);
    setAlbumDraft({
      title: album.title,
      subtitle: album.subtitle,
      theme: album.theme,
      badge: album.badge ?? '',
      subjectType: album.subjectType,
      showInEstudio: album.showInEstudio,
      showInChat: album.showInChat,
      isPublished: album.isPublished,
    });
    setAlbumFormOpen(true);
  };

  const handleSaveAlbum = async () => {
    if (albumDraft.title.trim().length < 2 || albumDraft.theme.trim().length < 2) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await saveAlbumFn({
        data: {
          id: editingAlbumId ?? undefined,
          title: albumDraft.title.trim(),
          subtitle: albumDraft.subtitle.trim(),
          theme: albumDraft.theme.trim(),
          badge: albumDraft.badge.trim(),
          subjectType: albumDraft.subjectType,
          showInEstudio: albumDraft.showInEstudio,
          showInChat: albumDraft.showInChat,
          isPublished: albumDraft.isPublished,
        },
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        setAlbums(res.albums);
        setSelectedAlbumId(res.album.id);
        setAlbumFormOpen(false);
        setNotice(
          res.album.isPublished ? `Álbum "${res.album.title}" atualizado. Confira a disponibilidade da página abaixo.` : `Rascunho "${res.album.title}" salvo. Adicione as referências para publicar a página.`,
        );
      }
    } catch {
      setError('Erro ao salvar álbum.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickToggle = async (
    album: StudioAlbum,
    field: 'showInEstudio' | 'showInChat' | 'isPublished',
  ) => {
    setBusy(true);
    setError('');
    try {
      const res = await saveAlbumFn({
        data: {
          id: album.id,
          title: album.title,
          subtitle: album.subtitle,
          theme: album.theme,
          badge: album.badge ?? '',
          subjectType: album.subjectType,
          showInEstudio: field === 'showInEstudio' ? !album.showInEstudio : album.showInEstudio,
          showInChat: field === 'showInChat' ? !album.showInChat : album.showInChat,
          isPublished: field === 'isPublished' ? !album.isPublished : album.isPublished,
        },
      });
      if (res.ok) {
        setAlbums(res.albums);
        setNotice(`Visibilidade de "${album.title}" atualizada.`);
      } else {
        setError(res.error);
      }
    } catch {
      setError('Falha ao atualizar visibilidade.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishPage = async () => {
    if (!activeAlbum || !pageReady || !catalogReady || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await saveAlbumFn({ data: {
        id: activeAlbum.id, title: activeAlbum.title, subtitle: activeAlbum.subtitle,
        theme: activeAlbum.theme, badge: activeAlbum.badge ?? '', subjectType: activeAlbum.subjectType,
        showInEstudio: true, showInChat: activeAlbum.showInChat, isPublished: true,
        publishPublicPage: true,
      } });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAlbums(res.albums);
      setNotice(`Página "${res.album.title}" publicada. Use o link do álbum para divulgar.`);
    } catch {
      setError('Não foi possível publicar a página. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPage = async () => {
    if (!activePage?.visible || !catalogReady) return;
    try {
      await navigator.clipboard.writeText(new URL(activePage.path, window.location.origin).href);
      setNotice('Link da página copiado.');
    } catch {
      setError('Não foi possível copiar automaticamente. Abra a página e copie o endereço.');
    }
  };

  const handleDeleteAlbum = async (album: StudioAlbum) => {
    setBusy(true);
    setError('');
    try {
      const res = await removeAlbumFn({ data: { albumId: album.id } });
      if (res.ok) {
        setAlbums(res.albums);
        setSelectedAlbumId(res.albums[0]?.id ?? '');
        setNotice(`Álbum "${album.title}" removido.`);
      } else {
        setError(res.error);
      }
    } catch {
      setError('Falha ao remover álbum.');
    } finally {
      setBusy(false);
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0 || !activeAlbum) return;
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setError('Selecione arquivos de imagem JPG, PNG ou WebP.');
      return;
    }

    setError('');
    setNotice('');

    // Single image: open rich preview + prompt composer (with AI Vision suggestion!)
    if (imageFiles.length === 1) {
      const file = imageFiles[0];
      if (file.size > 8 * 1024 * 1024) {
        setError('A imagem deve ter no máximo 8 MB.');
        return;
      }
      try {
        const parsed = await fileToBase64WithDimensions(file);
        const autoTitle = titleFromFilename(file.name);
        const autoPrompt = buildDefaultSwapPrompt({
          title: autoTitle,
          subjectType: activeAlbum.subjectType,
          theme: activeAlbum.theme,
          petSpecies: activeAlbum.subjectType === 'pet' ? 'both' : undefined,
        });
        setPendingUpload({
          ...parsed,
          title: autoTitle,
          alt: `${autoTitle} — cenário do álbum ${activeAlbum.title}`,
          swapPrompt: autoPrompt,
          petSpecies: 'both',
          referenceSpecies: 'dog',
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao ler imagem.');
      }
      return;
    }

    // Multiple images: fast batch upload directly into the album with auto-prepared swap prompts!
    setBusy(true);
    let uploadedCount = 0;
    let latestAlbums = albums;

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      setBatchUploadProgress({ current: i + 1, total: imageFiles.length });
      if (file.size > 8 * 1024 * 1024) continue;
      try {
        const parsed = await fileToBase64WithDimensions(file);
        const autoTitle = titleFromFilename(file.name);
        const res = await uploadSceneFn({
          data: {
            albumId: activeAlbum.id,
            title: autoTitle,
            alt: `${autoTitle} — cenário do álbum ${activeAlbum.title}`,
            swapPrompt: buildDefaultSwapPrompt({
              title: autoTitle,
              subjectType: activeAlbum.subjectType,
              theme: activeAlbum.theme,
              petSpecies: activeAlbum.subjectType === 'pet' ? 'both' : undefined,
            }),
            subjectType: activeAlbum.subjectType,
            petSpecies: activeAlbum.subjectType === 'pet' ? 'both' : undefined,
            imageBase64: parsed.base64,
            mimeType: parsed.mimeType,
            width: parsed.width,
            height: parsed.height,
          },
        });
        if (res.ok) {
          latestAlbums = res.albums;
          uploadedCount++;
        }
      } catch {
        // continue remaining files
      }
    }

    setBatchUploadProgress(null);
    setBusy(false);
    setAlbums(latestAlbums);
    if (uploadedCount > 0) {
      setNotice(
        `${uploadedCount} imagem(ns) adicionada(s) em "${activeAlbum.title}" com prompts prontos. Confira o status da página.`,
      );
    } else {
      setError('Não foi possível enviar as imagens selecionadas.');
    }
  };

  const handleSuggestPromptWithAI = async () => {
    if (!pendingUpload || !activeAlbum) return;
    setSuggestingPrompt(true);
    setError('');
    try {
      const res = await suggestPromptFn({
        data: {
          imageBase64: pendingUpload.base64,
          mimeType: pendingUpload.mimeType,
          subjectType: activeAlbum.subjectType,
          theme: activeAlbum.theme,
          title: pendingUpload.title,
        },
      });
      if (res.ok) {
        setPendingUpload((prev) =>
          prev
            ? {
                ...prev,
                title: res.title || prev.title,
                alt: res.alt || prev.alt,
                swapPrompt: res.swapPrompt || prev.swapPrompt,
              }
            : null,
        );
      } else {
        setError(res.error);
      }
    } catch {
      setError('Não foi possível gerar sugestão de prompt agora.');
    } finally {
      setSuggestingPrompt(false);
    }
  };

  const handleConfirmSingleUpload = async () => {
    if (!pendingUpload || !activeAlbum || pendingUpload.title.trim().length < 2) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await uploadSceneFn({
        data: {
          albumId: activeAlbum.id,
          title: pendingUpload.title.trim(),
          alt: pendingUpload.alt.trim(),
          swapPrompt: pendingUpload.swapPrompt.trim(),
          subjectType: activeAlbum.subjectType,
          petSpecies: activeAlbum.subjectType === 'pet' ? pendingUpload.petSpecies : undefined,
          referenceSpecies: activeAlbum.subjectType === 'pet' ? pendingUpload.referenceSpecies : undefined,
          imageBase64: pendingUpload.base64,
          mimeType: pendingUpload.mimeType,
          width: pendingUpload.width,
          height: pendingUpload.height,
        },
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        setAlbums(res.albums);
        setPendingUpload(null);
        setNotice(
          `Imagem "${pendingUpload.title.trim()}" publicada em "${activeAlbum.title}" — referência salva no catálogo.`,
        );
      }
    } catch {
      setError('Falha ao publicar imagem no álbum.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSceneEdit = async () => {
    if (!editingScene || !activeAlbum) return;
    setBusy(true);
    setError('');
    try {
      const res = await updateSceneFn({
        data: {
          albumId: activeAlbum.id,
          sceneId: editingScene.id,
          title: sceneEditDraft.title.trim(),
          alt: sceneEditDraft.alt.trim(),
          swapPrompt: sceneEditDraft.swapPrompt.trim(),
          petSpecies: activeAlbum.subjectType === 'pet' ? sceneEditDraft.petSpecies : undefined,
        },
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        setAlbums(res.albums);
        setEditingScene(null);
        setNotice('Cena e prompt atualizados com sucesso.');
      }
    } catch {
      setError('Erro ao salvar alterações da cena.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteScene = async (scene: StudioAlbumScene) => {
    if (!activeAlbum) return;
    setBusy(true);
    setError('');
    try {
      const res = await removeSceneFn({ data: { albumId: activeAlbum.id, sceneId: scene.id } });
      if (res.ok) {
        setAlbums(res.albums);
        setNotice(`Cena "${scene.title}" removida do álbum.`);
      } else {
        setError(res.error);
      }
    } catch {
      setError('Erro ao remover cena.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && (
        <div className="ds-card ds-card-pad" style={{ borderColor: 'rgba(239,68,68,0.45)', color: '#f87171', fontSize: 13 }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="ds-card ds-card-pad" style={{ borderColor: 'rgba(34,197,94,0.45)', color: '#4ade80', fontSize: 13 }}>
          {notice}
        </div>
      )}

      {/* Futuristic Minimalist Studio Cockpit Header */}
      <div
        style={{
          borderRadius: 20,
          border: '1px solid rgba(255,255,255,0.1)',
          background:
            'radial-gradient(ellipse 80% 100% at 0% 0%, rgba(229,72,77,0.12), transparent 55%), linear-gradient(180deg, rgba(15,15,22,0.96) 0%, rgba(8,8,12,0.98) 100%)',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          boxShadow: '0 20px 50px -24px rgba(0,0,0,0.85)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 10.5, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#f87171' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#E5484D', boxShadow: '0 0 10px #E5484D' }} />
              ESTÚDIO · PÁGINAS E REFERÊNCIAS
            </div>
            <h3 style={{ margin: '5px 0 0', fontSize: 18, fontWeight: 600, letterSpacing: '-0.025em', color: '#f5f5f7' }}>
              Álbuns e páginas de venda
            </h3>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => void loadAlbums()} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'ms-spinner' : ''} /> Sincronizar
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={openNewAlbumForm}
              disabled={!catalogReady || busy}
              style={{ background: '#E5484D', borderColor: 'transparent', color: '#fff' }}
            >
              <FolderPlus size={14} /> Criar página de álbum
            </button>
          </div>
        </div>

        {/* Minimalist Telemetry Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
          <div style={{ padding: '10px 14px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.025)' }}>
            <div style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.52)' }}>Álbuns no Admin</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#ffffff', marginTop: 2 }}>{albums.length}</div>
          </div>
          <div style={{ padding: '10px 14px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.025)' }}>
            <div style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.52)' }}>Publicados</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#4ade80', marginTop: 2 }}>
              {albums.filter((a) => a.isPublished).length}
            </div>
          </div>
          <div style={{ padding: '10px 14px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.025)' }}>
            <div style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.52)' }}>Cenários HD</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#f5f5f7', marginTop: 2 }}>
              {albums.reduce((sum, a) => sum + a.scenes.length, 0)}
            </div>
          </div>
        </div>

        {/* 1-Click Seasonal Album Templates */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.07)' }}>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', fontWeight: 600 }}>
            Criar álbum rápido:
          </span>
          {(
            [
              { title: 'Dia das Mães', theme: 'Dia das Mães', badge: 'Sazonal', subjectType: 'mulher' as AlbumSubjectType },
              { title: 'Páscoa & Chocolates', theme: 'Páscoa', badge: 'Comercial', subjectType: 'produto' as AlbumSubjectType },
              { title: 'Dia dos Namorados', theme: 'Namorados', badge: 'Romântico', subjectType: 'familia' as AlbumSubjectType },
              { title: 'Retrato Corporativo LinkedIn', theme: 'Corporativo', badge: 'Executivo', subjectType: 'homem' as AlbumSubjectType },
              { title: 'Black Friday & Ofertas', theme: 'Black Friday', badge: 'Alta Conversão', subjectType: 'produto' as AlbumSubjectType },
            ] as const
          ).map((tpl) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => {
                setEditingAlbumId(null);
                setAlbumDraft({
                  title: `Álbum ${tpl.title}`,
                  subtitle: `Cenários exclusivos de ${tpl.title} com fotorrealismo 2K`,
                  theme: tpl.theme,
                  badge: tpl.badge,
                  subjectType: tpl.subjectType,
                  showInEstudio: true,
                  showInChat: true,
                  isPublished: false,
                });
                setAlbumFormOpen(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 11px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.04)',
                color: '#e4e4e7',
                fontSize: 11.5,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <Plus size={11} /> {tpl.title}
            </button>
          ))}
        </div>
      </div>

      {/* Create / Edit Album Modal Card */}
      {albumFormOpen && (
        <div className="ds-card ds-card-pad-lg" style={{ borderColor: 'var(--accent)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong style={{ fontSize: 15 }}>
              {editingAlbumId ? 'Editar álbum e página' : 'Criar página de álbum'}
            </strong>
            <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setAlbumFormOpen(false)}>
              <X size={14} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              Nome do álbum
              <input
                className="ds-input"
                placeholder="Ex.: Álbum de Pets, Natal, Dia das Mães..."
                value={albumDraft.title}
                onChange={(e) => setAlbumDraft((d) => ({ ...d, title: e.target.value }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              Tema / Categoria
              <input
                className="ds-input"
                placeholder="Ex.: Pets, Natal, Páscoa, Luxo..."
                value={albumDraft.theme}
                onChange={(e) => setAlbumDraft((d) => ({ ...d, theme: e.target.value }))}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              Tipo de substituição (prompt)
              <select
                className="ds-input"
                value={albumDraft.subjectType}
                onChange={(e) => setAlbumDraft((d) => ({ ...d, subjectType: e.target.value as AlbumSubjectType }))}
              >
                <option value="pet">Pets (Gato e Cachorro)</option>
                <option value="produto">Produto / Marca</option>
                <option value="mulher">Mulher</option>
                <option value="homem">Homem</option>
                <option value="familia">Família / Casal</option>
                <option value="bebe">Bebê / Infantil</option>
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              Selo curto (opcional)
              <input
                className="ds-input"
                placeholder="Ex.: Gato & Cachorro, Sazonal, Novo"
                value={albumDraft.badge}
                onChange={(e) => setAlbumDraft((d) => ({ ...d, badge: e.target.value }))}
              />
            </label>
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, marginTop: 10 }}>
            Descrição curta exibida ao cliente
            <input
              className="ds-input"
              placeholder="Ex.: Substitua pelo seu gato ou cachorro em cenários de estúdio prontos"
              value={albumDraft.subtitle}
              onChange={(e) => setAlbumDraft((d) => ({ ...d, subtitle: e.target.value }))}
            />
          </label>
          {draftPagePath && <div style={{ marginTop: 12, fontSize: 12, overflowWrap: 'anywhere' }}>
            <strong>Endereço da página </strong><span>{draftPagePath}</span>
            <p style={{ color: 'var(--text-3)', margin: '4px 0 0' }}>{editingAlbumId ? 'O endereço é preservado ao editar o título.' : 'O endereço definitivo será reservado ao salvar o rascunho.'}</p>
          </div>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 12, fontSize: 12.5 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={albumDraft.showInEstudio}
                onChange={(e) => setAlbumDraft((d) => ({ ...d, showInEstudio: e.target.checked }))}
              />
              Exibir na porta do Estúdio (/estudio)
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={albumDraft.showInChat}
                onChange={(e) => setAlbumDraft((d) => ({ ...d, showInChat: e.target.checked }))}
              />
              Exibir no Chat para criação (/space)
            </label>
            {editingAlbumId ? <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={albumDraft.isPublished}
                onChange={(e) => setAlbumDraft((d) => ({ ...d, isPublished: e.target.checked }))}
              />
              Publicado no catálogo
            </label> : <span style={{ color: 'var(--text-3)' }}>A página começa como rascunho.</span>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setAlbumFormOpen(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              disabled={!catalogReady || busy || albumDraft.title.trim().length < 2 || albumDraft.theme.trim().length < 2}
              onClick={() => void handleSaveAlbum()}
            >
              {busy ? <LoaderCircle size={13} className="ms-spinner" /> : <Check size={13} />}
              {editingAlbumId ? 'Salvar alterações' : 'Salvar rascunho'}
            </button>
          </div>
        </div>
      )}

      {/* Main 2-column layout: Albums list + Selected Album Scenes */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(240px,280px)_minmax(0,1fr)]" style={{ gap: 16, alignItems: 'start' }}>
        {/* Left: Album List */}
        <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-3)', padding: '2px 4px' }}>
            Seus Álbuns
          </div>
          {albums.map((album) => {
            const selected = album.id === activeAlbum?.id;
            return (
              <button
                key={album.id}
                type="button"
                onClick={() => {
                  setSelectedAlbumId(album.id);
                  setPendingUpload(null);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 12,
                  textAlign: 'left',
                  cursor: 'pointer',
                  border: selected ? '1px solid var(--accent)' : '1px solid var(--border)',
                  background: selected ? 'color-mix(in srgb, var(--accent) 10%, var(--surface-2))' : 'var(--surface-2)',
                  color: 'var(--text)',
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 9,
                    overflow: 'hidden',
                    background: 'var(--bg)',
                    flexShrink: 0,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {album.coverSrc || album.scenes[0]?.src ? (
                    <img
                      src={album.coverSrc || album.scenes[0]?.src}
                      alt={album.title}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <Images size={18} style={{ color: 'var(--text-3)' }} />
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {album.title}
                    </strong>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
                    {album.theme} · {album.scenes.length} foto{album.scenes.length === 1 ? '' : 's'}
                  </div>
                  <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                    {album.isPublished ? (
                      <span className="ds-badge ds-badge-success" style={{ fontSize: 9.5, padding: '1px 5px' }}>No ar</span>
                    ) : (
                      <span className="ds-badge" style={{ fontSize: 9.5, padding: '1px 5px' }}>Rascunho</span>
                    )}
                    {album.showInEstudio && (
                      <span className="ds-badge" style={{ fontSize: 9.5, padding: '1px 5px' }}>Site</span>
                    )}
                    {album.showInChat && (
                      <span className="ds-badge" style={{ fontSize: 9.5, padding: '1px 5px' }}>Chat</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Active Album Editor & Scene Uploader */}
        {activeAlbum && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="ds-card ds-card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>{activeAlbum.title}</h3>
                    <span className="ds-badge">{activeAlbum.theme}</span>
                    <span className="ds-badge">{SUBJECT_LABELS[activeAlbum.subjectType]}</span>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: '4px 0 0' }}>{activeAlbum.subtitle}</p>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`ds-btn ds-btn-sm ${activeAlbum.showInEstudio ? 'ds-btn-secondary' : 'ds-btn-ghost'}`}
                    disabled={busy}
                    onClick={() => void handleQuickToggle(activeAlbum, 'showInEstudio')}
                    title="Ativar ou ocultar na vitrine /estudio"
                  >
                    <Globe size={12} /> {activeAlbum.showInEstudio ? 'No Estúdio' : 'Fora do Estúdio'}
                  </button>
                  <button
                    type="button"
                    className={`ds-btn ds-btn-sm ${activeAlbum.showInChat ? 'ds-btn-secondary' : 'ds-btn-ghost'}`}
                    disabled={busy}
                    onClick={() => void handleQuickToggle(activeAlbum, 'showInChat')}
                    title="Ativar ou ocultar no seletor do Chat"
                  >
                    <MessageSquare size={12} /> {activeAlbum.showInChat ? 'No Chat' : 'Fora do Chat'}
                  </button>
                  <button
                    type="button"
                    className={`ds-btn ds-btn-sm ${activeAlbum.isPublished ? 'ds-btn-secondary' : 'ds-btn-ghost'}`}
                    disabled={busy}
                    onClick={() => void handleQuickToggle(activeAlbum, 'isPublished')}
                  >
                    {activeAlbum.isPublished ? <Eye size={12} /> : <EyeOff size={12} />}
                    {activeAlbum.isPublished ? 'Publicado' : 'Rascunho'}
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    onClick={() => openEditAlbumForm(activeAlbum)}
                  >
                    <Edit3 size={12} /> Editar
                  </button>
                  {!activeAlbum.isBuiltIn && (
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      disabled={busy}
                      onClick={() => void handleDeleteAlbum(activeAlbum)}
                      style={{ color: '#f87171' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>

              {activePage && catalogReady && <section aria-label="Página de venda" style={{ border: '1px solid var(--border)', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong>Página de venda</strong>
                  <span className={activePage.visible && pageReady ? 'ds-badge ds-badge-success' : 'ds-badge'}>
                    {!activePage.visible ? 'Rascunho / ocultada' : pageReady ? 'Disponível para venda' : 'Visível · venda bloqueada'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                  {activePage.references.filter(scene => scene.src).slice(0, 2).map(scene => (
                    <img key={scene.id} src={scene.src} alt={scene.alt || scene.title} style={{ width: 62, aspectRatio: '4 / 5', borderRadius: 9, objectFit: 'cover' }} />
                  ))}
                  <div style={{ flex: '1 1 160px', minWidth: 0 }}>
                    <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>{activeAlbum.title}</strong>
                    <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{PUBLIC_PAGE_REFERENCE_COUNT} fotos · {PUBLIC_PAGE_PRICE} no Pix</span>
                    <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-3)' }}>{activePage.references.length} referências válidas · mínimo de {PUBLIC_PAGE_REFERENCE_COUNT}</p>
                  </div>
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0, overflowWrap: 'anywhere' }}>{activePage.path}</p>
                {!pageReady && <p role="status" style={{ fontSize: 12, margin: 0, color: '#fbbf24' }}>Adicione mais {PUBLIC_PAGE_REFERENCE_COUNT - activePage.references.length} referência(s) para liberar a venda.</p>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {!activePage.visible && <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={busy || !pageReady} onClick={() => void handlePublishPage()}><Globe size={13} /> Publicar página</button>}
                  {activePage.visible && <>
                    <a className="ds-btn ds-btn-secondary ds-btn-sm" href={activePage.path} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> Abrir página pública</a>
                    <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => void handleCopyPage()}><Copy size={13} /> Copiar link</button>
                  </>}
                </div>
              </section>}

              {/* Upload Dropzone */}
              <input
                ref={fileInputRef}
                type="file"
                hidden
                multiple
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />

              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFilesSelected(e.dataTransfer.files);
                }}
                style={{
                  border: '1.5px dashed var(--border-2)',
                  borderRadius: 14,
                  padding: '18px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  flexWrap: 'wrap',
                  cursor: 'pointer',
                  background: 'var(--surface-2)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                      color: 'var(--accent)',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <Upload size={18} />
                  </div>
                  <div>
                    <strong style={{ fontSize: 13.5, display: 'block' }}>
                      Subir imagens para “{activeAlbum.title}”
                    </strong>
                    <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                      Envie 1 foto para personalizar o prompt (ou selecione várias de uma vez para publicação em lote no site e no chat).
                    </span>
                  </div>
                </div>
                <span className="ds-btn ds-btn-primary ds-btn-sm">
                  <Plus size={13} /> Selecionar imagens
                </span>
              </div>

              {batchUploadProgress && (
                <div style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-2)' }}>
                  <LoaderCircle size={14} className="ms-spinner" />
                  Enviando foto {batchUploadProgress.current} de {batchUploadProgress.total} com prompt pronto…
                </div>
              )}

              {/* Single image upload review + AI prompt generator */}
              {pendingUpload && (
                <div
                  style={{
                    border: '1px solid var(--accent)',
                    borderRadius: 14,
                    padding: 14,
                    background: 'var(--bg)',
                    display: 'grid',
                    gridTemplateColumns: '140px minmax(0, 1fr)',
                    gap: 14,
                  }}
                >
                  <div>
                    <img
                      src={pendingUpload.dataUrl}
                      alt={pendingUpload.title}
                      style={{ width: '100%', aspectRatio: '3 / 4', objectFit: 'cover', borderRadius: 10 }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 13.5 }}>Configurar nova imagem do álbum</strong>
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        disabled={suggestingPrompt}
                        onClick={() => void handleSuggestPromptWithAI()}
                      >
                        {suggestingPrompt ? <LoaderCircle size={12} className="ms-spinner" /> : <Sparkles size={12} />}
                        Gerar prompt com IA
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                      <input
                        className="ds-input"
                        placeholder="Título do cenário"
                        value={pendingUpload.title}
                        onChange={(e) => setPendingUpload((p) => (p ? { ...p, title: e.target.value } : null))}
                      />
                      {activeAlbum.subjectType === 'pet' && (
                        <select
                          className="ds-input"
                          value={pendingUpload.petSpecies}
                          onChange={(e) =>
                            setPendingUpload((p) => (p ? { ...p, petSpecies: e.target.value as PetSpeciesTag } : null))
                          }
                        >
                          <option value="both">Prompt para Gato e Cachorro</option>
                          <option value="dog">Apenas Cachorro</option>
                          <option value="cat">Apenas Gato</option>
                        </select>
                      )}
                    </div>
                    <textarea
                      className="ds-textarea"
                      rows={4}
                      placeholder="Prompt de substituição da cena..."
                      value={pendingUpload.swapPrompt}
                      onChange={(e) => setPendingUpload((p) => (p ? { ...p, swapPrompt: e.target.value } : null))}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setPendingUpload(null)}>
                        Cancelar
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn-primary ds-btn-sm"
                        disabled={busy || pendingUpload.title.trim().length < 2}
                        onClick={() => void handleConfirmSingleUpload()}
                      >
                        {busy ? <LoaderCircle size={12} className="ms-spinner" /> : <Check size={12} />}
                        Publicar no Estúdio e no Chat
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Scenes Grid */}
            <div className="ds-card ds-card-pad">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <strong style={{ fontSize: 14 }}>
                  Imagens e prompts prontos ({activeAlbum.scenes.length})
                </strong>
                {activeAlbum.subjectType === 'pet' && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--text-3)' }}>
                    <PawPrint size={13} /> Todos os prompts aceitam substituição por gato ou cachorro
                  </span>
                )}
              </div>

              {activeAlbum.scenes.length === 0 ? (
                <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>
                  Nenhuma imagem ainda neste álbum. Suba as primeiras imagens acima!
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                    gap: 12,
                  }}
                >
                  {activeAlbum.scenes.map((scene) => (
                    <article
                      key={scene.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 12,
                        overflow: 'hidden',
                        background: 'var(--surface-2)',
                        display: 'flex',
                        flexDirection: 'column',
                      }}
                    >
                      <div style={{ position: 'relative', aspectRatio: '4 / 5', background: '#09090b', overflow: 'hidden' }}>
                        <img
                          src={scene.src}
                          alt={scene.alt}
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        {scene.petSpecies && (
                          <span
                            className="ds-badge"
                            style={{
                              position: 'absolute',
                              top: 8,
                              left: 8,
                              background: 'rgba(9,9,11,0.78)',
                              color: '#fff',
                              fontSize: 10,
                            }}
                          >
                            {SPECIES_LABELS[scene.petSpecies]}
                          </span>
                        )}
                      </div>
                      <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                        <strong style={{ fontSize: 12.5, lineHeight: 1.3 }}>{scene.title}</strong>
                        <p
                          style={{
                            fontSize: 11,
                            color: 'var(--text-3)',
                            margin: 0,
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                          title={scene.swapPrompt}
                        >
                          {scene.swapPrompt}
                        </p>
                        <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 6 }}>
                          <button
                            type="button"
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            style={{ flex: 1 }}
                            onClick={() => {
                              setEditingScene(scene);
                              setSceneEditDraft({
                                title: scene.title,
                                alt: scene.alt,
                                swapPrompt: scene.swapPrompt,
                                petSpecies: scene.petSpecies ?? 'both',
                              });
                            }}
                          >
                            <Edit3 size={11} /> Prompt
                          </button>
                          <button
                            type="button"
                            className="ds-btn ds-btn-ghost ds-btn-sm"
                            disabled={busy}
                            onClick={() => void handleDeleteScene(scene)}
                            title="Remover cena do álbum"
                            style={{ color: '#f87171' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Edit Scene Prompt Modal */}
      {editingScene && (
        <div
          className="ms-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingScene(null);
          }}
        >
          <div className="ms-modal" style={{ maxWidth: 620 }}>
            <button className="ms-modal-close" aria-label="Fechar" onClick={() => setEditingScene(null)}>
              <X size={16} />
            </button>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>Editar cena e prompt preparado</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                Título da cena
                <input
                  className="ds-input"
                  value={sceneEditDraft.title}
                  onChange={(e) => setSceneEditDraft((d) => ({ ...d, title: e.target.value }))}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                Descrição curta (exibida no site e no chat)
                <input
                  className="ds-input"
                  value={sceneEditDraft.alt}
                  onChange={(e) => setSceneEditDraft((d) => ({ ...d, alt: e.target.value }))}
                />
              </label>
              {activeAlbum?.subjectType === 'pet' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  Compatibilidade do prompt
                  <select
                    className="ds-input"
                    value={sceneEditDraft.petSpecies}
                    onChange={(e) =>
                      setSceneEditDraft((d) => ({ ...d, petSpecies: e.target.value as PetSpeciesTag }))
                    }
                  >
                    <option value="both">Gato e Cachorro</option>
                    <option value="dog">Cachorro</option>
                    <option value="cat">Gato</option>
                  </select>
                </label>
              )}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                Prompt de geração (usado na substituição do pet / produto)
                <textarea
                  className="ds-textarea"
                  rows={6}
                  value={sceneEditDraft.swapPrompt}
                  onChange={(e) => setSceneEditDraft((d) => ({ ...d, swapPrompt: e.target.value }))}
                />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setEditingScene(null)}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={busy || sceneEditDraft.swapPrompt.trim().length < 10}
                  onClick={() => void handleSaveSceneEdit()}
                >
                  {busy ? <LoaderCircle size={12} className="ms-spinner" /> : <Check size={12} />}
                  Salvar alterações
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

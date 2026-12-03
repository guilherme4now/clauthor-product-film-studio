import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Baby,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  Gift,
  Image as ImageIcon,
  LoaderCircle,
  Maximize2,
  Package,
  PawPrint,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Square,
  SquareStop,
  Users,
  X,
} from 'lucide-react';
import {
  IconContactSheet,
  IconFrame,
  IconPetMark,
  IconUploadTray,
} from '@/components/studio/studio-icons';
import {
  BUILTIN_STUDIO_ALBUMS,
  NATAL_ALBUM_ID,
  PET_ALBUM_ID,
  filterPublishedAlbums,
  type AlbumSubjectType,
  type StudioAlbum,
  type StudioAlbumScene,
} from '@/lib/studio/albums-catalog';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import { generateSceneSwap } from '@/lib/studio/scene-swap.functions';
import {
  SEASONAL_STUDIO_AGENTS,
  STUDIO_OUTPUT_FORMATS,
  getStudioFormatSpec,
  renderArtworkInFormat,
  triggerFileDownload,
  type StudioOutputFormat,
  type StudioWorkspaceActivity,
} from '@/lib/studio/format-export';
import { dataUrlToUint8Array, downloadZipArchive, type ZipEntry } from '@/lib/studio/zip-export';
import { saveCreativeItem } from '@/lib/brand-kit-store';

type SubjectCategory = AlbumSubjectType;

type SceneCard = StudioAlbumScene & {
  seasonTag: string;
  albumId: string;
};

const SUBJECT_OPTIONS: Array<{
  id: SubjectCategory;
  label: string;
  hint: string;
  icon: typeof Package;
}> = [
  { id: 'pet', label: 'Pets (Gato ou Cachorro)', hint: 'Substitui pelo seu pet mantendo cada detalhe', icon: PawPrint },
  { id: 'produto', label: 'Produto (Pacote Completo)', hint: 'Dispara todos os cenários com seu produto', icon: Package },
  { id: 'familia', label: 'Família', hint: 'Casais, pais e filhos, retratos', icon: Users },
  { id: 'bebe', label: 'Bebê', hint: 'Ensaio temático e campanhas infantis', icon: Baby },
];

const FORMAT_ICONS: Record<StudioOutputFormat, typeof Smartphone> = {
  reels: Film,
  stories: Smartphone,
  'feed-4-5': ImageIcon,
  'feed-1-1': Square,
};

function buildReadyCaption(sceneTitle: string, category: SubjectCategory, format: StudioOutputFormat): string {
  const formatTag: Record<StudioOutputFormat, string> = {
    reels: '#reels #estudio #clauthor',
    stories: '#stories #novidade #clauthor',
    'feed-4-5': '#feed #campanha #clauthor',
    'feed-1-1': '#catalogo #ensaio #clauthor',
  };
  const hookByCat: Record<SubjectCategory, string> = {
    produto: `Campanha especial: ${sceneTitle}.`,
    familia: `Momentos que merecem ficar para sempre — ${sceneTitle}.`,
    bebe: `Um registro cheio de carinho e delicadeza: ${sceneTitle}.`,
    pet: `Quem resiste a essa fofura em ${sceneTitle}?`,
  };
  return `${hookByCat[category]}\n\nChame no direct ou no WhatsApp para saber mais!\n\n${formatTag[format]}`;
}

function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  alt,
  beforeLabel,
  aspectCss,
}: {
  beforeSrc: string;
  afterSrc: string;
  alt: string;
  beforeLabel: string;
  aspectCss: string;
}) {
  const [pos, setPos] = useState(50);
  return (
    <div
      className="relative w-full overflow-hidden rounded-xl border border-white/10 bg-black select-none"
      style={{ aspectRatio: aspectCss, maxHeight: 360 }}
    >
      <img src={afterSrc} alt={alt} className="h-full w-full object-cover" />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={beforeSrc} alt={`Antes — ${alt}`} className="h-full w-full object-cover" />
      </div>
      <div
        className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/85 shadow-[0_0_16px_rgba(255,255,255,0.45)]"
        style={{ left: `${pos}%` }}
      >
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full border border-black/15 bg-white text-[#09090b] shadow-lg">
          <SlidersHorizontal size={12} />
        </span>
      </div>
      <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/72 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-white/92 px-2.5 py-0.5 text-[10px] font-semibold text-[#09090b] backdrop-blur-sm">
        Depois · Estúdio
      </span>
      <input
        type="range"
        min={5}
        max={95}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Arrastar comparador Antes e Depois"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

type GeneratedArtwork = {
  id: string;
  scene: SceneCard;
  imageUrl: string;
  beforePreview: string;
  category: SubjectCategory;
  format: StudioOutputFormat;
};

export function SeasonalStudioPanel({
  embedded = false,
  initialAlbumId,
  onOpenReels,
  onActivityChange,
  externalCommand,
  onCommandReply,
}: {
  embedded?: boolean;
  initialAlbumId?: string | null;
  onOpenReels?: () => void;
  onActivityChange?: (activity: StudioWorkspaceActivity) => void;
  externalCommand?: { id: number; text: string };
  onCommandReply?: (reply: string) => void;
}) {
  const fetchPublishedAlbums = useServerFn(getPublishedStudioAlbums);
  const runSceneSwap = useServerFn(generateSceneSwap);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingActionRef = useRef<{ type: 'single'; scene: SceneCard } | { type: 'pack' } | null>(null);
  const abortPackRef = useRef(false);
  const lastCommandIdRef = useRef(0);

  const [albums, setAlbums] = useState<StudioAlbum[]>(() =>
    filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'chat'),
  );
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>(
    initialAlbumId || PET_ALBUM_ID,
  );
  const [subject, setSubject] = useState<SubjectCategory>(
    initialAlbumId === NATAL_ALBUM_ID ? 'produto' : 'pet',
  );
  const [petFilter, setPetFilter] = useState<'all' | 'dog' | 'cat'>('all');
  const [outputFormat, setOutputFormat] = useState<StudioOutputFormat>('reels');
  const [deliverAllFormats, setDeliverAllFormats] = useState(false);

  const [uploadedPreview, setUploadedPreview] = useState<string>('');
  const [uploadedBase64, setUploadedBase64] = useState<string>('');
  const [uploadedMime, setUploadedMime] = useState<string>('image/jpeg');
  const [uploadedName, setUploadedName] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');

  const [generatingScene, setGeneratingScene] = useState<SceneCard | null>(null);
  const [packProgress, setPackProgress] = useState<{ current: number; total: number; currentTitle: string } | null>(null);
  const [activeAgentIdx, setActiveAgentIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generatedResults, setGeneratedResults] = useState<GeneratedArtwork[]>([]);
  const [galleryView, setGalleryView] = useState<'cinema' | 'grid'>('cinema');
  const [activeResultIdx, setActiveResultIdx] = useState(0);
  const [lightboxArt, setLightboxArt] = useState<GeneratedArtwork | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Sync albums dynamically with Admin-created & published albums
  useEffect(() => {
    let active = true;
    void fetchPublishedAlbums({ data: { surface: 'chat' } })
      .then((res) => {
        if (!active || !res.ok || res.albums.length === 0) return;
        setAlbums(res.albums);
        setSelectedAlbumId((prev) =>
          res.albums.some((a) => a.id === prev) ? prev : res.albums[0].id,
        );
      })
      .catch(() => {
        // Keep built-in fallback albums
      });
    return () => {
      active = false;
    };
  }, [fetchPublishedAlbums]);

  // Honor external initialAlbumId changes (e.g. clicking "Álbum de Pets" vs "Álbum de Natal")
  useEffect(() => {
    if (!initialAlbumId) return;
    const match = albums.find((a) => a.id === initialAlbumId || a.slug === initialAlbumId);
    if (match) {
      setSelectedAlbumId(match.id);
      setSubject(match.subjectType);
      setPetFilter('all');
    }
  }, [initialAlbumId, albums]);

  const activeAlbum = useMemo(
    () => albums.find((a) => a.id === selectedAlbumId) ?? albums[0] ?? null,
    [albums, selectedAlbumId],
  );

  const albumScenes: SceneCard[] = useMemo(() => {
    if (!activeAlbum) return [];
    return activeAlbum.scenes.map((scene) => ({
      ...scene,
      albumId: activeAlbum.id,
      seasonTag: scene.subjectType === 'pet' ? 'Gato & Cachorro' : activeAlbum.theme,
    }));
  }, [activeAlbum]);

  const [selectedSceneIds, setSelectedSceneIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedSceneIds(albumScenes.slice(0, 7).map((s) => s.id));
  }, [activeAlbum?.id, albumScenes.length]);

  const isBusy = Boolean(generatingScene || packProgress);
  const activeFormatSpec = getStudioFormatSpec(outputFormat);

  useEffect(() => {
    if (!isBusy) {
      setActiveAgentIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setActiveAgentIdx((i) => (i + 1) % SEASONAL_STUDIO_AGENTS.length);
    }, 1700);
    return () => clearInterval(timer);
  }, [isBusy]);

  useEffect(() => {
    if (!onActivityChange) return;
    const albumLabel = activeAlbum?.title ?? 'Estúdio';
    if (packProgress) {
      onActivityChange({
        state: 'working',
        activeStep: activeAgentIdx,
        request: `${albumLabel} (${packProgress.current}/${packProgress.total}): ${packProgress.currentTitle}`,
      });
    } else if (generatingScene) {
      onActivityChange({
        state: 'working',
        activeStep: activeAgentIdx,
        request: `Gerando ${generatingScene.title} em ${activeFormatSpec.label}`,
      });
    } else if (generatedResults.length > 0) {
      onActivityChange({
        state: 'done',
        activeStep: SEASONAL_STUDIO_AGENTS.length - 1,
        request: `${generatedResults.length} arte(s) pronta(s) em ${activeFormatSpec.label}`,
      });
    } else {
      onActivityChange({
        state: 'idle',
        activeStep: 0,
        request: albumLabel,
      });
    }
  }, [activeAgentIdx, activeAlbum?.title, activeFormatSpec.label, generatedResults.length, generatingScene, onActivityChange, packProgress]);

  // Respond to conversational chat commands directly inside the unified chat
  useEffect(() => {
    if (!externalCommand?.id || !externalCommand.text || lastCommandIdRef.current === externalCommand.id) return;
    lastCommandIdRef.current = externalCommand.id;
    const text = externalCommand.text.toLowerCase();

    if (/\b(pet|pets|cachorro|gato|dog|cat)\b/.test(text)) {
      const petAlbum = albums.find((a) => a.id === PET_ALBUM_ID || a.subjectType === 'pet');
      if (petAlbum) {
        setSelectedAlbumId(petAlbum.id);
        setSubject('pet');
        onCommandReply?.(
          `Álbum "${petAlbum.title}" selecionado (${petAlbum.scenes.length} cenários com prompts prontos para gato ou cachorro). Envie a foto do seu pet e clique em qualquer cena ou dispare o lote.`,
        );
        return;
      }
    }

    if (/\b(natal|produto|produtos)\b/.test(text) && !/\b(pet|pets|cachorro|gato)\b/.test(text)) {
      const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID || a.subjectType === 'produto');
      if (natalAlbum) {
        setSelectedAlbumId(natalAlbum.id);
        setSubject(natalAlbum.subjectType);
        onCommandReply?.(
          `Álbum "${natalAlbum.title}" selecionado. Escolha o formato e envie a foto do produto para gerar as artes.`,
        );
        return;
      }
    }

    if (/storie/.test(text)) {
      setOutputFormat('stories');
      setDeliverAllFormats(false);
      onCommandReply?.('Formato atualizado para Stories (9:16 · 1080×1920) com área segura para stickers e links.');
      return;
    }
    if (/reel/.test(text)) {
      setOutputFormat('reels');
      setDeliverAllFormats(false);
      onCommandReply?.('Formato atualizado para Reels (9:16 · 1080×1920). Agora é só enviar a foto e disparar.');
      return;
    }
    if (/feed.*1:1|quadrad/.test(text)) {
      setOutputFormat('feed-1-1');
      setDeliverAllFormats(false);
      onCommandReply?.('Formato atualizado para Feed Quadrado (1:1 · 1080×1080).');
      return;
    }
    if (/feed/.test(text)) {
      setOutputFormat('feed-4-5');
      setDeliverAllFormats(false);
      onCommandReply?.('Formato atualizado para Feed Vertical (4:5 · 1080×1350).');
      return;
    }
    if (/todos os formatos|reels.*feed.*stories/.test(text)) {
      setDeliverAllFormats(true);
      onCommandReply?.('Modo Multi-Formato ativado: cada arte pode ser baixada em Reels (9:16), Stories (9:16) e Feed (4:5 / 1:1).');
      return;
    }
    if (/disparar|gerar tod|pacote completo/.test(text)) {
      if (uploadedBase64) {
        void runBatchPack(uploadedBase64, uploadedMime, uploadedPreview);
        onCommandReply?.(
          `Disparei os ${selectedSceneIds.length || albumScenes.length} prompts de "${activeAlbum?.title ?? 'Estúdio'}" em ${activeFormatSpec.label}!`,
        );
      } else {
        pendingActionRef.current = { type: 'pack' };
        fileInputRef.current?.click();
        onCommandReply?.(
          subject === 'pet'
            ? 'Envie a foto do seu gato ou cachorro na janela aberta para eu montar o álbum automaticamente.'
            : 'Envie a foto na janela aberta para eu disparar todos os prompts automaticamente.',
        );
      }
      return;
    }
    setCustomNote(externalCommand.text.slice(0, 280));
    onCommandReply?.(
      `Anotei sua direção criativa ("${externalCommand.text.slice(0, 90)}") no álbum ${activeAlbum?.title ?? 'Estúdio'}. Clique em um cenário ou dispare o lote.`,
    );
  }, [externalCommand]);

  const filteredScenes = useMemo(() => {
    if (activeAlbum?.subjectType !== 'pet' || petFilter === 'all') return albumScenes;
    return albumScenes.filter((scene) => !scene.referenceSpecies || scene.referenceSpecies === petFilter);
  }, [activeAlbum?.subjectType, albumScenes, petFilter]);

  const executeSceneSwap = async (
    scene: SceneCard,
    base64: string,
    mime: string,
    previewUrl: string,
    formatOverride?: StudioOutputFormat,
  ): Promise<boolean> => {
    const targetFormat = formatOverride ?? outputFormat;
    setGeneratingScene(scene);
    setErrorMsg('');
    try {
      const res = await runSceneSwap({
        data: {
          sceneImageUrl: scene.src,
          sceneStoragePath: scene.storagePath,
          sceneTitle: scene.title,
          scenePrompt: scene.swapPrompt || scene.alt,
          subjectCategory: subject,
          subjectImageBase64: base64,
          subjectMimeType: mime,
          outputFormat: targetFormat,
          customNote,
          originUrl: window.location.origin,
        },
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        return false;
      }
      setGeneratedResults((prev) => [
        {
          id: `${scene.id}-${targetFormat}-${Date.now()}`,
          scene,
          imageUrl: res.imageDataUrl,
          beforePreview: previewUrl || scene.src,
          category: subject,
          format: targetFormat,
        },
        ...prev,
      ]);
      setActiveResultIdx(0);
      saveCreativeItem({
        kind: 'scene',
        title: `${scene.title} (${getStudioFormatSpec(targetFormat).shortLabel})`,
        subtitle: `${activeAlbum?.title ?? 'Estúdio'} · ${scene.seasonTag}`,
        caption: buildReadyCaption(scene.title, subject, targetFormat),
      });
      return true;
    } catch {
      setErrorMsg('Não foi possível gerar esta cena agora. Tente novamente.');
      return false;
    } finally {
      setGeneratingScene(null);
    }
  };

  const runBatchPack = async (base64: string, mime: string, previewUrl: string) => {
    const queue = albumScenes.filter((scene) => selectedSceneIds.includes(scene.id));
    const finalQueue = queue.length > 0 ? queue : albumScenes.slice(0, 7);
    if (finalQueue.length === 0) return;

    abortPackRef.current = false;
    setErrorMsg('');
    let succeeded = 0;

    onCommandReply?.(
      `Passo 3 em andamento: criando ${finalQueue.length} cenas do "${activeAlbum?.title ?? 'Álbum'}" em ${activeFormatSpec.label} preservando cada detalhe da sua foto…`,
    );

    for (let index = 0; index < finalQueue.length; index++) {
      if (abortPackRef.current) break;
      const scene = finalQueue[index];
      setPackProgress({ current: index + 1, total: finalQueue.length, currentTitle: scene.title });
      const ok = await executeSceneSwap(scene, base64, mime, previewUrl, outputFormat);
      if (ok) succeeded++;
    }

    setPackProgress(null);
    if (succeeded > 0) {
      onCommandReply?.(
        `Álbum concluído! ${succeeded} de ${finalQueue.length} fotos prontas no palco acima. Arraste o comparador Antes/Depois, navegue pelas miniaturas ou clique em "Baixar álbum completo (.ZIP)" para salvar todas de uma vez.`,
      );
    }
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Envie uma imagem PNG, JPG ou WebP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('A imagem excede 8 MB. Envie uma foto menor para gerar mais rápido.');
      return;
    }
    setErrorMsg('');
    setUploadedName(file.name);
    setUploadedMime(file.type);
    const reader = new FileReader();
    reader.onerror = () => {
      setErrorMsg('Não foi possível ler o arquivo selecionado. Tente outra foto.');
    };
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const base64 = dataUrl.split(',')[1] ?? '';
      setUploadedPreview(dataUrl);
      setUploadedBase64(base64);
      const pending = pendingActionRef.current;
      pendingActionRef.current = null;
      if (pending?.type === 'single' && base64) {
        onCommandReply?.(`Foto "${file.name}" recebida! Gerando agora o cenário "${pending.scene.title}"…`);
        void executeSceneSwap(pending.scene, base64, file.type, dataUrl).then((ok) => {
          if (ok) {
            onCommandReply?.(
              `Foto "${pending.scene.title}" pronta no palco! Gostou? Clique em "Gerar ${selectedPackCount} cenários" para criar o restante do álbum ou baixe direto.`,
            );
          }
        });
      } else if (pending?.type === 'pack' && base64) {
        void runBatchPack(base64, file.type, dataUrl);
      } else if (base64) {
        onCommandReply?.(
          `Foto "${file.name}" recebida com sucesso! Próximo passo: clique em "Gerar ${selectedPackCount} cenários" para produzir o álbum inteiro ou escolha 1 cena abaixo para testar.`,
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateOneClick = (scene: SceneCard) => {
    if (!uploadedBase64) {
      pendingActionRef.current = { type: 'single', scene };
      fileInputRef.current?.click();
      return;
    }
    void executeSceneSwap(scene, uploadedBase64, uploadedMime, uploadedPreview).then((ok) => {
      if (ok) {
        onCommandReply?.(
          `Cena "${scene.title}" pronta! Veja o Antes/Depois no palco acima ou baixe todas as suas fotos juntas em .ZIP.`,
        );
      }
    });
  };

  const handleTriggerFullPack = () => {
    if (!uploadedBase64) {
      pendingActionRef.current = { type: 'pack' };
      fileInputRef.current?.click();
      return;
    }
    void runBatchPack(uploadedBase64, uploadedMime, uploadedPreview);
  };

  const toggleSceneInPack = (sceneId: string) => {
    setSelectedSceneIds((prev) =>
      prev.includes(sceneId) ? prev.filter((id) => id !== sceneId) : [...prev, sceneId],
    );
  };

  const handleDownloadFormatted = async (art: GeneratedArtwork, targetFormat: StudioOutputFormat) => {
    const key = `${art.id}-${targetFormat}`;
    setExportingKey(key);
    try {
      const formattedDataUrl = await renderArtworkInFormat(art.imageUrl, targetFormat);
      const spec = getStudioFormatSpec(targetFormat);
      triggerFileDownload(formattedDataUrl, `clauthor-${art.scene.id}-${spec.id}.png`);
    } catch {
      triggerFileDownload(art.imageUrl, `clauthor-${art.scene.id}.png`);
    } finally {
      setExportingKey(null);
    }
  };

  const handleDownloadAllArts = async () => {
    if (generatedResults.length === 0) return;
    const formatsToExport: StudioOutputFormat[] = deliverAllFormats
      ? ['reels', 'stories', 'feed-4-5']
      : [outputFormat];
    setExportingKey('all');
    try {
      const zipEntries: ZipEntry[] = [];
      let index = 1;
      for (const art of generatedResults) {
        const slug = art.scene.id.replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
        for (const fmt of formatsToExport) {
          const formatted = await renderArtworkInFormat(art.imageUrl, fmt);
          const prefix = String(index).padStart(2, '0');
          zipEntries.push({
            filename: `${prefix}-${slug}-${fmt}.png`,
            data: dataUrlToUint8Array(formatted),
          });
          index++;
        }
      }
      const albumSlug = (activeAlbum?.slug || 'album-clauthor').replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
      downloadZipArchive(zipEntries, `clauthor-${albumSlug}-${generatedResults.length}-fotos.zip`);
      onCommandReply?.(
        `Download em lote iniciado! Arquivo .ZIP pronto com ${zipEntries.length} foto${zipEntries.length > 1 ? 's' : ''} em alta resolução.`,
      );
    } finally {
      setExportingKey(null);
    }
  };

  const selectedPackCount = selectedSceneIds.length || Math.min(albumScenes.length, 7);
  const isPetMode = subject === 'pet';

  return (
    <div className={`seas-studio ${embedded ? 'is-embedded' : ''}`} data-tour="studio-pack">
      <input
        ref={fileInputRef}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          handleFileChange(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Compact Conversational Studio Header */}
      <div className="seas-header">
        <div>
          <span className="seas-eyebrow">
            {isPetMode ? <IconPetMark size={13} /> : <IconContactSheet size={13} />}
            {activeAlbum ? activeAlbum.title.toUpperCase() : 'ESTÚDIO DE ÁLBUNS'}
          </span>
          <h2>
            {isPetMode
              ? 'Envie 1 foto do seu gato ou cachorro e crie o álbum inteiro.'
              : 'Envie 1 foto e gere o álbum inteiro pronto para postar.'}
          </h2>
          <p>
            {isPetMode
              ? 'Todos os cenários preservam pelagem, olhar e expressão reais do seu pet.'
              : 'Escolha o álbum, suba 1 foto de referência e gere os cenários prontos para Reels, Stories ou Feed.'}
          </p>
        </div>

        {/* Live 3-step visual journey tracker */}
        <div className="seas-journey-bar" aria-label="Etapas do álbum">
          <div className="seas-journey-step is-done">
            <span className="seas-journey-badge"><Check size={11} /></span>
            <span><strong>1. Álbum:</strong> {activeAlbum?.title ?? 'Selecionado'}</span>
          </div>
          <span className="seas-journey-line" aria-hidden="true" />
          <div className={`seas-journey-step ${uploadedBase64 ? 'is-done' : 'is-current'}`}>
            <span className="seas-journey-badge">{uploadedBase64 ? <Check size={11} /> : '2'}</span>
            <span><strong>2. Sua foto:</strong> {uploadedBase64 ? 'Pronta' : 'Envie 1 foto'}</span>
          </div>
          <span className="seas-journey-line" aria-hidden="true" />
          <div className={`seas-journey-step ${generatedResults.length > 0 ? 'is-done' : uploadedBase64 ? 'is-current' : ''}`}>
            <span className="seas-journey-badge">{generatedResults.length > 0 ? <Check size={11} /> : '3'}</span>
            <span>
              <strong>3. Resultado:</strong>{' '}
              {generatedResults.length > 0 ? `${generatedResults.length} pronta${generatedResults.length > 1 ? 's' : ''}` : 'Compare e baixe'}
            </span>
          </div>
        </div>
      </div>

      {/* Dynamic Album Picker — synced live with Admin */}
          <div className="seas-album-bar" role="tablist" aria-label="Selecionar álbum pronto">
            {albums.map((album) => {
              const active = album.id === activeAlbum?.id;
              return (
                <button
                  key={album.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`seas-album-pill ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    setSelectedAlbumId(album.id);
                    setSubject(album.subjectType);
                    setPetFilter('all');
                  }}
                >
                  {album.subjectType === 'pet' ? (
                    <IconPetMark size={13} strokeWidth={1.6} />
                  ) : (
                    <Gift size={13} strokeWidth={1.6} />
                  )}
                  <span>{album.title}</span>
                  <em>{album.scenes.length}</em>
                </button>
              );
            })}
          </div>

          {/* Step 1: Delivery Format Selector */}
          <div className="seas-format-bar" role="region" aria-label="Formato de entrega das artes">
            <div className="seas-format-bar-head">
              <span className="seas-step-label">1. EM QUAL FORMATO VOCÊ QUER AS ARTES?</span>
              <label className="seas-all-formats-toggle">
                <input
                  type="checkbox"
                  checked={deliverAllFormats}
                  onChange={(e) => setDeliverAllFormats(e.target.checked)}
                />
                <span>Entregar em todos os formatos (Reels + Stories + Feed)</span>
              </label>
            </div>
            <div className="seas-format-grid">
              {STUDIO_OUTPUT_FORMATS.map((fmt) => {
                const Icon = FORMAT_ICONS[fmt.id];
                const active = outputFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    className={`seas-format-card ${active ? 'is-active' : ''}`}
                    onClick={() => setOutputFormat(fmt.id)}
                  >
                    <span className={`seas-format-frame ratio-${fmt.id}`} aria-hidden="true">
                      <Icon size={13} />
                    </span>
                    <div>
                      <strong>{fmt.label}</strong>
                      <span>{fmt.description}</span>
                    </div>
                    {active && <CheckCircle2 size={14} className="seas-format-check" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Subject + Upload + 1-Click Batch Launcher */}
          <div className="seas-setup-grid">
            <div className="seas-card">
              <span className="seas-step-label">2. QUEM VAI PROTAGONIZAR AS CENAS?</span>
              <div className="seas-subject-grid">
                {SUBJECT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = subject === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`seas-subject-btn ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        setSubject(opt.id);
                        if (opt.id === 'pet') {
                          const petAlbum = albums.find((a) => a.id === PET_ALBUM_ID || a.subjectType === 'pet');
                          if (petAlbum) setSelectedAlbumId(petAlbum.id);
                        } else if (opt.id === 'produto') {
                          const prodAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID || a.subjectType === 'produto');
                          if (prodAlbum) setSelectedAlbumId(prodAlbum.id);
                        }
                      }}
                    >
                      <Icon size={16} strokeWidth={1.7} />
                      <div>
                        <strong>{opt.label}</strong>
                        <span>{opt.hint}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <label className="seas-note-field">
                <span>Direção opcional (ou digite no chat abaixo)</span>
                <input
                  className="ds-input"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder={
                    isPetMode
                      ? 'Ex.: é um gato siamês, manter olhos azuis e coleira vermelha...'
                      : 'Ex.: luz dourada de Natal, manter rótulo nítido, clima premium...'
                  }
                />
              </label>
            </div>

            <div className="seas-card">
              <span className="seas-step-label">
                {isPetMode ? '3. FOTO DO SEU PET (GATO OU CACHORRO)' : '3. FOTO DE REFERÊNCIA · DISPARO EM LOTE'}
              </span>
              {uploadedPreview ? (
                <div className="seas-upload-preview">
                  <img src={uploadedPreview} alt={uploadedName} />
                  <div className="seas-upload-meta">
                    <strong>
                      <CheckCircle2 size={14} /> {isPetMode ? 'Foto do pet pronta' : 'Referência pronta'}
                    </strong>
                    <span>{uploadedName}</span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Trocar foto
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        onClick={() => {
                          setUploadedPreview('');
                          setUploadedBase64('');
                          setUploadedName('');
                        }}
                      >
                        <X size={13} /> Remover
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  className="seas-upload-drop"
                  onClick={() => {
                    pendingActionRef.current = null;
                    fileInputRef.current?.click();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      pendingActionRef.current = null;
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileChange(e.dataTransfer.files?.[0]);
                  }}
                >
                  <IconUploadTray size={22} strokeWidth={1.5} />
                  <strong>
                    {isPetMode
                      ? 'Clique ou arraste a foto do seu gato ou cachorro'
                      : 'Clique ou arraste a foto de referência'}
                  </strong>
                  <span>
                    {isPetMode
                      ? 'PNG, JPG ou WebP · Pelagem, raça e olhar 100% preservados'
                      : 'PNG, JPG ou WebP · Rótulo e detalhes 100% preservados'}
                  </span>
                </div>
              )}

              {/* Primary 1-Click Batch Trigger for the active album */}
              <div className="seas-pack-launcher">
                <div className="seas-pack-launcher-info">
                  <strong>
                    <IconFrame size={13} /> Pacote em lote ({selectedPackCount} cenários selecionados)
                  </strong>
                  <span>
                    Entrega em <b>{deliverAllFormats ? 'Reels + Stories + Feed' : activeFormatSpec.label}</b>
                  </span>
                </div>
                {packProgress ? (
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => {
                      abortPackRef.current = true;
                    }}
                  >
                    <SquareStop size={13} /> Pausar lote
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm seas-pack-cta"
                    disabled={isBusy || albumScenes.length === 0}
                    onClick={handleTriggerFullPack}
                  >
                    <IconFrame size={13} />
                    {uploadedBase64
                      ? `Gerar ${selectedPackCount} cenários`
                      : `Enviar foto e gerar ${selectedPackCount} artes`}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Live Batch Progress Bar */}
          {packProgress && (
            <div className="seas-pack-progress" role="status" aria-live="polite">
              <div className="seas-pack-progress-top">
                <span className="seas-pack-progress-title">
                  <LoaderCircle size={14} className="ms-spinner" />
                  <strong>
                    Criando arte {packProgress.current} de {packProgress.total}:
                  </strong>{' '}
                  {packProgress.currentTitle} ({activeFormatSpec.label})
                </span>
                <span className="seas-pack-progress-pct">
                  {Math.round(((packProgress.current - 1) / packProgress.total) * 100)}%
                </span>
              </div>
              <div className="seas-pack-progress-track">
                <i style={{ width: `${Math.max(8, Math.round((packProgress.current / packProgress.total) * 100))}%` }} />
              </div>
            </div>
          )}

          {errorMsg && <div className="ms-chat-error">{errorMsg}</div>}

          {/* Generated Album Results — 2040 Spatial Cinema Showcase + 1-Click ZIP */}
          {generatedResults.length > 0 && (() => {
            const safeIdx = Math.min(activeResultIdx, generatedResults.length - 1);
            const focusedArt = generatedResults[safeIdx] ?? generatedResults[0];
            const focusedSpec = getStudioFormatSpec(focusedArt.format);
            return (
              <section className="seas-results seas-cinema-section">
                <div className="seas-results-head">
                  <div>
                    <span className="seas-step-label">GALERIA PRONTA · {generatedResults.length} FOTO{generatedResults.length > 1 ? 'S' : ''}</span>
                    <h3>Seu álbum em alta resolução</h3>
                    <span>Compare Antes/Depois no palco interativo ou baixe todas as fotos juntas em um único arquivo .ZIP.</span>
                  </div>
                  <div className="seas-results-toolbar">
                    <div className="seas-view-switch" role="tablist" aria-label="Modo de visualização">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={galleryView === 'cinema'}
                        className={galleryView === 'cinema' ? 'is-active' : ''}
                        onClick={() => setGalleryView('cinema')}
                      >
                        Palco Cinema
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={galleryView === 'grid'}
                        className={galleryView === 'grid' ? 'is-active' : ''}
                        onClick={() => setGalleryView('grid')}
                      >
                        Grade ({generatedResults.length})
                      </button>
                    </div>
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      disabled={exportingKey !== null}
                      onClick={() => void handleDownloadAllArts()}
                    >
                      {exportingKey === 'all' ? (
                        <LoaderCircle size={13} className="ms-spinner" />
                      ) : (
                        <Download size={13} />
                      )}
                      {exportingKey === 'all'
                        ? 'Empacotando .ZIP…'
                        : `Baixar todas (.ZIP · ${generatedResults.length})`}
                    </button>
                    {onOpenReels && (
                      <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={onOpenReels}>
                        <Film size={13} /> Animar no Reels
                      </button>
                    )}
                  </div>
                </div>

                {galleryView === 'cinema' ? (
                  <div className="seas-cinema-stage">
                    <div className="seas-cinema-ambient" aria-hidden="true">
                      <img src={focusedArt.imageUrl} alt="" />
                    </div>
                    <div className="seas-cinema-layout">
                      <div className="seas-cinema-viewer">
                        <BeforeAfterSlider
                          beforeSrc={focusedArt.beforePreview || focusedArt.scene.src}
                          afterSrc={focusedArt.imageUrl}
                          alt={focusedArt.scene.title}
                          beforeLabel={
                            focusedArt.beforePreview && focusedArt.beforePreview !== focusedArt.scene.src
                              ? focusedArt.category === 'pet'
                                ? 'Antes · Seu pet'
                                : 'Antes · Original'
                              : 'Cenário base'
                          }
                          aspectCss={focusedSpec.aspectCss}
                        />
                        <div className="seas-cinema-nav-row">
                          <button
                            type="button"
                            className="seas-cinema-arrow"
                            disabled={generatedResults.length <= 1}
                            onClick={() =>
                              setActiveResultIdx((i) => (i - 1 + generatedResults.length) % generatedResults.length)
                            }
                            aria-label="Foto anterior"
                          >
                            <ChevronLeft size={15} />
                          </button>
                          <span className="seas-cinema-counter">
                            {String(safeIdx + 1).padStart(2, '0')} / {String(generatedResults.length).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            className="seas-cinema-arrow"
                            disabled={generatedResults.length <= 1}
                            onClick={() => setActiveResultIdx((i) => (i + 1) % generatedResults.length)}
                            aria-label="Próxima foto"
                          >
                            <ChevronRight size={15} />
                          </button>
                          <button
                            type="button"
                            className="seas-cinema-arrow"
                            onClick={() => setLightboxArt(focusedArt)}
                            aria-label="Ampliar em tela cheia"
                            title="Ampliar em tela cheia"
                          >
                            <Maximize2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="seas-cinema-meta">
                        <span className="seas-cinema-badge">{focusedSpec.label}</span>
                        <h4>{focusedArt.scene.title}</h4>
                        <p>{focusedArt.scene.alt}</p>

                        <div className="seas-cinema-downloads-block">
                          <span className="seas-step-label">BAIXAR ESTA FOTO EM FORMATO</span>
                          <div className="seas-result-format-downloads">
                            {STUDIO_OUTPUT_FORMATS.map((fmt) => {
                              const dlKey = `${focusedArt.id}-${fmt.id}`;
                              return (
                                <button
                                  key={fmt.id}
                                  type="button"
                                  className={`seas-fmt-dl-btn ${fmt.id === focusedArt.format ? 'is-primary' : ''}`}
                                  disabled={exportingKey === dlKey}
                                  onClick={() => void handleDownloadFormatted(focusedArt, fmt.id)}
                                  title={`Baixar PNG ${fmt.width}×${fmt.height}`}
                                >
                                  {exportingKey === dlKey ? (
                                    <LoaderCircle size={11} className="ms-spinner" />
                                  ) : (
                                    <Download size={11} />
                                  )}
                                  {fmt.shortLabel}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="seas-result-actions">
                          <button
                            type="button"
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            onClick={() => {
                              const caption = buildReadyCaption(focusedArt.scene.title, focusedArt.category, focusedArt.format);
                              navigator.clipboard?.writeText(caption).catch(() => {});
                              setCopiedId(focusedArt.id);
                              setTimeout(() => setCopiedId((cur) => (cur === focusedArt.id ? null : cur)), 2500);
                            }}
                          >
                            {copiedId === focusedArt.id ? (
                              <>
                                <Check size={12} /> Legenda copiada!
                              </>
                            ) : (
                              <>
                                <Copy size={12} /> Copiar legenda
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            className="ds-btn ds-btn-ghost ds-btn-sm"
                            disabled={isBusy}
                            onClick={() => handleGenerateOneClick(focusedArt.scene)}
                          >
                            <RefreshCw size={12} /> Refazer cena
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Interactive Filmstrip Contact Sheet */}
                    {generatedResults.length > 1 && (
                      <div className="seas-filmstrip" role="listbox" aria-label="Miniaturas do álbum gerado">
                        {generatedResults.map((item, idx) => (
                          <button
                            key={item.id}
                            type="button"
                            role="option"
                            aria-selected={idx === safeIdx}
                            className={`seas-filmstrip-item ${idx === safeIdx ? 'is-active' : ''}`}
                            onClick={() => setActiveResultIdx(idx)}
                          >
                            <img src={item.imageUrl} alt={item.scene.title} loading="lazy" />
                            <span>{String(idx + 1).padStart(2, '0')}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="seas-results-grid">
                    {generatedResults.map((res, idx) => {
                      const resSpec = getStudioFormatSpec(res.format);
                      return (
                        <div key={res.id} className="seas-result-card">
                          <BeforeAfterSlider
                            beforeSrc={res.beforePreview || res.scene.src}
                            afterSrc={res.imageUrl}
                            alt={res.scene.title}
                            beforeLabel={
                              res.beforePreview && res.beforePreview !== res.scene.src
                                ? res.category === 'pet'
                                  ? 'Antes · Seu pet'
                                  : 'Antes · Original'
                                : 'Cenário base'
                            }
                            aspectCss={resSpec.aspectCss}
                          />
                          <div className="seas-result-foot">
                            <div className="seas-result-title-row">
                              <strong>{res.scene.title}</strong>
                              <button
                                type="button"
                                className="seas-cinema-arrow"
                                style={{ width: 26, height: 26 }}
                                onClick={() => {
                                  setActiveResultIdx(idx);
                                  setLightboxArt(res);
                                }}
                                aria-label="Ampliar foto"
                              >
                                <Maximize2 size={12} />
                              </button>
                            </div>
                            <div className="seas-result-format-downloads">
                              {STUDIO_OUTPUT_FORMATS.map((fmt) => {
                                const dlKey = `${res.id}-${fmt.id}`;
                                return (
                                  <button
                                    key={fmt.id}
                                    type="button"
                                    className={`seas-fmt-dl-btn ${fmt.id === res.format ? 'is-primary' : ''}`}
                                    disabled={exportingKey === dlKey}
                                    onClick={() => void handleDownloadFormatted(res, fmt.id)}
                                    title={`Baixar PNG ${fmt.width}×${fmt.height}`}
                                  >
                                    {exportingKey === dlKey ? (
                                      <LoaderCircle size={11} className="ms-spinner" />
                                    ) : (
                                      <Download size={11} />
                                    )}
                                    {fmt.shortLabel}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="seas-result-actions">
                              <button
                                type="button"
                                className="ds-btn ds-btn-secondary ds-btn-sm"
                                onClick={() => {
                                  const caption = buildReadyCaption(res.scene.title, res.category, res.format);
                                  navigator.clipboard?.writeText(caption).catch(() => {});
                                  setCopiedId(res.id);
                                  setTimeout(() => setCopiedId((cur) => (cur === res.id ? null : cur)), 2500);
                                }}
                              >
                                {copiedId === res.id ? (
                                  <>
                                    <Check size={12} /> Legenda copiada!
                                  </>
                                ) : (
                                  <>
                                    <Copy size={12} /> Copiar legenda
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                className="ds-btn ds-btn-ghost ds-btn-sm"
                                disabled={isBusy}
                                onClick={() => handleGenerateOneClick(res.scene)}
                              >
                                <RefreshCw size={12} /> Refazer
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })()}

          {/* Fullscreen Optical Lightbox */}
          {lightboxArt && (
            <div
              className="seas-lightbox-overlay"
              role="dialog"
              aria-modal="true"
              aria-label={lightboxArt.scene.title}
              onClick={() => setLightboxArt(null)}
            >
              <div className="seas-lightbox-panel" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="seas-lightbox-close"
                  onClick={() => setLightboxArt(null)}
                  aria-label="Fechar visualização"
                >
                  <X size={18} />
                </button>
                <img src={lightboxArt.imageUrl} alt={lightboxArt.scene.title} className="seas-lightbox-img" />
                <div className="seas-lightbox-bar">
                  <strong>{lightboxArt.scene.title}</strong>
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    onClick={() => void handleDownloadFormatted(lightboxArt, lightboxArt.format)}
                  >
                    <Download size={13} /> Baixar em HD
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Interactive Prompt / Scene Grid */}
          <section className="seas-scenes">
            <div className="seas-scenes-head">
              <div>
                <span className="seas-step-label">
                  4. CENÁRIOS COM PROMPT PRONTO ({filteredScenes.length})
                </span>
                <h3>
                  {isPetMode
                    ? 'Escolha qualquer cenário — todos substituem por gato ou cachorro'
                    : 'Selecione os cenários para o lote ou gere 1 por vez'}
                </h3>
              </div>
              {activeAlbum?.subjectType === 'pet' && (
                <div className="seas-filter-row" role="tablist" aria-label="Filtrar referência visual de pets">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'dog', label: 'Ref. Cachorro' },
                      { id: 'cat', label: 'Ref. Gato' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={petFilter === f.id}
                      className={`seas-filter-chip ${petFilter === f.id ? 'is-active' : ''}`}
                      onClick={() => setPetFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="seas-scenes-grid">
              {filteredScenes.map((scene) => {
                const busy = generatingScene?.id === scene.id;
                const inPack = selectedSceneIds.includes(scene.id);
                const alreadyDone = generatedResults.some((r) => r.scene.id === scene.id);
                return (
                  <article key={scene.id} className={`seas-scene-card ${inPack ? 'is-in-pack' : ''}`}>
                    <div className="seas-scene-thumb">
                      <img src={scene.src} alt={scene.alt} loading="lazy" />
                      <span className="seas-scene-tag">{scene.seasonTag}</span>
                      <button
                        type="button"
                        className={`seas-pack-check ${inPack ? 'is-checked' : ''}`}
                        onClick={() => toggleSceneInPack(scene.id)}
                        aria-label={inPack ? `Remover ${scene.title} do lote` : `Incluir ${scene.title} no lote`}
                        title={inPack ? 'Incluído no disparo em lote' : 'Clique para incluir no lote'}
                      >
                        {inPack ? <Check size={11} /> : '+'}
                      </button>
                      {alreadyDone && (
                        <span className="seas-scene-done-badge">
                          <Check size={10} /> Gerada
                        </span>
                      )}
                    </div>
                    <div className="seas-scene-body">
                      <strong>{scene.title}</strong>
                      <p>{scene.alt}</p>
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        disabled={isBusy}
                        onClick={() => handleGenerateOneClick(scene)}
                      >
                        {busy ? (
                          <>
                            <LoaderCircle size={13} className="ms-spinner" /> Criando…
                          </>
                        ) : (
                          <>
                            <IconFrame size={13} />{' '}
                            {isPetMode ? 'Colocar meu pet aqui' : `Gerar só esta (${activeFormatSpec.shortLabel})`}
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
    </div>
  );
}

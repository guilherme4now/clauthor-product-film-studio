import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Baby,
  Check,
  CheckCircle2,
  Copy,
  Dog,
  Download,
  Film,
  Gift,
  Image as ImageIcon,
  Layers,
  LoaderCircle,
  Megaphone,
  Package,
  Quote,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  SquareStop,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { GALLERY_ITEMS } from '@/lib/studio-content';
import { generateSceneSwap } from '@/lib/studio/scene-swap.functions';
import {
  SEASONAL_STUDIO_AGENTS,
  STUDIO_OUTPUT_FORMATS,
  getProductPackScenes,
  getStudioFormatSpec,
  renderArtworkInFormat,
  triggerFileDownload,
  type StudioOutputFormat,
  type StudioWorkspaceActivity,
} from '@/lib/studio/format-export';
import { CreativePostStudio, type CreativeMode } from './creative-post-studio';
import { saveCreativeItem } from '@/lib/brand-kit-store';

type SubjectCategory = 'produto' | 'familia' | 'bebe' | 'pet';

type SceneCard = {
  id: string;
  src: string;
  title: string;
  alt: string;
  seasonTag: string;
  isProductScene: boolean;
  subjectHint: SubjectCategory[];
};

const SUBJECT_OPTIONS: Array<{
  id: SubjectCategory;
  label: string;
  hint: string;
  icon: typeof Package;
}> = [
  { id: 'produto', label: 'Produto (Pacote Completo)', hint: 'Dispara todos os cenários com seu produto', icon: Package },
  { id: 'familia', label: 'Família', hint: 'Casais, pais e filhos, retratos', icon: Users },
  { id: 'bebe', label: 'Bebê', hint: 'Ensaio temático e campanhas infantis', icon: Baby },
  { id: 'pet', label: 'Pets & Cachorros', hint: 'Cães e gatos em cenários criativos', icon: Dog },
];

const SEASON_FILTERS = ['Todos', 'Natal', 'Produtos', 'Luxo', 'Editorial', 'Lifestyle', 'Família & Pets'] as const;

const FORMAT_ICONS: Record<StudioOutputFormat, typeof Smartphone> = {
  reels: Film,
  stories: Smartphone,
  'feed-4-5': ImageIcon,
  'feed-1-1': Square,
};

function buildReadyCaption(sceneTitle: string, category: SubjectCategory, format: StudioOutputFormat): string {
  const formatTag: Record<StudioOutputFormat, string> = {
    reels: '#reels #campanhadenatal #clauthor',
    stories: '#stories #natal #novidade #clauthor',
    'feed-4-5': '#feed #lancamento #campanha #clauthor',
    'feed-1-1': '#catalogo #produto #campanha #clauthor',
  };
  const hookByCat: Record<SubjectCategory, string> = {
    produto: `✨ Campanha especial de Natal: ${sceneTitle}.`,
    familia: `💛 Momentos que merecem ficar para sempre — ${sceneTitle}.`,
    bebe: `🤍 Um registro cheio de carinho e delicadeza: ${sceneTitle}.`,
    pet: `🐾 Quem resiste a essa fofura em ${sceneTitle}?`,
  };
  return `${hookByCat[category]}\n\nChame no direct ou no WhatsApp para garantir o seu! 🎁\n\n${formatTag[format]}`;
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
        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#ff1a3a] shadow-[0_0_12px_rgba(255,26,58,0.8)]"
        style={{ left: `${pos}%` }}
      >
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-[#ff1a3a] text-white shadow-lg">
          <SlidersHorizontal size={12} />
        </span>
      </div>
      <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/72 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute top-2 right-2 rounded-full bg-[#ff1a3a]/90 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
        Depois · IA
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
  onOpenReels,
  onActivityChange,
  externalCommand,
  onCommandReply,
}: {
  embedded?: boolean;
  onOpenReels?: () => void;
  onActivityChange?: (activity: StudioWorkspaceActivity) => void;
  externalCommand?: { id: number; text: string };
  onCommandReply?: (reply: string) => void;
}) {
  const runSceneSwap = useServerFn(generateSceneSwap);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingActionRef = useRef<{ type: 'single'; scene: SceneCard } | { type: 'pack' } | null>(null);
  const abortPackRef = useRef(false);
  const lastCommandIdRef = useRef(0);

  const [subject, setSubject] = useState<SubjectCategory>('produto');
  const [studioTab, setStudioTab] = useState<'scenes' | CreativeMode>('scenes');
  const [seasonFilter, setSeasonFilter] = useState<(typeof SEASON_FILTERS)[number]>('Natal');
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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const scenes: SceneCard[] = useMemo(() => {
    return GALLERY_ITEMS.map((item) => {
      const isFamilyOrEditorial = item.categories.includes('Lifestyle') || item.categories.includes('Editorial');
      const isProductScene = item.categories.includes('Produtos');
      return {
        id: item.id,
        src: item.src,
        title: item.title,
        alt: item.alt,
        seasonTag: item.categories[0] ?? 'Campanha',
        isProductScene,
        subjectHint: isProductScene
          ? ['produto']
          : isFamilyOrEditorial
            ? ['familia', 'bebe', 'pet', 'produto']
            : ['produto', 'familia'],
      };
    });
  }, []);

  const productPackScenes = useMemo(() => {
    const packIds = new Set(getProductPackScenes(GALLERY_ITEMS).map((item) => item.id));
    return scenes.filter((scene) => packIds.has(scene.id));
  }, [scenes]);

  const [selectedSceneIds, setSelectedSceneIds] = useState<string[]>(() =>
    getProductPackScenes(GALLERY_ITEMS).map((item) => item.id),
  );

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
    if (packProgress) {
      onActivityChange({
        state: 'working',
        activeStep: activeAgentIdx,
        request: `Pacote Natal (${packProgress.current}/${packProgress.total}): ${packProgress.currentTitle}`,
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
        request: 'Pacote de Natal & Álbum de Produto',
      });
    }
  }, [activeAgentIdx, activeFormatSpec.label, generatedResults.length, generatingScene, onActivityChange, packProgress]);

  // Respond to conversational chat commands directly inside the unified chat
  useEffect(() => {
    if (!externalCommand?.id || !externalCommand.text || lastCommandIdRef.current === externalCommand.id) return;
    lastCommandIdRef.current = externalCommand.id;
    const text = externalCommand.text.toLowerCase();
    if (/storie/.test(text)) {
      setOutputFormat('stories');
      setDeliverAllFormats(false);
      onCommandReply?.('Formato atualizado para Stories (9:16 · 1080×1920) com área segura para stickers e links.');
      return;
    }
    if (/reel/.test(text)) {
      setOutputFormat('reels');
      setDeliverAllFormats(false);
      onCommandReply?.('Formato atualizado para Reels (9:16 · 1080×1920). Agora é só disparar os prompts com seu produto.');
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
        void runProductPack(uploadedBase64, uploadedMime, uploadedPreview);
        onCommandReply?.(`Disparei os ${selectedSceneIds.length || productPackScenes.length} prompts do Pacote de Natal com seu produto em ${activeFormatSpec.label}!`);
      } else {
        pendingActionRef.current = { type: 'pack' };
        fileInputRef.current?.click();
        onCommandReply?.('Envie a foto do seu produto na janela aberta para eu disparar todos os prompts automaticamente.');
      }
      return;
    }
    setCustomNote(externalCommand.text.slice(0, 280));
    onCommandReply?.(`Anotei sua direção criativa ("${externalCommand.text.slice(0, 90)}") no Pacote de Natal. Clique em "Disparar todos os prompts" ou escolha um cenário.`);
  }, [externalCommand]);

  const filteredScenes = useMemo(() => {
    return scenes.filter((scene) => {
      if (seasonFilter === 'Todos') return true;
      if (seasonFilter === 'Família & Pets') {
        return scene.subjectHint.includes('familia') || scene.subjectHint.includes('pet');
      }
      const orig = GALLERY_ITEMS.find((g) => g.id === scene.id);
      return orig?.categories.includes(seasonFilter as never);
    });
  }, [scenes, seasonFilter]);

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
          sceneTitle: scene.title,
          scenePrompt: scene.alt,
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
      saveCreativeItem({
        kind: 'scene',
        title: `${scene.title} (${getStudioFormatSpec(targetFormat).shortLabel})`,
        subtitle: `Pacote Natal · ${scene.seasonTag}`,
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

  const runProductPack = async (base64: string, mime: string, previewUrl: string) => {
    const queue = productPackScenes.filter((scene) => selectedSceneIds.includes(scene.id));
    const finalQueue = queue.length > 0 ? queue : productPackScenes;
    if (finalQueue.length === 0) return;

    abortPackRef.current = false;
    setErrorMsg('');
    let succeeded = 0;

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
        `Álbum concluído! Entreguei ${succeeded} de ${finalQueue.length} artes com seu produto no formato ${activeFormatSpec.label}. Você pode baixar em Reels, Stories ou Feed abaixo.`,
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
        void executeSceneSwap(pending.scene, base64, file.type, dataUrl);
      } else if (pending?.type === 'pack' && base64) {
        void runProductPack(base64, file.type, dataUrl);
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
    void executeSceneSwap(scene, uploadedBase64, uploadedMime, uploadedPreview);
  };

  const handleTriggerFullProductPack = () => {
    setSubject('produto');
    if (!uploadedBase64) {
      pendingActionRef.current = { type: 'pack' };
      fileInputRef.current?.click();
      return;
    }
    void runProductPack(uploadedBase64, uploadedMime, uploadedPreview);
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
      for (const art of generatedResults) {
        for (const fmt of formatsToExport) {
          const formatted = await renderArtworkInFormat(art.imageUrl, fmt);
          triggerFileDownload(formatted, `clauthor-${art.scene.id}-${fmt}.png`);
          await new Promise((r) => setTimeout(r, 180));
        }
      }
    } finally {
      setExportingKey(null);
    }
  };

  const selectedPackCount = selectedSceneIds.length || productPackScenes.length;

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
            <Gift size={12} /> PACOTE DE NATAL &amp; ÁLBUM DE PRODUTO NO CHAT
          </span>
          <h2>Envie 1 foto do produto e gere o álbum inteiro pronto para postar.</h2>
          <p>
            Escolha o formato (Reels, Stories ou Feed) e dispare todos os {productPackScenes.length} prompts de Natal de uma vez — mantendo seu rótulo e embalagem intactos.
          </p>
        </div>
        <div className="cps-studio-tabs" role="tablist" aria-label="Modos do Estúdio de Criação">
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'scenes'}
            className={`cps-studio-tab${studioTab === 'scenes' ? ' is-active' : ''}`}
            onClick={() => setStudioTab('scenes')}
          >
            <Gift size={14} /> Pacote Natal &amp; Cenários
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'carousel'}
            className={`cps-studio-tab${studioTab === 'carousel' ? ' is-active' : ''}`}
            onClick={() => setStudioTab('carousel')}
          >
            <Layers size={14} /> Carrossel 5 Slides
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'quote'}
            className={`cps-studio-tab${studioTab === 'quote' ? ' is-active' : ''}`}
            onClick={() => setStudioTab('quote')}
          >
            <Quote size={14} /> Frases
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'ad'}
            className={`cps-studio-tab${studioTab === 'ad' ? ' is-active' : ''}`}
            onClick={() => setStudioTab('ad')}
          >
            <Megaphone size={14} /> Anúncio PNG
          </button>
        </div>
      </div>

      {studioTab !== 'scenes' ? (
        <CreativePostStudio mode={studioTab} />
      ) : (
        <>
          {/* Step 1: Delivery Format Selector (Reels / Stories / Feed 4:5 / Feed 1:1) */}
          <div className="seas-format-bar" role="region" aria-label="Formato de entrega das artes">
            <div className="seas-format-bar-head">
              <span className="seas-step-label">1. EM QUAL FORMATO VOCÊ QUER AS ARTES?</span>
              <label className="seas-all-formats-toggle">
                <input
                  type="checkbox"
                  checked={deliverAllFormats}
                  onChange={(e) => setDeliverAllFormats(e.target.checked)}
                />
                <span>Entregar pacote em todos os formatos (Reels + Stories + Feed)</span>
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

          {/* Step 2: Subject + Upload + 1-Click Full Product Pack Launcher */}
          <div className="seas-setup-grid">
            <div className="seas-card">
              <span className="seas-step-label">2. O QUE VAI PROTAGONIZAR AS CENAS?</span>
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
                        if (opt.id === 'produto') {
                          setSeasonFilter('Natal');
                          setSelectedSceneIds(productPackScenes.map((s) => s.id));
                        }
                      }}
                    >
                      <Icon size={16} />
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
                  placeholder="Ex.: luz dourada de Natal, manter rótulo nítido, clima premium..."
                />
              </label>
            </div>

            <div className="seas-card">
              <span className="seas-step-label">3. FOTO DO PRODUTO · DISPARO EM LOTE</span>
              {uploadedPreview ? (
                <div className="seas-upload-preview">
                  <img src={uploadedPreview} alt={uploadedName} />
                  <div className="seas-upload-meta">
                    <strong>
                      <CheckCircle2 size={14} /> Produto pronto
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
                    pendingActionRef.current = subject === 'produto' ? { type: 'pack' } : null;
                    fileInputRef.current?.click();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      pendingActionRef.current = subject === 'produto' ? { type: 'pack' } : null;
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileChange(e.dataTransfer.files?.[0]);
                  }}
                >
                  <Upload size={20} />
                  <strong>
                    {subject === 'produto'
                      ? 'Clique ou arraste a foto do produto (dispara o pacote)'
                      : 'Arraste ou clique para enviar sua foto'}
                  </strong>
                  <span>PNG, JPG ou WebP · Rótulo e embalagem 100% preservados</span>
                </div>
              )}

              {/* Primary 1-Click Batch Trigger for all Product Prompts */}
              {subject === 'produto' && (
                <div className="seas-pack-launcher">
                  <div className="seas-pack-launcher-info">
                    <strong>
                      <Sparkles size={13} /> Pacote Completo ({selectedPackCount} prompts com seu produto)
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
                      disabled={isBusy}
                      onClick={handleTriggerFullProductPack}
                    >
                      <Wand2 size={13} />
                      {uploadedBase64
                        ? `Disparar todos os ${selectedPackCount} prompts`
                        : `Enviar produto e disparar ${selectedPackCount} artes`}
                    </button>
                  )}
                </div>
              )}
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

          {/* Generated Album Results with Multi-Format Downloads */}
          {generatedResults.length > 0 && (
            <section className="seas-results">
              <div className="seas-results-head">
                <div>
                  <h3>Seu álbum pronto ({generatedResults.length} arte{generatedResults.length > 1 ? 's' : ''})</h3>
                  <span>Arraste o comparador Antes vs Depois e baixe em Reels, Stories ou Feed.</span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
                    Baixar todas ({deliverAllFormats ? 'Reels + Stories + Feed' : activeFormatSpec.shortLabel})
                  </button>
                  {onOpenReels && (
                    <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={onOpenReels}>
                      <Film size={13} /> Animar no Reels IA
                    </button>
                  )}
                </div>
              </div>
              <div className="seas-results-grid">
                {generatedResults.map((res) => {
                  const resSpec = getStudioFormatSpec(res.format);
                  return (
                    <div key={res.id} className="seas-result-card">
                      <BeforeAfterSlider
                        beforeSrc={res.beforePreview || res.scene.src}
                        afterSrc={res.imageUrl}
                        alt={res.scene.title}
                        beforeLabel={res.beforePreview && res.beforePreview !== res.scene.src ? 'Antes · Produto' : 'Cenário base'}
                        aspectCss={resSpec.aspectCss}
                      />
                      <div className="seas-result-foot">
                        <div className="seas-result-title-row">
                          <strong>{res.scene.title}</strong>
                          <span className="seas-result-format-badge">{resSpec.label}</span>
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
            </section>
          )}

          {/* Step 4: Interactive Prompt / Scene Grid (check/uncheck for Pack OR click 1-by-1) */}
          <section className="seas-scenes">
            <div className="seas-scenes-head">
              <div>
                <span className="seas-step-label">4. PROMPTS DO PACOTE (CLIQUE PARA INCLUIR OU GERAR INDIVIDUAL)</span>
                <h3>Selecione os cenários que entram no disparo em lote</h3>
              </div>
              <div className="seas-filter-row" role="tablist">
                {SEASON_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={seasonFilter === cat}
                    className={`seas-filter-chip ${seasonFilter === cat ? 'is-active' : ''}`}
                    onClick={() => setSeasonFilter(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="seas-scenes-grid">
              {filteredScenes.map((scene) => {
                const busy = generatingScene?.id === scene.id;
                const inPack = selectedSceneIds.includes(scene.id);
                const alreadyDone = generatedResults.some((r) => r.scene.id === scene.id);
                return (
                  <article key={scene.id} className={`seas-scene-card ${inPack && subject === 'produto' ? 'is-in-pack' : ''}`}>
                    <div className="seas-scene-thumb">
                      <img src={scene.src} alt={scene.alt} loading="lazy" />
                      <span className="seas-scene-tag">{scene.seasonTag}</span>
                      {subject === 'produto' && scene.isProductScene && (
                        <button
                          type="button"
                          className={`seas-pack-check ${inPack ? 'is-checked' : ''}`}
                          onClick={() => toggleSceneInPack(scene.id)}
                          aria-label={inPack ? `Remover ${scene.title} do pacote` : `Incluir ${scene.title} no pacote`}
                          title={inPack ? 'Incluído no disparo em lote' : 'Clique para incluir no lote'}
                        >
                          {inPack ? <Check size={11} /> : '+'}
                        </button>
                      )}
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
                            <Wand2 size={13} /> Gerar só esta ({activeFormatSpec.shortLabel})
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

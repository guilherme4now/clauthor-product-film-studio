import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowDown,
  ArrowLeft,
  Baby,
  CalendarClock,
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
  Share2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  SquareStop,
  User,
  Users,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { shareAlbumNatively, shareImageNatively } from '@/lib/studio/native-share';
import { PostizScheduleModal } from '@/components/studio/postiz-schedule-modal';
import { ViralReferralCard } from '@/components/studio/viral-referral-card';
import {
  renderFreeChristmasReel,
  type FreeChristmasReelResult,
} from '@/lib/studio/free-christmas-reel';
import {
  IconContactSheet,
  IconFrame,
  IconPetMark,
  IconUploadTray,
} from '@/components/studio/studio-icons';
import { ClauthorLivingOrb } from '@/components/space/animated-agent-icon';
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
  ALBUM_MOTION_PRESETS,
  getAlbumVideoBalance,
  pollAlbumPhotoVideo,
  startAlbumPhotoVideo,
  type AlbumMotionStyle,
} from '@/lib/studio/album-video.functions';
import { ALBUM_VIDEO_CREDITS_COST } from '@/lib/billing/pricing-catalog';
import { startAdaptivePoll } from '@/lib/utils/adaptive-poll';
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

/** Converts any generated album artwork into a clean JPEG data URL (<=1280px) guaranteed compatible with Veo image-to-video. */
function ensureJpegForVeo(sourceUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(2, Math.round((img.naturalWidth || 720) * scale));
        canvas.height = Math.max(2, Math.round((img.naturalHeight || 1280) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceUrl);
          return;
        }
        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Não foi possível preparar a foto para animação.'));
    img.src = sourceUrl;
  });
}

type SubjectCategory = AlbumSubjectType;

type SceneCard = StudioAlbumScene & {
  seasonTag: string;
  albumId: string;
};

type DarkroomSlot = {
  scene: SceneCard;
  status: 'queued' | 'rendering' | 'done' | 'error';
  artworkId?: string;
  imageUrl?: string;
};

type GuidedTarget = 'format' | 'upload' | 'launch' | 'darkroom' | 'results' | null;

const MAX_UPLOAD_EDGE = 1600;
const BATCH_CONCURRENCY = 2;

/** Minimalist 2040 circular reload progress ring with smooth arc fill + orbiting halo. */
function CircularProgressRing({
  percent,
  size = 50,
  spinning = true,
  label,
}: {
  percent: number;
  size?: number;
  spinning?: boolean;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const strokeWidth = size >= 44 ? 2.6 : 2.2;
  const radius = (size - strokeWidth * 2 - 4) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const center = size / 2;

  return (
    <div
      className={`seas-progress-ring${spinning ? ' is-spinning' : ''}`}
      style={{ width: size, height: size }}
      aria-label={`Progresso ${clamped}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none">
        {/* Precision track */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          stroke="rgba(255,255,255,0.14)"
          strokeWidth={strokeWidth}
        />
        {/* Live orbiting reload halo */}
        {spinning && (
          <circle
            className="seas-ring-reload-arc"
            cx={center}
            cy={center}
            r={radius}
            stroke="rgba(255,255,255,0.42)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(10, circumference * 0.22)} ${circumference}`}
          />
        )}
        {/* Exact progress arc */}
        <circle
          className="seas-ring-fill-arc"
          cx={center}
          cy={center}
          r={radius}
          stroke="#ffffff"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </svg>
      {label !== undefined ? (
        <span className="seas-ring-label">{label}</span>
      ) : (
        <span className="seas-ring-label">{clamped}%</span>
      )}
    </div>
  );
}

/** Compresses large phone photos client-side to max 1280px JPEG so parallel AI requests fly 3x faster. */
function optimizeReferencePhoto(
  file: File,
): Promise<{ dataUrl: string; base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const rawUrl = String(reader.result ?? '');
      if (!rawUrl.startsWith('data:image/')) {
        reject(new Error('invalid_image'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || 0;
          const h = img.naturalHeight || 0;
          if (!w || !h || (Math.max(w, h) <= MAX_UPLOAD_EDGE && file.size <= 420 * 1024)) {
            resolve({ dataUrl: rawUrl, base64: rawUrl.split(',')[1] ?? '', mime: file.type || 'image/jpeg' });
            return;
          }
          const scale = Math.min(1, MAX_UPLOAD_EDGE / Math.max(w, h));
          const targetW = Math.max(1, Math.round(w * scale));
          const targetH = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ dataUrl: rawUrl, base64: rawUrl.split(',')[1] ?? '', mime: file.type || 'image/jpeg' });
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const outMime = file.type === 'image/png' && file.size < 900 * 1024 ? 'image/png' : 'image/jpeg';
          const optimizedUrl = canvas.toDataURL(outMime, 0.94);
          resolve({ dataUrl: optimizedUrl, base64: optimizedUrl.split(',')[1] ?? '', mime: outMime });
        } catch {
          resolve({ dataUrl: rawUrl, base64: rawUrl.split(',')[1] ?? '', mime: file.type || 'image/jpeg' });
        }
      };
      img.onerror = () => {
        resolve({ dataUrl: rawUrl, base64: rawUrl.split(',')[1] ?? '', mime: file.type || 'image/jpeg' });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

const SUBJECT_OPTIONS: Array<{
  id: SubjectCategory;
  label: string;
  hint: string;
  icon: typeof Package;
}> = [
  { id: 'produto', label: 'Produto (Pacote Completo)', hint: 'Dispara todos os cenários com seu produto', icon: Package },
  { id: 'mulher', label: 'Mulher (Ensaio Natal)', hint: 'Substitui pela sua foto nos cenários femininos', icon: User },
  { id: 'homem', label: 'Homem (Ensaio Natal)', hint: 'Substitui pela sua foto nos cenários masculinos', icon: User },
  { id: 'pet', label: 'Pets (Gato ou Cachorro)', hint: 'Substitui pelo seu pet mantendo cada detalhe', icon: PawPrint },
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
    mulher: `Ensaio especial de Natal — ${sceneTitle}.`,
    homem: `Ensaio especial de Natal — ${sceneTitle}.`,
    familia: `Momentos que merecem ficar para sempre — ${sceneTitle}.`,
    bebe: `Um registro cheio de carinho e delicadeza: ${sceneTitle}.`,
    pet: `Quem resiste a essa fofura em ${sceneTitle}?`,
  };
  return `${hookByCat[category]}\n\nChame no direct ou no WhatsApp para saber mais!\n\n${formatTag[format]}`;
}

/** Picks up to `max` unique, non-repeating scenes (deduplicated by id, image src, and normalized title). */
function selectUniqueBestScenes<T extends { id: string; src: string; title: string }>(
  scenes: T[],
  max = 15,
): T[] {
  const seenIds = new Set<string>();
  const seenSrcs = new Set<string>();
  const seenTitles = new Set<string>();
  const unique: T[] = [];

  for (const scene of scenes) {
    const normTitle = scene.title.trim().toLowerCase();
    if (seenIds.has(scene.id) || seenSrcs.has(scene.src) || seenTitles.has(normTitle)) {
      continue;
    }
    seenIds.add(scene.id);
    seenSrcs.add(scene.src);
    seenTitles.add(normTitle);
    unique.push(scene);
    if (unique.length >= max) break;
  }
  return unique;
}

function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  alt,
  beforeLabel,
  format,
  mode = 'stage',
  onExpand,
}: {
  beforeSrc: string;
  afterSrc: string;
  alt: string;
  beforeLabel: string;
  format: StudioOutputFormat;
  mode?: 'stage' | 'card';
  onExpand?: () => void;
}) {
  const [pos, setPos] = useState(50);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const spec = getStudioFormatSpec(format);
  const isMobileVertical = format === 'reels' || format === 'stories';

  // Constrain width by format so aspectRatio is NEVER crushed into landscape by a max-height clamp
  const maxWidthPx =
    mode === 'stage'
      ? isMobileVertical
        ? 258
        : format === 'feed-4-5'
          ? 324
          : 356
      : isMobileVertical
        ? 216
        : format === 'feed-4-5'
          ? 276
          : 300;

  return (
    <div
      className={`seas-aspect-shell format-${format}${isMobileVertical ? ' is-mobile-bezel' : ''}`}
      style={{ maxWidth: maxWidthPx }}
    >
      {isMobileVertical && <span className="seas-mobile-island" aria-hidden="true" />}
      <div
        className="seas-aspect-canvas select-none"
        style={{ aspectRatio: spec.aspectCss }}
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
        <span className="pointer-events-none absolute top-3 left-2.5 rounded-full bg-black/72 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute top-3 right-2.5 rounded-full bg-white/92 px-2.5 py-0.5 text-[10px] font-semibold text-[#09090b] backdrop-blur-sm">
          Depois · {spec.ratioLabel}
        </span>
        <input
          type="range"
          min={5}
          max={95}
          value={pos}
          onPointerDown={(e) => {
            pointerStartRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            const start = pointerStartRef.current;
            pointerStartRef.current = null;
            if (start && onExpand) {
              const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
              if (moved < 6) {
                onExpand();
              }
            }
          }}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label="Arrastar comparador Antes e Depois ou clicar para ampliar"
          className="absolute inset-0 h-full w-full cursor-zoom-in opacity-0"
        />
        {onExpand && (
          <button
            type="button"
            className="seas-stage-expand-pill"
            onClick={(e) => {
              e.stopPropagation();
              onExpand();
            }}
            aria-label="Abrir imagem inteira em popup"
            title="Abrir imagem inteira"
          >
            <Maximize2 size={12} /> Ampliar
          </button>
        )}
      </div>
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
  watermarked?: boolean;
};

export function SeasonalStudioPanel({
  embedded = false,
  initialAlbumId,
  onBackHome,
  onOpenReels,
  onOpenAlbumOffer,
  onOpenVideoCredits,
  onActivityChange,
  externalCommand,
  onCommandReply,
}: {
  embedded?: boolean;
  initialAlbumId?: string | null;
  onBackHome?: () => void;
  onOpenReels?: () => void;
  onOpenAlbumOffer?: () => void;
  onOpenVideoCredits?: () => void;
  onActivityChange?: (activity: StudioWorkspaceActivity) => void;
  externalCommand?: { id: number; text: string };
  onCommandReply?: (reply: string) => void;
}) {
  const fetchPublishedAlbums = useServerFn(getPublishedStudioAlbums);
  const runSceneSwap = useServerFn(generateSceneSwap);
  const fetchVideoBalance = useServerFn(getAlbumVideoBalance);
  const startVideoAnim = useServerFn(startAlbumPhotoVideo);
  const pollVideoAnim = useServerFn(pollAlbumPhotoVideo);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formatRef = useRef<HTMLDivElement | null>(null);
  const uploadCardRef = useRef<HTMLDivElement | null>(null);
  const launcherRef = useRef<HTMLDivElement | null>(null);
  const darkroomRef = useRef<HTMLElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const scenesSectionRef = useRef<HTMLElement | null>(null);
  const pendingActionRef = useRef<{ type: 'single'; scene: SceneCard } | { type: 'pack' } | null>(null);
  const abortPackRef = useRef(false);
  const stopVideoPollRef = useRef<(() => void) | null>(null);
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
  const [natalFilter, setNatalFilter] = useState<'produto' | 'mulher' | 'homem' | 'bebe' | 'familia' | 'all'>('produto');
  const [babyGender, setBabyGender] = useState<'auto' | 'menina' | 'menino'>('auto');
  const [outputFormat, setOutputFormat] = useState<StudioOutputFormat>('reels');
  const [deliverAllFormats, setDeliverAllFormats] = useState(false);

  const [uploadedPreview, setUploadedPreview] = useState<string>('');
  const [uploadedBase64, setUploadedBase64] = useState<string>('');
  const [uploadedMime, setUploadedMime] = useState<string>('image/jpeg');
  const [uploadedName, setUploadedName] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');

  const [generatingScene, setGeneratingScene] = useState<SceneCard | null>(null);
  const [packProgress, setPackProgress] = useState<{ current: number; total: number; currentTitle: string } | null>(null);
  const [darkroomSlots, setDarkroomSlots] = useState<DarkroomSlot[]>([]);
  const [stagePreviewFormat, setStagePreviewFormat] = useState<StudioOutputFormat | null>(null);
  const [guidedTarget, setGuidedTarget] = useState<GuidedTarget>('upload');
  const [renderPulseTick, setRenderPulseTick] = useState(0);
  const [activeAgentIdx, setActiveAgentIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generatedResults, setGeneratedResults] = useState<GeneratedArtwork[]>([]);
  const [galleryView, setGalleryView] = useState<'cinema' | 'grid'>('cinema');
  const [activeResultIdx, setActiveResultIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<1 | 2>(1);
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [refLightboxIdx, setRefLightboxIdx] = useState<number | null>(null);
  const showcaseTrackRef = useRef<HTMLDivElement | null>(null);
  const lightboxTouchStartX = useRef<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [postizTarget, setPostizTarget] = useState<{
    imageUrl: string;
    title: string;
    caption: string;
    filename: string;
  } | null>(null);

  useEffect(() => {
    if (lightboxIdx === null || generatedResults.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxIdx(null);
      } else if (event.key === 'ArrowRight') {
        setLightboxIdx((i) => (i === null ? 0 : (i + 1) % generatedResults.length));
      } else if (event.key === 'ArrowLeft') {
        setLightboxIdx((i) =>
          i === null ? 0 : (i - 1 + generatedResults.length) % generatedResults.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, generatedResults.length]);

  // Album Photo → Animated Video (Veo 3.1 + Video Credits)
  const [videoCredits, setVideoCredits] = useState<{ credits: number; isAdmin: boolean; loaded: boolean }>({
    credits: 0,
    isAdmin: false,
    loaded: false,
  });
  const [motionStyle, setMotionStyle] = useState<AlbumMotionStyle>('magic-christmas');
  const [animatingArtId, setAnimatingArtId] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string>('');
  const [videoNeedsCredits, setVideoNeedsCredits] = useState(false);
  const [animatedVideos, setAnimatedVideos] = useState<Record<string, string>>({});
  const [freeReelBusy, setFreeReelBusy] = useState<'single' | 'album' | null>(null);
  const [freeReelProgress, setFreeReelProgress] = useState(0);
  const [freeReelEffect, setFreeReelEffect] = useState<'snow-gold' | 'gold-bokeh' | 'snow-only'>('snow-gold');
  const [freeReelResult, setFreeReelResult] = useState<FreeChristmasReelResult | null>(null);

  const handleGenerateFreeChristmasReel = async (mode: 'single' | 'album', focused: GeneratedArtwork) => {
    if (focused.watermarked) {
      setErrorMsg('Libere o álbum para exportar o vídeo animado sem marca d’água.');
      return;
    }
    setFreeReelBusy(mode);
    setFreeReelProgress(1);
    setErrorMsg('');
    try {
      const urls =
        mode === 'album'
          ? generatedResults.filter((r) => !r.watermarked).map((r) => r.imageUrl)
          : [focused.imageUrl];
      if (freeReelResult?.url) {
        URL.revokeObjectURL(freeReelResult.url);
      }
      const res = await renderFreeChristmasReel({
        imageUrls: urls,
        effect: freeReelEffect,
        titleOverlay: mode === 'album' ? 'Feliz Natal' : undefined,
        onProgress: setFreeReelProgress,
      });
      setFreeReelResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível criar o vídeo animado grátis.');
    } finally {
      setFreeReelBusy(null);
    }
  };

  useEffect(() => {
    let active = true;
    void fetchVideoBalance()
      .then((res) => {
        if (active && res.ok) {
          setVideoCredits({ credits: res.credits, isAdmin: res.isAdmin, loaded: true });
        }
      })
      .catch(() => {
        if (active) setVideoCredits((prev) => ({ ...prev, loaded: true }));
      });
    return () => {
      active = false;
      stopVideoPollRef.current?.();
    };
  }, [fetchVideoBalance]);

  const handleAnimateArtwork = async (art: GeneratedArtwork) => {
    if (animatingArtId) return;
    setVideoError('');
    setVideoNeedsCredits(false);

    if (videoCredits.loaded && !videoCredits.isAdmin && videoCredits.credits < ALBUM_VIDEO_CREDITS_COST) {
      setVideoNeedsCredits(true);
      setVideoError(
        `Você precisa de ${ALBUM_VIDEO_CREDITS_COST} créditos de vídeo para animar esta foto (saldo atual: ${videoCredits.credits}). Recarregue créditos avulsos sem mudar de plano.`,
      );
      return;
    }

    setAnimatingArtId(art.id);
    onCommandReply?.(
      `Animando **${art.scene.title}** em vídeo HD (${ALBUM_VIDEO_CREDITS_COST} créditos de vídeo). Isso leva cerca de 35 a 60 segundos…`,
    );

    try {
      const jpegDataUrl = await ensureJpegForVeo(art.imageUrl);
      const startRes = await startVideoAnim({
        data: {
          imageDataUrl: jpegDataUrl,
          sceneTitle: art.scene.title,
          subjectCategory: art.category,
          aspectRatio: '9:16',
          motionStyle,
          customNote: customNote || undefined,
        },
      });

      if (!startRes.ok) {
        setAnimatingArtId(null);
        setVideoError(startRes.message);
        if (startRes.code === 'insufficient_credits') {
          setVideoNeedsCredits(true);
          setVideoCredits((prev) => ({ ...prev, credits: startRes.creditsBalance, loaded: true }));
        }
        return;
      }

      if (!videoCredits.isAdmin && startRes.creditsCharged > 0) {
        setVideoCredits((prev) => ({ ...prev, credits: startRes.creditsRemaining }));
      }

      const jobId = startRes.jobId;
      stopVideoPollRef.current?.();
      stopVideoPollRef.current = startAdaptivePoll(async () => {
        const poll = await pollVideoAnim({ data: { jobId } });
        if (!poll.ok) {
          setAnimatingArtId(null);
          setVideoError(poll.message);
          void fetchVideoBalance().then((b) => {
            if (b.ok) setVideoCredits({ credits: b.credits, isAdmin: b.isAdmin, loaded: true });
          });
          return true;
        }
        if (poll.status === 'completed' && poll.videoUrl) {
          setAnimatedVideos((prev) => ({ ...prev, [art.id]: poll.videoUrl }));
          setAnimatingArtId(null);
          onCommandReply?.(
            `### Vídeo animado pronto!\nA foto **${art.scene.title}** foi transformada em vídeo HD. Assista e baixe o arquivo **.MP4** direto no palco acima.`,
          );
          return true;
        }
        return false;
      });
    } catch {
      setAnimatingArtId(null);
      setVideoError('Não foi possível iniciar a animação agora. Tente novamente.');
    }
  };

  /** Smoothly scrolls the user straight to the exact next step and illuminates it. */
  const guideTo = (target: GuidedTarget, shouldScroll = true) => {
    setGuidedTarget(target);
    if (!shouldScroll || !target) return;
    requestAnimationFrame(() => {
      setTimeout(() => {
        const el =
          target === 'format'
            ? formatRef.current
            : target === 'upload'
              ? uploadCardRef.current
              : target === 'launch'
                ? launcherRef.current
                : target === 'darkroom'
                  ? darkroomRef.current
                  : resultsRef.current;
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 90);
    });
  };

  // Gentle auto-scroll on first open if user hasn't uploaded a photo yet
  useEffect(() => {
    if (uploadedBase64 || generatedResults.length > 0) return;
    const timer = setTimeout(() => {
      guideTo('upload', true);
    }, 360);
    return () => clearTimeout(timer);
    // Only on initial mount / album switch when no photo is uploaded
  }, [initialAlbumId]);

  // Smooth micro-progression ticker for the circular reload ring while images are rendering
  useEffect(() => {
    if (darkroomSlots.length === 0) {
      setRenderPulseTick(0);
      return;
    }
    const timer = setInterval(() => {
      setRenderPulseTick((t) => Math.min(t + 1, 90));
    }, 650);
    return () => clearInterval(timer);
  }, [darkroomSlots.length]);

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

  const filteredScenes = useMemo(() => {
    if (activeAlbum?.subjectType === 'pet') {
      if (petFilter === 'all') return albumScenes;
      return albumScenes.filter((scene) => !scene.referenceSpecies || scene.referenceSpecies === petFilter);
    }
    if (activeAlbum?.id === NATAL_ALBUM_ID) {
      const visibleNatalScenes = albumScenes.filter((scene) => scene.subjectType !== 'familia');
      if (natalFilter === 'all') return visibleNatalScenes;
      return visibleNatalScenes.filter((scene) => {
        if (natalFilter === 'produto') return scene.subjectType === 'produto';
        if (natalFilter === 'mulher') return scene.subjectType === 'mulher';
        if (natalFilter === 'homem') return scene.subjectType === 'homem';
        if (natalFilter === 'bebe') return scene.subjectType === 'bebe';
        return false;
      });
    }
    return albumScenes;
  }, [activeAlbum?.id, activeAlbum?.subjectType, albumScenes, natalFilter, petFilter]);

  useEffect(() => {
    if (refLightboxIdx === null || filteredScenes.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRefLightboxIdx(null);
      } else if (event.key === 'ArrowRight') {
        setRefLightboxIdx((i) => (i === null ? 0 : (i + 1) % filteredScenes.length));
      } else if (event.key === 'ArrowLeft') {
        setRefLightboxIdx((i) =>
          i === null ? 0 : (i - 1 + filteredScenes.length) % filteredScenes.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [refLightboxIdx, filteredScenes.length]);

  const [selectedSceneIds, setSelectedSceneIds] = useState<string[]>([]);
  const userEditedSelectionRef = useRef(false);
  const lastSelectionScopeRef = useRef<string>('');
  const prevResultsCountRef = useRef(0);

  useEffect(() => {
    const scopeKey = `${activeAlbum?.id ?? ''}:${natalFilter}:${petFilter}`;
    const albumChanged = !lastSelectionScopeRef.current.startsWith(`${activeAlbum?.id ?? ''}:`);
    if (albumChanged) {
      userEditedSelectionRef.current = false;
    }
    if (!userEditedSelectionRef.current && lastSelectionScopeRef.current !== scopeKey) {
      lastSelectionScopeRef.current = scopeKey;
      // Honor scenes picked directly on the public /estudio gallery if present
      let preselected: string[] = [];
      if (typeof window !== 'undefined') {
        try {
          const raw = window.sessionStorage.getItem('clauthor_preselected_scenes');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              const validIds = new Set(filteredScenes.map((s) => s.id));
              preselected = parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id)).slice(0, 15);
              if (preselected.length > 0) {
                window.sessionStorage.removeItem('clauthor_preselected_scenes');
                userEditedSelectionRef.current = true;
              }
            }
          }
        } catch {
          // ignore storage errors
        }
      }
      setSelectedSceneIds(
        preselected.length > 0
          ? preselected
          : selectUniqueBestScenes(filteredScenes, 15).map((s) => s.id),
      );
    }
  }, [activeAlbum?.id, natalFilter, petFilter, filteredScenes]);

  // Smoothly scroll to generated results on mobile/desktop as soon as the first art arrives
  useEffect(() => {
    const prev = prevResultsCountRef.current;
    prevResultsCountRef.current = generatedResults.length;
    if (prev === 0 && generatedResults.length > 0) {
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, [generatedResults.length]);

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

    // Baby / Bebê (menina ou menino) inside Natal album
    if (/\b(bebe|bebê|bebes|bebês|baby|newborn|rec[eé]m[- ]?nascido|nen[eé]m|crian[cç]a)\b/.test(text)) {
      const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID || a.subjectType === 'produto');
      if (natalAlbum) {
        setSelectedAlbumId(natalAlbum.id);
      }
      userEditedSelectionRef.current = false;
      setNatalFilter('bebe');
      setSubject('bebe');
      if (/\b(menino|garoto|boy)\b/.test(text)) {
        setBabyGender('menino');
      } else if (/\b(menina|garota|girl)\b/.test(text)) {
        setBabyGender('menina');
      }
      showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
      const babyCount = (natalAlbum?.scenes ?? albumScenes).filter((s) => s.subjectType === 'bebe').length;
      onCommandReply?.(
        `Mostrando os ${babyCount} cenários do Álbum Natal Bebês (serve para Menina ou Menino — a roupinha e os acessórios se adaptam automaticamente ao sexo do seu bebê). Escolha até 15 cenas nas setas acima e envie 1 foto do bebê.`,
      );
      return;
    }

    // Mulher / Feminino inside Natal album
    if (/\b(mulher|mulheres|feminino|feminina|ensaio feminino)\b/.test(text)) {
      const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID || a.subjectType === 'produto');
      if (natalAlbum) {
        setSelectedAlbumId(natalAlbum.id);
      }
      userEditedSelectionRef.current = false;
      setNatalFilter('mulher');
      setSubject('mulher');
      showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
      const womanCount = (natalAlbum?.scenes ?? albumScenes).filter((s) => s.subjectType === 'mulher').length;
      onCommandReply?.(
        `Mostrando os ${womanCount} cenários do Álbum Natal Mulher. Escolha até 15 cenas na vitrine acima e envie sua foto.`,
      );
      return;
    }

    // Homem / Masculino inside Natal album
    if (/\b(homem|homens|masculino|masculina|ensaio masculino)\b/.test(text)) {
      const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID || a.subjectType === 'produto');
      if (natalAlbum) {
        setSelectedAlbumId(natalAlbum.id);
      }
      userEditedSelectionRef.current = false;
      setNatalFilter('homem');
      setSubject('homem');
      showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
      const manCount = (natalAlbum?.scenes ?? albumScenes).filter((s) => s.subjectType === 'homem').length;
      onCommandReply?.(
        `Mostrando os ${manCount} cenários do Álbum Natal Homem. Escolha suas cenas favoritas e envie sua foto.`,
      );
      return;
    }

    // Família / Casal inside Natal album
    if (/\b(familia|família|casal|pais|filhos)\b/.test(text)) {
      const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID || a.subjectType === 'produto');
      if (natalAlbum) {
        setSelectedAlbumId(natalAlbum.id);
      }
      userEditedSelectionRef.current = false;
      setNatalFilter('familia');
      setSubject('familia');
      showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
      const famCount = (natalAlbum?.scenes ?? albumScenes).filter((s) => s.subjectType === 'familia').length;
      onCommandReply?.(
        `Mostrando os ${famCount} cenários do Álbum Natal Família. Escolha suas cenas favoritas e envie a foto.`,
      );
      return;
    }

    if (/\b(natal|produto|produtos)\b/.test(text) && !/\b(pet|pets|cachorro|gato)\b/.test(text)) {
      const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID || a.subjectType === 'produto');
      if (natalAlbum) {
        setSelectedAlbumId(natalAlbum.id);
        userEditedSelectionRef.current = false;
        setNatalFilter('produto');
        setSubject(natalAlbum.subjectType);
        showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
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

  const executeSceneSwap = async (
    scene: SceneCard,
    base64: string,
    mime: string,
    previewUrl: string,
    formatOverride?: StudioOutputFormat,
    options?: { silentBusy?: boolean },
  ): Promise<{ artwork: GeneratedArtwork | null; fatalGatewayError?: boolean }> => {
    const targetFormat = formatOverride ?? outputFormat;
    if (!options?.silentBusy) {
      setGeneratingScene(scene);
      setDarkroomSlots([{ scene, status: 'rendering' }]);
      setRenderPulseTick(0);
      guideTo('darkroom', true);
    }
    setErrorMsg('');
    try {
      const res = await runSceneSwap({
        data: {
          sceneId: scene.id,
          sceneImageUrl: scene.src,
          sceneStoragePath: scene.storagePath,
          sceneTitle: scene.title,
          // Built-in scene prompts are resolved exclusively on the server by sceneId (anti-reverse-engineering).
          scenePrompt: scene.isBuiltIn ? undefined : scene.swapPrompt || scene.alt,
          subjectCategory: subject,
          babyGender: scene.subjectType === 'bebe' || subject === 'bebe' ? babyGender : undefined,
          subjectImageBase64: base64,
          subjectMimeType: mime,
          outputFormat: targetFormat,
          customNote,
          originUrl: window.location.origin,
        },
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        if (!options?.silentBusy) {
          setDarkroomSlots([]);
        }
        return {
          artwork: null,
          fatalGatewayError: 'code' in res && res.code === 'payment_required',
        };
      }
      const created: GeneratedArtwork = {
        id: `${scene.id}-${targetFormat}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        scene,
        imageUrl: res.imageDataUrl,
        beforePreview: previewUrl || scene.src,
        category: subject,
        format: targetFormat,
        watermarked: Boolean('watermarked' in res && res.watermarked),
      };
      setGeneratedResults((prev) => [
        created,
        ...prev.filter((item) => item.scene.id !== scene.id),
      ]);
      setActiveResultIdx(0);
      setStagePreviewFormat(null);
      saveCreativeItem({
        kind: 'scene',
        title: `${scene.title} (${getStudioFormatSpec(targetFormat).shortLabel})`,
        subtitle: `${activeAlbum?.title ?? 'Estúdio'} · ${scene.seasonTag}`,
        caption: buildReadyCaption(scene.title, subject, targetFormat),
      });
      if (!options?.silentBusy) {
        setDarkroomSlots([]);
        guideTo('results', true);
      }
      return { artwork: created };
    } catch {
      setErrorMsg('Não foi possível gerar esta cena agora. Tente novamente.');
      if (!options?.silentBusy) {
        setDarkroomSlots([]);
      }
      return { artwork: null };
    } finally {
      if (!options?.silentBusy) {
        setGeneratingScene(null);
      }
    }
  };

  const runBatchPack = async (base64: string, mime: string, previewUrl: string) => {
    const sceneById = new Map(albumScenes.map((s) => [s.id, s]));
    const pickedScenes = selectedSceneIds
      .map((id) => sceneById.get(id))
      .filter((s): s is SceneCard => Boolean(s));
    const finalQueue = selectUniqueBestScenes(
      pickedScenes.length > 0 ? pickedScenes : filteredScenes,
      15,
    );
    if (finalQueue.length === 0) return;

    const batchFormat = outputFormat;
    const batchSpec = getStudioFormatSpec(batchFormat);
    abortPackRef.current = false;
    setErrorMsg('');

    setRenderPulseTick(0);
    setDarkroomSlots(finalQueue.map((scene) => ({ scene, status: 'queued' })));
    setPackProgress({ current: 0, total: finalQueue.length, currentTitle: finalQueue[0].title });
    guideTo('darkroom', true);

    onCommandReply?.(
      `Passo 3 em andamento · Revelando a 1ª foto do "${activeAlbum?.title ?? 'Álbum'}" em **${batchSpec.label}**…`,
    );

    let completedCount = 0;
    let succeededCount = 0;
    let stoppedAtFreePreview = false;

    // Step A: Always reveal the 1st scene first so unpaid users get 1 instant real watermarked
    // preview (saving 93% of AI credits) before choosing to unlock all 15 clean 2K posts via Pix.
    const firstScene = finalQueue[0];
    setDarkroomSlots((prev) =>
      prev.map((slot, idx) => (idx === 0 ? { ...slot, status: 'rendering' } : slot)),
    );
    const firstResult = await executeSceneSwap(
      firstScene,
      base64,
      mime,
      previewUrl,
      batchFormat,
      { silentBusy: true },
    );
    completedCount = 1;
    if (firstResult.artwork) succeededCount = 1;
    setDarkroomSlots((prev) =>
      prev.map((slot, idx) =>
        idx === 0
          ? {
              ...slot,
              status: firstResult.artwork ? 'done' : 'error',
              artworkId: firstResult.artwork?.id,
              imageUrl: firstResult.artwork?.imageUrl,
            }
          : slot,
      ),
    );
    setPackProgress({
      current: 1,
      total: firstResult.artwork?.watermarked ? 1 : finalQueue.length,
      currentTitle: firstScene.title,
    });

    if (firstResult.fatalGatewayError) {
      abortPackRef.current = true;
    } else if (firstResult.artwork?.watermarked) {
      stoppedAtFreePreview = true;
    } else if (finalQueue.length > 1 && !abortPackRef.current) {
      // Paid account: continue revealing the remaining 14 scenes in parallel
      let nextIndex = 1;
      const worker = async () => {
        while (!abortPackRef.current) {
          const myIndex = nextIndex++;
          if (myIndex >= finalQueue.length) break;
          const scene = finalQueue[myIndex];

          setDarkroomSlots((prev) =>
            prev.map((slot, idx) => (idx === myIndex ? { ...slot, status: 'rendering' } : slot)),
          );

          const { artwork: created, fatalGatewayError } = await executeSceneSwap(
            scene,
            base64,
            mime,
            previewUrl,
            batchFormat,
            { silentBusy: true },
          );

          if (fatalGatewayError) {
            abortPackRef.current = true;
          }

          completedCount++;
          if (created) succeededCount++;

          setDarkroomSlots((prev) =>
            prev.map((slot, idx) =>
              idx === myIndex
                ? {
                    ...slot,
                    status: created ? 'done' : 'error',
                    artworkId: created?.id,
                    imageUrl: created?.imageUrl,
                  }
                : slot,
            ),
          );
          setPackProgress({
            current: completedCount,
            total: finalQueue.length,
            currentTitle: scene.title,
          });
        }
      };

      const workerCount = Math.min(BATCH_CONCURRENCY, finalQueue.length - 1);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
    }

    setPackProgress(null);
    setDarkroomSlots([]);
    if (succeededCount > 0) {
      guideTo('results', true);
      if (stoppedAtFreePreview) {
        onCommandReply?.(
          `### Sua 1ª prévia real em 2K ficou pronta!\nConfira o resultado acima com marca d’água de prévia.\n\nGostou da fidelidade? Clique em **Liberar 15 postagens · R$ 50 no Pix** logo abaixo da foto para gerar e baixar todo o álbum completo em 2K limpo (R$ 3,33/foto · sem mensalidade).`,
        );
      } else {
        onCommandReply?.(
          `### Álbum pronto em ${batchSpec.label}\n${succeededCount} de ${finalQueue.length} fotos reveladas no palco acima.\n1. Arraste o comparador **Antes / Depois** para conferir os detalhes.\n2. Navegue pelas miniaturas ou amplie em tela cheia.\n3. Clique em **Baixar todas (.ZIP)** para salvar todas juntas.`,
        );
      }
    }
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Envie uma imagem PNG, JPG ou WebP.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setErrorMsg('A imagem excede 12 MB. Envie uma foto menor para gerar mais rápido.');
      return;
    }
    setErrorMsg('');
    setUploadedName(file.name);

    void optimizeReferencePhoto(file)
      .then(({ dataUrl, base64, mime }) => {
        setUploadedMime(mime);
        setUploadedPreview(dataUrl);
        setUploadedBase64(base64);
        const pending = pendingActionRef.current;
        pendingActionRef.current = null;
        if (pending?.type === 'single' && base64) {
          onCommandReply?.(`Passo 2 de 3 · Foto "${file.name}" recebida. Revelando o cenário **${pending.scene.title}** em ${activeFormatSpec.label}…`);
          void executeSceneSwap(pending.scene, base64, mime, dataUrl).then(({ artwork }) => {
            if (artwork) {
              onCommandReply?.(
                `Passo 3 de 3 · **${pending.scene.title}** pronta no palco! Clique em **Gerar ${selectedPackCount} cenários** para criar o álbum inteiro ou baixe direto.`,
              );
            }
          });
        } else if (pending?.type === 'pack' && base64) {
          void runBatchPack(base64, mime, dataUrl);
        } else if (base64) {
          guideTo('launch', true);
          onCommandReply?.(
            `Passo 2 de 3 · Foto "${file.name}" pronta! Agora clique em **Gerar ${selectedPackCount} cenários** destacado abaixo para revelar o álbum completo.`,
          );
        }
      })
      .catch(() => {
        setErrorMsg('Não foi possível ler o arquivo selecionado. Tente outra foto.');
      });
  };

  const handleGenerateOneClick = (scene: SceneCard) => {
    if (!uploadedBase64) {
      pendingActionRef.current = { type: 'single', scene };
      guideTo('upload', true);
      fileInputRef.current?.click();
      return;
    }
    void executeSceneSwap(scene, uploadedBase64, uploadedMime, uploadedPreview).then(({ artwork }) => {
      if (artwork) {
        onCommandReply?.(
          `Cena "${scene.title}" pronta! Veja o Antes/Depois no palco acima ou baixe todas as suas fotos juntas em .ZIP.`,
        );
      }
    });
  };

  const handleTriggerFullPack = () => {
    if (!uploadedBase64) {
      pendingActionRef.current = { type: 'pack' };
      guideTo('upload', true);
      fileInputRef.current?.click();
      return;
    }
    void runBatchPack(uploadedBase64, uploadedMime, uploadedPreview);
  };

  // Auto-handoff from /estudio Express 3-Step Flow: restore photo + category and start generating 15 photos automatically
  const expressAutoGenRef = useRef<{
    ready: boolean;
    fired: boolean;
    targetSubject?: SubjectCategory;
    targetAlbumId?: string;
  }>({
    ready: false,
    fired: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined' || expressAutoGenRef.current.fired) return;
    try {
      const raw = window.sessionStorage.getItem('clauthor_express_upload_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        dataUrl?: string;
        mime?: string;
        subject?: SubjectCategory;
        albumId?: string;
        autoGenerate?: boolean;
      };
      if (!parsed.dataUrl || !parsed.dataUrl.startsWith('data:image/')) return;
      const commaIdx = parsed.dataUrl.indexOf(',');
      if (commaIdx < 0) return;
      const base64 = parsed.dataUrl.slice(commaIdx + 1);
      const mime = parsed.mime || 'image/jpeg';

      window.sessionStorage.removeItem('clauthor_express_upload_v1');

      if (parsed.albumId) {
        setSelectedAlbumId(parsed.albumId);
      }
      if (parsed.subject) {
        setSubject(parsed.subject);
        if (parsed.subject !== 'pet') {
          setNatalFilter(parsed.subject as 'produto' | 'mulher' | 'homem' | 'bebe');
        }
      }
      setUploadedMime(mime);
      setUploadedPreview(parsed.dataUrl);
      setUploadedBase64(base64);

      if (parsed.autoGenerate) {
        expressAutoGenRef.current = {
          ready: true,
          fired: false,
          targetSubject: parsed.subject,
          targetAlbumId: parsed.albumId,
        };
      }
    } catch {
      // ignore storage parse errors
    }
  }, []);

  useEffect(() => {
    const state = expressAutoGenRef.current;
    if (!state.ready || state.fired) return;
    if (!uploadedBase64 || filteredScenes.length === 0 || isBusy) return;
    if (state.targetAlbumId && activeAlbum?.id !== state.targetAlbumId) {
      return;
    }
    // Wait until subject/filter matches targetSubject (if non-pet) so the 15 picked scenes belong to the chosen category
    if (state.targetSubject && state.targetSubject !== 'pet' && natalFilter !== state.targetSubject) {
      return;
    }
    state.fired = true;
    state.ready = false;
    window.setTimeout(() => {
      void runBatchPack(uploadedBase64, uploadedMime, uploadedPreview);
    }, 180);
  }, [uploadedBase64, uploadedMime, uploadedPreview, filteredScenes.length, natalFilter, activeAlbum?.id, isBusy]);

  const toggleSceneInPack = (sceneId: string) => {
    userEditedSelectionRef.current = true;
    setSelectedSceneIds((prev) => {
      if (prev.includes(sceneId)) {
        return prev.filter((id) => id !== sceneId);
      }
      if (prev.length >= 15) {
        setErrorMsg('Você já selecionou 15 criativos (máximo por lote). Desmarque um para trocar.');
        return prev;
      }
      setErrorMsg('');
      return [...prev, sceneId];
    });
  };

  const hasWatermarkedResults = generatedResults.some((art) => art.watermarked);

  const handleDownloadFormatted = async (art: GeneratedArtwork, targetFormat: StudioOutputFormat) => {
    if (art.watermarked) {
      setErrorMsg('Esta é sua prévia protegida. Libere as 15 postagens em 2K sem marca d’água por R$ 50 no Pix.');
      if (onOpenAlbumOffer) onOpenAlbumOffer();
      else onOpenVideoCredits?.();
      return;
    }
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
    if (hasWatermarkedResults) {
      setErrorMsg('Gostou da prévia? Libere as 15 postagens completas em 2K sem marca d’água por R$ 50 no Pix.');
      if (onOpenAlbumOffer) onOpenAlbumOffer();
      else onOpenVideoCredits?.();
      return;
    }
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

  // Auto-generate all 15 clean 2K photos immediately when Pix payment is approved in PostAlbumOfferModal
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPixApproved = () => {
      setErrorMsg('');
      if (!uploadedBase64 || packProgress !== null) return;
      setGeneratedResults((prev) => prev.filter((item) => !item.watermarked));
      void runBatchPack(uploadedBase64, uploadedMime, uploadedPreview);
    };
    window.addEventListener('clauthor:pix-album-approved', onPixApproved);
    return () => window.removeEventListener('clauthor:pix-album-approved', onPixApproved);
  }, [uploadedBase64, uploadedMime, uploadedPreview, packProgress]);

  const handleShareAllMobile = async () => {
    if (generatedResults.length === 0) return;
    if (hasWatermarkedResults) {
      setErrorMsg('Gostou da prévia? Libere as 15 postagens completas em 2K sem marca d’água por R$ 50 no Pix.');
      if (onOpenAlbumOffer) onOpenAlbumOffer();
      else onOpenVideoCredits?.();
      return;
    }
    setExportingKey('share-all');
    try {
      const items: Array<{ imageUrl: string; filename: string }> = [];
      let idx = 1;
      for (const art of generatedResults) {
        const slug = art.scene.id.replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
        const formatted = await renderArtworkInFormat(art.imageUrl, outputFormat).catch(() => art.imageUrl);
        items.push({
          imageUrl: formatted,
          filename: `${String(idx).padStart(2, '0')}-${slug}.png`,
        });
        idx++;
      }
      const res = await shareAlbumNatively({
        items,
        title: `${activeAlbum?.title ?? 'Álbum Clauthor'} (${items.length} fotos em 2K)`,
        text: `Confira minhas ${items.length} fotos prontas do Clauthor!`,
      });
      if (res.ok) {
        onCommandReply?.(`✅ ${res.message}`);
      } else if (res.unsupported) {
        // Desktop browser: automatically fall back to clean .ZIP download
        await handleDownloadAllArts();
      } else if (!res.cancelled) {
        setErrorMsg(res.message);
      }
    } finally {
      setExportingKey(null);
    }
  };

  const selectedPackCount = selectedSceneIds.length || Math.min(filteredScenes.length, 15);
  const isPetMode = subject === 'pet';
  const darkroomDoneCount = darkroomSlots.filter((s) => s.status === 'done').length;
  const darkroomTotal = darkroomSlots.length;
  const darkroomBasePct = darkroomTotal > 0 ? (darkroomDoneCount / darkroomTotal) * 100 : 0;
  const darkroomStepSpan = darkroomTotal > 0 ? 100 / darkroomTotal : 100;
  const darkroomPercent =
    darkroomTotal === 0
      ? 0
      : darkroomDoneCount >= darkroomTotal
        ? 100
        : Math.min(
            96,
            Math.max(
              6,
              Math.round(darkroomBasePct + (1 - Math.exp(-renderPulseTick / 12)) * darkroomStepSpan * 0.85),
            ),
          );

  const companionGuide = darkroomSlots.length > 0
    ? {
        step: `Revelando · ${darkroomPercent}%`,
        text: `Acompanhe ao vivo: ${darkroomDoneCount} de ${darkroomTotal} fotos prontas em ${activeFormatSpec.label}.`,
        cta: 'Ver círculo de progresso',
        action: () => guideTo('darkroom', true),
      }
    : !uploadedBase64
      ? {
          step: 'Próximo passo · Enviar foto',
          text: isPetMode
            ? 'Escolha o formato e coloque 1 foto nítida do seu pet na área destacada abaixo.'
            : 'Escolha o formato e coloque 1 foto do seu produto na área destacada abaixo.',
          cta: 'Ir para envio da foto',
          action: () => guideTo('upload', true),
        }
      : generatedResults.length === 0
        ? {
            step: 'Tudo pronto · Gerar álbum',
            text: `Foto carregada! Clique no botão destacado para revelar ${selectedPackCount} cenas em ${activeFormatSpec.label}.`,
            cta: `Gerar ${selectedPackCount} cenas`,
            action: () => {
              guideTo('launch', true);
              handleTriggerFullPack();
            },
          }
        : {
            step: `Álbum pronto · ${generatedResults.length} foto${generatedResults.length > 1 ? 's' : ''}`,
            text: 'Compare Antes/Depois no palco interativo ou baixe todas juntas em .ZIP.',
            cta: 'Ver fotos prontas',
            action: () => guideTo('results', true),
          };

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

      {/* Top escape bar so user is never trapped inside the Album */}
      <div className="cl-studio-back-row">
        <button
          type="button"
          className="cl-back-home-btn"
          onClick={() => {
            if (onBackHome) {
              onBackHome();
            } else {
              window.location.href = '/';
            }
          }}
        >
          <ArrowLeft size={14} />
          <span>Voltar para Home</span>
        </button>
        <span className="cl-studio-back-hint">
          {activeAlbum ? activeAlbum.title : 'Estúdio de Álbuns'}
        </span>
      </div>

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

        {/* Clickable 3-step visual journey tracker */}
        <div className="seas-journey-bar" aria-label="Etapas do álbum">
          <button
            type="button"
            className="seas-journey-step is-done is-clickable"
            onClick={() => guideTo('format', true)}
          >
            <span className="seas-journey-badge"><Check size={11} /></span>
            <span><strong>1. Formato:</strong> {activeFormatSpec.shortLabel}</span>
          </button>
          <span className="seas-journey-line" aria-hidden="true" />
          <button
            type="button"
            className={`seas-journey-step is-clickable ${uploadedBase64 ? 'is-done' : 'is-current'}`}
            onClick={() => guideTo('upload', true)}
          >
            <span className="seas-journey-badge">{uploadedBase64 ? <Check size={11} /> : '2'}</span>
            <span><strong>2. Sua foto:</strong> {uploadedBase64 ? 'Pronta' : 'Coloque aqui'}</span>
          </button>
          <span className="seas-journey-line" aria-hidden="true" />
          <button
            type="button"
            className={`seas-journey-step is-clickable ${generatedResults.length > 0 ? 'is-done' : uploadedBase64 ? 'is-current' : ''}`}
            onClick={() =>
              guideTo(
                darkroomSlots.length > 0
                  ? 'darkroom'
                  : generatedResults.length > 0
                    ? 'results'
                    : 'launch',
                true,
              )
            }
          >
            <span className="seas-journey-badge">{generatedResults.length > 0 ? <Check size={11} /> : '3'}</span>
            <span>
              <strong>3. Resultado:</strong>{' '}
              {generatedResults.length > 0 ? `${generatedResults.length} pronta${generatedResults.length > 1 ? 's' : ''}` : 'Compare e baixe'}
            </span>
          </button>
        </div>

        {/* Guided Live Next-Step Companion Pill */}
        <div className="seas-guide-companion" role="region" aria-label="Guia do próximo passo">
          <div className="seas-guide-companion-copy">
            <ClauthorLivingOrb thinking={darkroomSlots.length > 0} size={18} />
            <div>
              <em>{companionGuide.step}</em>
              <span>{companionGuide.text}</span>
            </div>
          </div>
          <button
            type="button"
            className="seas-guide-companion-btn"
            onClick={companionGuide.action}
          >
            <span>{companionGuide.cta}</span>
            <ArrowDown size={12} />
          </button>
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

          {/* Visual-First Hero Gallery Showcase — immediately shows BIG album photos with ‹ › arrows */}
          {filteredScenes.length > 0 && (
            <section className="seas-visual-showcase" aria-label="Galeria visual do álbum para escolha">
              <div className="seas-showcase-head">
                <div>
                  <span className="seas-step-label">
                    VITRINE DO ÁLBUM · ESCOLHA ATÉ 15 CENÁRIOS
                  </span>
                  <h3>Veja as fotos grandes e marque as suas favoritas</h3>
                  <span className="seas-showcase-sub">
                    Use as setas para navegar, clique na foto para selecionar ou na lupa para ver em tela cheia.
                  </span>
                </div>

                <div className="seas-showcase-controls">
                  <span className="seas-showcase-counter">
                    {selectedSceneIds.length} / 15 escolhidas
                  </span>
                  <button
                    type="button"
                    className="seas-selection-chip"
                    onClick={() => {
                      userEditedSelectionRef.current = true;
                      setSelectedSceneIds(selectUniqueBestScenes(filteredScenes, 15).map((s) => s.id));
                    }}
                  >
                    Top {Math.min(15, filteredScenes.length)}
                  </button>
                  {selectedSceneIds.length > 0 && (
                    <button
                      type="button"
                      className="seas-selection-chip"
                      onClick={() => {
                        userEditedSelectionRef.current = true;
                        setSelectedSceneIds([]);
                      }}
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </div>

              {/* Inline category filters right above the big gallery */}
              {activeAlbum?.id === NATAL_ALBUM_ID && (
                <>
                  <div className="seas-filter-row" role="tablist" aria-label="Filtrar vitrine do Álbum de Natal">
                    {(
                      [
                        { id: 'produto', label: `Produtos (${albumScenes.filter((s) => s.subjectType === 'produto').length})` },
                        { id: 'mulher', label: `Mulher (${albumScenes.filter((s) => s.subjectType === 'mulher').length})` },
                        { id: 'homem', label: `Homem (${albumScenes.filter((s) => s.subjectType === 'homem').length})` },
                        { id: 'bebe', label: `Bebês (${albumScenes.filter((s) => s.subjectType === 'bebe').length})` },
                        { id: 'all', label: `Todos (${albumScenes.filter((s) => s.subjectType !== 'familia').length})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        role="tab"
                        aria-selected={natalFilter === f.id}
                        className={`seas-filter-chip ${natalFilter === f.id ? 'is-active' : ''}`}
                        onClick={() => {
                          setNatalFilter(f.id);
                          if (f.id !== 'all') setSubject(f.id);
                          showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {/* Prominent Automatic Adaptation Banner — visible across ALL categories */}
                  <div className="seas-baby-gender-bar is-universal" role="region" aria-label="Adaptação automática inteligente">
                    <div className="seas-baby-gender-copy">
                      {natalFilter === 'bebe' || subject === 'bebe' ? (
                        <Baby size={16} />
                      ) : natalFilter === 'produto' ? (
                        <Package size={16} />
                      ) : natalFilter === 'familia' ? (
                        <Users size={16} />
                      ) : (
                        <User size={16} />
                      )}
                      <div>
                        <strong>
                          {natalFilter === 'bebe' || subject === 'bebe'
                            ? 'Adaptação automática ativa · Menina ou Menino de qualquer etnia'
                            : natalFilter === 'produto'
                              ? 'Adaptação automática ativa · Qualquer produto e embalagem real'
                              : natalFilter === 'mulher'
                                ? 'Adaptação automática ativa · 100% da sua identidade real'
                                : natalFilter === 'homem'
                                  ? 'Adaptação automática ativa · 100% da sua identidade real'
                                  : 'Adaptação automática ativa · Fidelidade total à foto enviada'}
                        </strong>
                        <span>
                          {natalFilter === 'bebe' || subject === 'bebe'
                            ? 'Qualquer foto enviada de bebê menino ou menina (independente da etnia, tom de pele ou cor do cabelo) adapta automaticamente roupinhas e acessórios — removendo laços e vestidos para meninos.'
                            : natalFilter === 'produto'
                              ? 'Substituímos o item da referência pelo seu produto real preservando rótulo, logo, cores, formato e proporções — mesmo que a foto de exemplo seja de outro nicho.'
                              : 'Preservamos fielmente traços faciais, etnia, tom de pele, idade e cabelo da foto enviada, adaptando apenas o cenário, iluminação e figurino do álbum.'}
                        </span>
                      </div>
                    </div>
                    {(natalFilter === 'bebe' || subject === 'bebe') && (
                      <div className="seas-baby-gender-pills" role="radiogroup" aria-label="Sexo do bebê">
                        {(
                          [
                            { id: 'auto', label: 'Automático (pela foto)' },
                            { id: 'menina', label: 'Bebê Menina' },
                            { id: 'menino', label: 'Bebê Menino' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={babyGender === opt.id}
                            className={`seas-baby-gender-pill${babyGender === opt.id ? ' is-active' : ''}`}
                            onClick={() => setBabyGender(opt.id)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {activeAlbum?.subjectType === 'pet' && (
                <>
                  <div className="seas-filter-row" role="tablist" aria-label="Filtrar vitrine do Álbum de Pets">
                    {(
                      [
                        { id: 'all', label: `Todos (${albumScenes.length})` },
                        { id: 'dog', label: `Cachorro (${albumScenes.filter((s) => !s.referenceSpecies || s.referenceSpecies === 'dog').length})` },
                        { id: 'cat', label: `Gato (${albumScenes.filter((s) => !s.referenceSpecies || s.referenceSpecies === 'cat').length})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        role="tab"
                        aria-selected={petFilter === f.id}
                        className={`seas-filter-chip ${petFilter === f.id ? 'is-active' : ''}`}
                        onClick={() => {
                          setPetFilter(f.id);
                          showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="seas-baby-gender-bar is-universal" role="region" aria-label="Adaptação automática para Pets">
                    <div className="seas-baby-gender-copy">
                      <PawPrint size={16} />
                      <div>
                        <strong>Adaptação automática ativa · Qualquer raça, porte ou pelagem</strong>
                        <span>
                          Funciona para cachorro ou gato de qualquer raça, cor ou tamanho — preservamos 100% do focinho, olhar, manchas e pelagem real do seu pet, adaptando roupinhas e acessórios automaticamente.
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div className="seas-showcase-stage">
                <button
                  type="button"
                  className="seas-showcase-arrow is-prev"
                  aria-label="Ver fotos anteriores"
                  onClick={() =>
                    showcaseTrackRef.current?.scrollBy({ left: -460, behavior: 'smooth' })
                  }
                >
                  <ChevronLeft size={20} />
                </button>

                <div ref={showcaseTrackRef} className="seas-showcase-track">
                  {filteredScenes.map((scene, idx) => {
                    const pickOrder = selectedSceneIds.indexOf(scene.id);
                    const isPicked = pickOrder >= 0;
                    return (
                      <article
                        key={`showcase-${scene.id}`}
                        className={`seas-showcase-card ${isPicked ? 'is-picked' : ''}`}
                        onClick={() => toggleSceneInPack(scene.id)}
                      >
                        <div className="seas-showcase-img-wrap">
                          <img src={scene.src} alt={scene.alt} loading={idx < 4 ? 'eager' : 'lazy'} />
                          <span className={`seas-showcase-pick-badge ${isPicked ? 'is-picked' : ''}`}>
                            {isPicked ? (
                              <>
                                <Check size={11} /> #{pickOrder + 1}
                              </>
                            ) : (
                              '+ Escolher'
                            )}
                          </span>
                          <button
                            type="button"
                            className="seas-showcase-zoom-btn"
                            aria-label={`Ampliar referência ${scene.title}`}
                            title="Ver foto inteira em tela cheia"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRefLightboxIdx(idx);
                            }}
                          >
                            <Maximize2 size={13} />
                          </button>
                        </div>
                        <div className="seas-showcase-caption">
                          <strong>{scene.title}</strong>
                          <span>{scene.seasonTag}</span>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="seas-showcase-arrow is-next"
                  aria-label="Ver próximas fotos"
                  onClick={() =>
                    showcaseTrackRef.current?.scrollBy({ left: 460, behavior: 'smooth' })
                  }
                >
                  <ChevronRight size={20} />
                </button>
              </div>

              <div className="seas-showcase-next-bar">
                <span className="seas-showcase-next-hint">
                  <ArrowDown size={14} className="seas-bounce-arrow" aria-hidden="true" />
                  {uploadedBase64
                    ? 'Sua foto já está carregada — pronto para gerar os cenários escolhidos!'
                    : 'Próximo passo: envie 1 foto do seu produto, pet ou rosto para transformar os cenários escolhidos.'}
                </span>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => {
                    if (uploadedBase64) {
                      handleTriggerFullPack();
                    } else {
                      guideTo('upload', true);
                    }
                  }}
                >
                  {uploadedBase64
                    ? `Gerar ${selectedPackCount} fotos escolhidas`
                    : `Confirmar ${selectedPackCount} fotos e enviar minha foto`}
                  <ArrowDown size={13} />
                </button>
              </div>
            </section>
          )}

          {/* Fullscreen Reference Lightbox — browse & pick BIG reference photos with ‹ › arrows */}
          {refLightboxIdx !== null && filteredScenes.length > 0 && (() => {
            const safeRefIdx = Math.max(0, Math.min(refLightboxIdx, filteredScenes.length - 1));
            const refScene = filteredScenes[safeRefIdx];
            const refPickOrder = selectedSceneIds.indexOf(refScene.id);
            const refIsPicked = refPickOrder >= 0;
            const hasManyRefs = filteredScenes.length > 1;
            const prevRef = () =>
              setRefLightboxIdx((safeRefIdx - 1 + filteredScenes.length) % filteredScenes.length);
            const nextRef = () =>
              setRefLightboxIdx((safeRefIdx + 1) % filteredScenes.length);

            return (
              <div
                className="seas-lightbox-overlay"
                role="dialog"
                aria-modal="true"
                aria-label={`Prévia de referência: ${refScene.title}`}
                onClick={() => setRefLightboxIdx(null)}
              >
                <div className="seas-lightbox-panel" onClick={(e) => e.stopPropagation()}>
                  <div className="seas-lightbox-top">
                    <span className="seas-lightbox-counter">
                      {String(safeRefIdx + 1).padStart(2, '0')} / {String(filteredScenes.length).padStart(2, '0')} · {selectedSceneIds.length}/15 escolhidas
                    </span>
                    <button
                      type="button"
                      className="seas-lightbox-close"
                      onClick={() => setRefLightboxIdx(null)}
                      aria-label="Fechar prévia"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="seas-lightbox-stage">
                    {hasManyRefs && (
                      <button
                        type="button"
                        className="seas-lightbox-nav is-prev"
                        onClick={prevRef}
                        aria-label="Cenário anterior"
                      >
                        <ChevronLeft size={22} />
                      </button>
                    )}

                    <div className="seas-lightbox-frame">
                      <img src={refScene.src} alt={refScene.alt} className="seas-lightbox-img" />
                    </div>

                    {hasManyRefs && (
                      <button
                        type="button"
                        className="seas-lightbox-nav is-next"
                        onClick={nextRef}
                        aria-label="Próximo cenário"
                      >
                        <ChevronRight size={22} />
                      </button>
                    )}
                  </div>

                  <div className="seas-lightbox-bar">
                    <div>
                      <strong>{refScene.title}</strong>
                      <span style={{ display: 'block', fontSize: 11, opacity: 0.72 }}>
                        {refScene.alt}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`ds-btn ${refIsPicked ? 'ds-btn-secondary' : 'ds-btn-primary'} ds-btn-sm`}
                      onClick={() => toggleSceneInPack(refScene.id)}
                    >
                      {refIsPicked ? (
                        <>
                          <Check size={13} /> Selecionada (#{refPickOrder + 1}) · Clique para remover
                        </>
                      ) : (
                        <>+ Escolher para meu álbum ({selectedSceneIds.length}/15)</>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Step 1: Delivery Format Selector */}
          <div
            ref={formatRef}
            className={`seas-format-bar ${guidedTarget === 'format' ? 'seas-guided-focus' : ''}`}
            role="region"
            aria-label="Formato de entrega das artes"
          >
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
                    onClick={() => {
                      setOutputFormat(fmt.id);
                      if (!uploadedBase64) {
                        guideTo('upload', true);
                      } else {
                        guideTo('launch', true);
                      }
                    }}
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
                          setNatalFilter('produto');
                        } else if (opt.id === 'mulher') {
                          const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID);
                          if (natalAlbum) setSelectedAlbumId(natalAlbum.id);
                          setNatalFilter('mulher');
                        } else if (opt.id === 'homem') {
                          const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID);
                          if (natalAlbum) setSelectedAlbumId(natalAlbum.id);
                          setNatalFilter('homem');
                        } else if (opt.id === 'bebe') {
                          const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID);
                          if (natalAlbum) setSelectedAlbumId(natalAlbum.id);
                          setNatalFilter('bebe');
                        } else {
                          const natalAlbum = albums.find((a) => a.id === NATAL_ALBUM_ID);
                          if (natalAlbum) setSelectedAlbumId(natalAlbum.id);
                          setNatalFilter('familia');
                        }
                        if (!uploadedBase64) guideTo('upload', true);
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
                      : subject === 'homem' || subject === 'mulher'
                        ? 'Ex.: manter sorriso natural, cabelo e traços exatos da foto enviada...'
                        : 'Ex.: luz dourada de Natal, manter rótulo nítido, clima premium...'
                  }
                />
              </label>
            </div>

            <div
              ref={uploadCardRef}
              className={`seas-card ${guidedTarget === 'upload' && !uploadedPreview ? 'seas-guided-focus' : ''}`}
            >
              {guidedTarget === 'upload' && !uploadedPreview && (
                <div className="seas-guide-beacon" role="note">
                  <ArrowDown size={12} />
                  <span>
                    {isPetMode
                      ? 'Coloque a foto do seu pet aqui'
                      : subject === 'homem'
                        ? 'Coloque a foto do homem aqui'
                        : subject === 'mulher'
                          ? 'Coloque a foto da mulher aqui'
                          : 'Coloque a foto do seu produto aqui'}
                  </span>
                </div>
              )}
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
                          guideTo('upload', false);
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
                  className={`seas-upload-drop ${guidedTarget === 'upload' ? 'is-guided-target' : ''}`}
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
              <div
                ref={launcherRef}
                className={`seas-pack-launcher ${guidedTarget === 'launch' && uploadedPreview && !isBusy ? 'seas-guided-focus' : ''}`}
              >
                {guidedTarget === 'launch' && uploadedPreview && !isBusy && (
                  <div className="seas-guide-beacon is-launch" role="note">
                    <ArrowDown size={12} />
                    <span>Foto pronta! Clique aqui para gerar o álbum</span>
                  </div>
                )}
                <div className="seas-pack-launcher-info">
                  <strong>
                    <IconFrame size={13} /> Pacote em lote ({selectedPackCount} cenários selecionados)
                  </strong>
                  <span>
                    Entrega em <b>{deliverAllFormats ? 'Reels + Stories + Feed' : activeFormatSpec.label}</b>
                  </span>
                  <button
                    type="button"
                    className="seas-picker-jump-btn"
                    onClick={() => scenesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  >
                    <ArrowDown size={11} /> Escolher quais criativos gerar ({filteredScenes.length} opções)
                  </button>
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

          {/* 2040 Spatial Darkroom Contact Sheet with Circular Reload Progress Ring */}
          {darkroomSlots.length > 0 && (
            <section
              ref={darkroomRef}
              className={`seas-darkroom ${guidedTarget === 'darkroom' ? 'seas-guided-focus' : ''}`}
              role="status"
              aria-live="polite"
            >
              <div className="seas-darkroom-head">
                <div className="seas-darkroom-status">
                  <CircularProgressRing percent={darkroomPercent} size={52} spinning />
                  <div>
                    <strong>
                      Revelando {darkroomTotal} {darkroomTotal === 1 ? 'cena' : 'cenas'} em{' '}
                      {activeFormatSpec.label}
                    </strong>
                    <span>
                      {darkroomDoneCount} / {darkroomTotal} prontas · acompanhe cada arte revelando em tempo real
                    </span>
                  </div>
                </div>
                {packProgress && (
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    onClick={() => {
                      abortPackRef.current = true;
                    }}
                  >
                    <SquareStop size={13} /> Pausar
                  </button>
                )}
              </div>

              <div className={`seas-darkroom-grid format-${outputFormat}`}>
                {darkroomSlots.map((slot, idx) => (
                  <button
                    key={`${slot.scene.id}-${idx}`}
                    type="button"
                    className={`seas-darkroom-card is-${slot.status}`}
                    style={{ aspectRatio: activeFormatSpec.aspectCss }}
                    disabled={slot.status !== 'done'}
                    onClick={() => {
                      if (!slot.artworkId) return;
                      const foundIdx = generatedResults.findIndex((r) => r.id === slot.artworkId);
                      if (foundIdx >= 0) {
                        setActiveResultIdx(foundIdx);
                        setGalleryView('cinema');
                        guideTo('results', true);
                      }
                    }}
                  >
                    {slot.status === 'done' && slot.imageUrl ? (
                      <>
                        <img
                          src={slot.imageUrl}
                          alt={slot.scene.title}
                          className="seas-darkroom-revealed"
                        />
                        <span className="seas-darkroom-chip is-done">
                          <Check size={10} /> Pronta
                        </span>
                      </>
                    ) : (
                      <>
                        <img
                          src={slot.scene.src}
                          alt=""
                          aria-hidden="true"
                          className="seas-darkroom-ghost"
                        />
                        <span className="seas-darkroom-scan" aria-hidden="true" />
                        <div className="seas-darkroom-center">
                          {slot.status === 'rendering' ? (
                            <CircularProgressRing
                              percent={Math.min(88, 18 + (renderPulseTick % 14) * 5)}
                              size={36}
                              spinning
                              label=""
                            />
                          ) : (
                            <ClauthorLivingOrb thinking={false} size={20} />
                          )}
                          <span>
                            {slot.status === 'rendering'
                              ? 'Revelando'
                              : slot.status === 'error'
                                ? 'Pausada'
                                : 'Na fila'}
                          </span>
                        </div>
                      </>
                    )}
                    <span className="seas-darkroom-label">
                      <em>{String(idx + 1).padStart(2, '0')}</em>
                      {slot.scene.title}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {errorMsg && <div className="ms-chat-error">{errorMsg}</div>}

          {/* Generated Album Results — 2040 Spatial Cinema Showcase + 1-Click ZIP */}
          {generatedResults.length > 0 && (() => {
            const safeIdx = Math.min(activeResultIdx, generatedResults.length - 1);
            const focusedArt = generatedResults[safeIdx] ?? generatedResults[0];
            const activeStageFormat = stagePreviewFormat ?? focusedArt.format;
            const focusedSpec = getStudioFormatSpec(activeStageFormat);
            return (
              <section
                ref={resultsRef}
                className={`seas-results seas-cinema-section ${guidedTarget === 'results' ? 'seas-guided-focus' : ''}`}
              >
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
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                      onClick={() => setLightboxIdx(safeIdx)}
                    >
                      <Maximize2 size={13} /> Ver em tela cheia
                    </button>
                  </div>
                </div>

                {galleryView === 'cinema' ? (
                  <div className="seas-cinema-stage">
                    <div className="seas-cinema-ambient" aria-hidden="true">
                      <img src={focusedArt.imageUrl} alt="" />
                    </div>
                    <div className="seas-cinema-layout">
                      <div className="seas-cinema-viewer">
                        {showBeforeAfter ? (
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
                            format={activeStageFormat}
                            mode="stage"
                            onExpand={() => {
                              setLightboxZoom(1);
                              setLightboxIdx(safeIdx);
                            }}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setLightboxZoom(1);
                              setLightboxIdx(safeIdx);
                            }}
                            aria-label="Abrir imagem em alta qualidade com zoom"
                            title="Clique para abrir em tela cheia e dar zoom HD"
                            style={{
                              position: 'relative',
                              display: 'block',
                              width: '100%',
                              padding: 0,
                              border: '1px solid rgba(255,255,255,0.12)',
                              borderRadius: 18,
                              overflow: 'hidden',
                              background: '#09090d',
                              cursor: 'zoom-in',
                            }}
                          >
                            <img
                              src={focusedArt.imageUrl}
                              alt={focusedArt.scene.title}
                              decoding="sync"
                              draggable={!focusedArt.watermarked}
                              onContextMenu={focusedArt.watermarked ? (e) => e.preventDefault() : undefined}
                              style={{
                                display: 'block',
                                width: '100%',
                                maxHeight: '70vh',
                                objectFit: 'contain',
                                background: '#09090d',
                              }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                top: 12,
                                left: 12,
                                padding: '4px 10px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 700,
                                letterSpacing: '0.04em',
                                background: 'rgba(7,7,10,0.78)',
                                border: '1px solid rgba(255,255,255,0.18)',
                                color: '#f8fafc',
                                backdropFilter: 'blur(8px)',
                              }}
                            >
                              HD · {focusedSpec.width}×{focusedSpec.height}
                            </span>
                            <span
                              style={{
                                position: 'absolute',
                                bottom: 12,
                                right: 12,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '5px 11px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 600,
                                background: 'rgba(7,7,10,0.82)',
                                border: '1px solid rgba(255,255,255,0.2)',
                                color: '#fff',
                                backdropFilter: 'blur(8px)',
                              }}
                            >
                              <Maximize2 size={12} /> Clique para zoom HD
                            </span>
                          </button>
                        )}
                        {focusedArt.watermarked && (
                          <div
                            style={{
                              marginTop: 12,
                              padding: '14px 16px',
                              borderRadius: 16,
                              background: 'linear-gradient(135deg, rgba(229,72,77,0.16), rgba(14,14,18,0.92))',
                              border: '1px solid rgba(229,72,77,0.42)',
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 12,
                            }}
                          >
                            <div style={{ minWidth: 210, flex: '1 1 240px' }}>
                              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#ffffff' }}>
                                Gostou da sua prévia real? Libere as 15 postagens em 2K sem marca d&apos;água
                              </div>
                              <div style={{ fontSize: 11.5, color: 'rgba(244,244,245,0.78)', marginTop: 3 }}>
                                Apenas <strong style={{ color: '#fff' }}>R$ 50 no Pix</strong> (R$ 3,33/foto · sem mensalidade) · Garantia de fidelidade: não ficou igualzinho? Refazemos grátis.
                              </div>
                            </div>
                            <button
                              type="button"
                              className="ds-btn ds-btn-primary ds-btn-sm"
                              onClick={() => (onOpenAlbumOffer ? onOpenAlbumOffer() : onOpenVideoCredits?.())}
                              style={{
                                background: '#E5484D',
                                color: '#fff',
                                border: 'none',
                                padding: '10px 18px',
                                borderRadius: 999,
                                fontWeight: 700,
                                fontSize: 12.5,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <Sparkles size={13} /> Liberar 15 postagens · R$ 50 no Pix
                            </button>
                          </div>
                        )}
                        <div className="seas-cinema-nav-row">
                          <button
                            type="button"
                            className="seas-cinema-arrow"
                            disabled={generatedResults.length <= 1}
                            onClick={() => {
                              setActiveResultIdx((i) => (i - 1 + generatedResults.length) % generatedResults.length);
                              setStagePreviewFormat(null);
                            }}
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
                            onClick={() => {
                              setActiveResultIdx((i) => (i + 1) % generatedResults.length);
                              setStagePreviewFormat(null);
                            }}
                            aria-label="Próxima foto"
                          >
                            <ChevronRight size={15} />
                          </button>
                          <button
                            type="button"
                            className="seas-fmt-dl-btn"
                            onClick={() => setShowBeforeAfter((v) => !v)}
                            aria-pressed={showBeforeAfter}
                            title={showBeforeAfter ? 'Mostrar só a foto final limpa em HD' : 'Ativar comparação Antes / Depois'}
                            style={{
                              borderColor: showBeforeAfter ? 'rgba(229, 72, 77, 0.55)' : 'rgba(255,255,255,0.16)',
                              color: showBeforeAfter ? '#fecaca' : '#e2e8f0',
                            }}
                          >
                            <SlidersHorizontal size={12} />
                            {showBeforeAfter ? 'Ocultar Antes/Depois' : 'Antes / Depois'}
                          </button>
                          <button
                            type="button"
                            className="seas-cinema-arrow"
                            onClick={() => {
                              setLightboxZoom(1);
                              setLightboxIdx(safeIdx);
                            }}
                            aria-label="Ampliar em tela cheia"
                            title="Ampliar em tela cheia com zoom HD"
                          >
                            <Maximize2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="seas-cinema-meta">
                        <span className="seas-cinema-badge">
                          {focusedSpec.label} · {focusedSpec.width}×{focusedSpec.height}
                        </span>
                        <h4>{focusedArt.scene.title}</h4>
                        <p>{focusedArt.scene.alt}</p>

                        <div className="seas-cinema-downloads-block">
                          <span className="seas-step-label">VISUALIZAR ENQUADRAMENTO NO PALCO</span>
                          <div className="seas-result-format-downloads" role="tablist" aria-label="Enquadramento no palco">
                            {STUDIO_OUTPUT_FORMATS.map((fmt) => (
                              <button
                                key={`preview-${fmt.id}`}
                                type="button"
                                role="tab"
                                aria-selected={activeStageFormat === fmt.id}
                                className={`seas-fmt-dl-btn ${activeStageFormat === fmt.id ? 'is-primary' : ''}`}
                                onClick={() => setStagePreviewFormat(fmt.id)}
                              >
                                {fmt.shortLabel} ({fmt.ratioLabel})
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="seas-cinema-downloads-block">
                          <span className="seas-step-label">BAIXAR ESTA FOTO EM ALTA RESOLUÇÃO</span>
                          <div className="seas-result-format-downloads">
                            {STUDIO_OUTPUT_FORMATS.map((fmt) => {
                              const dlKey = `${focusedArt.id}-${fmt.id}`;
                              return (
                                <button
                                  key={fmt.id}
                                  type="button"
                                  className={`seas-fmt-dl-btn ${fmt.id === activeStageFormat ? 'is-primary' : ''}`}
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
                            {!focusedArt.watermarked && (
                              <button
                                type="button"
                                className="seas-fmt-dl-btn is-primary"
                                disabled={exportingKey === `share-${focusedArt.id}`}
                                onClick={async () => {
                                  setExportingKey(`share-${focusedArt.id}`);
                                  try {
                                    const res = await shareImageNatively({
                                      imageUrl: focusedArt.imageUrl,
                                      filename: `clauthor-${focusedArt.scene.id}.png`,
                                      title: focusedArt.scene.title,
                                      caption: buildReadyCaption(focusedArt.scene.title, focusedArt.category, activeStageFormat),
                                    });
                                    if (!res.ok && !res.cancelled) {
                                      setErrorMsg(res.message);
                                    } else if (res.ok) {
                                      setCopiedId(focusedArt.id);
                                      setTimeout(() => setCopiedId(null), 2600);
                                    }
                                  } finally {
                                    setExportingKey(null);
                                  }
                                }}
                                title="Compartilhar foto direto no WhatsApp ou Instagram (sem precisar de login Meta)"
                              >
                                {exportingKey === `share-${focusedArt.id}` ? (
                                  <LoaderCircle size={11} className="ms-spinner" />
                                ) : (
                                  <Share2 size={11} />
                                )}
                                WhatsApp / Instagram
                              </button>
                            )}
                            {!focusedArt.watermarked && (
                              <button
                                type="button"
                                className="seas-fmt-dl-btn"
                                onClick={() =>
                                  setPostizTarget({
                                    imageUrl: focusedArt.imageUrl,
                                    title: focusedArt.scene.title,
                                    caption: buildReadyCaption(
                                      focusedArt.scene.title,
                                      focusedArt.category,
                                      activeStageFormat,
                                    ),
                                    filename: `clauthor-${focusedArt.scene.id}.png`,
                                  })
                                }
                                title="Publicar agora ou agendar nas redes sociais via Postiz (Instagram, TikTok, LinkedIn, YouTube, X, Threads, Pinterest)"
                                style={{
                                  borderColor: 'rgba(139, 92, 246, 0.45)',
                                  color: '#ddd6fe',
                                }}
                              >
                                <CalendarClock size={11} />
                                Agendar (Postiz)
                              </button>
                            )}
                          </div>
                        </div>

                        {/* 100% Free Browser-Native Christmas Animated Video (R$ 0,00 API cost) */}
                        {!focusedArt.watermarked && (
                          <div
                            className="seas-cinema-downloads-block"
                            style={{
                              border: '1px solid rgba(52, 211, 153, 0.28)',
                              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(255, 255, 255, 0.02))',
                              borderRadius: 14,
                              padding: 12,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                              <span className="seas-step-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                <Film size={12} color="#34d399" /> VÍDEO NATALINO ANIMADO · GRÁTIS (0 CRÉDITOS)
                              </span>
                              <span style={{ fontSize: 11, color: '#6ee7b7', fontWeight: 600 }}>
                                Neve + Brilhos + Zoom 9:16
                              </span>
                            </div>

                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                              {(
                                [
                                  { id: 'snow-gold', label: 'Neve + Brilhos Dourados' },
                                  { id: 'gold-bokeh', label: 'Só Brilhos Dourados' },
                                  { id: 'snow-only', label: 'Só Neve Caindo' },
                                ] as const
                              ).map((ef) => (
                                <button
                                  key={ef.id}
                                  type="button"
                                  className={`seas-fmt-dl-btn ${freeReelEffect === ef.id ? 'is-primary' : ''}`}
                                  onClick={() => setFreeReelEffect(ef.id)}
                                >
                                  {ef.label}
                                </button>
                              ))}
                            </div>

                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                              <button
                                type="button"
                                className="ds-btn ds-btn-primary ds-btn-sm"
                                disabled={freeReelBusy !== null}
                                onClick={() => void handleGenerateFreeChristmasReel('single', focusedArt)}
                              >
                                {freeReelBusy === 'single' ? (
                                  <>
                                    <LoaderCircle size={13} className="ms-spinner" /> Renderizando ({freeReelProgress}%)…
                                  </>
                                ) : (
                                  <>
                                    <Film size={13} /> Animar esta foto grátis
                                  </>
                                )}
                              </button>
                              {generatedResults.filter((r) => !r.watermarked).length > 1 && (
                                <button
                                  type="button"
                                  className="ds-btn ds-btn-secondary ds-btn-sm"
                                  disabled={freeReelBusy !== null}
                                  onClick={() => void handleGenerateFreeChristmasReel('album', focusedArt)}
                                >
                                  {freeReelBusy === 'album' ? (
                                    <>
                                      <LoaderCircle size={13} className="ms-spinner" /> Montando álbum ({freeReelProgress}%)…
                                    </>
                                  ) : (
                                    <>
                                      <Film size={13} /> Vídeo do Álbum Completo ({generatedResults.filter((r) => !r.watermarked).length} fotos · Grátis)
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {freeReelResult && (
                              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <video
                                  src={freeReelResult.url}
                                  controls
                                  playsInline
                                  loop
                                  style={{ width: '100%', maxHeight: 340, borderRadius: 10, background: '#000' }}
                                />
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                  <a
                                    href={freeReelResult.url}
                                    download={`clauthor-natal-animado.${freeReelResult.extension}`}
                                    className="ds-btn ds-btn-primary ds-btn-sm"
                                  >
                                    <Download size={12} /> Baixar vídeo (.{freeReelResult.extension.toUpperCase()} · {freeReelResult.durationSeconds}s)
                                  </a>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Viral Referral Loop right at the peak "wow" moment */}
                        <ViralReferralCard compact />

                        {/* Album Photo → Animated Video Module (2 Video Credits) */}
                        <div
                          className="seas-cinema-downloads-block"
                          style={{
                            border: '1px solid rgba(225, 29, 72, 0.25)',
                            background: 'linear-gradient(135deg, rgba(225, 29, 72, 0.08), rgba(255, 255, 255, 0.02))',
                            borderRadius: 14,
                            padding: 12,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                            <span className="seas-step-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Video size={12} color="#e11d48" /> TRANSFORMAR ESTA FOTO EM VÍDEO ANIMADO
                            </span>
                            <span style={{ fontSize: 11, opacity: 0.78 }}>
                              {videoCredits.isAdmin
                                ? 'Admin · livre'
                                : videoCredits.loaded
                                  ? `Saldo: ${videoCredits.credits} crédito(s) de vídeo`
                                  : 'Verificando créditos…'}
                            </span>
                          </div>
                          <p style={{ fontSize: 11.5, opacity: 0.75, margin: '6px 0 8px', lineHeight: 1.4 }}>
                            Escolha o movimento e anime esta foto do álbum em vídeo HD 9:16 ({ALBUM_VIDEO_CREDITS_COST} créditos de vídeo).{' '}
                            <span style={{ opacity: 0.8 }}>Seus Tokens continuam livres para fotos.</span>
                          </p>
                          <div className="seas-result-format-downloads" style={{ marginBottom: 8 }}>
                            {ALBUM_MOTION_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                className={`seas-fmt-dl-btn ${motionStyle === preset.id ? 'is-primary' : ''}`}
                                disabled={animatingArtId !== null}
                                onClick={() => setMotionStyle(preset.id)}
                                title={preset.hint}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="ds-btn ds-btn-primary ds-btn-sm"
                              disabled={animatingArtId !== null}
                              onClick={() => void handleAnimateArtwork(focusedArt)}
                            >
                              {animatingArtId === focusedArt.id ? (
                                <>
                                  <LoaderCircle size={13} className="ms-spinner" /> Animando foto em vídeo HD…
                                </>
                              ) : animatedVideos[focusedArt.id] ? (
                                <>
                                  <RefreshCw size={12} /> Animar novamente ({ALBUM_VIDEO_CREDITS_COST} cr)
                                </>
                              ) : (
                                <>
                                  <Video size={13} /> Animar esta foto em vídeo ({ALBUM_VIDEO_CREDITS_COST} créditos)
                                </>
                              )}
                            </button>
                            {onOpenVideoCredits && (
                              <button
                                type="button"
                                className="ds-btn ds-btn-secondary ds-btn-sm"
                                onClick={onOpenVideoCredits}
                              >
                                <Zap size={12} /> Recarregar créditos
                              </button>
                            )}
                          </div>

                          {videoError && (
                            <div style={{ marginTop: 8, fontSize: 12, color: '#fda4af', display: 'flex', flexDirection: 'column', gap: 6 }}>
                              <span>{videoError}</span>
                              {videoNeedsCredits && onOpenVideoCredits && (
                                <button
                                  type="button"
                                  className="ds-btn ds-btn-primary ds-btn-sm"
                                  style={{ alignSelf: 'flex-start' }}
                                  onClick={onOpenVideoCredits}
                                >
                                  <Video size={12} /> Adicionar Créditos de Vídeo agora
                                </button>
                              )}
                            </div>
                          )}

                          {animatedVideos[focusedArt.id] && (
                            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                              <video
                                src={animatedVideos[focusedArt.id]}
                                controls
                                autoPlay
                                loop
                                playsInline
                                style={{
                                  width: '100%',
                                  maxHeight: 340,
                                  borderRadius: 12,
                                  background: '#000',
                                  border: '1px solid rgba(255,255,255,0.12)',
                                }}
                              />
                              <button
                                type="button"
                                className="ds-btn ds-btn-primary ds-btn-sm"
                                onClick={() =>
                                  triggerFileDownload(
                                    animatedVideos[focusedArt.id],
                                    `clauthor-${focusedArt.scene.id}-animado.mp4`,
                                  )
                                }
                              >
                                <Download size={12} /> Baixar vídeo animado (.MP4)
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="seas-result-actions">
                          <button
                            type="button"
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            onClick={() => {
                              const caption = buildReadyCaption(focusedArt.scene.title, focusedArt.category, activeStageFormat);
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
                        {generatedResults.map((item, idx) => {
                          const thumbSpec = getStudioFormatSpec(item.format);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="option"
                              aria-selected={idx === safeIdx}
                              className={`seas-filmstrip-item format-${item.format} ${idx === safeIdx ? 'is-active' : ''}`}
                              style={{ aspectRatio: thumbSpec.aspectCss }}
                              onClick={() => {
                                setActiveResultIdx(idx);
                                setStagePreviewFormat(null);
                              }}
                            >
                              <img src={item.imageUrl} alt={item.scene.title} loading="lazy" />
                              <span>{String(idx + 1).padStart(2, '0')}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="seas-results-grid">
                    {generatedResults.map((res, idx) => {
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
                            format={res.format}
                            mode="card"
                            onExpand={() => {
                              setActiveResultIdx(idx);
                              setLightboxIdx(idx);
                            }}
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
                                  setLightboxIdx(idx);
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
                                className="ds-btn ds-btn-primary ds-btn-sm"
                                disabled={animatingArtId !== null}
                                onClick={() => {
                                  setActiveResultIdx(idx);
                                  setGalleryView('cinema');
                                  void handleAnimateArtwork(res);
                                }}
                              >
                                <Video size={12} /> Animar ({ALBUM_VIDEO_CREDITS_COST} cr)
                              </button>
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

                {/* Bottom Download Bar — easy reach, never clipped by top header */}
                <div className="seas-results-footer-bar">
                  <div className="seas-results-footer-copy">
                    <strong>
                      {generatedResults.length} criativo{generatedResults.length > 1 ? 's' : ''} único{generatedResults.length > 1 ? 's' : ''} em alta resolução
                    </strong>
                    <span>Clique em qualquer foto para ampliar e navegar lado a lado, ou baixe tudo de uma vez.</span>
                  </div>
                  <div className="seas-results-footer-actions">
                    {onOpenReels && (
                      <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={onOpenReels}>
                        <Film size={14} /> Animar no Reels
                      </button>
                    )}
                    {!hasWatermarkedResults && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-primary"
                        disabled={exportingKey !== null}
                        onClick={() => void handleShareAllMobile()}
                      >
                        {exportingKey === 'share-all' ? (
                          <LoaderCircle size={14} className="ms-spinner" />
                        ) : (
                          <Share2 size={14} />
                        )}
                        {exportingKey === 'share-all'
                          ? 'Preparando fotos…'
                          : `Salvar / Compartilhar (${generatedResults.length}) no celular`}
                      </button>
                    )}
                    <button
                      type="button"
                      className={hasWatermarkedResults ? 'ds-btn ds-btn-primary' : 'ds-btn ds-btn-secondary'}
                      disabled={exportingKey !== null}
                      onClick={() => void handleDownloadAllArts()}
                    >
                      {exportingKey === 'all' ? (
                        <LoaderCircle size={14} className="ms-spinner" />
                      ) : (
                        <Download size={14} />
                      )}
                      {exportingKey === 'all'
                        ? 'Empacotando .ZIP…'
                        : hasWatermarkedResults
                          ? `Liberar 15 postagens · R$ 50 no Pix`
                          : `Baixar todas (.ZIP · ${generatedResults.length})`}
                    </button>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Fullscreen Optical Lightbox — uncropped full view + side arrows + keyboard + swipe + filmstrip */}
          {lightboxIdx !== null && generatedResults.length > 0 && (() => {
            const safeLbIdx = Math.max(0, Math.min(lightboxIdx, generatedResults.length - 1));
            const currentLbArt = generatedResults[safeLbIdx];
            const lbFormat = stagePreviewFormat ?? currentLbArt.format;
            const lbSpec = getStudioFormatSpec(lbFormat);
            const hasMany = generatedResults.length > 1;
            const goPrev = () =>
              setLightboxIdx((safeLbIdx - 1 + generatedResults.length) % generatedResults.length);
            const goNext = () =>
              setLightboxIdx((safeLbIdx + 1) % generatedResults.length);

            return (
              <div
                className="seas-lightbox-overlay"
                role="dialog"
                aria-modal="true"
                aria-label={currentLbArt.scene.title}
                onClick={() => setLightboxIdx(null)}
                onTouchStart={(e) => {
                  lightboxTouchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  const startX = lightboxTouchStartX.current;
                  lightboxTouchStartX.current = null;
                  const endX = e.changedTouches[0]?.clientX;
                  if (startX === null || endX === undefined || !hasMany) return;
                  const delta = endX - startX;
                  if (Math.abs(delta) > 48) {
                    if (delta > 0) goPrev();
                    else goNext();
                  }
                }}
              >
                <div className="seas-lightbox-panel" onClick={(e) => e.stopPropagation()}>
                  <div className="seas-lightbox-top">
                    <span className="seas-lightbox-counter">
                      {String(safeLbIdx + 1).padStart(2, '0')} / {String(generatedResults.length).padStart(2, '0')} · HD {lbSpec.width}×{lbSpec.height}
                    </span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        className="seas-fmt-dl-btn"
                        onClick={() => setLightboxZoom((z) => (z === 1 ? 2 : 1))}
                        aria-pressed={lightboxZoom === 2}
                        style={{
                          borderColor: lightboxZoom === 2 ? 'rgba(229, 72, 77, 0.65)' : 'rgba(255,255,255,0.2)',
                          color: '#fff',
                        }}
                      >
                        <Maximize2 size={12} />
                        {lightboxZoom === 2 ? 'Ajustar à tela (1x)' : 'Zoom HD (2x)'}
                      </button>
                      <button
                        type="button"
                        className="seas-lightbox-close"
                        onClick={() => {
                          setLightboxZoom(1);
                          setLightboxIdx(null);
                        }}
                        aria-label="Fechar visualização"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  </div>

                  <div className="seas-lightbox-stage">
                    {hasMany && (
                      <button
                        type="button"
                        className="seas-lightbox-nav is-prev"
                        onClick={() => {
                          setLightboxZoom(1);
                          goPrev();
                        }}
                        aria-label="Foto anterior"
                      >
                        <ChevronLeft size={22} />
                      </button>
                    )}

                    <div
                      className="seas-lightbox-frame"
                      onContextMenu={currentLbArt.watermarked ? (e) => e.preventDefault() : undefined}
                      style={{
                        overflow: lightboxZoom === 2 ? 'auto' : 'hidden',
                        maxHeight: '78vh',
                        maxWidth: '92vw',
                      }}
                    >
                      <img
                        src={currentLbArt.imageUrl}
                        alt={currentLbArt.scene.title}
                        decoding="sync"
                        className="seas-lightbox-img"
                        draggable={!currentLbArt.watermarked}
                        onClick={() => setLightboxZoom((z) => (z === 1 ? 2 : 1))}
                        title={lightboxZoom === 2 ? 'Clique para voltar ao tamanho normal' : 'Clique para dar zoom 2x em alta definição'}
                        style={{
                          cursor: lightboxZoom === 2 ? 'zoom-out' : 'zoom-in',
                          width: lightboxZoom === 2 ? '185%' : undefined,
                          maxWidth: lightboxZoom === 2 ? 'none' : undefined,
                          maxHeight: lightboxZoom === 2 ? 'none' : '76vh',
                          transition: 'width 0.18s ease',
                        }}
                      />
                    </div>

                    {hasMany && (
                      <button
                        type="button"
                        className="seas-lightbox-nav is-next"
                        onClick={() => {
                          setLightboxZoom(1);
                          goNext();
                        }}
                        aria-label="Próxima foto"
                      >
                        <ChevronRight size={22} />
                      </button>
                    )}
                  </div>

                  <div className="seas-lightbox-bar">
                    <div>
                      <strong>{currentLbArt.scene.title}</strong>
                      <span style={{ display: 'block', fontSize: 11, opacity: 0.72 }}>
                        {lbSpec.label} · {lbSpec.width}×{lbSpec.height}
                        {currentLbArt.watermarked
                          ? ' · Prévia protegida com marca d’água'
                          : ' · Use as setas ← → para navegar'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      onClick={() => void handleDownloadFormatted(currentLbArt, lbFormat)}
                    >
                      <Download size={13} />{' '}
                      {currentLbArt.watermarked
                        ? 'Liberar 15 fotos · R$ 50 no Pix'
                        : `Baixar em HD (${lbSpec.shortLabel})`}
                    </button>
                  </div>

                  {hasMany && (
                    <div className="seas-lightbox-strip" role="listbox" aria-label="Miniaturas do álbum">
                      {generatedResults.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={idx === safeLbIdx}
                          className={`seas-lightbox-thumb ${idx === safeLbIdx ? 'is-active' : ''}`}
                          onClick={() => {
                            setLightboxIdx(idx);
                            setActiveResultIdx(idx);
                          }}
                          title={item.scene.title}
                        >
                          <img src={item.imageUrl} alt={item.scene.title} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Step 4: Interactive Prompt / Scene Grid */}
          <section ref={scenesSectionRef} className="seas-scenes">
            <div className="seas-scenes-head">
              <div>
                <span className="seas-step-label">
                  4. ESCOLHA SEUS CRIATIVOS ({filteredScenes.length} OPÇÕES)
                </span>
                <h3>
                  {isPetMode
                    ? 'Clique nas fotos para escolher os cenários do seu pet'
                    : 'Clique nas imagens para marcar ou desmarcar os criativos que deseja gerar'}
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
              {activeAlbum?.id === NATAL_ALBUM_ID && (
                <div className="seas-filter-row" role="tablist" aria-label="Filtrar cenários do Álbum de Natal">
                  {(
                    [
                      {
                        id: 'produto',
                        label: `Produtos (${albumScenes.filter((s) => s.subjectType === 'produto').length})`,
                      },
                      {
                        id: 'mulher',
                        label: `Mulher (${albumScenes.filter((s) => s.subjectType === 'mulher').length})`,
                      },
                      {
                        id: 'homem',
                        label: `Homem (${albumScenes.filter((s) => s.subjectType === 'homem').length})`,
                      },
                      {
                        id: 'bebe',
                        label: `Bebês (${albumScenes.filter((s) => s.subjectType === 'bebe').length})`,
                      },
                      { id: 'all', label: `Todos (${albumScenes.filter((s) => s.subjectType !== 'familia').length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={natalFilter === f.id}
                      className={`seas-filter-chip ${natalFilter === f.id ? 'is-active' : ''}`}
                      onClick={() => {
                        setNatalFilter(f.id);
                        if (f.id !== 'all') setSubject(f.id);
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Selection Controls: Top 15 / Limpar */}
            <div className="seas-selection-toolbar">
              <span className="seas-selection-status">
                <strong>{selectedSceneIds.length}</strong>{' '}
                {selectedSceneIds.length === 1 ? 'criativo selecionado' : 'criativos selecionados'}
                {' · clique em qualquer imagem abaixo para escolher'}
              </span>
              <div className="seas-selection-btns">
                <button
                  type="button"
                  className="seas-selection-chip"
                  onClick={() => {
                    userEditedSelectionRef.current = true;
                    setSelectedSceneIds(selectUniqueBestScenes(filteredScenes, 15).map((s) => s.id));
                  }}
                >
                  Selecionar Top {Math.min(15, filteredScenes.length)}
                </button>
                {selectedSceneIds.length > 0 && (
                  <button
                    type="button"
                    className="seas-selection-chip"
                    onClick={() => {
                      userEditedSelectionRef.current = true;
                      setSelectedSceneIds([]);
                    }}
                  >
                    Limpar seleção
                  </button>
                )}
              </div>
            </div>

            <div className="seas-scenes-grid">
              {filteredScenes.map((scene) => {
                const busy = generatingScene?.id === scene.id;
                const inPack = selectedSceneIds.includes(scene.id);
                const alreadyDone = generatedResults.some((r) => r.scene.id === scene.id);
                return (
                  <article key={scene.id} className={`seas-scene-card ${inPack ? 'is-in-pack' : ''}`}>
                    <div
                      className="seas-scene-thumb is-selectable"
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleSceneInPack(scene.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSceneInPack(scene.id);
                        }
                      }}
                      aria-pressed={inPack}
                      aria-label={inPack ? `Desmarcar ${scene.title}` : `Selecionar ${scene.title}`}
                    >
                      <img src={scene.src} alt={scene.alt} loading="lazy" />
                      <span className="seas-scene-tag">{scene.seasonTag}</span>
                      <button
                        type="button"
                        className={`seas-pack-check ${inPack ? 'is-checked' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSceneInPack(scene.id);
                        }}
                        aria-label={inPack ? `Remover ${scene.title} do lote` : `Incluir ${scene.title} no lote`}
                        title={inPack ? 'Selecionado para gerar' : 'Clique para selecionar'}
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

            {selectedSceneIds.length > 0 && !packProgress && (
              <div className="seas-sticky-pick-bar" role="region" aria-label="Resumo dos criativos escolhidos">
                <span>
                  <strong>{selectedSceneIds.length}</strong>{' '}
                  {selectedSceneIds.length === 1 ? 'criativo escolhido' : 'criativos escolhidos'} ·{' '}
                  {activeFormatSpec.label}
                </span>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={isBusy}
                  onClick={handleTriggerFullPack}
                >
                  <IconFrame size={13} />
                  {uploadedBase64
                    ? `Gerar ${selectedSceneIds.length} escolhidos`
                    : `Enviar foto e gerar ${selectedSceneIds.length} escolhidos`}
                </button>
              </div>
            )}
          </section>

      <PostizScheduleModal
        open={Boolean(postizTarget)}
        onClose={() => setPostizTarget(null)}
        imageUrl={postizTarget?.imageUrl ?? ''}
        title={postizTarget?.title ?? ''}
        initialCaption={postizTarget?.caption ?? ''}
        filename={postizTarget?.filename}
      />
    </div>
  );
}

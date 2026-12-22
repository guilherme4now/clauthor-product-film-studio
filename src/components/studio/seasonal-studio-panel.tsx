import { canRestorePublicAlbumDraft } from '@/lib/studio/public-album-route';
import { useEffect, useMemo, useRef, useState } from 'react';
import { albumExportBlock, albumGenerationFailure, albumProgressLabel, resolveAlbumFocusStep } from '@/lib/studio/album-focus-journey';
import { useServerFn } from '@tanstack/react-start';
import {
  ArrowDown,
  ArrowLeft,
  Baby,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  FolderOpen,
  Gift,
  Image as ImageIcon,
  LoaderCircle,
  Maximize2,
  Package,
  PawPrint,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  SquareStop,
  Trash2,
  User,
  Users,
  Video,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { prepareAlbumShareFiles, sharePreparedAlbumFiles } from '@/lib/studio/native-share';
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
import { mergeWorkspaceAlbums } from '@/lib/studio/workspace-album-navigation';
import { isChristmasText, scopeStudioAlbums, pickScopedStudioAlbum } from '@/lib/studio/studio-surface';
import { balancePetReferences, petCompatibilityLabel, albumSceneDisplayTitle } from '@/lib/studio/album-presentation';
import { mergeStudioHandoffCatalog, getHandoffScenes, matchHandoffSelection } from '@/lib/studio/album-handoff';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import { generateSceneSwap } from '@/lib/studio/scene-swap.functions';
import {
  clearSharedAlbumSelection,
  loadSharedAlbumSelection,
  saveSharedAlbumSelection,
  subscribeSharedAlbumSelection,
} from '@/lib/studio/album-selection-store';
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
import {
  clearStudioAlbumDraft,
  loadOnboardingSession,
  saveStudioAlbumDraft,
} from '@/lib/onboarding/unified-session';
import {
  getStudioCreditsSummary,
  type StudioCreditsSummary,
} from '@/lib/billing/studio-credits.functions';
import {
  areStudioCategoriesCompatible,
  type PhotoValidationResult,
} from '@/lib/studio/photo-validation';
import { validateStudioPhoto } from '@/lib/studio/photo-validation.functions';
import { Button } from '@/components/ui/button';
import { PanelAlbumTour } from '@/components/studio/panel-album-tour';
import { albumPrimaryAction, decidePostPaymentStudioAction, decideAlbumCreditPreflight, isFreeAlbumPreviewBatch } from '@/lib/studio/album-primary-action';
import {
  createAlbumSessionId,
  formatAlbumProductName,
  type AlbumImageVersion,
  type UserAlbumRecord,
  type UserAlbumStatus,
} from '@/lib/studio/user-albums';
import {
  deleteMyStudioAlbum,
  listMyStudioAlbums,
  saveMyStudioAlbum,
  selectMyStudioAlbumImageVersion,
} from '@/lib/studio/user-albums.functions';
import { logUserPanelActivity } from '@/lib/space/user-panel.functions';
import { MyAlbumsHistory } from '@/components/studio/my-albums-history';
import {
  AlbumImageEditorModal,
  type EditableAlbumImageItem,
  type RegenerateImageOutcome,
  type RegenerateImageRequestPayload,
} from '@/components/studio/album-image-editor-modal';
import {
  MAX_IMAGE_VARIATIONS,
  VARIATION_LIMIT_MESSAGE,
  buildAlbumVisualContext,
  getImageVariationState,
  isAlbumPaidRecord,
  shouldShowPaymentPromptForAlbumView,
  type AlbumVisualContext,
} from '@/lib/studio/album-visual-context';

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

type GuidedTarget = 'gallery' | 'format' | 'upload' | 'launch' | 'darkroom' | 'results' | null;

const MAX_UPLOAD_EDGE = 1600;
// The billing RPC allows only one active reservation per user.
const BATCH_CONCURRENCY = 1;
type FailedAlbumScene = { scene: SceneCard; error: string; canRetry: boolean };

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
  storagePath?: string;
  variationCount?: number;
  activeVersionId?: string;
  versions?: AlbumImageVersion[];
  originalPrompt?: string;
  currentPrompt?: string;
};

export function SeasonalStudioPanel({
  embedded = false,
  albumOnly = false,
  workspaceVisible = true,
  initialAlbumId,
  openAlbumsRequest = 0,
  onCloseAlbumHistory,
  onBackHome,
  onOpenReels,
  onOpenAlbumOffer: onRequestAlbumOffer,
  onOpenVideoCredits,
  onActivityChange,
  externalCommand,
  onCommandReply,
}: {
  embedded?: boolean;
  albumOnly?: boolean;
  workspaceVisible?: boolean;
  initialAlbumId?: string | null;
  openAlbumsRequest?: number;
  onCloseAlbumHistory?: () => void;
  onBackHome?: () => void;
  onOpenReels?: () => void;
  onOpenAlbumOffer?: (context: { albumId: string; sessionId: string; title: string }) => void;
  onOpenVideoCredits?: () => void;
  onActivityChange?: (activity: StudioWorkspaceActivity) => void;
  externalCommand?: { id: number; text: string };
  onCommandReply?: (reply: string) => void;
}) {
  const fetchPublishedAlbums = useServerFn(getPublishedStudioAlbums);
  const runSceneSwap = useServerFn(generateSceneSwap);
  const fetchVideoBalance = useServerFn(getAlbumVideoBalance);
  const fetchStudioCredits = useServerFn(getStudioCreditsSummary);
  const runPhotoValidation = useServerFn(validateStudioPhoto);
  const startVideoAnim = useServerFn(startAlbumPhotoVideo);
  const pollVideoAnim = useServerFn(pollAlbumPhotoVideo);
  const fetchMyAlbums = useServerFn(listMyStudioAlbums);
  const persistMyAlbum = useServerFn(saveMyStudioAlbum);
  const selectSavedImageVersion = useServerFn(selectMyStudioAlbumImageVersion);
  const removeMyAlbum = useServerFn(deleteMyStudioAlbum);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formatRef = useRef<HTMLDivElement | null>(null);
  const uploadCardRef = useRef<HTMLDivElement | null>(null);
  const launcherRef = useRef<HTMLDivElement | null>(null);
  const darkroomRef = useRef<HTMLElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const failedScenesRef = useRef<HTMLElement | null>(null);
  const scenesSectionRef = useRef<HTMLElement | null>(null);
  const albumBarRef = useRef<HTMLDivElement | null>(null);
  const pendingActionRef = useRef<{ type: 'single'; scene: SceneCard } | { type: 'pack' } | null>(null);
  const abortPackRef = useRef(false);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingSavesRef = useRef(0);
  const savedSnapshotRef = useRef<UserAlbumRecord | null>(null);
  const workspaceVisibleRef = useRef(workspaceVisible);
  workspaceVisibleRef.current = workspaceVisible;
  const batchInFlightRef = useRef(false);
  const singleInFlightRef = useRef(false);
  const regenInFlightRef = useRef<Set<string>>(new Set());
  const stopVideoPollRef = useRef<(() => void) | null>(null);
  const lastCommandIdRef = useRef(0);

  const [currentAlbumSessionId, setCurrentAlbumSessionId] = useState<string>(() => createAlbumSessionId());
  const [savedAlbums, setSavedAlbums] = useState<UserAlbumRecord[]>([]);
  const [loadingSavedAlbums, setLoadingSavedAlbums] = useState(false);
  const [savedAlbumsError, setSavedAlbumsError] = useState(false);
  const savedAlbumsReadId = useRef(0);
  const [showMyAlbums, setShowMyAlbums] = useState(openAlbumsRequest > 0);
  const albumsHistoryRef = useRef<HTMLDivElement | null>(null);
  const previousAlbumsRequest = useRef(0);
  const [viewingSavedAlbumId, setViewingSavedAlbumId] = useState<string | null>(null);
  const [activeAlbumReferencePath, setActiveAlbumReferencePath] = useState<string | undefined>(undefined);
  const [activeAlbumVisualContext, setActiveAlbumVisualContext] = useState<AlbumVisualContext | null>(null);
  const [editorModalState, setEditorModalState] = useState<{
    open: boolean;
    imageId: string | null;
    mode: 'edit' | 'regenerate';
  }>({ open: false, imageId: null, mode: 'edit' });
  const [downloadingSavedAlbumId, setDownloadingSavedAlbumId] = useState<string | null>(null);
  const [deletingSavedAlbumId, setDeletingSavedAlbumId] = useState<string | null>(null);
  const [savingAlbumToHistory, setSavingAlbumToHistory] = useState(false);
  const [albumSavedNotice, setAlbumSavedNotice] = useState<string>('');
  const [newAlbumReadyNotice, setNewAlbumReadyNotice] = useState<string>('');

  const [albums, setAlbums] = useState<StudioAlbum[]>(() =>
    initialAlbumId || albumOnly ? [] : filterPublishedAlbums(BUILTIN_STUDIO_ALBUMS, 'chat'),
  );
  const [handoffCatalogReady, setHandoffCatalogReady] = useState(false);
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
  const [uploadedForCategory, setUploadedForCategory] = useState<SubjectCategory | null>(null);
  const [photoValidation, setPhotoValidation] = useState<PhotoValidationResult | null>(null);
  const [validatingPhoto, setValidatingPhoto] = useState(false);
  const [photoValidationConfirmed, setPhotoValidationConfirmed] = useState(false);
  const [studioCredits, setStudioCredits] = useState<StudioCreditsSummary | null>(null);
  const [creditsRefreshing, setCreditsRefreshing] = useState(false);
  const [creditsSyncError, setCreditsSyncError] = useState(false);
  const [albumSaveError, setAlbumSaveError] = useState('');
  const lastPersistParamsRef = useRef<{
    sessionId: string;
    artworks: GeneratedArtwork[];
    expectedCount: number;
    status: UserAlbumStatus;
    referencePreview?: string;
    productFileName?: string;
  } | null>(null);
  const userSelectedAlbumRef = useRef(false);
  const lastInitialAlbumIdRef = useRef<string | null | undefined>(initialAlbumId);
  const [showCreditsHistory, setShowCreditsHistory] = useState(false);
  const [albumTourOpen, setAlbumTourOpen] = useState(false);
  const closeAlbumTour = () => {
    try {
      window.localStorage.setItem('clauthor-panel-album-tour-seen', '1');
    } catch {
      // ignore
    }
    setAlbumTourOpen(false);
  };
  const [customNote, setCustomNote] = useState<string>('');

  const creditReadIdRef = useRef(0);
  const readFreshStudioCredits = async (broadcast = false): Promise<StudioCreditsSummary | null> => {
    const requestId = ++creditReadIdRef.current;
    setCreditsRefreshing(true);
    try {
      const res = await fetchStudioCredits();
      if (!res?.ok) throw new Error('credits_unavailable');
      if (requestId === creditReadIdRef.current) {
        setStudioCredits(res);
        setCreditsSyncError(false);
        if (broadcast) window.dispatchEvent(new CustomEvent('clauthor:credits-updated', {
          detail: { ...res, source: 'studio-panel' },
        }));
      }
      return res;
    } catch {
      if (requestId === creditReadIdRef.current) setCreditsSyncError(true);
      return null;
    } finally {
      if (requestId === creditReadIdRef.current) setCreditsRefreshing(false);
    }
  };
  const refreshStudioCredits = (broadcast = false) => { void readFreshStudioCredits(broadcast); };

  const refreshMyAlbums = () => {
    const requestId = ++savedAlbumsReadId.current;
    setLoadingSavedAlbums(true);
    setSavedAlbumsError(false);
    void fetchMyAlbums()
      .then((res) => {
        if (requestId !== savedAlbumsReadId.current) return;
        if (res?.ok && Array.isArray(res.albums)) setSavedAlbums(res.albums);
        else setSavedAlbumsError(true);
      })
      .catch(() => {
        if (requestId === savedAlbumsReadId.current) setSavedAlbumsError(true);
      })
      .finally(() => {
        if (requestId === savedAlbumsReadId.current) setLoadingSavedAlbums(false);
      });
  };

  useEffect(() => {
    if (!openAlbumsRequest) {
      if (previousAlbumsRequest.current) setShowMyAlbums(false);
      previousAlbumsRequest.current = 0;
      return;
    }
    previousAlbumsRequest.current = openAlbumsRequest;
    setShowMyAlbums(true);
    if (openAlbumsRequest > 1) refreshMyAlbums();
    const timer = window.setTimeout(() => albumsHistoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
    return () => window.clearTimeout(timer);
  }, [openAlbumsRequest]);

  const clearPhotoIfIncompatible = (nextCategory: SubjectCategory) => {
    if (!uploadedBase64) return;
    if (!areStudioCategoriesCompatible(uploadedForCategory, nextCategory)) {
      setUploadedPreview('');
      setUploadedBase64('');
      setUploadedName('');
      setUploadedForCategory(null);
      setPhotoValidation(null);
      setPhotoValidationConfirmed(false);
      clearStudioAlbumDraft();
      setErrorMsg('Categoria alterada. Envie uma foto compatível com o novo álbum selecionado.');
    }
  };

  const [generatingScene, setGeneratingScene] = useState<SceneCard | null>(null);
  const [packProgress, setPackProgress] = useState<{ current: number; total: number; currentTitle: string } | null>(null);
  const [darkroomSlots, setDarkroomSlots] = useState<DarkroomSlot[]>([]);
  const [failedScenes, setFailedScenes] = useState<FailedAlbumScene[]>([]);
  const [retryingSceneId, setRetryingSceneId] = useState<string | null>(null);
  const [batchStartedAt, setBatchStartedAt] = useState<number | null>(null);
  const recordActivity = useServerFn(logUserPanelActivity);
  const [stagePreviewFormat, setStagePreviewFormat] = useState<StudioOutputFormat | null>(null);
  const [guidedTarget, setGuidedTarget] = useState<GuidedTarget>(embedded ? 'gallery' : 'upload');
  const [activeAgentIdx, setActiveAgentIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generatedResults, setGeneratedResults] = useState<GeneratedArtwork[]>([]);
  const generatedResultsRef = useRef<GeneratedArtwork[]>([]);
  generatedResultsRef.current = generatedResults;

  const [galleryView, setGalleryView] = useState<'cinema' | 'grid'>(albumOnly ? 'grid' : 'cinema');
  const [resultActionTab, setResultActionTab] = useState<'download' | 'video' | 'more'>('download');
  const [activeResultIdx, setActiveResultIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [lightboxZoom, setLightboxZoom] = useState<number>(1);
  const [lightboxPan, setLightboxPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const lightboxDragRef = useRef<{ active: boolean; startX: number; startY: number; originX: number; originY: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [refLightboxIdx, setRefLightboxIdx] = useState<number | null>(null);
  const showcaseTrackRef = useRef<HTMLDivElement | null>(null);
  const lightboxTouchStartX = useRef<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [preparedAlbumShare, setPreparedAlbumShare] = useState<{ artworks: GeneratedArtwork[]; format: StudioOutputFormat; files: File[] } | null>(null);
  const readyAlbumShare = preparedAlbumShare?.artworks === generatedResults && preparedAlbumShare.format === outputFormat ? preparedAlbumShare : null;
  useEffect(() => { setPreparedAlbumShare(null); }, [generatedResults, outputFormat]);
  const MAX_REGENS_PER_PHOTO = 2;
  const MAX_EXTRA_REPLACEMENTS = 2;
  const [regenCountByScene, setRegenCountByScene] = useState<Record<string, number>>({});
  const [deletedSceneIds, setDeletedSceneIds] = useState<string[]>([]);
  const [extraReplacementCount, setExtraReplacementCount] = useState<number>(0);
  const [replacingArtId, setReplacingArtId] = useState<string | null>(null);
  const [generatingReplacement, setGeneratingReplacement] = useState<boolean>(false);

  const openLightboxAt = (idx: number, initialZoom = 1) => {
    setLightboxZoom(initialZoom);
    setLightboxPan({ x: 0, y: 0 });
    setLightboxIdx(idx);
  };

  useEffect(() => {
    if (lightboxIdx === null || generatedResults.length === 0) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxZoom(1);
        setLightboxPan({ x: 0, y: 0 });
        setLightboxIdx(null);
      } else if (event.key === 'ArrowRight') {
        setLightboxZoom(1);
        setLightboxPan({ x: 0, y: 0 });
        setLightboxIdx((i) => (i === null ? 0 : (i + 1) % generatedResults.length));
      } else if (event.key === 'ArrowLeft') {
        setLightboxZoom(1);
        setLightboxPan({ x: 0, y: 0 });
        setLightboxIdx((i) =>
          i === null ? 0 : (i - 1 + generatedResults.length) % generatedResults.length,
        );
      } else if (event.key === '+' || event.key === '=') {
        setLightboxZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))));
      } else if (event.key === '-') {
        setLightboxZoom((z) => {
          const next = Math.max(1, Number((z - 0.5).toFixed(1)));
          if (next === 1) setLightboxPan({ x: 0, y: 0 });
          return next;
        });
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
    refreshStudioCredits();
    refreshMyAlbums();
    void fetchVideoBalance()
      .then((res) => {
        if (active && res.ok) {
          setVideoCredits({ credits: res.credits, isAdmin: res.isAdmin, loaded: true });
        }
      })
      .catch(() => {
        if (active) setVideoCredits((prev) => ({ ...prev, loaded: true }));
      });
    const onCreditsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ source?: string } | undefined>).detail;
      if (detail?.source === 'studio-panel') return;
      refreshStudioCredits();
    };
    const onWindowFocus = () => {
      refreshStudioCredits();
    };
    window.addEventListener('clauthor:credits-updated', onCreditsUpdated);
    window.addEventListener('focus', onWindowFocus);
    return () => {
      active = false;
      window.removeEventListener('clauthor:credits-updated', onCreditsUpdated);
      window.removeEventListener('focus', onWindowFocus);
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
        window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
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
          window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
          return true;
        }
        if (poll.status === 'completed' && poll.videoUrl) {
          setAnimatedVideos((prev) => ({ ...prev, [art.id]: poll.videoUrl }));
          setAnimatingArtId(null);
          window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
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
    if (!shouldScroll || !target || !workspaceVisibleRef.current) return;
    requestAnimationFrame(() => {
      setTimeout(() => {
        const el =
          target === 'gallery'
            ? showcaseTrackRef.current?.closest('.seas-visual-showcase') ?? albumBarRef.current
            : target === 'format'
            ? formatRef.current
            : target === 'upload'
              ? uploadCardRef.current
              : target === 'launch'
                ? launcherRef.current
                : target === 'darkroom'
                  ? darkroomRef.current
                  : resultsRef.current;
        if (workspaceVisibleRef.current) el?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: embedded ? 'start' : 'center' });
      }, 90);
    });
  };

  // Highlight upload area gently without hijacking scroll away from the album picker
  useEffect(() => {
    if (openAlbumsRequest > 0 || uploadedBase64 || generatedResults.length > 0) return;
    guideTo(embedded ? 'gallery' : 'upload', false);
  }, [initialAlbumId, embedded]);


  // Sync albums dynamically with Admin-created & published albums
  useEffect(() => {
    let active = true;
    setHandoffCatalogReady(false);
    void Promise.allSettled([
      fetchPublishedAlbums({ data: { surface: albumOnly ? 'estudio' : 'chat' } }),
      initialAlbumId
        ? fetchPublishedAlbums({ data: { surface: 'estudio', albumSlug: initialAlbumId } })
        : Promise.resolve(null),
    ]).then(([chat, studio]) => {
      if (!active) return;
      const chatAlbums = chat.status === 'fulfilled' && chat.value.ok ? chat.value.albums : [];
      const publicAlbums = studio.status === 'fulfilled' && studio.value?.ok ? studio.value.albums : [];
      const resolved = mergeStudioHandoffCatalog(chatAlbums, publicAlbums, initialAlbumId);
      if (chat.status === 'fulfilled' || publicAlbums.length > 0) setAlbums(resolved);
      setHandoffCatalogReady(true);
    });
    return () => {
      active = false;
    };
  }, [fetchPublishedAlbums, initialAlbumId, albumOnly]);

  // Honor external initialAlbumId changes without overwriting a user's manual album click
  useEffect(() => {
    if (batchInFlightRef.current || singleInFlightRef.current || regenInFlightRef.current.size || pendingSavesRef.current) return;
    const initialChanged = lastInitialAlbumIdRef.current !== initialAlbumId;
    if (initialChanged) {
      lastInitialAlbumIdRef.current = initialAlbumId;
      userSelectedAlbumRef.current = false;
    }
    if (!initialAlbumId || userSelectedAlbumRef.current) return;
    const match = albums.find((a) => a.id === initialAlbumId || a.slug === initialAlbumId);
    if (match) {
      setSelectedAlbumId(match.id);
      setSubject(match.subjectType);
      if (match.subjectType !== 'pet') setNatalFilter(match.subjectType);
      setPetFilter('all');
    }
  }, [initialAlbumId, albums]);

  const activeAlbum = useMemo(
    () => albums.find((a) => a.id === selectedAlbumId || a.slug === selectedAlbumId) ?? null,
    [albums, selectedAlbumId],
  );

  const currentCheckoutIdentityRef = useRef({ albumId: activeAlbum?.id, sessionId: currentAlbumSessionId, subject });
  currentCheckoutIdentityRef.current = { albumId: activeAlbum?.id, sessionId: currentAlbumSessionId, subject };
  const onOpenAlbumOffer = onRequestAlbumOffer ? () => {
    if (batchInFlightRef.current || singleInFlightRef.current || pendingSavesRef.current || albumSaveError || failedScenes.length) { setErrorMsg('Conclua ou confira as fotos pendentes antes de comprar novamente.'); return; }
    const saved = viewingSavedAlbumId ? savedAlbums.find((item) => item.id === viewingSavedAlbumId) : null;
    const albumId = saved?.catalogAlbumId ?? activeAlbum?.id;
    if (albumId) onRequestAlbumOffer({ albumId, sessionId: currentAlbumSessionId, title: saved?.title ?? activeAlbum?.title ?? 'Álbum' });
  } : undefined;

  const albumScenes: SceneCard[] = useMemo(() => {
    if (!activeAlbum) return [];
    const shared = loadSharedAlbumSelection();
    const general = scopeStudioAlbums([activeAlbum], 'general')[0];
    const christmas = scopeStudioAlbums([activeAlbum], 'christmas')[0];
    const pickedChristmas = shared.albumId === activeAlbum.id && christmas?.scenes.some(scene => shared.selectedSceneIds.includes(scene.id));
    const current = (!general || pickedChristmas) ? christmas : general;
    const handoffScenes = getHandoffScenes(activeAlbum, initialAlbumId, shared.albumId);
    return (handoffScenes ?? current?.scenes ?? []).map((scene) => ({
      ...scene,
      albumId: activeAlbum.id,
      seasonTag: scene.subjectType === 'pet' ? 'Gato & Cachorro' : activeAlbum.theme,
    }));
  }, [activeAlbum, initialAlbumId]);

  const filteredScenes = useMemo(() => {
    if (activeAlbum?.subjectType === 'pet') {
      if (petFilter === 'all') return balancePetReferences(albumScenes);
      return albumScenes.filter((scene) => !scene.referenceSpecies || scene.referenceSpecies === petFilter);
    }
    if (activeAlbum?.id === NATAL_ALBUM_ID) {
      if (natalFilter === 'all') return albumScenes;
      return albumScenes.filter((scene) => scene.subjectType === natalFilter);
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
    if (initialAlbumId && !handoffCatalogReady) return;
    const scenesSig = filteredScenes.map((s) => s.id).join(',');
    const scopeKey = `${activeAlbum?.id ?? ''}:${natalFilter}:${petFilter}:${scenesSig}`;
    const albumChanged = !lastSelectionScopeRef.current.startsWith(`${activeAlbum?.id ?? ''}:`);
    if (albumChanged) {
      userEditedSelectionRef.current = false;
    }
    if (!userEditedSelectionRef.current && lastSelectionScopeRef.current !== scopeKey) {
      lastSelectionScopeRef.current = scopeKey;
      // Honor persistent shared selection from /estudio gallery or /space chat
      const shared = loadSharedAlbumSelection();
      const hasHandoffSelection = shared.albumId === activeAlbum?.id && shared.selectedSceneIds.length > 0;
      const preselected = hasHandoffSelection ? matchHandoffSelection(shared.selectedSceneIds, filteredScenes) : [];
      if (hasHandoffSelection) {
        // Don't silently substitute different scenes for a customer's saved choices.
        setSelectedSceneIds(preselected);
        if (preselected.length < shared.selectedSceneIds.length) setErrorMsg('Algumas cenas escolhidas não estão disponíveis. Confira sua seleção antes de gerar; sua foto continua salva.');
      } else {
        setSelectedSceneIds(selectUniqueBestScenes(filteredScenes, 15).map((scene) => scene.id));
      }
    }
  }, [activeAlbum?.id, natalFilter, petFilter, filteredScenes, initialAlbumId, handoffCatalogReady]);

  // Keep studio selection live-synced when modified from Chat or another tab
  useEffect(() => {
    return subscribeSharedAlbumSelection((state) => {
      if (!activeAlbum || batchInFlightRef.current || singleInFlightRef.current || pendingSavesRef.current) return;
      if (state.selectedSceneIds.length === 0) return;
      const validIds = new Set(albumScenes.map((s) => s.id));
      const matching = state.selectedSceneIds.filter((id) => validIds.has(id)).slice(0, 15);
      if (matching.length > 0) {
        userEditedSelectionRef.current = true;
        setSelectedSceneIds(matching);
      }
    });
  }, [activeAlbum, albumScenes]);

  // Smoothly scroll to generated results on mobile/desktop as soon as the first art arrives
  useEffect(() => {
    const prev = prevResultsCountRef.current;
    prevResultsCountRef.current = generatedResults.length;
    if (prev === 0 && generatedResults.length > 0 && workspaceVisibleRef.current && !batchInFlightRef.current) {
      window.setTimeout(() => {
        if (workspaceVisibleRef.current) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  }, [generatedResults.length]);

  const isBusy = Boolean(generatingScene || packProgress || retryingSceneId || replacingArtId);
  useEffect(() => {
    if (!workspaceVisible) { setLightboxIdx(null); setRefLightboxIdx(null); setAlbumTourOpen(false); if (!regenInFlightRef.current.size) setEditorModalState({open:false,imageId:null,mode:'edit'}); }
  }, [workspaceVisible]);
  useEffect(() => {
    if (!isBusy && !savingAlbumToHistory && !albumSaveError) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isBusy, savingAlbumToHistory, albumSaveError]);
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
    } else if (replacingArtId) {
      onActivityChange({state:'working',activeStep:0,request:'Editando uma foto do álbum'});
    } else if (retryingSceneId) {
      onActivityChange({state:'working',activeStep:0,request:'Finalizando foto pendente'});
    } else if (savingAlbumToHistory || albumSaveError) {
      onActivityChange({ state: 'working', activeStep: 0, request: albumSaveError ? 'Salvamento pendente' : 'Salvando seu álbum' });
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
  }, [activeAgentIdx, activeAlbum?.title, activeFormatSpec.label, generatedResults.length, generatingScene, onActivityChange, packProgress, savingAlbumToHistory, albumSaveError, retryingSceneId, replacingArtId]);

  // Respond to conversational chat commands directly inside the unified chat
  useEffect(() => {
    if (!externalCommand?.id || !externalCommand.text || lastCommandIdRef.current === externalCommand.id) return;
    lastCommandIdRef.current = externalCommand.id;
    if (batchInFlightRef.current || singleInFlightRef.current || regenInFlightRef.current.size || pendingSavesRef.current) { onCommandReply?.('Aguarde as fotos atuais terminarem. Seu álbum continua sendo criado.'); return; }
    const text = externalCommand.text.toLowerCase();
    const commandScope = isChristmasText(text) || (activeAlbum && scopeStudioAlbums([activeAlbum], 'general').length === 0) ? 'christmas' : 'general';
    const findSubject = (subject: SubjectCategory) => pickScopedStudioAlbum(albums, subject, commandScope);
    const noAlbum = () => onCommandReply?.('Ainda não há um álbum publicado para esse segmento nesta coleção. Escolha outro álbum no seletor.');

    if (/\b(pet|pets|cachorro|gato|dog|cat)\b/.test(text)) {
      const petAlbum = findSubject('pet');
      if (petAlbum) {
        setSelectedAlbumId(petAlbum.id);
        setSubject('pet');
        onCommandReply?.(
          `Álbum "${petAlbum.title}" selecionado (${petAlbum.scenes.length} cenários com prompts prontos para gato ou cachorro). Envie a foto do seu pet e clique em qualquer cena ou dispare o lote.`,
        );
        return;
      }
      noAlbum(); return;
    }

    // Baby / Bebê (menina ou menino) — prefer dedicated Bebê album (includes Admin uploads)
    if (/\b(bebe|bebê|bebes|bebês|baby|newborn|rec[eé]m[- ]?nascido|nen[eé]m|crian[cç]a)\b/.test(text)) {
      const babyAlbum = findSubject('bebe');
      if (!babyAlbum) { noAlbum(); return; }
      if (babyAlbum) {
        setSelectedAlbumId(babyAlbum.id);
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
      const babyCount =
        babyAlbum?.subjectType === 'bebe'
          ? babyAlbum.scenes.length
          : (babyAlbum?.scenes ?? albumScenes).filter((s) => s.subjectType === 'bebe').length;
      onCommandReply?.(
        `Mostrando os ${babyCount} cenários do Álbum ${babyAlbum?.title ?? 'Natal Bebês'} (serve para Menina ou Menino — a roupinha e os acessórios se adaptam automaticamente ao sexo do seu bebê). Escolha até 15 cenas nas setas acima e envie 1 foto do bebê.`,
      );
      return;
    }

    // Mulher / Feminino — prefer dedicated Mulher album
    if (/\b(mulher|mulheres|feminino|feminina|ensaio feminino)\b/.test(text)) {
      const womanAlbum = findSubject('mulher');
      if (!womanAlbum) { noAlbum(); return; }
      if (womanAlbum) {
        setSelectedAlbumId(womanAlbum.id);
      }
      userEditedSelectionRef.current = false;
      setNatalFilter('mulher');
      setSubject('mulher');
      showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
      const womanCount =
        womanAlbum?.subjectType === 'mulher'
          ? womanAlbum.scenes.length
          : (womanAlbum?.scenes ?? albumScenes).filter((s) => s.subjectType === 'mulher').length;
      onCommandReply?.(
        `Mostrando os ${womanCount} cenários do Álbum ${womanAlbum?.title ?? 'Natal Mulher'}. Escolha até 15 cenas na vitrine acima e envie sua foto.`,
      );
      return;
    }

    // Homem / Masculino — prefer dedicated Homem album
    if (/\b(homem|homens|masculino|masculina|ensaio masculino)\b/.test(text)) {
      const manAlbum = findSubject('homem');
      if (!manAlbum) { noAlbum(); return; }
      if (manAlbum) {
        setSelectedAlbumId(manAlbum.id);
      }
      userEditedSelectionRef.current = false;
      setNatalFilter('homem');
      setSubject('homem');
      showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
      const manCount =
        manAlbum?.subjectType === 'homem'
          ? manAlbum.scenes.length
          : (manAlbum?.scenes ?? albumScenes).filter((s) => s.subjectType === 'homem').length;
      onCommandReply?.(
        `Mostrando os ${manCount} cenários do Álbum ${manAlbum?.title ?? 'Natal Homem'}. Escolha suas cenas favoritas e envie sua foto.`,
      );
      return;
    }

    // Família / Casal — prefer dedicated Casal / Família album created in Admin
    if (/\b(familia|família|casal|pais|filhos)\b/.test(text)) {
      const famAlbum = findSubject('familia');
      if (!famAlbum) { noAlbum(); return; }
      if (famAlbum) {
        setSelectedAlbumId(famAlbum.id);
      }
      userEditedSelectionRef.current = false;
      setNatalFilter('familia');
      setSubject('familia');
      showcaseTrackRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
      const famCount =
        famAlbum?.subjectType === 'familia'
          ? famAlbum.scenes.length
          : (famAlbum?.scenes ?? albumScenes).filter((s) => s.subjectType === 'familia').length;
      onCommandReply?.(
        `Mostrando os ${famCount} cenários do Álbum ${famAlbum?.title ?? 'Casal / Família'}. Escolha suas cenas favoritas e envie a foto.`,
      );
      return;
    }

    if (/\b(natal|produto|produtos)\b/.test(text) && !/\b(pet|pets|cachorro|gato)\b/.test(text)) {
      const natalAlbum = findSubject('produto');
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
      noAlbum(); return;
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

  const resolvedAlbumVisualContext = useMemo<AlbumVisualContext>(() => {
    if (activeAlbumVisualContext) return activeAlbumVisualContext;
    const albumTitle = activeAlbum?.title ?? 'Estúdio de Álbuns';
    return buildAlbumVisualContext({
      albumId: currentAlbumSessionId,
      albumTitle,
      theme: activeAlbum?.theme || albumTitle,
      category: subject,
      productName: formatAlbumProductName(uploadedName, albumTitle),
      outputFormat,
      customNote,
    });
  }, [
    activeAlbumVisualContext,
    activeAlbum?.title,
    activeAlbum?.theme,
    currentAlbumSessionId,
    subject,
    uploadedName,
    outputFormat,
    customNote,
  ]);

  type AlbumSaveParams = {
    sessionId: string;
    artworks: GeneratedArtwork[];
    expectedCount: number;
    status: UserAlbumStatus;
    referencePreview?: string;
    productFileName?: string;
    creditsUsed?: number;
  };
  const persistAlbumToHistory = (params: AlbumSaveParams): Promise<void> => {
    if (!params.artworks.length) return Promise.resolve();
    lastPersistParamsRef.current = params;
    pendingSavesRef.current++;
    setSavingAlbumToHistory(true);
    const job = saveQueueRef.current.then(() => persistAlbumSnapshot(params)).finally(() => {
      pendingSavesRef.current--;
      if (!pendingSavesRef.current) setSavingAlbumToHistory(false);
    });
    saveQueueRef.current = job.catch(() => undefined);
    return job;
  };
  const persistAlbumSnapshot = async (params: AlbumSaveParams) => {
    setAlbumSaveError('');
    try {
      const existingSaved = savedSnapshotRef.current?.id === params.sessionId ? savedSnapshotRef.current : savedAlbums.find((item) => item.id === params.sessionId);
      const albumTitle = existingSaved?.title ?? activeAlbum?.title ?? 'Estúdio de Álbuns';
      const productName = formatAlbumProductName(
        params.productFileName ?? existingSaved?.productName ?? uploadedName,
        albumTitle,
      );
      const visualContextToSave =
        activeAlbumVisualContext ??
        buildAlbumVisualContext({
          albumId: params.sessionId,
          albumTitle,
          theme: activeAlbum?.theme || albumTitle,
          category: subject,
          productName,
          outputFormat: params.artworks[0]?.format ?? outputFormat,
          customNote,
        });
      // 1 image per POST keeps every request lightweight on mobile & serverless runtimes
      const CHUNK_SIZE = 1;
      const working = params.artworks.map((art) => {
        const stored = existingSaved?.images.find(img => img.id === art.id && img.activeVersionId === art.activeVersionId);
        return stored?.storagePath && stored.imageUrl
          ? { ...art, storagePath: stored.storagePath, imageUrl: stored.imageUrl, versions: stored.versions ?? art.versions }
          : { ...art };
      });
      const storedPathById = new Map<string, string>();
      const signedUrlById = new Map<string, string>();

      for (const art of working) {
        if (art.storagePath) storedPathById.set(art.id, art.storagePath);
      }

      const unsavedIndices = working
        .map((art, idx) => (art.imageUrl.startsWith('data:image/') && !storedPathById.has(art.id) ? idx : -1))
        .filter((idx) => idx >= 0);

      const totalPasses = Math.max(1, Math.ceil(unsavedIndices.length / CHUNK_SIZE));
      let lastAlbum: UserAlbumRecord | null = null;
      const totalVariationsUsed = working.reduce((sum, item) => sum + (item.variationCount ?? 0), 0);
      const computedCreditsUsed = params.creditsUsed ?? working.length + totalVariationsUsed;
      const isPaid = params.status !== 'preview' && working.every((item) => !item.watermarked);

      for (let pass = 0; pass < totalPasses; pass++) {
        const chunkIndices = new Set(
          unsavedIndices.slice(pass * CHUNK_SIZE, (pass + 1) * CHUNK_SIZE),
        );
        const isFinalPass = pass === totalPasses - 1;
        // Include already-stored images (tiny metadata + signed URL) plus the current single new image
        const imagesPayload = working
          .filter((_, idx) => storedPathById.has(working[idx].id) || chunkIndices.has(idx) || isFinalPass)
          .map((art) => {
            const existingPath = storedPathById.get(art.id);
            const signedUrl = signedUrlById.get(art.id);
            return {
              id: art.id,
              sceneId: art.scene.id,
              sceneTitle: art.scene.title,
              sceneSrc: art.scene.src,
              sceneStoragePath: art.scene.storagePath,
              seasonTag: art.scene.seasonTag,
              category: art.category,
              format: art.format,
              watermarked: Boolean(art.watermarked),
              imageUrl: existingPath && signedUrl ? signedUrl : art.imageUrl,
              storagePath: existingPath,
              variationCount: art.variationCount ?? 0,
              activeVersionId: art.activeVersionId,
              originalPrompt: art.originalPrompt || art.scene.swapPrompt || art.scene.alt || art.scene.title,
              currentPrompt: art.currentPrompt,
              versions: art.versions?.map((v) => ({
                id: v.id,
                versionNumber: v.versionNumber,
                label: v.label,
                storagePath: v.storagePath,
                imageUrl: v.imageUrl,
                originalPrompt: v.originalPrompt,
                editedPrompt: v.editedPrompt,
                feedback: v.feedback,
                finalPrompt: v.finalPrompt,
                createdAt: v.createdAt,
                creditsCharged: v.creditsCharged,
              })),
            };
          });

        let res: Awaited<ReturnType<typeof persistMyAlbum>> | null = null;
        let lastErr: unknown = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            res = await persistMyAlbum({
              data: {
                albumId: params.sessionId,
                title: albumTitle,
                productName,
                catalogAlbumId: activeAlbum?.id ?? selectedAlbumId,
                category: subject,
                format: working[0]?.format ?? outputFormat,
                status: isFinalPass ? params.status : 'processing',
                isPaid,
                visualContext: visualContextToSave,
                expectedCount: params.expectedCount,
                creditsUsed: computedCreditsUsed,
                referenceDataUrl:
                  pass === 0 && params.referencePreview?.startsWith('data:image/')
                    ? params.referencePreview
                    : undefined,
                images: imagesPayload,
              },
            });
            if (res?.ok && res.album) break;
          } catch (err) {
            lastErr = err;
            if (attempt === 0) {
              await new Promise((resolve) => window.setTimeout(resolve, 900));
            }
          }
        }
        if (res?.ok && res.album) {
          if (!imagesPayload.every(image => res?.album?.images.some(saved => saved.id === image.id && Boolean(saved.storagePath)))) throw new Error('album_save_incomplete');
          lastAlbum = res.album;
          for (const savedImg of res.album.images) {
            if (savedImg.storagePath) storedPathById.set(savedImg.id, savedImg.storagePath);
            if (savedImg.imageUrl) signedUrlById.set(savedImg.id, savedImg.imageUrl);
          }
        } else {
          throw lastErr ?? new Error('album_save_not_confirmed');
        }
      }

      if (lastAlbum) {
        const finalAlbum = lastAlbum;
        savedSnapshotRef.current = finalAlbum;
        savedAlbumsReadId.current++;
        setLoadingSavedAlbums(false);
        if (finalAlbum.referencePath) {
          setActiveAlbumReferencePath(finalAlbum.referencePath);
        }
        if (finalAlbum.visualContext) {
          setActiveAlbumVisualContext(finalAlbum.visualContext);
        }
        setSavedAlbums((prev) => [finalAlbum, ...prev.filter((item) => item.id !== finalAlbum.id)]);
        const savedById = new Map(finalAlbum.images.map((s) => [s.id, s]));
        setGeneratedResults((prev) =>
          prev.map((item) => {
            const saved = savedById.get(item.id);
            const path = saved?.storagePath ?? storedPathById.get(item.id);
            return {
              ...item,
              storagePath: path || item.storagePath,
              variationCount: saved?.variationCount ?? item.variationCount ?? 0,
              activeVersionId: saved?.activeVersionId ?? item.activeVersionId,
              versions: saved?.versions && saved.versions.length > 0 ? saved.versions : item.versions,
            };
          }),
        );
        setAlbumSaveError('');
        setAlbumSavedNotice(params.status === 'processing' ? 'Fotos salvas até aqui.' : 'Álbum salvo em Meus Álbuns (30 dias).');
      } else {
        setAlbumSaveError('Não foi possível confirmar o salvamento no histórico agora.');
      }
    } catch {
      setAlbumSaveError('Não foi possível salvar este álbum no histórico agora. Clique em "Tentar salvar novamente".');
    }
  };

  /**
   * + NOVO ÁLBUM: preserves any previous album in history and completely resets
   * all temporary upload, configuration, preview, and generation states so the
   * user can immediately create another album without refreshing or logging out.
   */
  const handleStartNewAlbum = async (opts?: { notice?: string } | unknown) => {
    if (batchInFlightRef.current || singleInFlightRef.current || regenInFlightRef.current.size || pendingSavesRef.current || albumSaveError) { setErrorMsg('Aguarde a geração e o salvamento do álbum atual antes de começar outro.'); return; }
    const customNotice =
      opts && typeof opts === 'object' && 'notice' in opts && typeof (opts as { notice?: unknown }).notice === 'string'
        ? (opts as { notice: string }).notice
        : undefined;
    // 1. Preserve current unsaved results in history if any exist and not already viewing a saved album
    if (generatedResults.length > 0 && !viewingSavedAlbumId && savedSnapshotRef.current?.id !== currentAlbumSessionId) {
      const status: UserAlbumStatus = generatedResults.some((art) => art.watermarked)
        ? 'preview'
        : 'completed';
      await persistAlbumToHistory({
        sessionId: currentAlbumSessionId,
        artworks: generatedResults,
        expectedCount: generatedResults.length,
        status,
        referencePreview: uploadedPreview,
        productFileName: uploadedName,
      });
      if (savedSnapshotRef.current?.id !== currentAlbumSessionId) return;
    }

    // 2. Stop any active polling / in-flight flags cleanly
    abortPackRef.current = true;
    batchInFlightRef.current = false;
    singleInFlightRef.current = false;
    regenInFlightRef.current.clear();
    stopVideoPollRef.current?.();
    stopVideoPollRef.current = null;

    // 3. Clear all temporary generation, preview, lightbox, and video state
    setGeneratingScene(null);
    setPackProgress(null);
    setDarkroomSlots([]);
    setFailedScenes([]);
    generatedResultsRef.current = [];
    setGeneratedResults([]);
    setActiveResultIdx(0);
    setLightboxIdx(null);
    setLightboxZoom(1);
    setLightboxPan({ x: 0, y: 0 });
    setStagePreviewFormat(null);
    setShowBeforeAfter(false);
    setGalleryView(albumOnly ? 'grid' : 'cinema');
    setResultActionTab('download');
    setRegenCountByScene({});
    setDeletedSceneIds([]);
    setExtraReplacementCount(0);
    setReplacingArtId(null);
    setGeneratingReplacement(false);
    setEditorModalState({ open: false, imageId: null, mode: 'edit' });
    setActiveAlbumReferencePath(undefined);
    setActiveAlbumVisualContext(null);
    setAnimatedVideos({});
    setAnimatingArtId(null);
    setVideoError('');
    setVideoNeedsCredits(false);
    if (freeReelResult?.url) {
      URL.revokeObjectURL(freeReelResult.url);
    }
    setFreeReelResult(null);
    setFreeReelBusy(null);
    setViewingSavedAlbumId(null);
    setAlbumSavedNotice('');
    setAlbumSaveError('');
    setErrorMsg('');

    // 4. Clear uploaded image & validation state + persistent draft
    setUploadedPreview('');
    setUploadedBase64('');
    setUploadedMime('image/jpeg');
    setUploadedName('');
    setUploadedForCategory(null);
    setPhotoValidation(null);
    setValidatingPhoto(false);
    setPhotoValidationConfirmed(false);
    pendingActionRef.current = null;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    clearStudioAlbumDraft();

    // 5. Reset generation options & scene selection cleanly
    setCustomNote('');
    setDeliverAllFormats(false);
    setBabyGender('auto');
    clearSharedAlbumSelection();
    userEditedSelectionRef.current = false;
    lastSelectionScopeRef.current = '';
    setSelectedSceneIds(selectUniqueBestScenes(filteredScenes, 15).map((s) => s.id));

    // 6. Allocate a brand-new album session ID so the next album never overwrites previous ones
    setCurrentAlbumSessionId(createAlbumSessionId());
    setShowMyAlbums(false);
    if (openAlbumsRequest) onCloseAlbumHistory?.();
    setNewAlbumReadyNotice(
      customNotice ??
        'Novo álbum pronto! Escolha o segmento abaixo e envie a nova foto. Seus álbuns anteriores continuam salvos em Meus Álbuns.',
    );

    // 7. Refresh credit balance and focus the album segment picker so user can switch segments freely
    refreshStudioCredits();
    guideTo('upload', false);
    window.setTimeout(() => {
      albumBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 90);
    onCommandReply?.(
      'Pronto para um **Novo Álbum**! O álbum anterior foi preservado em **Meus Álbuns**. Escolha o segmento desejado e envie a próxima foto.',
    );
  };

  const handleViewSavedAlbum = (album: UserAlbumRecord) => {
    if (batchInFlightRef.current || singleInFlightRef.current || regenInFlightRef.current.size > 0 || pendingSavesRef.current || albumSaveError) { setErrorMsg('Aguarde a geração atual terminar antes de abrir outro álbum.'); return; }
    const catalogScenesMap = new Map(
      albums.flatMap((a) => a.scenes.map((s) => [s.id, s])),
    );
    const nextRegenCounts: Record<string, number> = {};
    const mapped: GeneratedArtwork[] = album.images.map((img) => {
      const catalogScene = catalogScenesMap.get(img.sceneId);
      const basePrompt =
        img.originalPrompt || catalogScene?.swapPrompt || catalogScene?.alt || img.sceneTitle;
      const versions: AlbumImageVersion[] =
        Array.isArray(img.versions) && img.versions.length > 0
          ? img.versions
          : [
              {
                id: `${img.id}_v0`,
                versionNumber: 0,
                label: 'Original',
                storagePath: img.storagePath,
                imageUrl: img.imageUrl || img.sceneSrc,
                originalPrompt: basePrompt,
                finalPrompt: img.currentPrompt || basePrompt,
                createdAt: album.createdAt,
                creditsCharged: 1,
              },
            ];
      const activeVersionId = img.activeVersionId || versions[versions.length - 1]?.id || `${img.id}_v0`;
      const activeVer = versions.find((v) => v.id === activeVersionId) ?? versions[versions.length - 1];
      const persistedVariationCount = Math.max(
        img.variationCount ?? 0,
        versions.filter((v) => v.versionNumber > 0).length,
      );
      nextRegenCounts[img.sceneId] = persistedVariationCount;

      return {
        id: img.id,
        scene: {
          id: img.sceneId,
          albumId: album.catalogAlbumId,
          title: img.sceneTitle,
          alt: catalogScene?.alt || img.sceneTitle,
          src: img.sceneSrc,
          storagePath: img.sceneStoragePath ?? catalogScene?.storagePath,
          subjectType: img.category,
          categories: catalogScene?.categories ?? [img.category],
          swapPrompt: catalogScene?.swapPrompt || basePrompt,
          seasonTag: img.seasonTag || album.title,
          isBuiltIn: catalogScene?.isBuiltIn,
        },
        imageUrl: activeVer?.imageUrl || img.imageUrl || img.sceneSrc,
        beforePreview: album.referenceUrl || img.sceneSrc,
        category: img.category,
        format: img.format,
        watermarked: img.watermarked,
        storagePath: activeVer?.storagePath || img.storagePath,
        variationCount: persistedVariationCount,
        activeVersionId,
        versions,
        originalPrompt: basePrompt,
        currentPrompt: img.currentPrompt || activeVer?.finalPrompt || basePrompt,
      };
    });

    // Keep the exact album session ID, reference path, and global visual context
    // so single-image edits/regenerations update THIS album without forcing re-upload or repurchase.
    setFailedScenes([]);
    savedSnapshotRef.current = album;
    setCurrentAlbumSessionId(album.id);
    setViewingSavedAlbumId(album.id);
    setActiveAlbumReferencePath(album.referencePath);
    setActiveAlbumVisualContext(
      album.visualContext ??
        buildAlbumVisualContext({
          albumId: album.id,
          albumTitle: album.title,
          theme: album.images[0]?.seasonTag || album.title,
          category: album.category,
          productName: album.productName,
          outputFormat: album.format,
        }),
    );
    setSubject(album.category);
    setOutputFormat(album.format);
    setRegenCountByScene(nextRegenCounts);
    generatedResultsRef.current = mapped;
    setGeneratedResults(mapped);
    setActiveResultIdx(0);
    setStagePreviewFormat(null);
    setShowBeforeAfter(false);
    setLightboxIdx(null);
    setEditorModalState({ open: false, imageId: null, mode: 'edit' });
    setErrorMsg('');
    const paidLabel = isAlbumPaidRecord(album) ? ' · Álbum já pago' : '';
    setAlbumSavedNotice(`Visualizando álbum salvo: ${album.productName}${paidLabel}`);
    guideTo('results', true);
  };

  const handleDownloadSavedAlbum = async (album: UserAlbumRecord) => {
    if (album.id === currentAlbumSessionId && (batchInFlightRef.current || singleInFlightRef.current || pendingSavesRef.current || albumSaveError) && !allowAlbumExport()) return;
    if (['creating','queued','processing'].includes(album.status)) {
      if (batchInFlightRef.current || singleInFlightRef.current || pendingSavesRef.current) { setExportNotice('Aguarde o processamento do álbum antes de baixar.'); return; }
      if (!window.confirm('Este lote está incompleto. Se ainda houver geração em outra aba, aguarde. Se a página foi fechada, deseja baixar somente as fotos já salvas, sem gerar nem pagar novamente?')) return;
    }
    if (album.images.length === 0) return;
    if (album.status === 'preview' || album.images.some((img) => img.watermarked)) {
      setErrorMsg('Esta é uma prévia protegida. Libere o álbum para baixar em 2K sem marca d’água.');
      onOpenAlbumOffer?.();
      return;
    }
    setDownloadingSavedAlbumId(album.id);
    try {
      const zipEntries: ZipEntry[] = [];
      let index = 1;
      for (const img of album.images) {
        const srcUrl = img.imageUrl || img.sceneSrc;
        const formatted = await renderArtworkInFormat(srcUrl, img.format).catch(() => srcUrl);
        let bytes: Uint8Array;
        if (formatted.startsWith('data:')) {
          bytes = dataUrlToUint8Array(formatted);
        } else {
          const resp = await fetch(formatted);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          bytes = new Uint8Array(await resp.arrayBuffer());
        }
        const slug = img.sceneId.replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
        zipEntries.push({
          filename: `${String(index).padStart(2, '0')}-${slug}-${img.format}.png`,
          data: bytes,
        });
        index++;
      }
      const albumSlug = album.productName.replace(/[^a-z0-9-_]/gi, '-').toLowerCase() || 'album-clauthor';
      downloadZipArchive(zipEntries, `clauthor-${albumSlug}-${album.images.length}-fotos.zip`);
      void recordActivity({
        data: {
          action: 'album_downloaded',
          albumId: album.id,
          title: album.title,
          description: `Download ZIP com ${album.images.length} imagem(ns) do álbum ${album.productName}.`,
        },
      }).catch(() => undefined);
    } catch {
      setErrorMsg('Não foi possível baixar o arquivo .ZIP deste álbum agora. Tente novamente.');
    } finally {
      setDownloadingSavedAlbumId(null);
    }
  };

  const handleDeleteSavedAlbum = async (album: UserAlbumRecord) => {
    if (batchInFlightRef.current || singleInFlightRef.current || pendingSavesRef.current || albumSaveError) { setErrorMsg('Aguarde o álbum atual ficar salvo antes de excluir.'); return; }
    setDeletingSavedAlbumId(album.id);
    setErrorMsg('');
    try {
      const res = await removeMyAlbum({ data: { albumId: album.id } });
      if (res?.ok) {
        setSavedAlbums((prev) => prev.filter((item) => item.id !== album.id));
        if (viewingSavedAlbumId === album.id) {
          setViewingSavedAlbumId(null);
          setActiveAlbumReferencePath(undefined);
          setActiveAlbumVisualContext(null);
          setEditorModalState({ open: false, imageId: null, mode: 'edit' });
          setGeneratedResults([]);
          setAlbumSavedNotice('');
        }
        void recordActivity({
          data: {
            action: 'album_deleted',
            albumId: album.id,
            title: album.title,
            description: `Projeto "${album.productName}" excluído sem alterar seus créditos.`,
          },
        }).catch(() => undefined);
      }
    } catch {
      setErrorMsg('Não foi possível excluir o álbum agora. Tente novamente.');
    } finally {
      setDeletingSavedAlbumId(null);
    }
  };

  const executeSceneSwap = async (
    scene: SceneCard,
    base64: string,
    mime: string,
    previewUrl: string,
    formatOverride?: StudioOutputFormat,
    options?: { silentBusy?: boolean; sessionId?: string },
  ): Promise<{ artwork: GeneratedArtwork | null; fatalGatewayError?: boolean; errorMessage?: string; canRetry?: boolean }> => {
    const targetFormat = formatOverride ?? outputFormat;
    if (photoValidation?.status === 'blocked') {
      const msg = `${photoValidation.message} ${photoValidation.suggestion ?? ''}`.trim();
      setErrorMsg(msg);
      return { artwork: null, fatalGatewayError: true, errorMessage: msg, canRetry: true };
    }
    if (photoValidation?.status === 'needs_confirmation' && !photoValidationConfirmed) {
      const msg = 'Confirme se a foto combina com o álbum escolhido ou envie outra imagem antes de gerar.';
      setErrorMsg(msg);
      return { artwork: null, fatalGatewayError: true, errorMessage: msg, canRetry: true };
    }
    if (!options?.silentBusy) {
      if (singleInFlightRef.current || batchInFlightRef.current) {
        return { artwork: null };
      }
      singleInFlightRef.current = true;
      setGeneratingScene(scene);
      setDarkroomSlots([{ scene, status: 'rendering' }]);
      guideTo('darkroom', true);
    }
    setErrorMsg('');
    const resolvedCategory: SubjectCategory = scene.subjectType || subject;
    const alreadyValidatedForCategory =
      (photoValidation?.status === 'approved' || photoValidationConfirmed) &&
      photoValidation?.targetCategory === resolvedCategory;
    try {
      const res = await runSceneSwap({
            data: {
              sceneId: scene.id,
              sceneImageUrl: scene.src,
              sceneStoragePath: scene.storagePath,
              sceneTitle: scene.title,
              // Built-in scene prompts are resolved exclusively on the server by sceneId (anti-reverse-engineering).
              scenePrompt: scene.isBuiltIn ? undefined : scene.swapPrompt || scene.alt,
              subjectCategory: resolvedCategory,
              babyGender: resolvedCategory === 'bebe' ? babyGender : undefined,
              subjectImageBase64: base64,
              subjectMimeType: mime,
              outputFormat: targetFormat,
              customNote,
              originUrl: window.location.origin,
              confirmedCategoryOverride: photoValidationConfirmed || undefined,
              skipPhotoValidation: alreadyValidatedForCategory || undefined,
              albumId: options?.sessionId ?? currentAlbumSessionId,
              visualContext: { ...resolvedAlbumVisualContext, albumId: options?.sessionId ?? currentAlbumSessionId },
            },
          });
      if (!res || !res.ok) {
        const errCode = res && 'code' in res && typeof res.code === 'string' ? res.code : undefined;
        const failure = albumGenerationFailure({
          code: errCode,
          retrySafe: Boolean(res && 'retrySafe' in res && res.retrySafe),
          refundConfirmed: Boolean(res && 'refundConfirmed' in res && res.refundConfirmed),
        });
        const photoIssue = errCode === 'photo_needs_confirmation' || errCode === 'incompatible_photo';
        const msg = photoIssue ? (res?.message || 'Confira a foto enviada.') : failure.message;
        setErrorMsg(msg);
        refreshStudioCredits(true);
        if (!options?.silentBusy) setDarkroomSlots([]);
        if (errCode === 'photo_needs_confirmation') {
          setPhotoValidation({
            status: 'needs_confirmation', detected: 'uncertain', targetCategory: resolvedCategory,
            confidence: 0, title: 'Confirme a categoria da foto', message: msg, canConfirmOverride: true,
          });
          setPhotoValidationConfirmed(false);
        }
        return { artwork: null, errorMessage: msg, fatalGatewayError: photoIssue || failure.pause, canRetry: photoIssue || failure.canRetry };
      }
      refreshStudioCredits(true);
      const artId = `${scene.id}-${targetFormat}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const basePrompt = scene.swapPrompt || scene.alt || scene.title;
      const appliedPrompt =
        'appliedPrompt' in res && typeof res.appliedPrompt === 'string' && res.appliedPrompt
          ? res.appliedPrompt
          : basePrompt;
      const initialVersionId = `${artId}_v0`;
      const created: GeneratedArtwork = {
        id: artId,
        scene,
        imageUrl: res.imageDataUrl,
        beforePreview: previewUrl || scene.src,
        category: resolvedCategory,
        format: targetFormat,
        watermarked: Boolean('watermarked' in res && res.watermarked),
        variationCount: 0,
        activeVersionId: initialVersionId,
        originalPrompt: basePrompt,
        currentPrompt: appliedPrompt,
        versions: [
          {
            id: initialVersionId,
            versionNumber: 0,
            label: 'Original',
            storagePath: '',
            imageUrl: res.imageDataUrl,
            originalPrompt: basePrompt,
            finalPrompt: appliedPrompt,
            createdAt: new Date().toISOString(),
            creditsCharged: 1,
          },
        ],
      };
      const basePrev = options?.silentBusy && options.sessionId ? generatedResultsRef.current : viewingSavedAlbumId ? [] : generatedResultsRef.current;
      const existingIdx = basePrev.findIndex((item) => item.scene.id === scene.id);
      const nextResultsSnapshot: GeneratedArtwork[] =
        existingIdx >= 0
          ? basePrev.map((item, idx) => (idx === existingIdx ? created : item))
          : options?.silentBusy && options.sessionId ? [...basePrev, created] : [created, ...basePrev];
      generatedResultsRef.current = nextResultsSnapshot;
      setViewingSavedAlbumId(null);
      setGeneratedResults(nextResultsSnapshot);
      if (!options?.silentBusy) {
        setActiveResultIdx(0);
      }
      setStagePreviewFormat(null);
      saveCreativeItem({
        kind: 'scene',
        title: `${scene.title} (${getStudioFormatSpec(targetFormat).shortLabel})`,
        subtitle: `${activeAlbum?.title ?? 'Estúdio'} · ${scene.seasonTag}`,
        caption: buildReadyCaption(scene.title, resolvedCategory, targetFormat),
      });
      if (!options?.silentBusy) {
        setDarkroomSlots([]);
        guideTo('results', true);
        void persistAlbumToHistory({
          sessionId: currentAlbumSessionId,
          artworks: nextResultsSnapshot,
          expectedCount: nextResultsSnapshot.length,
          status: created.watermarked ? 'preview' : 'completed',
          referencePreview: previewUrl,
        });
      }
      return { artwork: created };
    } catch {
      const failure = albumGenerationFailure({});
      setErrorMsg(failure.message);
      refreshStudioCredits(true);
      if (!options?.silentBusy) {
        setDarkroomSlots([]);
      }
      return { artwork: null, fatalGatewayError: true, errorMessage: failure.message, canRetry: false };
    } finally {
      if (!options?.silentBusy) {
        singleInFlightRef.current = false;
        setGeneratingScene(null);
      }
    }
  };

  const runBatchPack = async (base64: string, mime: string, previewUrl: string, afterConfirmedPayment = false) => {
    if (batchInFlightRef.current || singleInFlightRef.current || pendingSavesRef.current || albumSaveError) return;
    if (failedScenes.length) { failedScenesRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'}); return; }
    const sceneById = new Map(albumScenes.map((s) => [s.id, s]));
    const pickedScenes = selectedSceneIds
      .map((id) => sceneById.get(id))
      .filter((s): s is SceneCard => Boolean(s));
    const shared = loadSharedAlbumSelection();
    if (initialAlbumId && !handoffCatalogReady) return;
    if (selectedSceneIds.length !== pickedScenes.length || (!pickedScenes.length && shared.albumId === activeAlbum?.id && shared.selectedSceneIds.length > 0)) {
      setErrorMsg('Confira as cenas selecionadas antes de gerar. Sua foto continua salva.');
      return;
    }
    const finalQueue = selectUniqueBestScenes(
      pickedScenes.length > 0 ? pickedScenes : filteredScenes,
      15,
    );
    if (finalQueue.length === 0) return;

    // Lock before awaiting the server so a double-click cannot start two batches.
    batchInFlightRef.current = true;
    setPackProgress({ current: 0, total: finalQueue.length, currentTitle: 'Conferindo saldo' });
    const requestedIdentity = currentCheckoutIdentityRef.current;
    const fresh = await readFreshStudioCredits(true);
    const latestIdentity = currentCheckoutIdentityRef.current;
    if (requestedIdentity.albumId !== latestIdentity.albumId || requestedIdentity.sessionId !== latestIdentity.sessionId || requestedIdentity.subject !== latestIdentity.subject) {
      batchInFlightRef.current = false;
      setPackProgress(null);
      return;
    }
    if (!fresh) {
      batchInFlightRef.current = false;
      setPackProgress(null);
      setErrorMsg('Não foi possível sincronizar o saldo. Sua foto está salva. Atualize o saldo e tente novamente sem pagar.');
      return;
    }
    const creditAction = decideAlbumCreditPreflight(fresh, finalQueue.length, generatedResultsRef.current.some((art) => art.watermarked));
    if (creditAction !== 'generate') {
      batchInFlightRef.current = false;
      setPackProgress(null);
      if (creditAction === 'checkout' && !afterConfirmedPayment) {
        onOpenAlbumOffer?.();
      } else if (creditAction === 'reduce_selection') {
        setErrorMsg(`Você tem ${fresh.photosRemaining} crédito(s) para fotos e escolheu ${finalQueue.length} cenas. Selecione até ${fresh.photosRemaining} cenas para usar seu saldo, ou recarregue somente se quiser mais fotos.`);
        guideTo('launch', true);
      } else {
        setErrorMsg('Pagamento recebido. Estamos aguardando a sincronização do saldo. Clique em Atualizar saldo; não faça outro pagamento.');
      }
      return;
    }
    const previewOnly = isFreeAlbumPreviewBatch(fresh, generatedResultsRef.current.some((art) => art.watermarked));
    if (previewOnly) finalQueue.splice(1);
    const batchSessionId =
      viewingSavedAlbumId || generatedResults.some((art) => !art.watermarked)
        ? createAlbumSessionId()
        : currentAlbumSessionId;
    setCurrentAlbumSessionId(batchSessionId);
    setViewingSavedAlbumId(null);
    setAlbumSavedNotice('');
    generatedResultsRef.current = [];
    setGeneratedResults([]);
    setActiveResultIdx(0);
    setLightboxIdx(null);
    setStagePreviewFormat(null);

    const batchFormat = outputFormat;
    const batchSpec = getStudioFormatSpec(batchFormat);
    abortPackRef.current = false;
    setErrorMsg('');
    setFailedScenes([]);
    setBatchStartedAt(Date.now());

    setDarkroomSlots(finalQueue.map((scene) => ({ scene, status: 'queued' })));
    setPackProgress({ current: 0, total: finalQueue.length, currentTitle: finalQueue[0].title });
    guideTo('darkroom', true);

    onCommandReply?.(
      `Passo 3 em andamento · Revelando a 1ª foto do "${activeAlbum?.title ?? 'Álbum'}" em **${batchSpec.label}**…`,
    );

    let completedCount = 0;
    let succeededCount = 0;
    let stoppedAtFreePreview = false;
    const batchArtworks: GeneratedArtwork[] = [];
    const batchFailures: FailedAlbumScene[] = [];

    try {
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
        { silentBusy: true, sessionId: batchSessionId },
      );
      completedCount = 1;
      if (firstResult.artwork) {
        succeededCount = 1;
        batchArtworks.push(firstResult.artwork);
      } else {
        batchFailures.push({
          scene: firstScene,
          error: firstResult.errorMessage || 'Não foi possível confirmar a foto.',
          canRetry: firstResult.canRetry === true,
        });
      }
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
      } else if (previewOnly || firstResult.artwork?.watermarked) {
        stoppedAtFreePreview = Boolean(firstResult.artwork);
      } else if (finalQueue.length > 1 && !abortPackRef.current) {
        // Persist the 1st paid photo right away so progress is never lost if the user reloads mid-batch
        if (firstResult.artwork) {
          void persistAlbumToHistory({
            sessionId: batchSessionId,
            artworks: [...batchArtworks],
            expectedCount: finalQueue.length,
            status: 'processing',
            referencePreview: previewUrl,
          });
        }
        // Paid account: generate sequentially, matching the single active credit reservation.
        let nextIndex = 1;
        const worker = async () => {
          while (!abortPackRef.current) {
            const myIndex = nextIndex++;
            if (myIndex >= finalQueue.length) break;
            const scene = finalQueue[myIndex];

            setDarkroomSlots((prev) =>
              prev.map((slot, idx) => (idx === myIndex ? { ...slot, status: 'rendering' } : slot)),
            );

            const { artwork: created, fatalGatewayError, errorMessage, canRetry } = await executeSceneSwap(
              scene,
              base64,
              mime,
              previewUrl,
              batchFormat,
              { silentBusy: true, sessionId: batchSessionId },
            );

            if (fatalGatewayError) {
              abortPackRef.current = true;
            }

            completedCount++;
            if (created) {
              succeededCount++;
              batchArtworks.push(created);
              // Checkpoint each successful photo; the queue preserves chronological snapshots.
              void persistAlbumToHistory({
                sessionId: batchSessionId, artworks: [...batchArtworks],
                expectedCount: finalQueue.length, status: 'processing', referencePreview: previewUrl,
              });
            } else {
              batchFailures.push({
                scene,
                error: errorMessage || 'Não foi possível confirmar a foto.',
                canRetry: canRetry === true,
              });
            }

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

      if (abortPackRef.current && !stoppedAtFreePreview) {
        const attempted = new Set([...batchArtworks.map(art => art.scene.id), ...batchFailures.map(f => f.scene.id)]);
        for (const scene of finalQueue) if (!attempted.has(scene.id)) batchFailures.push({scene, error: 'Ainda não criada. Nenhum crédito foi solicitado para esta foto.', canRetry: true});
      }
      if (batchFailures.length > 0) {
        setFailedScenes(batchFailures);
      }

      if (succeededCount > 0) {
        const finalStatus: UserAlbumStatus = stoppedAtFreePreview
          ? 'preview'
          : succeededCount >= finalQueue.length
            ? 'completed'
            : 'partial';
        await persistAlbumToHistory({
          sessionId: batchSessionId,
          artworks: batchArtworks,
          expectedCount: stoppedAtFreePreview ? 1 : finalQueue.length,
          status: finalStatus,
          referencePreview: previewUrl,
        });
        void recordActivity({
          data: {
            action: finalStatus === 'completed' ? 'generation_completed' : 'album_created',
            albumId: batchSessionId,
            title: activeAlbum?.title ?? 'Álbum do Estúdio',
            description: `${succeededCount} de ${stoppedAtFreePreview ? 1 : finalQueue.length} imagem(ns) gerada(s) com sucesso.`,
          },
        }).catch(() => undefined);
        guideTo('results', true);
        if (stoppedAtFreePreview) {
          onCommandReply?.(
            `### Sua 1ª prévia real em 2K ficou pronta!\nConfira o resultado acima com marca d’água de prévia.\n\nGostou da fidelidade? Clique em **Liberar álbum** logo abaixo da foto para conferir o preço e continuar via Mercado Pago.`,
          );
        } else {
          onCommandReply?.(
            `${finalStatus === 'completed' ? 'Álbum pronto' : 'Álbum parcial'} · ${succeededCount} de ${finalQueue.length} fotos. Confira o salvamento em Meus álbuns.`,
          );
          if (!albumOnly && workspaceVisibleRef.current && savedSnapshotRef.current?.id === batchSessionId && savedSnapshotRef.current.status === finalStatus && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('clauthor:album-ready-retention'));
          }
        }
      } else if (batchFailures.length > 0) {
        void recordActivity({
          data: {
            action: 'generation_failed',
            albumId: batchSessionId,
            title: activeAlbum?.title ?? 'Álbum do Estúdio',
            description: 'A geração falhou por indisponibilidade temporária. Consulte o saldo para verificar a devolução dos créditos.',
          },
        }).catch(() => undefined);
      }
    } finally {
      batchInFlightRef.current = false;
      setBatchStartedAt(null);
      setPackProgress(null);
      setDarkroomSlots([]);
      refreshStudioCredits(true);
      if (batchFailures.length && workspaceVisibleRef.current) requestAnimationFrame(() => { if (workspaceVisibleRef.current) failedScenesRef.current?.scrollIntoView({behavior:'smooth',block:'start'}); });
    }
  };

  const handleRetryFailedScene = async (failedItem?: FailedAlbumScene) => {
    if (!uploadedBase64 || !uploadedMime || retryingSceneId || batchInFlightRef.current || pendingSavesRef.current || albumSaveError || failedScenes.some(item => !item.canRetry)) return;
    const queue = failedItem ? [failedItem] : failedScenes;
    if (!queue.length) return;
    batchInFlightRef.current = true;
    abortPackRef.current = false;
    let remaining = [...failedScenes];
    setRetryingSceneId(queue[0].scene.id);
    setErrorMsg('');
    setDarkroomSlots(queue.map(item => ({scene:item.scene,status:'queued'})));
    guideTo('darkroom', true);
    try {
      for (const item of queue) {
        const fresh = await readFreshStudioCredits(true);
        if (!fresh || (!fresh.isAdmin && fresh.photosRemaining < 1 && !(fresh.freePreviewAvailable && generatedResultsRef.current.length === 0))) {
          setErrorMsg('Não há saldo confirmado para continuar. Atualize o saldo; não faça outro pagamento se já pagou.');
          break;
        }
        setRetryingSceneId(item.scene.id);
        setDarkroomSlots(prev => prev.map(slot => slot.scene.id === item.scene.id ? {...slot,status:'rendering'} : slot));
        const res = await executeSceneSwap(
          item.scene, uploadedBase64, uploadedMime, uploadedPreview || '', outputFormat,
          { silentBusy: true, sessionId: currentAlbumSessionId },
        );
        if (!res.artwork) {
          remaining = remaining.map(f => f.scene.id === item.scene.id ? {...f,error:res.errorMessage || 'Não foi possível confirmar a tentativa.',canRetry:res.canRetry === true} : f);
          setFailedScenes(remaining);
          break;
        }
        remaining = remaining.filter(f => f.scene.id !== item.scene.id);
        if (res.artwork.watermarked) remaining = [];
        setFailedScenes(remaining);
        const artwork = res.artwork;
        setDarkroomSlots(prev => prev.map(slot => slot.scene.id === item.scene.id ? {...slot,status:'done',artworkId:artwork.id,imageUrl:artwork.imageUrl} : slot));
        const nextResults = generatedResultsRef.current;
        await persistAlbumToHistory({
          sessionId: currentAlbumSessionId, artworks: nextResults,
          expectedCount: artwork.watermarked ? 1 : nextResults.length + remaining.length,
          status: artwork.watermarked ? 'preview' : remaining.length ? 'partial' : 'completed',
          referencePreview: uploadedPreview || undefined,
        });
        // A failed checkpoint is kept in memory and must be saved before generating more.
        if (savedSnapshotRef.current?.id !== currentAlbumSessionId || !savedSnapshotRef.current.images.some(image => image.id === artwork.id) || artwork.watermarked) break;
      }
      guideTo('results', true);
    } finally {
      batchInFlightRef.current = false;
      setRetryingSceneId(null);
      setDarkroomSlots([]);
      refreshStudioCredits(true);
    }
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file || batchInFlightRef.current || singleInFlightRef.current || regenInFlightRef.current.size || pendingSavesRef.current || albumSaveError || isBusy) return;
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
    setValidatingPhoto(true);

    void optimizeReferencePhoto(file)
      .then(async ({ dataUrl, base64, mime }) => {
        // When uploading a new product photo after a previous album, start a fresh session cleanly
        // (previous album is already preserved in Meus Álbuns)
        if (generatedResults.length > 0 || viewingSavedAlbumId) {
          setCurrentAlbumSessionId(createAlbumSessionId());
          setViewingSavedAlbumId(null);
          setGeneratedResults([]);
          setActiveResultIdx(0);
          setLightboxIdx(null);
          setStagePreviewFormat(null);
          setShowBeforeAfter(false);
          setAnimatedVideos({});
          setAlbumSavedNotice('');
        }

        setFailedScenes([]);
        setUploadedMime(mime);
        setUploadedPreview(dataUrl);
        setUploadedBase64(base64);
        setUploadedForCategory(subject);
        setPhotoValidation(null);
        setPhotoValidationConfirmed(false);

        let ownerUserId: string | undefined;
        try {
          const { supabase } = await import('@/lib/supabase');
          const { data: sessionData } = await supabase.auth.getSession();
          ownerUserId = sessionData.session?.user?.id;
        } catch {
          // ignore
        }

        saveStudioAlbumDraft({
          albumId: activeAlbum?.id ?? selectedAlbumId,
          stage: 'config',
          typeId: subject,
          typeTitle: activeAlbum?.title,
          uploadedImageDataUrl: dataUrl,
          uploadedImageName: file.name,
          ownerUserId,
        });
        setRegenCountByScene({});
        setDeletedSceneIds([]);
        setExtraReplacementCount(0);

        // Visually validate compatibility before allowing generation / consuming credits
        let validation: PhotoValidationResult | null = null;
        try {
          validation = await runPhotoValidation({
            data: {
              imageDataUrl: dataUrl,
              targetCategory: subject,
            },
          });
          setPhotoValidation(validation);
        } catch {
          setPhotoValidation(null);
        } finally {
          setValidatingPhoto(false);
        }

        if (validation && (validation.status === 'blocked' || validation.status === 'needs_confirmation')) {
          pendingActionRef.current = null;
          setErrorMsg(`${validation.message} ${validation.suggestion ?? ''}`.trim());
          return;
        }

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
        setValidatingPhoto(false);
        setErrorMsg('Não foi possível ler o arquivo selecionado. Tente outra foto.');
      });
  };

  const handleGenerateOneClick = (scene: SceneCard) => {
    if (isBusy || validatingPhoto || batchInFlightRef.current || singleInFlightRef.current) return;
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

  const getArtworkVariationCount = (art: GeneratedArtwork): number => {
    const versionDerived = Array.isArray(art.versions)
      ? art.versions.filter((v) => v.versionNumber > 0).length
      : 0;
    return Math.min(
      MAX_IMAGE_VARIATIONS,
      Math.max(art.variationCount ?? 0, versionDerived, regenCountByScene[art.scene.id] ?? 0),
    );
  };

  const getArtworkVersions = (art: GeneratedArtwork): AlbumImageVersion[] => {
    if (Array.isArray(art.versions) && art.versions.length > 0) return art.versions;
    const basePrompt = art.originalPrompt || art.scene.swapPrompt || art.scene.alt || art.scene.title;
    return [
      {
        id: art.activeVersionId || `${art.id}_v0`,
        versionNumber: 0,
        label: 'Original',
        storagePath: art.storagePath || '',
        imageUrl: art.imageUrl,
        originalPrompt: basePrompt,
        finalPrompt: art.currentPrompt || basePrompt,
        createdAt: new Date().toISOString(),
        creditsCharged: 1,
      },
    ];
  };

  const remainingExtraReplacements = videoCredits.isAdmin
    ? MAX_EXTRA_REPLACEMENTS
    : Math.max(0, MAX_EXTRA_REPLACEMENTS - extraReplacementCount);

  const unconfirmedEditsRef = useRef(new Set<string>());
  const openImageEditorModal = (art: GeneratedArtwork, mode: 'edit' | 'regenerate') => {
    if (!allowAlbumExport()) return;
    setLightboxIdx(null);
    setErrorMsg('');
    setEditorModalState({
      open: true,
      imageId: art.id,
      mode,
    });
  };

  /**
   * Regenerates ONLY the selected image of the album after explicit user confirmation:
   * - Validates 2-variation limit on frontend AND backend.
   * - Guards against duplicate clicks via synchronous ref lock + backend idempotency key.
   * - Reuses album reference photo (uploadedBase64 OR persisted storage referencePath) and global visual context.
   * - Leaves all other album images 100% untouched.
   * - Preserves previous version for comparison until the user explicitly accepts the new version.
   * - Updates variation counter ONLY after successful generation.
   */
  const handleRegenerateSingleImage = async (
    payload: RegenerateImageRequestPayload,
  ): Promise<RegenerateImageOutcome> => {
    const currentList = generatedResultsRef.current;
    const target = currentList.find(item => item.id === payload.imageId);
    if (!target || target.watermarked) return {ok:false,code:'not_found',message:'Abra uma foto paga do álbum para editar.',retrySafe:true};
    if (unconfirmedEditsRef.current.has(target.id)) return {ok:false,code:'unconfirmed',message:'Confira o histórico e o saldo antes de repetir esta edição. Não faça outro pagamento.',retrySafe:false};
    if (regenInFlightRef.current.size || batchInFlightRef.current || singleInFlightRef.current || pendingSavesRef.current || albumSaveError) {
      return {ok:false,code:'duplicate_request',message:'Aguarde a operação atual terminar.',retrySafe:true};
    }
    const currentVarCount = getArtworkVariationCount(target);
    if (currentVarCount >= MAX_IMAGE_VARIATIONS) return {ok:false,code:'variation_limit_reached',message:VARIATION_LIMIT_MESSAGE,retrySafe:true};
    const referencePath = savedSnapshotRef.current?.id === currentAlbumSessionId
      ? savedSnapshotRef.current.referencePath
      : savedAlbums.find(album => album.id === currentAlbumSessionId)?.referencePath ?? activeAlbumReferencePath;
    if (!referencePath) return {ok:false,code:'missing_reference',message:'A foto original deste álbum não está salva. Procure o suporte para recuperar a referência antes de editar.',retrySafe:true};
    regenInFlightRef.current.add(target.id);
    setReplacingArtId(target.id);
    setErrorMsg('');
    try {
      const fresh = await readFreshStudioCredits(true);
      if (!fresh) return {ok:false,code:'quota_unavailable',message:'Não foi possível consultar seu saldo. Tente novamente sem pagar.',retrySafe:true};
      if (!fresh.isAdmin && fresh.photosRemaining < 1) return {ok:false,code:'payment_required',message:'Você precisa de 1 crédito para editar esta foto. O álbum original continua disponível.',retrySafe:true};
      const resolvedCategory: SubjectCategory = target.scene.subjectType || target.category || subject;
      const res = await runSceneSwap({
        data: {
          sceneId: target.scene.id,
          sceneImageUrl: target.scene.src,
          sceneStoragePath: target.scene.storagePath,
          sceneTitle: target.scene.title,
          subjectCategory: resolvedCategory,
          babyGender: resolvedCategory === 'bebe' ? babyGender : undefined,
          subjectImageBase64: '',
          subjectMimeType: 'image/jpeg',
          outputFormat: target.format,
          originUrl: window.location.origin,
          confirmedCategoryOverride: true,
          skipPhotoValidation: true,
          albumId: currentAlbumSessionId,
          imageId: target.id,
          isRegeneration: true,
          regenerationFeedback: payload.feedback || undefined,
          editedPrompt: payload.editedPrompt !== payload.originalPrompt ? payload.editedPrompt : undefined,
          idempotencyKey: payload.idempotencyKey,
          referenceStoragePath: referencePath,
          visualContext: resolvedAlbumVisualContext,
        },
      });
      if (!res || !res.ok) {
        refreshStudioCredits(true);
        const code = res && 'code' in res && typeof res.code === 'string' ? res.code : undefined;
        const knownPreflight = ['album_not_saved','missing_reference','variation_limit_reached','payment_required','duplicate_request'].includes(code ?? '');
        const safe = knownPreflight || Boolean(res && ('retrySafe' in res && res.retrySafe === true || 'refundConfirmed' in res && res.refundConfirmed === true));
        const message = knownPreflight ? (res?.message || 'Não foi possível iniciar a edição.') : albumGenerationFailure({code,retrySafe:safe}).message;
        if (!safe) unconfirmedEditsRef.current.add(target.id);
        return {ok:false,code,message,retrySafe:safe};
      }
      // The server records a durable candidate before billing. Never invent a version or
      // rewrite the entire album using a potentially stale frontend snapshot.
      const updatedAlbum = 'updatedAlbum' in res ? res.updatedAlbum : undefined;
      const savedImage = updatedAlbum?.images.find(item => item.id === target.id);
      const newVersionId = 'newVersionId' in res ? res.newVersionId : undefined;
      const savedVersion = savedImage?.versions?.find(version => version.id === newVersionId);
      if (!updatedAlbum || !savedImage || !savedVersion || !savedVersion.storagePath || typeof res.variationCount !== 'number') {
        unconfirmedEditsRef.current.add(target.id);
        refreshStudioCredits(true);
        return {ok:false,code:'unconfirmed',message:'Não foi possível confirmar a nova versão no histórico. Sua foto anterior continua disponível. Confira o saldo antes de repetir.',retrySafe:false};
      }
      const newVersion = {...savedVersion,imageUrl:res.imageDataUrl};
      const versions = savedImage.versions!.map(version => version.id === newVersion.id ? newVersion : version);
      const nextResultsSnapshot = generatedResultsRef.current.map(item => item.id === target.id ? {...item,variationCount:res.variationCount!,activeVersionId:savedImage.activeVersionId || item.activeVersionId,versions} : item);
      generatedResultsRef.current = nextResultsSnapshot;
      setGeneratedResults(nextResultsSnapshot);
      savedSnapshotRef.current = updatedAlbum;
      savedAlbumsReadId.current++;
      setSavedAlbums(prev => [updatedAlbum, ...prev.filter(album => album.id !== updatedAlbum.id)]);
      setRegenCountByScene(prev => ({...prev,[target.scene.id]:res.variationCount!}));
      refreshStudioCredits(true);
      return {ok:true,newVersion,variationCount:res.variationCount};
    } catch {
      unconfirmedEditsRef.current.add(target.id);
      refreshStudioCredits(true);
      return {ok:false,code:'network_error',message:'Não foi possível confirmar a edição. Sua foto anterior está preservada. Confira o saldo e o histórico antes de repetir.',retrySafe:false};
    } finally {
      regenInFlightRef.current.delete(target.id);
      setReplacingArtId(null);
    }
  };

  /** Choose a saved version without charging or rewriting any other photo. */
  const handleSelectImageVersion = async (imageId: string, versionId: string) => {
    if (regenInFlightRef.current.size || batchInFlightRef.current || pendingSavesRef.current) throw new Error('Operação em andamento. Aguarde e tente novamente.');
    const target = generatedResultsRef.current.find(item => item.id === imageId);
    if (!target || !getArtworkVersions(target).some(version => version.id === versionId)) throw new Error('Versão não encontrada.');
    regenInFlightRef.current.add(imageId);
    setReplacingArtId(imageId);
    try {
      const res = await selectSavedImageVersion({data:{albumId:currentAlbumSessionId,imageId,versionId}});
      if (!res?.ok || !res.album || res.image.activeVersionId !== versionId) throw new Error('Não foi possível confirmar a escolha.');
      const chosen = res.image.versions?.find(version => version.id === versionId);
      const localVersion = getArtworkVersions(target).find(version => version.id === versionId);
      const nextResultsSnapshot = generatedResultsRef.current.map(item => item.id === imageId ? {
        ...item, imageUrl: chosen?.imageUrl || localVersion?.imageUrl || item.imageUrl,
        storagePath: chosen?.storagePath || item.storagePath, activeVersionId:versionId,
        currentPrompt:chosen?.finalPrompt || item.currentPrompt, versions:res.image.versions ?? item.versions,
        variationCount:res.image.variationCount ?? item.variationCount,
      } : item);
      generatedResultsRef.current = nextResultsSnapshot;
      setGeneratedResults(nextResultsSnapshot);
      savedSnapshotRef.current = res.album;
      savedAlbumsReadId.current++;
      setSavedAlbums(prev => [res.album,...prev.filter(album => album.id !== res.album.id)]);
    } finally {
      regenInFlightRef.current.delete(imageId);
      setReplacingArtId(null);
    }
  };

  const handleDeleteArtwork = (art: GeneratedArtwork) => {
    if (!allowAlbumExport()) return;
    setDeletedSceneIds((prev) => (prev.includes(art.scene.id) ? prev : [...prev, art.scene.id]));
    const next = generatedResultsRef.current.filter((item) => item.id !== art.id);
    generatedResultsRef.current = next;
    setGeneratedResults(next);
    setActiveResultIdx((cur) => Math.max(0, Math.min(cur, next.length - 1)));
    if (next.length === 0) {
      setLightboxIdx(null);
    } else {
      setLightboxIdx((cur) => (cur === null ? null : Math.max(0, Math.min(cur, next.length - 1))));
    }
    setStagePreviewFormat(null);
    if (next.length > 0) {
      void persistAlbumToHistory({
        sessionId: currentAlbumSessionId,
        artworks: next,
        expectedCount: next.length,
        status: next.some((item) => item.watermarked) ? 'preview' : 'completed',
        referencePreview: uploadedPreview,
      });
    }
  };

  const findNextUnusedScene = (): SceneCard | null => {
    const activeIds = new Set(generatedResults.map((r) => r.scene.id));
    const deletedSet = new Set(deletedSceneIds);
    const preferred = filteredScenes.find((s) => !activeIds.has(s.id) && !deletedSet.has(s.id));
    if (preferred) return preferred;
    return filteredScenes.find((s) => !activeIds.has(s.id)) ?? null;
  };

  const handleGenerateReplacementScene = async () => {
    if (!uploadedBase64) {
      guideTo('upload', true);
      fileInputRef.current?.click();
      return;
    }
    if (!videoCredits.isAdmin && remainingExtraReplacements <= 0) {
      setErrorMsg('Você já usou as 2 fotos substitutas extras deste álbum (1 crédito cada).');
      return;
    }
    const nextScene = findNextUnusedScene();
    if (!nextScene) {
      setErrorMsg('Todas as cenas disponíveis deste álbum já foram usadas.');
      return;
    }
    setGeneratingReplacement(true);
    setErrorMsg('');
    try {
      const { artwork } = await executeSceneSwap(
        nextScene,
        uploadedBase64,
        uploadedMime,
        uploadedPreview,
        outputFormat,
        { silentBusy: true },
      );
      if (artwork) {
        setExtraReplacementCount((c) => c + 1);
        setActiveResultIdx(0);
        const latestArtworks = generatedResultsRef.current;
        if (latestArtworks.length > 0) {
          void persistAlbumToHistory({
            sessionId: currentAlbumSessionId,
            artworks: latestArtworks,
            expectedCount: latestArtworks.length,
            status: latestArtworks.some((item) => item.watermarked) ? 'preview' : 'completed',
            referencePreview: uploadedPreview,
          });
        }
        onCommandReply?.(`Nova foto substituta **${nextScene.title}** adicionada ao seu álbum.`);
      }
    } finally {
      setGeneratingReplacement(false);
    }
  };

  const handleTriggerFullPack = () => {
    if (isBusy || validatingPhoto || batchInFlightRef.current) return;
    if (failedScenes.length) { failedScenesRef.current?.scrollIntoView({behavior:'smooth',block:'start'}); return; }
    if (!uploadedBase64) {
      pendingActionRef.current = { type: 'pack' };
      guideTo('upload', true);
      fileInputRef.current?.click();
      return;
    }
    void runBatchPack(uploadedBase64, uploadedMime, uploadedPreview);
  };

  // Auto-handoff from /estudio Express 3-Step Flow: restore photo + category and start generating automatically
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
      let dataUrl: string | undefined;
      let mime = 'image/jpeg';
      let fileName: string | undefined;
      let targetSubject: SubjectCategory | undefined;
      let targetAlbumId: string | undefined;
      let autoGenerate = false;

      const raw = window.sessionStorage.getItem('clauthor_express_upload_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as {
          dataUrl?: string;
          mime?: string;
          fileName?: string;
          subject?: SubjectCategory;
          albumId?: string;
          autoGenerate?: boolean;
        };
        if (parsed.dataUrl && parsed.dataUrl.startsWith('data:image/')) {
          dataUrl = parsed.dataUrl;
          mime = parsed.mime || 'image/jpeg';
          fileName = parsed.fileName;
          targetSubject = parsed.subject;
          targetAlbumId = parsed.albumId;
          autoGenerate = Boolean(parsed.autoGenerate);
        }
      }

      // Fallback to persistent localStorage draft so photo survives email confirmation, new tabs, or remounts
      if (!dataUrl) {
        const draft = loadOnboardingSession().albumDraft;
        if (draft?.uploadedImageDataUrl && draft.uploadedImageDataUrl.startsWith('data:image/')) {
          dataUrl = draft.uploadedImageDataUrl;
          const mimeMatch = /^data:([^;]+);base64,/.exec(dataUrl);
          mime = mimeMatch?.[1] || 'image/jpeg';
          fileName = draft.uploadedImageName;
          targetAlbumId = draft.albumId || undefined;
          if (
            draft.typeId === 'pet' ||
            draft.typeId === 'bebe' ||
            draft.typeId === 'homem' ||
            draft.typeId === 'mulher' ||
            draft.typeId === 'produto' ||
            draft.typeId === 'familia'
          ) {
            targetSubject = draft.typeId;
          }
          const params = new URLSearchParams(window.location.search);
          autoGenerate = params.get('autogen') === '1';

          // Strict account isolation: if the saved draft belongs to a DIFFERENT logged-in user, clear it immediately
          if (draft.ownerUserId) {
            const expectedOwner = draft.ownerUserId;
            void import('@/lib/supabase').then(({ supabase }) =>
              supabase.auth.getSession().then(({ data: sessionData }) => {
                const currentUid = sessionData.session?.user?.id;
                if (currentUid && currentUid !== expectedOwner) {
                  setUploadedPreview('');
                  setUploadedBase64('');
                  setUploadedName('');
                  setUploadedForCategory(null);
                  expressAutoGenRef.current = { ready: false, fired: true };
                }
              }),
            );
          }
        }
      }

      if (!dataUrl) return;
      const entryParams = new URLSearchParams(window.location.search);
      if (entryParams.get('entry') === 'public') {
        if (!canRestorePublicAlbumDraft(entryParams.get('album'), targetAlbumId)) return;
        autoGenerate = false;
      }
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx < 0) return;
      const base64 = dataUrl.slice(commaIdx + 1);

      if (targetAlbumId) {
        setSelectedAlbumId(targetAlbumId);
      }
      if (targetSubject) {
        setSubject(targetSubject);
        setUploadedForCategory(targetSubject);
        if (targetSubject !== 'pet') {
          setNatalFilter(targetSubject as 'produto' | 'mulher' | 'homem' | 'bebe' | 'familia');
        }
      }
      if (fileName) {
        setUploadedName(fileName);
      }
      setUploadedMime(mime);
      setUploadedPreview(dataUrl);
      setUploadedBase64(base64);

      if (autoGenerate) {
        expressAutoGenRef.current = {
          ready: true,
          fired: false,
          targetSubject,
          targetAlbumId,
        };
      }
    } catch {
      // ignore storage parse errors
    }
  }, []);

  useEffect(() => {
    const state = expressAutoGenRef.current;
    if (!state.ready || state.fired) return;
    if (!handoffCatalogReady || !uploadedBase64 || filteredScenes.length === 0 || isBusy) return;
    if (state.targetAlbumId && activeAlbum?.id !== state.targetAlbumId) return;
    const shared = loadSharedAlbumSelection();
    if (shared.albumId === activeAlbum?.id && shared.selectedSceneIds.length > 0 &&
        (selectedSceneIds.length !== shared.selectedSceneIds.length || !shared.selectedSceneIds.every(id => selectedSceneIds.includes(id)))) return;
    // Only wait for natalFilter when using the multi-category Natal album
    if (
      activeAlbum?.id === NATAL_ALBUM_ID &&
      state.targetSubject &&
      state.targetSubject !== 'pet' &&
      natalFilter !== state.targetSubject
    ) {
      return;
    }
    state.fired = true;
    state.ready = false;
    try {
      window.sessionStorage.removeItem('clauthor_express_upload_v1');
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      void runBatchPack(uploadedBase64, uploadedMime, uploadedPreview);
    }, 180);
  }, [uploadedBase64, uploadedMime, uploadedPreview, filteredScenes.length, natalFilter, activeAlbum?.id, albums, isBusy, handoffCatalogReady, selectedSceneIds]);

  const toggleSceneInPack = (sceneId: string) => {
    if (batchInFlightRef.current || singleInFlightRef.current || regenInFlightRef.current.size || pendingSavesRef.current) return;
    userEditedSelectionRef.current = true;
    setSelectedSceneIds((prev) => {
      let nextIds: string[];
      if (prev.includes(sceneId)) {
        nextIds = prev.filter((id) => id !== sceneId);
      } else if (prev.length >= 15) {
        setErrorMsg('Você já selecionou 15 criativos (máximo por lote). Desmarque um para trocar.');
        return prev;
      } else {
        setErrorMsg('');
        nextIds = [...prev, sceneId];
      }
      const nextScenes = nextIds
        .map((id) => albumScenes.find((s) => s.id === id))
        .filter((s): s is SceneCard => Boolean(s))
        .map((s) => ({
          id: s.id,
          albumId: s.albumId,
          title: s.title,
          src: s.src,
          storagePath: s.storagePath,
          subjectType: s.subjectType,
        }));
      saveSharedAlbumSelection({
        albumId: activeAlbum?.id ?? nextScenes[0]?.albumId ?? null,
        selectedSceneIds: nextIds,
        selectedScenes: nextScenes,
      });
      return nextIds;
    });
  };

  const hasWatermarkedResults = generatedResults.some((art) => art.watermarked);
  const handleUnlockPreview = () => {
    if (viewingSavedAlbumId || !uploadedBase64) {
      setErrorMsg('Envie a foto de referência deste álbum para continuar com seu saldo atual.');
      guideTo('upload', true);
      return;
    }
    handleTriggerFullPack();
  };

  const [exportNotice, setExportNotice] = useState('');
  const [preparedPhotoShare, setPreparedPhotoShare] = useState<{ id: string; url: string; files: File[] } | null>(null);
  useEffect(() => {
    if (!isBusy && !savingAlbumToHistory && !albumSaveError) setExportNotice(current => current.startsWith('Aguarde o processamento e') ? '' : current);
  }, [isBusy, savingAlbumToHistory, albumSaveError]);
  const allowAlbumExport = () => {
    const block = albumExportBlock({generating: batchInFlightRef.current || singleInFlightRef.current || isBusy || Boolean(retryingSceneId) || regenInFlightRef.current.size > 0, saving: pendingSavesRef.current > 0 || savingAlbumToHistory, saveFailed: Boolean(albumSaveError), persistedStatus: viewingSavedAlbumId ? savedAlbums.find(a => a.id === viewingSavedAlbumId)?.status : undefined});
    if (block === 'processing') {
      setExportNotice('Aguarde o processamento e o salvamento de todas as fotos para baixar, editar ou compartilhar.');
      return false;
    }
    if (block === 'save_failed') {
      setExportNotice('Primeiro toque em Tentar salvar novamente. Suas fotos continuam nesta tela.');
      return false;
    }
    if (block === 'saved_processing') {
      setExportNotice('Este álbum foi salvo durante o processamento. Se você fechou a página, procure as fotos salvas em Meus álbuns; não refaça o pagamento.');
      return false;
    }
    setExportNotice('');
    return true;
  };
  const handleDownloadFormatted = async (art: GeneratedArtwork, targetFormat: StudioOutputFormat) => {
    if (!allowAlbumExport()) return;
    if (art.watermarked) {
      setErrorMsg(
        'Esta é uma prévia protegida. Vamos verificar seu saldo antes de continuar.',
      );
      handleUnlockPreview();
      return;
    }
    const key = `${art.id}-${targetFormat}`;
    setExportingKey(key);
    try {
      const formattedDataUrl = await renderArtworkInFormat(art.imageUrl, targetFormat);
      const spec = getStudioFormatSpec(targetFormat);
      await triggerFileDownload(formattedDataUrl, `clauthor-${art.scene.id}-${spec.id}.png`);
    } catch {
      setExportNotice('Não foi possível baixar a foto. Tente novamente; seu álbum continua salvo.');
    } finally {
      setExportingKey(null);
    }
  };

  const handleSharePhoto = async (art: GeneratedArtwork) => {
    if (!allowAlbumExport() || art.watermarked || exportingKey) return;
    if (typeof navigator.share !== 'function') { await handleDownloadFormatted(art, art.format); return; }
    setExportingKey(`share-${art.id}`);
    try {
      if (preparedPhotoShare?.id === art.id && preparedPhotoShare.url === art.imageUrl) {
        const result = await sharePreparedAlbumFiles({files: preparedPhotoShare.files, title: art.scene.title});
        if (result.ok || (!result.ok && result.cancelled)) setPreparedPhotoShare(null);
        else if (!result.ok && result.unsupported) { await handleDownloadFormatted(art, art.format); }
        else if (!result.ok) setExportNotice(result.message);
      } else {
        const files = await prepareAlbumShareFiles([{imageUrl: art.imageUrl, filename: `clauthor-${art.scene.id}.png`}]);
        setPreparedPhotoShare({id:art.id,url:art.imageUrl,files});
        setExportNotice('Foto preparada. Toque em Compartilhar agora e escolha WhatsApp ou outra rede.');
      }
    } catch { setExportNotice('Não foi possível compartilhar. Tente baixar a foto.'); }
    finally { setExportingKey(null); }
  };

  const handleDownloadAllArts = async () => {
    if (!allowAlbumExport()) return;
    if (generatedResults.length === 0) return;
    if (hasWatermarkedResults) {
      setErrorMsg(
        'Vamos verificar seu saldo antes de liberar o álbum.',
      );
      handleUnlockPreview();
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
    } catch {
      setExportNotice('Não foi possível preparar o ZIP. Tente novamente; seu álbum continua salvo.');
    } finally {
      setExportingKey(null);
    }
  };

  const runBatchPackRef = useRef(runBatchPack);
  runBatchPackRef.current = runBatchPack;

  // Handle confirmed Pix/Card album payment:
  // - If user is unlocking a current watermarked preview or just uploaded a fresh photo: generate immediately.
  // - If user already finished a previous paid album (repeat purchase): preserve old albums in Meus Álbuns
  //   and reset cleanly to the segment picker so they can pick a new segment without burning credits on the old photo.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPixApproved = (event: Event) => {
      refreshStudioCredits(true);
      const confirmation = (event as CustomEvent<{ albumId?: string; sessionId?: string }>).detail;
      if (!confirmation || confirmation.albumId !== activeAlbum?.id || confirmation.sessionId !== currentAlbumSessionId) return;
      setErrorMsg('');
      if (packProgress !== null || batchInFlightRef.current || singleInFlightRef.current || failedScenes.length) return;

      const currentResults = generatedResultsRef.current;
      const hasWatermarkedPreview = currentResults.some((art) => art.watermarked);
      const hasCompletedPaidResults = currentResults.some((art) => !art.watermarked);

      let b64 = uploadedBase64;
      let mime = uploadedMime || 'image/jpeg';
      let preview = uploadedPreview;

      if (!b64 && !hasCompletedPaidResults && !viewingSavedAlbumId) {
        const draft = loadOnboardingSession().albumDraft;
        const draftUrl = draft?.albumId === activeAlbum?.id && draft?.typeId === subject ? draft.uploadedImageDataUrl : undefined;
        if (draftUrl && draftUrl.startsWith('data:image/')) {
          const commaIdx = draftUrl.indexOf(',');
          if (commaIdx > 0) {
            b64 = draftUrl.slice(commaIdx + 1);
            const mimeMatch = /^data:([^;]+);base64,/.exec(draftUrl);
            mime = mimeMatch?.[1] || 'image/jpeg';
            preview = draftUrl;
            setUploadedBase64(b64);
            setUploadedMime(mime);
            setUploadedPreview(preview);
          }
        }
      }

      const nextAction = decidePostPaymentStudioAction({
        hasFreshUploadedPhoto: Boolean(b64),
        hasWatermarkedPreview,
        hasCompletedPaidResults,
        isViewingSavedAlbum: Boolean(viewingSavedAlbumId),
      });

      if (nextAction === 'reset_for_new_album') {
        setNewAlbumReadyNotice('Pagamento confirmado. Saldo atualizado! Seu álbum anterior continua salvo. Clique em Novo álbum quando desejar criar novamente.');
        return;
      }

      if (!b64) return;
      setNewAlbumReadyNotice('');
      onCommandReply?.(
        'Pagamento confirmado! Agora estamos preparando suas fotos. Você não precisa fazer mais nada.',
      );
      // Keep the preview until the server confirms available credits.
      void runBatchPackRef.current(b64, mime, preview, true);
    };
    window.addEventListener('clauthor:pix-album-approved', onPixApproved);
    return () => window.removeEventListener('clauthor:pix-album-approved', onPixApproved);
  }, [uploadedBase64, uploadedMime, uploadedPreview, packProgress, viewingSavedAlbumId, onCommandReply, activeAlbum?.id, currentAlbumSessionId, failedScenes.length]);

  const handleShareAllMobile = async () => {
    if (!allowAlbumExport()) return;
    if (generatedResults.length === 0) return;
    if (hasWatermarkedResults) {
      setErrorMsg(
        'Vamos verificar seu saldo antes de liberar o álbum.',
      );
      handleUnlockPreview();
      return;
    }
    if (typeof navigator.share !== 'function') {
      await handleDownloadAllArts();
      return;
    }
    setExportingKey('share-all');
    try {
      if (readyAlbumShare) {
        const res = await sharePreparedAlbumFiles({
          files: readyAlbumShare.files,
          title: activeAlbum?.title ?? 'Álbum Clauthor',
        });
        if (res.ok) {
          setPreparedAlbumShare(null);
          onCommandReply?.(`✅ ${res.message}`);
        } else if (res.unsupported) {
          setPreparedAlbumShare(null);
          await handleDownloadAllArts();
        } else if (!res.cancelled) {
          setErrorMsg(res.message);
        }
        return;
      }
      const items: Array<{ imageUrl: string; filename: string }> = [];
      for (const [index, art] of generatedResults.entries()) {
        const slug = art.scene.id.replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
        const formatted = await renderArtworkInFormat(art.imageUrl, outputFormat).catch(() => art.imageUrl);
        items.push({ imageUrl: formatted, filename: `${String(index + 1).padStart(2, '0')}-${slug}.png` });
      }
      const files = await prepareAlbumShareFiles(items);
      setPreparedAlbumShare({ artworks: generatedResults, format: outputFormat, files });
    } catch {
      setErrorMsg('Não foi possível preparar as fotos. Tente novamente ou baixe o álbum em ZIP.');
    } finally {
      setExportingKey(null);
    }
  };

  const selectedPackCount = selectedSceneIds.length || Math.min(filteredScenes.length, 15);
  const isPetMode = subject === 'pet';
  const darkroomDoneCount = darkroomSlots.filter((s) => s.status === 'done').length;
  const darkroomTotal = darkroomSlots.length;
  const progress = albumProgressLabel(darkroomDoneCount, darkroomTotal || packProgress?.total || 1, savingAlbumToHistory);
  const darkroomPercent = progress.percent;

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

  const activeSavedAlbumRecord = viewingSavedAlbumId
    ? savedAlbums.find((a) => a.id === viewingSavedAlbumId) ?? null
    : null;
  const isCurrentAlbumPaid = Boolean(
    generatedResults.length > 0 &&
      !hasWatermarkedResults &&
      (!activeSavedAlbumRecord || isAlbumPaidRecord(activeSavedAlbumRecord)),
  );
  const showTopPaymentCta = Boolean(
    !isBusy && !savingAlbumToHistory && !failedScenes.length && onOpenAlbumOffer &&
      studioCredits !== null && !creditsSyncError && !studioCredits.isAdmin &&
      !isCurrentAlbumPaid &&
      (!studioCredits.freePreviewAvailable || hasWatermarkedResults) &&
      (shouldShowPaymentPromptForAlbumView({
        isViewingPaidAlbum: isCurrentAlbumPaid,
        hasWatermarkedPreview: hasWatermarkedResults,
        photosRemaining: studioCredits?.photosRemaining ?? null,
        isAdmin: studioCredits?.isAdmin,
      }) ||
        (!isCurrentAlbumPaid && studioCredits?.photosRemaining === 0)),
  );

  // Derive the visible journey from the actual album state, not a timer or decorative step count.
  const focusStep = resolveAlbumFocusStep({
    hasPhoto: Boolean(uploadedBase64),
    photoNeedsReview: validatingPhoto || photoValidation?.status === 'blocked' || (photoValidation?.status === 'needs_confirmation' && !photoValidationConfirmed),
    generating: isBusy || darkroomSlots.length > 0,
    resultCount: generatedResults.length,
    target: guidedTarget,
  });
  const focusSteps: { label: string; target: GuidedTarget }[] = [
    { label: 'Cenários', target: 'gallery' },
    { label: 'Sua foto', target: 'upload' },
    { label: 'Criar', target: isBusy || darkroomSlots.length ? 'darkroom' : 'launch' },
    { label: 'Resultado', target: 'results' },
  ];
  const focusHint = focusStep === 0
    ? 'Escolha os cenários do seu álbum.'
    : focusStep === 1
      ? validatingPhoto ? 'Validando sua foto…' : photoValidation?.status === 'blocked' ? 'Confira o aviso e envie outra foto.' : photoValidation?.status === 'needs_confirmation' && !photoValidationConfirmed ? 'Confirme a foto antes de continuar.' : 'Envie uma foto para personalizar os cenários.'
      : focusStep === 2
        ? isBusy || darkroomSlots.length ? `Criando suas fotos · ${darkroomDoneCount}/${darkroomTotal || selectedPackCount}` : showTopPaymentCta ? 'Sem créditos. Libere o álbum para continuar.' : validatingPhoto ? 'Verificando sua foto…' : 'Confira o formato e gere sua prévia.'
        : hasWatermarkedResults ? 'Sua prévia está pronta. Veja o resultado e libere o álbum.' : failedScenes.length ? `${generatedResults.length} fotos prontas · ${failedScenes.length} pendentes.` : `${generatedResults.length} foto(s) pronta(s) · veja e baixe.`;

  const editorTargetArtwork = editorModalState.imageId
    ? generatedResults.find((item) => item.id === editorModalState.imageId) ?? null
    : null;
  const editorTargetItem: EditableAlbumImageItem | null = editorTargetArtwork
    ? (() => {
        const versions = getArtworkVersions(editorTargetArtwork);
        const varCount = getArtworkVariationCount(editorTargetArtwork);
        return {
          id: editorTargetArtwork.id,
          sceneId: editorTargetArtwork.scene.id,
          sceneTitle: editorTargetArtwork.scene.title,
          imageUrl: editorTargetArtwork.imageUrl,
          formatLabel: getStudioFormatSpec(editorTargetArtwork.format).label,
          watermarked: editorTargetArtwork.watermarked,
          variationCount: varCount,
          activeVersionId:
            editorTargetArtwork.activeVersionId || versions[versions.length - 1]?.id || `${editorTargetArtwork.id}_v0`,
          originalPrompt:
            editorTargetArtwork.originalPrompt ||
            editorTargetArtwork.scene.swapPrompt ||
            editorTargetArtwork.scene.alt ||
            editorTargetArtwork.scene.title,
          currentPrompt: editorTargetArtwork.currentPrompt,
          versions,
        };
      })()
    : null;

  return (
    <div className={`seas-studio ${embedded ? 'is-embedded' : ''} ${albumOnly && (isBusy || savingAlbumToHistory) ? 'is-album-processing' : ''}`} data-tour="studio-pack" data-album-stage={albumOnly ? guidedTarget ?? 'gallery' : undefined}>
      <PanelAlbumTour active={albumTourOpen} onClose={closeAlbumTour} />
      <AlbumImageEditorModal
        open={editorModalState.open && Boolean(editorTargetItem)}
        initialMode={editorModalState.mode}
        image={editorTargetItem}
        albumTitle={activeSavedAlbumRecord?.title ?? activeAlbum?.title ?? 'Álbum do Estúdio'}
        isPaidAlbum={isCurrentAlbumPaid}
        visualContext={resolvedAlbumVisualContext}
        availableCredits={studioCredits?.photosRemaining ?? 0}
        isAdmin={Boolean(studioCredits?.isAdmin)}
        onClose={() => setEditorModalState((prev) => ({ ...prev, open: false }))}
        onRegenerate={handleRegenerateSingleImage}
        onSelectVersion={handleSelectImageVersion}
        onOpenAddCredits={onOpenAlbumOffer ?? onOpenVideoCredits}
      />
      <div className={`seas-album-actions ${embedded ? 'is-focus-journey' : ''}`} data-album-tour="continue">
        {embedded && <>
          <div className="album-focus-title">
            <div><span>Seu álbum · Etapa {focusStep + 1} de 4</span><strong>{activeAlbum?.title ?? 'Estúdio de Álbuns'}</strong></div>
            {onBackHome && <button type="button" className="album-focus-back" onClick={onBackHome} aria-label="Voltar ao chat inicial" title="Voltar ao chat inicial"><ArrowLeft size={16} /></button>}
            <Button variant="ghost" size="sm" onClick={() => setAlbumTourOpen(true)}>Tour</Button>
          </div>
          {isBusy || savingAlbumToHistory ? (
            <div className="album-processing-status" role="status" aria-live="polite">
              <div className="album-processing-heading">
                <strong>{replacingArtId ? 'Atualizando sua foto…' : !darkroomTotal && packProgress ? 'Conferindo seus créditos…' : !darkroomTotal && retryingSceneId ? 'Criando a foto pendente…' : savingAlbumToHistory && !isBusy ? 'Salvando seu álbum…' : progress.title}</strong>
                {darkroomTotal > 0 && <span>{progress.count}/{darkroomTotal} prontas</span>}
              </div>
              {darkroomTotal > 0 ? <progress value={progress.count} max={darkroomTotal} aria-label="Fotos prontas" /> : <progress aria-label="Preparando álbum" />}
              <p>Mantenha esta aba aberta até terminar. Não feche nem atualize o navegador.</p>
              {darkroomTotal > 0 && <button type="button" className="album-processing-jump" onClick={() => guideTo('darkroom', true)}>Ver fotos <ArrowDown size={13}/></button>}
            </div>
          ) : <>
          <nav className="album-focus-progress" aria-label="Progresso do álbum">
            {focusSteps.map((step, i) => (
              <button key={step.label} type="button" aria-current={focusStep === i ? 'step' : undefined}
                disabled={i > focusStep || (isBusy && i < focusStep)}
                className={i === focusStep ? 'is-current' : i < focusStep ? 'is-done' : ''}
                onClick={() => guideTo(step.target, true)}>
                <span className="album-focus-dot">{i < focusStep ? <Check size={12} /> : i + 1}</span><span>{step.label}</span>
              </button>
            ))}
          </nav>
          <div className="album-focus-next">
            <span role="status">{focusHint}</span>
            {showTopPaymentCta && (focusStep === 2 || focusStep === 3)
              ? <Button size="sm" onClick={onOpenAlbumOffer} data-testid="top-unlock-album-btn">Liberar álbum</Button>
              : <button type="button" className="album-focus-next-btn" disabled={validatingPhoto} onClick={() => {
                  if (focusStep === 0) guideTo('format', true);
                  else if (focusStep === 1) {
                    if (guidedTarget === 'format') guideTo('upload', true);
                    else if (!uploadedBase64) { pendingActionRef.current = null; fileInputRef.current?.click(); }
                    else guideTo('upload', true);
                  } else if (focusStep === 2) handleTriggerFullPack();
                  else guideTo('results', true);
                }}>{focusStep === 0 ? 'Continuar' : focusStep === 1 ? guidedTarget === 'format' ? 'Enviar foto' : uploadedBase64 ? 'Conferir foto' : 'Escolher foto' : focusStep === 2 ? failedScenes.length ? 'Continuar pendentes' : studioCredits?.freePreviewAvailable && !hasWatermarkedResults ? 'Gerar prévia grátis' : 'Gerar álbum' : 'Ver fotos'} <ArrowDown size={13} /></button>}
          </div>
          </>}
        </>}
        {!embedded && <Button variant="ghost" size="sm" onClick={() => setAlbumTourOpen(true)}>Tour do álbum</Button>}
        {showTopPaymentCta && !embedded && (
          <Button size="sm" onClick={onOpenAlbumOffer} data-testid="top-unlock-album-btn">
            Liberar álbum
          </Button>
        )}
      </div>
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
      <div className="cl-studio-back-row" hidden={embedded}>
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
      <div className="seas-header" hidden={embedded}>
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

      {/* Prominent Top Bar: MEUS CRÉDITOS + MEUS ÁLBUNS + NOVO ÁLBUM */}
      <div
        className="mb-4 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-white"
        role="region"
        aria-label="Meus Créditos e Meus Álbuns"
        data-testid="studio-credits-bar"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Zap size={16} />
            </span>
            <div>
              <p className="text-xs font-bold tracking-wide text-white" data-testid="studio-credits-balance">
                {studioCredits
                  ? studioCredits.isAdmin
                    ? 'MEUS CRÉDITOS: Ilimitado (Admin)'
                    : `MEUS CRÉDITOS: ${studioCredits.photosRemaining}`
                  : creditsSyncError
                    ? 'MEUS CRÉDITOS: erro ao sincronizar'
                    : 'MEUS CRÉDITOS: …'}
              </p>
              <p className="text-[11px] text-white/60">
                {studioCredits?.isAdmin
                  ? 'Acesso administrativo ativo · 1 crédito = 1 foto gerada'
                  : studioCredits?.freePreviewAvailable
                    ? '1ª prévia grátis disponível · envie sua foto e clique em gerar para testar'
                    : studioCredits && studioCredits.photosRemaining > 0
                      ? `${studioCredits.photosRemaining} ${studioCredits.photosRemaining === 1 ? 'foto disponível' : 'fotos disponíveis'} · saldo sincronizado automaticamente`
                      : studioCredits
                        ? 'Saldo zerado — adicione créditos para gerar novos álbuns'
                        : creditsSyncError
                          ? 'Não foi possível ler seu saldo agora. Clique em Atualizar saldo.'
                          : 'Sincronizando saldo com o servidor…'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => refreshStudioCredits(true)}
              disabled={creditsRefreshing}
              title="Atualizar saldo de créditos"
              aria-label="Atualizar saldo de créditos"
              data-testid="refresh-credits-btn"
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-white/80 transition-colors hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw size={11} className={creditsRefreshing ? 'animate-spin' : ''} />
              {creditsSyncError ? 'Atualizar saldo' : ''}
            </button>
            {(generatedResults.length > 0 || Boolean(uploadedBase64) || Boolean(viewingSavedAlbumId)) && (
              <button
                type="button"
                onClick={handleStartNewAlbum}
                disabled={isBusy}
                data-testid="top-new-album-btn"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-bold text-black transition-colors hover:bg-white/90 disabled:opacity-50"
              >
                <Plus size={13} />
                + NOVO ÁLBUM
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowMyAlbums(!showMyAlbums);
                if (!showMyAlbums) refreshMyAlbums();
                else if (openAlbumsRequest) onCloseAlbumHistory?.();
              }}
              data-testid="toggle-my-albums-btn"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                showMyAlbums
                  ? 'border-white/40 bg-white/15 text-white'
                  : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
              }`}
            >
              <FolderOpen size={12} />
              MEUS ÁLBUNS ({savedAlbums.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreditsHistory((v) => {
                  const next = !v;
                  if (next) refreshStudioCredits();
                  return next;
                });
              }}
              data-testid="toggle-credits-history-btn"
              className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                showCreditsHistory
                  ? 'border-white/40 bg-white/15 text-white'
                  : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/10'
              }`}
            >
              {showCreditsHistory ? 'Ocultar extrato' : 'Meus Créditos'}
            </button>
            {studioCredits && !studioCredits.isAdmin && onOpenAlbumOffer && !failedScenes.length && !isBusy && (
              <button
                type="button"
                onClick={onOpenAlbumOffer}
                className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
              >
                {studioCredits.photosRemaining === 0 ? 'Comprar créditos' : '+ Recarregar'}
              </button>
            )}
          </div>
        </div>

        {showCreditsHistory && studioCredits && (
          <div className="mt-3 border-t border-white/10 pt-3" data-testid="credits-history-panel">
            <div className="mb-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                <span className="block text-[10px] uppercase tracking-wider text-white/50">Saldo atual</span>
                <strong className="text-sm font-bold text-emerald-400">
                  {studioCredits.isAdmin ? 'Ilimitado' : `${studioCredits.photosRemaining}`}
                </strong>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                <span className="block text-[10px] uppercase tracking-wider text-white/50">Adicionados</span>
                <strong className="text-sm font-bold text-white">
                  {studioCredits.totalAddedPhotos}
                </strong>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                <span className="block text-[10px] uppercase tracking-wider text-white/50">Utilizados</span>
                <strong className="text-sm font-bold text-white/80">
                  {studioCredits.totalUsedPhotos}
                </strong>
              </div>
            </div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-white/75">Movimentações recentes</span>
              {onOpenVideoCredits && (
                <button
                  type="button"
                  onClick={onOpenVideoCredits}
                  className="text-[11px] font-medium text-emerald-300 underline-offset-2 hover:underline"
                >
                  Abrir Minha Conta →
                </button>
              )}
            </div>
            {studioCredits.history.length === 0 ? (
              <p className="text-xs text-white/55">Nenhuma recarga ou geração registrada ainda.</p>
            ) : (
              <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {studioCredits.history.map((item) => {
                  const formattedDate = (() => {
                    const d = new Date(item.createdAt);
                    return Number.isNaN(d.getTime())
                      ? ''
                      : d.toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                  })();
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-white/85">{item.label}</span>
                        {formattedDate && (
                          <span className="block text-[10px] text-white/45">{formattedDate}</span>
                        )}
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[11px] font-semibold ${
                          item.kind === 'purchase'
                            ? 'text-emerald-400'
                            : item.kind === 'refund'
                              ? 'text-sky-300'
                              : 'text-white/65'
                        }`}
                      >
                        {item.deltaPhotos > 0 ? `+${item.deltaPhotos}` : item.deltaPhotos} foto
                        {Math.abs(item.deltaPhotos) === 1 ? '' : 's'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Retry notice if history save failed */}
      {albumSaveError && (
        <div
          role="alert"
          data-testid="album-save-error-banner"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-950/40 px-4 py-2.5 text-xs text-amber-100"
        >
          <span>{albumSaveError}</span>
          {lastPersistParamsRef.current && (
            <button
              type="button"
              disabled={savingAlbumToHistory}
              onClick={() => {
                if (lastPersistParamsRef.current) {
                  void persistAlbumToHistory(lastPersistParamsRef.current);
                }
              }}
              className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-black hover:bg-white/90 disabled:opacity-50"
            >
              {savingAlbumToHistory ? 'Salvando…' : 'Tentar salvar novamente'}
            </button>
          )}
        </div>
      )}

      {/* Quick shortcut to saved album history when returning with empty stage */}
      {savedAlbums.length > 0 && !showMyAlbums && generatedResults.length === 0 && (
        <div
          data-testid="saved-albums-shortcut"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs text-white/85"
        >
          <span className="inline-flex items-center gap-2">
            <FolderOpen size={14} className="text-emerald-400" />
            <span>
              Você tem <strong>{savedAlbums.length}</strong>{' '}
              {savedAlbums.length === 1 ? 'álbum salvo' : 'álbuns salvos'} · Último:{' '}
              <strong>{savedAlbums[0].productName}</strong>
            </span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleViewSavedAlbum(savedAlbums[0])}
              className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-black hover:bg-white/90"
            >
              Abrir último
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMyAlbums(true);
                refreshMyAlbums();
              }}
              className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-medium text-white/85 hover:bg-white/10"
            >
              Ver todos
            </button>
          </div>
        </div>
      )}

      {/* MEUS ÁLBUNS (30-day persistent album history) */}
      {showMyAlbums && (
        <div ref={albumsHistoryRef} className="cl-projects-anchor">
          {(isBusy || exportNotice) && <p role="status" className="album-export-notice">{exportNotice || 'Seu álbum continua sendo criado. Volte ao resultado para acompanhar as fotos.'}</p>}
          <MyAlbumsHistory
            albums={savedAlbums}
            loading={loadingSavedAlbums}
            loadError={savedAlbumsError}
            onRetry={refreshMyAlbums}
            activeViewingAlbumId={viewingSavedAlbumId}
            downloadingAlbumId={downloadingSavedAlbumId}
            deletingAlbumId={deletingSavedAlbumId}
            onViewAlbum={handleViewSavedAlbum}
            onDownloadAlbum={(album) => void handleDownloadSavedAlbum(album)}
            onDeleteAlbum={(album) => void handleDeleteSavedAlbum(album)}
            onStartNewAlbum={handleStartNewAlbum}
            startingDisabled={isBusy || savingAlbumToHistory || Boolean(albumSaveError)}
          />
        </div>
      )}

      {/* Visual Photo Validation Feedback (runs before consuming credits) */}
      {validatingPhoto && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs text-white/85"
        >
          <LoaderCircle size={14} className="animate-spin" />
          Validando compatibilidade da foto com o álbum escolhido…
        </div>
      )}

      {!validatingPhoto && photoValidation?.status === 'blocked' && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-red-400/40 bg-red-950/50 p-4 text-xs text-white"
        >
          <p className="font-semibold text-red-200">{photoValidation.title}</p>
          <p className="mt-1 text-white/80">{photoValidation.message}</p>
          {photoValidation.suggestion && (
            <p className="mt-1 text-white/70">{photoValidation.suggestion}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-black hover:bg-white/90"
            >
              Enviar outra foto
            </button>
          </div>
        </div>
      )}

      {!validatingPhoto &&
        photoValidation?.status === 'needs_confirmation' &&
        !photoValidationConfirmed && (
          <div
            role="status"
            className="mb-4 rounded-2xl border border-amber-400/40 bg-amber-950/40 p-4 text-xs text-white"
          >
            <p className="font-semibold text-amber-200">{photoValidation.title}</p>
            <p className="mt-1 text-white/80">{photoValidation.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setPhotoValidationConfirmed(true);
                  setErrorMsg('');
                }}
                className="rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-black hover:bg-white/90"
              >
                Confirmar e continuar
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-full border border-white/25 px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10"
              >
                Trocar foto
              </button>
            </div>
          </div>
        )}

      {/* Confirmation banner when starting or buying a fresh album of another segment */}
      {newAlbumReadyNotice && (
        <div
          role="status"
          data-testid="new-album-ready-notice"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/45 px-4 py-2.5 text-xs text-emerald-100"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />
            <span>{newAlbumReadyNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNewAlbumReadyNotice('')}
            aria-label="Fechar aviso"
            className="rounded-full p-1 text-emerald-200/75 hover:bg-white/10 hover:text-white"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Dynamic Album Picker — synced live with Admin */}
          <div ref={albumBarRef} className="seas-album-bar" role="tablist" aria-label="Selecionar álbum pronto">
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
                    if (batchInFlightRef.current || singleInFlightRef.current || regenInFlightRef.current.size || pendingSavesRef.current) return;
                    userSelectedAlbumRef.current = true;
                    clearPhotoIfIncompatible(album.subjectType);
                    setSelectedAlbumId(album.id);
                    setSubject(album.subjectType);
                    setPetFilter('all');
                    setSelectedSceneIds([]);
                    guideTo('gallery', true);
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
                  <h3>Escolha seus cenários</h3>
                  <span className="seas-showcase-sub">
                    Toque na foto para selecionar. Amplie para ver todos os detalhes.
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
                        ...(albumScenes.some((s) => s.subjectType === 'familia')
                          ? [{ id: 'familia' as const, label: `Casal / Família (${albumScenes.filter((s) => s.subjectType === 'familia').length})` }]
                          : []),
                        { id: 'all', label: `Todos (${albumScenes.length})` },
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
                          if (f.id !== 'all') {
                            clearPhotoIfIncompatible(f.id);
                            setSubject(f.id);
                            userEditedSelectionRef.current = false;
                            setSelectedSceneIds([]);
                          }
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
                        tabIndex={0}
                        role="group"
                        aria-label={`${albumSceneDisplayTitle(scene.title, idx)} · ${isPicked ? 'Selecionada' : 'Não selecionada'}`}
                        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleSceneInPack(scene.id); } }}
                        onClick={() => toggleSceneInPack(scene.id)}
                      >
                        <div className="seas-showcase-img-wrap">
                          <img src={scene.src} alt={albumSceneDisplayTitle(scene.title, idx) === scene.title ? scene.alt : albumSceneDisplayTitle(scene.title, idx)} loading={idx < 4 ? 'eager' : 'lazy'} decoding="async" onError={(event) => { event.currentTarget.dataset.imageUnavailable = 'true'; }} onLoad={(event) => { delete event.currentTarget.dataset.imageUnavailable; }} /><span className="album-image-unavailable" role="status">Imagem indisponível</span>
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
                            aria-label={`Ampliar referência ${albumSceneDisplayTitle(scene.title, idx)}`}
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
                          <strong>{albumSceneDisplayTitle(scene.title, idx)}</strong>
                          <span>{petCompatibilityLabel(scene) ?? scene.seasonTag}</span>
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
                    guideTo('format', true);
                  }}
                >
                  {uploadedBase64
                    ? 'Continuar para o formato'
                    : `Continuar com ${selectedPackCount} fotos`}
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
                aria-label={`Prévia de referência: ${albumSceneDisplayTitle(refScene.title, safeRefIdx)}`}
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
                      <strong>{albumSceneDisplayTitle(refScene.title, safeRefIdx)}</strong>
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
                      disabled={!pickScopedStudioAlbum(albums, opt.id, activeAlbum && scopeStudioAlbums([activeAlbum], 'general').length === 0 ? 'christmas' : 'general')}
                      onClick={() => {
                        if (batchInFlightRef.current || singleInFlightRef.current || regenInFlightRef.current.size || pendingSavesRef.current) return;
                        const currentScope = activeAlbum && scopeStudioAlbums([activeAlbum], 'general').length === 0 ? 'christmas' : 'general';
                        const targetAlbum = pickScopedStudioAlbum(albums, opt.id, currentScope);
                        if (!targetAlbum) return;
                        clearPhotoIfIncompatible(opt.id);
                        setSubject(opt.id);
                        setSelectedAlbumId(targetAlbum.id);
                        if (opt.id !== 'pet') setNatalFilter(opt.id);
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
              data-album-tour="photo"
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
                          setUploadedMime('image/jpeg');
                          setUploadedName('');
                          setUploadedForCategory(null);
                          setPhotoValidation(null);
                          setPhotoValidationConfirmed(false);
                          setErrorMsg('');
                          if (fileInputRef.current) fileInputRef.current.value = '';
                          clearStudioAlbumDraft();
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
                      : subject === 'produto'
                        ? 'PNG, JPG ou WebP · Produto e rótulo como referência'
                        : 'PNG, JPG ou WebP · Rosto visível, foto nítida e sem filtro'}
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
                    {studioCredits && (
                      <>
                        {' · '}
                        <b className="text-emerald-300">
                          {studioCredits.isAdmin
                            ? 'MEUS CRÉDITOS: Ilimitado'
                            : `MEUS CRÉDITOS: ${studioCredits.photosRemaining}`}
                        </b>
                      </>
                    )}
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
                    key="pause-pack-btn"
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    disabled={!batchStartedAt}
                    onClick={() => {
                      if (window.confirm('Interromper as próximas fotos? As já geradas serão preservadas.')) abortPackRef.current = true;
                    }}
                  >
                    <SquareStop size={13} /> Interromper lote
                  </button>
                ) : (
                  <button
                    key="generate-pack-btn"
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm seas-pack-cta"
                    disabled={isBusy || validatingPhoto || albumScenes.length === 0 || Boolean(initialAlbumId && !handoffCatalogReady)}
                    onClick={handleTriggerFullPack}
                    data-testid="generate-album-cta"
                  >
                    <IconFrame size={13} />
                    {albumPrimaryAction({
                      hasPhoto: Boolean(uploadedBase64),
                      hasPreview: hasWatermarkedResults,
                      photosRemaining: studioCredits?.isAdmin ? null : studioCredits?.photosRemaining ?? null,
                      freePreviewAvailable: Boolean(studioCredits?.freePreviewAvailable),
                      busy: false,
                    }) === 'checkout'
                      ? 'Liberar álbum'
                      : uploadedBase64
                        ? studioCredits?.freePreviewAvailable && !hasWatermarkedResults
                          ? 'Gerar 1ª prévia grátis'
                          : `Gerar Álbum (${selectedPackCount} cenários)`
                        : studioCredits?.freePreviewAvailable
                          ? 'Enviar foto e ver 1ª prévia grátis'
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
                  <div>
                    <strong>{darkroomDoneCount} de {darkroomTotal} {darkroomTotal === 1 ? 'foto pronta' : 'fotos prontas'}</strong>
                    <span>{darkroomDoneCount === darkroomTotal ? 'Finalizando o salvamento…' : 'Você já pode conferir as fotos prontas. Aguarde para baixar.'}</span>
                    {!embedded && <span>Mantenha esta aba aberta. Não feche nem atualize o navegador.</span>}
                  </div>
                </div>
                {packProgress && (
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    disabled={!batchStartedAt}
                    onClick={() => {
                      if (window.confirm('Interromper as próximas fotos? As já geradas serão preservadas.')) abortPackRef.current = true;
                    }}
                  >
                    <SquareStop size={13} /> Interromper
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
                        if (albumOnly) openLightboxAt(foundIdx, 1);
                        else { setGalleryView('cinema'); guideTo('results', true); }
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
                              percent={0}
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

          {errorMsg && !isBusy && <div className="ms-chat-error" role="alert">{errorMsg}</div>}
          {exportNotice && !generatedResults.length && <p role="status" className="album-export-notice">{exportNotice}</p>}

          {failedScenes.length > 0 && darkroomSlots.length === 0 && (
            <section ref={failedScenesRef}
              style={{
                border: '1px solid rgba(245, 158, 11, 0.35)',
                background: 'rgba(245, 158, 11, 0.08)',
                borderRadius: 14,
                padding: '14px 16px',
                marginBottom: 14,
              }}
              aria-live="polite"
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <div>
                  <strong style={{ fontSize: 13, display: 'block' }}>
                    {failedScenes.length} imagem(ns) não puderam ser concluídas
                  </strong>
                  <span style={{ fontSize: 12, color: 'var(--text-2)' }}>
                    As fotos prontas foram preservadas. Continue apenas as pendentes, sem comprar outro álbum.
                  </span>
                </div>
                <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={creditsRefreshing || isBusy} onClick={() => refreshStudioCredits(true)}>Atualizar saldo</button>
                {!failedScenes.some(item => !item.canRetry) && <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={Boolean(retryingSceneId) || !uploadedBase64 || savingAlbumToHistory} onClick={() => void handleRetryFailedScene()}>Continuar fotos pendentes</button>}
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {failedScenes.map((item) => {
                  const isRetrying = retryingSceneId === item.scene.id;
                  return (
                    <div
                      key={item.scene.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 10,
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>{item.scene.title}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-2)' }}>{item.error}</div>
                      </div>
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        disabled={Boolean(retryingSceneId) || !uploadedBase64 || failedScenes.some(f => !f.canRetry) || savingAlbumToHistory}
                        onClick={() => void handleRetryFailedScene(item)}
                      >
                        {isRetrying ? (
                          <>
                            <LoaderCircle size={13} className="ms-spinner" /> Tentando…
                          </>
                        ) : (
                          item.canRetry ? 'Continuar esta foto' : 'Conferir com suporte'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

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
                {(isBusy || savingAlbumToHistory || exportNotice) && <div role="status" className="album-export-notice">{exportNotice || 'Estamos preparando todas as fotos. Você poderá baixar ou compartilhar quando o álbum estiver salvo.'}</div>}
                <div className="seas-results-head">
                  <div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                      <span className="seas-step-label" style={{ margin: 0 }}>
                        {isBusy || savingAlbumToHistory ? 'PROCESSANDO' : 'GALERIA'} · {generatedResults.length} FOTO{generatedResults.length > 1 ? 'S' : ''}
                      </span>
                      {isCurrentAlbumPaid && (
                        <span
                          data-testid="album-already-paid-badge"
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                        >
                          <CheckCircle2 size={11} /> Álbum já pago
                        </span>
                      )}
                    </div>
                    <h3>Seu álbum em alta resolução</h3>
                    <span>
                      {savingAlbumToHistory
                        ? 'Salvando álbum automaticamente em Meus Álbuns…'
                        : albumSavedNotice || 'Compare Antes/Depois no palco interativo, edite/refaça fotos individuais ou baixe todas juntas em .ZIP.'}
                    </span>
                  </div>
                  <div className="seas-results-toolbar">
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      onClick={handleStartNewAlbum}
                      disabled={isBusy}
                      data-testid="results-new-album-btn"
                      style={{
                        background: '#ffffff',
                        color: '#09090b',
                        border: 'none',
                        fontWeight: 700,
                      }}
                    >
                      <Plus size={13} /> + NOVO ÁLBUM
                    </button>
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
                      onClick={() => openLightboxAt(safeIdx, 1)}
                    >
                      <ZoomIn size={13} /> Zoom em tela cheia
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
                            onExpand={() => openLightboxAt(safeIdx, 1)}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => openLightboxAt(safeIdx, 1)}
                            aria-label="Abrir imagem em alta qualidade com zoom até 4x"
                            title="Clique para abrir em tela cheia e dar zoom até 4x no rosto"
                            style={{
                              position: 'relative',
                              display: 'block',
                              width: '100%',
                              padding: 0,
                              border: '1px solid rgba(255,255,255,0.2)',
                              borderRadius: 20,
                              overflow: 'hidden',
                              background: '#050507',
                              cursor: 'zoom-in',
                              boxShadow:
                                '0 0 0 1px rgba(255,255,255,0.08) inset, 0 0 36px -12px rgba(255,255,255,0.22)',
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
                                maxHeight: '68vh',
                                objectFit: 'contain',
                                background: '#050507',
                              }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                top: 12,
                                left: 12,
                                padding: '4px 10px',
                                borderRadius: 999,
                                fontSize: 10.5,
                                fontWeight: 600,
                                letterSpacing: '0.06em',
                                background: 'rgba(5,5,7,0.82)',
                                border: '1px solid rgba(255,255,255,0.18)',
                                color: '#ffffff',
                                backdropFilter: 'blur(8px)',
                              }}
                            >
                              2K · {focusedSpec.width}×{focusedSpec.height}
                            </span>
                            <span
                              style={{
                                position: 'absolute',
                                bottom: 12,
                                right: 12,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '6px 12px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 600,
                                background: 'rgba(255,255,255,0.94)',
                                color: '#09090b',
                                boxShadow: '0 8px 20px rgba(0,0,0,0.45)',
                              }}
                            >
                              <ZoomIn size={12} /> Zoom até 4x
                            </span>
                          </button>
                        )}

                        {focusedArt.watermarked && (
                          <div
                            style={{
                              marginTop: 12,
                              padding: '14px 16px',
                              borderRadius: 16,
                              background: '#0d0d11',
                              border: '1px solid rgba(255,255,255,0.22)',
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 12,
                            }}
                          >
                            <div style={{ minWidth: 200, flex: '1 1 220px' }}>
                              <div style={{ fontSize: 13, fontWeight: 600, color: '#ffffff' }}>
                                Continue seu álbum em 2K sem marca d&apos;água
                              </div>
                              <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.62)', marginTop: 3 }}>
                                {studioCredits && studioCredits.photosRemaining > 0 ? `Você tem ${studioCredits.photosRemaining} crédito(s) disponível(is).` : 'Verificaremos seu saldo antes de solicitar pagamento.'}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="ds-btn ds-btn-primary ds-btn-sm"
                              onClick={handleUnlockPreview}
                              style={{
                                background: '#ffffff',
                                color: '#09090b',
                                border: 'none',
                                padding: '9px 16px',
                                borderRadius: 999,
                                fontWeight: 700,
                                fontSize: 12,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <Sparkles size={13} /> Continuar com meu saldo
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
                            className={`seas-fmt-dl-btn ${showBeforeAfter ? 'is-primary' : ''}`}
                            onClick={() => setShowBeforeAfter((v) => !v)}
                            aria-pressed={showBeforeAfter}
                            title={showBeforeAfter ? 'Mostrar foto final' : 'Comparar Antes / Depois'}
                          >
                            <SlidersHorizontal size={12} />
                            Antes / Depois
                          </button>
                          <button
                            type="button"
                            className="seas-cinema-arrow"
                            onClick={() => openLightboxAt(safeIdx, 2)}
                            aria-label="Dar zoom no rosto em tela cheia"
                            title="Ampliar 2x–4x no rosto"
                          >
                            <ZoomIn size={14} />
                          </button>
                        </div>
                      </div>

                      {/* RIGHT PANEL — Clean 2-Color Focused Action Card (Zero Clutter) */}
                      <div className="seas-cinema-meta">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span className="seas-cinema-badge">
                            Foto {String(safeIdx + 1).padStart(2, '0')} · {focusedSpec.shortLabel}
                          </span>
                          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>
                            {focusedSpec.width}×{focusedSpec.height}
                          </span>
                        </div>
                        <h4 style={{ margin: '6px 0 0' }}>{focusedArt.scene.title}</h4>

                        {/* 3-Tab Minimalist Segmented Control */}
                        <div className="seas-action-tabs" role="tablist" aria-label="Ações da foto">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={resultActionTab === 'download'}
                            className={resultActionTab === 'download' ? 'is-active' : ''}
                            onClick={() => setResultActionTab('download')}
                          >
                            Baixar
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={resultActionTab === 'video'}
                            className={resultActionTab === 'video' ? 'is-active' : ''}
                            onClick={() => setResultActionTab('video')}
                          >
                            Animar vídeo
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={resultActionTab === 'more'}
                            className={resultActionTab === 'more' ? 'is-active' : ''}
                            onClick={() => setResultActionTab('more')}
                          >
                            Legenda &amp; Mais
                          </button>
                        </div>

                        {/* TAB 1: DOWNLOAD & SHARE (Essential actions only) */}
                        {resultActionTab === 'download' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 4 }}>
                            <div className="seas-cinema-downloads-block">
                              <span className="seas-step-label">FORMATO DE EXPORTAÇÃO</span>
                              <div className="seas-result-format-downloads" role="tablist" aria-label="Formato">
                                {STUDIO_OUTPUT_FORMATS.map((fmt) => (
                                  <button
                                    key={`preview-${fmt.id}`}
                                    type="button"
                                    role="tab"
                                    aria-selected={activeStageFormat === fmt.id}
                                    className={`seas-fmt-dl-btn ${activeStageFormat === fmt.id ? 'is-primary' : ''}`}
                                    onClick={() => setStagePreviewFormat(fmt.id)}
                                  >
                                    {fmt.shortLabel} · {fmt.ratioLabel}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Primary Single White CTA */}
                            <button
                              type="button"
                              className="ds-btn ds-btn-primary"
                              style={{
                                width: '100%',
                                justifyContent: 'center',
                                background: '#ffffff',
                                color: '#09090b',
                                border: 'none',
                                height: 42,
                                fontWeight: 700,
                              }}
                              disabled={exportingKey === `${focusedArt.id}-${activeStageFormat}`}
                              onClick={() => void handleDownloadFormatted(focusedArt, activeStageFormat)}
                            >
                              {exportingKey === `${focusedArt.id}-${activeStageFormat}` ? (
                                <>
                                  <LoaderCircle size={14} className="ms-spinner" /> Exportando PNG HD…
                                </>
                              ) : (
                                <>
                                  <Download size={14} /> Baixar em HD ({focusedSpec.shortLabel})
                                </>
                              )}
                            </button>

                            {/* Secondary Functional Row */}
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                                gap: 8,
                              }}
                            >
                              {!focusedArt.watermarked && (
                                <button
                                  type="button"
                                  className="ds-btn ds-btn-secondary ds-btn-sm"
                                  style={{ justifyContent: 'center' }}
                                  disabled={exportingKey === `share-${focusedArt.id}`}
                                  onClick={() => void handleSharePhoto(focusedArt)}
                                >
                                  {exportingKey === `share-${focusedArt.id}` ? (
                                    <LoaderCircle size={12} className="ms-spinner" />
                                  ) : (
                                    <Share2 size={12} />
                                  )}
                                  {preparedPhotoShare?.id === focusedArt.id && preparedPhotoShare.url === focusedArt.imageUrl ? 'Compartilhar agora' : 'Compartilhar foto'}
                                </button>
                              )}

                              <button
                                type="button"
                                className="ds-btn ds-btn-secondary ds-btn-sm"
                                style={{ justifyContent: 'center' }}
                                onClick={() => openLightboxAt(safeIdx, 2)}
                              >
                                <ZoomIn size={12} /> Zoom 4x no rosto
                              </button>

                              {(() => {
                                const varState = getImageVariationState(getArtworkVariationCount(focusedArt));
                                const isRegenHere = replacingArtId === focusedArt.id;
                                return (
                                  <>
                                    <button
                                      type="button"
                                      data-testid="cinema-edit-image-btn"
                                      className="ds-btn ds-btn-secondary ds-btn-sm"
                                      style={{ justifyContent: 'center' }}
                                      disabled={isBusy || replacingArtId !== null}
                                      onClick={() => openImageEditorModal(focusedArt, 'edit')}
                                      title="Editar prompt, comparar versões e ver histórico desta imagem (0 créditos)"
                                    >
                                      <Pencil size={12} /> Editar imagem
                                    </button>

                                    <button
                                      type="button"
                                      data-testid="cinema-regen-image-btn"
                                      className="ds-btn ds-btn-secondary ds-btn-sm"
                                      style={{ justifyContent: 'center' }}
                                      disabled={
                                        isBusy ||
                                        replacingArtId !== null ||
                                        generatingReplacement ||
                                        varState.limitReached
                                      }
                                      onClick={() => openImageEditorModal(focusedArt, 'regenerate')}
                                      title={
                                        varState.limitReached
                                          ? VARIATION_LIMIT_MESSAGE
                                          : `Refazer somente esta imagem (${varState.nextVariationLabel})`
                                      }
                                    >
                                      {isRegenHere ? (
                                        <>
                                          <LoaderCircle size={12} className="ms-spinner" /> Refazendo…
                                        </>
                                      ) : (
                                        <>
                                          <RefreshCw size={12} /> Refazer imagem
                                        </>
                                      )}
                                    </button>

                                    <div
                                      style={{
                                        gridColumn: '1 / -1',
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 6,
                                        padding: '6px 10px',
                                        borderRadius: 10,
                                        border: varState.limitReached
                                          ? '1px solid rgba(251, 191, 36, 0.35)'
                                          : '1px solid rgba(255, 255, 255, 0.12)',
                                        background: varState.limitReached
                                          ? 'rgba(245, 158, 11, 0.12)'
                                          : 'rgba(255, 255, 255, 0.03)',
                                        fontSize: 11,
                                      }}
                                      data-testid="cinema-variation-status"
                                    >
                                      <span style={{ fontWeight: 600, color: varState.limitReached ? '#fde68a' : '#e4e4e7' }}>
                                        {varState.currentCounterLabel} · {varState.statusLabel}
                                      </span>
                                      {varState.limitReached ? (
                                        <span style={{ color: '#fef3c7' }}>{VARIATION_LIMIT_MESSAGE}</span>
                                      ) : (
                                        <span style={{ color: 'rgba(255,255,255,0.6)' }}>
                                          Próxima: {varState.nextVariationLabel} (1 crédito)
                                        </span>
                                      )}
                                    </div>
                                  </>
                                );
                              })()}

                              <button
                                type="button"
                                className="ds-btn ds-btn-secondary ds-btn-sm"
                                style={{ justifyContent: 'center', color: 'rgba(255,255,255,0.78)' }}
                                disabled={replacingArtId === focusedArt.id || generatingReplacement}
                                onClick={() => handleDeleteArtwork(focusedArt)}
                                title="Excluir esta foto do álbum (não entra no .ZIP)"
                              >
                                <Trash2 size={12} /> Excluir foto
                              </button>
                            </div>
                          </div>
                        )}

                        {/* TAB 2: ANIMATED VIDEO (Free 9:16 + AI Motion) */}
                        {resultActionTab === 'video' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
                            {!focusedArt.watermarked && (
                              <div
                                style={{
                                  border: '1px solid rgba(255, 255, 255, 0.1)',
                                  background: 'rgba(255, 255, 255, 0.02)',
                                  borderRadius: 14,
                                  padding: 14,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                  <span className="seas-step-label" style={{ margin: 0, color: '#ffffff' }}>
                                    REELS ANIMADO · GRÁTIS
                                  </span>
                                  <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>0 créditos</span>
                                </div>

                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                                  {(
                                    [
                                      { id: 'snow-gold', label: 'Neve + Brilhos' },
                                      { id: 'gold-bokeh', label: 'Só Brilhos' },
                                      { id: 'snow-only', label: 'Só Neve' },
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

                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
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
                                        <Film size={13} /> Animar esta foto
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
                                          <LoaderCircle size={13} className="ms-spinner" /> Montando ({freeReelProgress}%)…
                                        </>
                                      ) : (
                                        <>
                                          <Film size={13} /> Vídeo do Álbum ({generatedResults.filter((r) => !r.watermarked).length} fotos)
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
                                      style={{ width: '100%', maxHeight: 280, borderRadius: 10, background: '#000' }}
                                    />
                                    <a
                                      href={freeReelResult.url}
                                      download={`clauthor-natal-animado.${freeReelResult.extension}`}
                                      className="ds-btn ds-btn-primary ds-btn-sm"
                                      style={{ justifyContent: 'center' }}
                                    >
                                      <Download size={12} /> Baixar vídeo (.{freeReelResult.extension.toUpperCase()})
                                    </a>
                                  </div>
                                )}
                              </div>
                            )}

                            <div
                              style={{
                                border: '1px solid rgba(255, 255, 255, 0.1)',
                                background: 'rgba(255, 255, 255, 0.02)',
                                borderRadius: 14,
                                padding: 14,
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                <span className="seas-step-label" style={{ margin: 0, color: '#ffffff' }}>
                                  VÍDEO IA CINEMATOGRÁFICO
                                </span>
                                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>
                                  {videoCredits.isAdmin
                                    ? 'Admin · livre'
                                    : videoCredits.loaded
                                      ? `${videoCredits.credits} créditos`
                                      : '…'}
                                </span>
                              </div>

                              <div className="seas-result-format-downloads" style={{ marginTop: 10, marginBottom: 10 }}>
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

                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="ds-btn ds-btn-primary ds-btn-sm"
                                  disabled={animatingArtId !== null}
                                  onClick={() => void handleAnimateArtwork(focusedArt)}
                                >
                                  {animatingArtId === focusedArt.id ? (
                                    <>
                                      <LoaderCircle size={13} className="ms-spinner" /> Animando…
                                    </>
                                  ) : (
                                    <>
                                      <Video size={13} /> Gerar vídeo ({ALBUM_VIDEO_CREDITS_COST} créditos)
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
                                <div style={{ marginTop: 8, fontSize: 11.5, color: 'rgba(255,255,255,0.85)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                                  <span>{videoError}</span>
                                  {videoNeedsCredits && onOpenVideoCredits && (
                                    <button
                                      type="button"
                                      className="ds-btn ds-btn-primary ds-btn-sm"
                                      style={{ alignSelf: 'flex-start' }}
                                      onClick={onOpenVideoCredits}
                                    >
                                      <Video size={12} /> Adicionar Créditos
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
                                      maxHeight: 280,
                                      borderRadius: 10,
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
                                    <Download size={12} /> Baixar vídeo (.MP4)
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* TAB 3: CAPTION & REFERRAL */}
                        {resultActionTab === 'more' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
                            <div
                              style={{
                                border: '1px solid rgba(255, 255, 255, 0.1)',
                                background: 'rgba(255, 255, 255, 0.02)',
                                borderRadius: 14,
                                padding: 14,
                              }}
                            >
                              <span className="seas-step-label" style={{ margin: 0, color: '#ffffff' }}>
                                LEGENDA PRONTA PARA POSTAR
                              </span>
                              <p style={{ margin: '8px 0 12px', fontSize: 12, lineHeight: 1.55, color: 'rgba(255,255,255,0.72)' }}>
                                {buildReadyCaption(focusedArt.scene.title, focusedArt.category, activeStageFormat)}
                              </p>
                              <button
                                type="button"
                                className="ds-btn ds-btn-primary ds-btn-sm"
                                onClick={() => {
                                  const caption = buildReadyCaption(focusedArt.scene.title, focusedArt.category, activeStageFormat);
                                  navigator.clipboard?.writeText(caption).catch(() => {});
                                  setCopiedId(focusedArt.id);
                                  setTimeout(() => setCopiedId((cur) => (cur === focusedArt.id ? null : cur)), 2500);
                                }}
                              >
                                {copiedId === focusedArt.id ? (
                                  <>
                                    <Check size={12} /> Legenda copiada
                                  </>
                                ) : (
                                  <>
                                    <Copy size={12} /> Copiar legenda
                                  </>
                                )}
                              </button>
                            </div>

                            <ViralReferralCard compact />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Responsive 15-Photo Contact Sheet Grid (3 cols mobile · 5 cols desktop) */}
                    {(generatedResults.length > 1 || deletedSceneIds.length > 0) && (
                      <>
                        <div className="seas-filmstrip-header" style={{ flexWrap: 'wrap' }}>
                          <span>
                            <strong>Todas as {generatedResults.length} foto{generatedResults.length > 1 ? 's' : ''} do álbum</strong> · toque para visualizar ou ampliar até 4x
                          </span>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            {deletedSceneIds.length > 0 && remainingExtraReplacements > 0 && findNextUnusedScene() && (
                              <button
                                type="button"
                                className="ds-btn ds-btn-primary ds-btn-sm"
                                style={{
                                  background: '#ffffff',
                                  color: '#09090b',
                                  border: 'none',
                                  fontWeight: 700,
                                  borderRadius: 999,
                                  padding: '6px 13px',
                                }}
                                disabled={isBusy || replacingArtId !== null || generatingReplacement}
                                onClick={() => void handleGenerateReplacementScene()}
                              >
                                {generatingReplacement ? (
                                  <>
                                    <LoaderCircle size={12} className="ms-spinner" /> Gerando substituta…
                                  </>
                                ) : (
                                  <>
                                    <Plus size={12} /> Gerar foto substituta ({remainingExtraReplacements}/{MAX_EXTRA_REPLACEMENTS})
                                  </>
                                )}
                              </button>
                            )}
                            <span>{String(safeIdx + 1).padStart(2, '0')} / {String(generatedResults.length).padStart(2, '0')}</span>
                          </div>
                        </div>
                        {generatedResults.length > 1 && (
                          <div className="seas-filmstrip" role="listbox" aria-label="Todas as fotos geradas do álbum">
                            {generatedResults.map((item, idx) => (
                              <div
                                key={item.id}
                                role="option"
                                tabIndex={0}
                                aria-selected={idx === safeIdx}
                                className={`seas-filmstrip-item ${idx === safeIdx ? 'is-active' : ''}`}
                                onClick={() => {
                                  setActiveResultIdx(idx);
                                  setStagePreviewFormat(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setActiveResultIdx(idx);
                                    setStagePreviewFormat(null);
                                  }
                                }}
                              >
                                <img src={item.imageUrl} alt={item.scene.title} loading="lazy" />
                                <span>{String(idx + 1).padStart(2, '0')}</span>
                                <button
                                  type="button"
                                  className="seas-filmstrip-zoom"
                                  aria-label={`Dar zoom na foto ${idx + 1}`}
                                  title="Abrir com zoom até 4x"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveResultIdx(idx);
                                    openLightboxAt(idx, 2);
                                  }}
                                >
                                  <ZoomIn size={12} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="seas-results-grid">
                    {generatedResults.map((res, idx) => {
                      const varState = getImageVariationState(getArtworkVariationCount(res));
                      const isRegenHere = replacingArtId === res.id;
                      return (
                        <div key={res.id} className={`seas-result-card ${albumOnly ? 'is-simple-album-card' : ''}`} data-testid={`grid-image-card-${res.id}`}>
                          {albumOnly ? <>
                            <button type="button" className="album-result-photo" onClick={() => { setActiveResultIdx(idx); openLightboxAt(idx, 1); }} aria-label={`Abrir foto ${idx + 1}`}>
                              <img src={res.imageUrl} alt={res.scene.title} loading="lazy"/><span>{String(idx + 1).padStart(2, '0')}</span><ZoomIn size={16}/>
                            </button>
                            <div className="album-result-quick-actions">
                              <button type="button" onClick={() => void handleDownloadFormatted(res, res.format)}><Download size={15}/>{res.watermarked ? 'Liberar' : 'Baixar'}</button>
                              {!res.watermarked && <button type="button" data-testid={`grid-edit-btn-${res.id}`} onClick={() => openImageEditorModal(res, 'edit')}><Pencil size={15}/>Editar</button>}
                            </div>
                          </> : <>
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
                              openLightboxAt(idx, 1);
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
                                  openLightboxAt(idx, 2);
                                }}
                                aria-label="Ampliar e dar zoom no rosto"
                                title="Abrir com zoom até 4x"
                              >
                                <ZoomIn size={12} />
                              </button>
                            </div>
                            <div
                              data-testid={`grid-variation-badge-${res.id}`}
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 4,
                                fontSize: 10.5,
                                padding: '4px 8px',
                                borderRadius: 8,
                                border: varState.limitReached
                                  ? '1px solid rgba(251, 191, 36, 0.35)'
                                  : '1px solid rgba(255, 255, 255, 0.1)',
                                background: varState.limitReached
                                  ? 'rgba(245, 158, 11, 0.12)'
                                  : 'rgba(255, 255, 255, 0.03)',
                                color: varState.limitReached ? '#fde68a' : 'rgba(255,255,255,0.75)',
                                marginBottom: 6,
                              }}
                            >
                              <span>{varState.currentCounterLabel}</span>
                              <span>{varState.statusLabel}</span>
                            </div>
                            {varState.limitReached && (
                              <p
                                style={{
                                  margin: '0 0 6px',
                                  fontSize: 10.5,
                                  color: '#fde68a',
                                }}
                              >
                                {VARIATION_LIMIT_MESSAGE}
                              </p>
                            )}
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
                                data-testid={`grid-edit-btn-${res.id}`}
                                className="ds-btn ds-btn-secondary ds-btn-sm"
                                disabled={isBusy || replacingArtId !== null}
                                onClick={() => {
                                  setActiveResultIdx(idx);
                                  openImageEditorModal(res, 'edit');
                                }}
                              >
                                <Pencil size={12} /> Editar imagem
                              </button>
                              <button
                                type="button"
                                data-testid={`grid-regen-btn-${res.id}`}
                                className="ds-btn ds-btn-ghost ds-btn-sm"
                                disabled={
                                  isBusy ||
                                  replacingArtId !== null ||
                                  generatingReplacement ||
                                  varState.limitReached
                                }
                                title={varState.limitReached ? VARIATION_LIMIT_MESSAGE : `Refazer imagem (${varState.nextVariationLabel})`}
                                onClick={() => {
                                  setActiveResultIdx(idx);
                                  openImageEditorModal(res, 'regenerate');
                                }}
                              >
                                {isRegenHere ? (
                                  <LoaderCircle size={12} className="ms-spinner" />
                                ) : (
                                  <RefreshCw size={12} />
                                )}
                                {isRegenHere ? 'Refazendo…' : 'Refazer imagem'}
                              </button>
                              <button
                                type="button"
                                className="ds-btn ds-btn-ghost ds-btn-sm"
                                disabled={isRegenHere || generatingReplacement}
                                onClick={() => handleDeleteArtwork(res)}
                                title="Excluir esta foto do álbum"
                              >
                                <Trash2 size={12} /> Excluir
                              </button>
                            </div>
                          </div>
                          </>}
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
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      disabled={isBusy}
                      onClick={handleStartNewAlbum}
                      data-testid="footer-new-album-btn"
                      style={{
                        background: '#ffffff',
                        color: '#09090b',
                        border: 'none',
                        fontWeight: 700,
                      }}
                    >
                      <Plus size={14} /> + NOVO ÁLBUM
                    </button>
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
                          : readyAlbumShare
                            ? `Compartilhar agora · ${generatedResults.length} fotos`
                            : `Preparar ${generatedResults.length} fotos para compartilhar`}
                      </button>
                    )}
                    {readyAlbumShare && !hasWatermarkedResults && <p role="status" className="text-sm">Fotos prontas. Toque em Compartilhar agora e escolha onde salvar ou enviar.</p>}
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
                          ? 'Liberar álbum · Ver preço'
                          : `Baixar todas (.ZIP · ${generatedResults.length})`}
                    </button>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Fullscreen 4x Optical Deep-Zoom Lightbox — inspect face & details up close on desktop & mobile */}
          {lightboxIdx !== null && generatedResults.length > 0 && (() => {
            const safeLbIdx = Math.max(0, Math.min(lightboxIdx, generatedResults.length - 1));
            const currentLbArt = generatedResults[safeLbIdx];
            const lbFormat = stagePreviewFormat ?? currentLbArt.format;
            const lbSpec = getStudioFormatSpec(lbFormat);
            const hasMany = generatedResults.length > 1;
            const applyZoom = (nextZoom: number) => {
              const clamped = Math.max(1, Math.min(4, Number(nextZoom.toFixed(1))));
              setLightboxZoom(clamped);
              if (clamped <= 1) {
                setLightboxPan({ x: 0, y: 0 });
              } else {
                const maxPan = Math.round((clamped - 1) * 280);
                setLightboxPan((prev) => ({
                  x: Math.max(-maxPan, Math.min(maxPan, prev.x)),
                  y: Math.max(-maxPan, Math.min(maxPan, prev.y)),
                }));
              }
            };
            const closeLightbox = () => {
              setLightboxZoom(1);
              setLightboxPan({ x: 0, y: 0 });
              setLightboxIdx(null);
            };
            const goPrev = () => {
              const nextIdx = (safeLbIdx - 1 + generatedResults.length) % generatedResults.length;
              setActiveResultIdx(nextIdx);
              openLightboxAt(nextIdx, 1);
            };
            const goNext = () => {
              const nextIdx = (safeLbIdx + 1) % generatedResults.length;
              setActiveResultIdx(nextIdx);
              openLightboxAt(nextIdx, 1);
            };

            return (
              <div
                className="seas-lightbox-overlay"
                role="dialog"
                aria-modal="true"
                aria-label={currentLbArt.scene.title}
                onClick={closeLightbox}
                onTouchStart={(e) => {
                  if (lightboxZoom > 1) return;
                  lightboxTouchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (lightboxZoom > 1) return;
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
                      {String(safeLbIdx + 1).padStart(2, '0')} / {String(generatedResults.length).padStart(2, '0')} · 2K {lbSpec.width}×{lbSpec.height}
                    </span>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <div className="seas-lightbox-zoom-bar" role="group" aria-label="Controle de zoom até 4x">
                        <button
                          type="button"
                          className="seas-lightbox-zoom-btn"
                          disabled={lightboxZoom <= 1}
                          onClick={() => applyZoom(lightboxZoom - 0.5)}
                          aria-label="Diminuir zoom"
                          title="Diminuir zoom (-)"
                        >
                          <ZoomOut size={14} />
                        </button>
                        {[1, 2, 3, 4].map((level) => (
                          <button
                            key={level}
                            type="button"
                            className={`seas-lightbox-zoom-btn ${Math.round(lightboxZoom) === level ? 'is-active' : ''}`}
                            onClick={() => applyZoom(level)}
                            aria-pressed={Math.round(lightboxZoom) === level}
                          >
                            {level}x
                          </button>
                        ))}
                        <button
                          type="button"
                          className="seas-lightbox-zoom-btn"
                          disabled={lightboxZoom >= 4}
                          onClick={() => applyZoom(lightboxZoom + 0.5)}
                          aria-label="Aumentar zoom"
                          title="Aumentar zoom (+)"
                        >
                          <ZoomIn size={14} />
                        </button>
                      </div>

                      <button
                        type="button"
                        className="seas-lightbox-close"
                        onClick={closeLightbox}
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
                        onClick={goPrev}
                        aria-label="Foto anterior"
                      >
                        <ChevronLeft size={22} />
                      </button>
                    )}

                    <div
                      className="seas-lightbox-frame"
                      onContextMenu={currentLbArt.watermarked ? (e) => e.preventDefault() : undefined}
                      onWheel={(e) => {
                        e.preventDefault();
                        const delta = e.deltaY < 0 ? 0.5 : -0.5;
                        applyZoom(lightboxZoom + delta);
                      }}
                      onPointerDown={(e) => {
                        if (lightboxZoom <= 1) {
                          lightboxDragRef.current = {
                            active: false,
                            startX: e.clientX,
                            startY: e.clientY,
                            originX: 0,
                            originY: 0,
                            moved: false,
                          };
                          return;
                        }
                        e.currentTarget.setPointerCapture(e.pointerId);
                        lightboxDragRef.current = {
                          active: true,
                          startX: e.clientX,
                          startY: e.clientY,
                          originX: lightboxPan.x,
                          originY: lightboxPan.y,
                          moved: false,
                        };
                      }}
                      onPointerMove={(e) => {
                        const drag = lightboxDragRef.current;
                        if (!drag.active || lightboxZoom <= 1) return;
                        const dx = e.clientX - drag.startX;
                        const dy = e.clientY - drag.startY;
                        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
                          drag.moved = true;
                        }
                        const maxPan = Math.round((lightboxZoom - 1) * 280);
                        setLightboxPan({
                          x: Math.max(-maxPan, Math.min(maxPan, drag.originX + dx)),
                          y: Math.max(-maxPan, Math.min(maxPan, drag.originY + dy)),
                        });
                      }}
                      onPointerUp={(e) => {
                        const drag = lightboxDragRef.current;
                        if (drag.active && e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                        drag.active = false;
                      }}
                      onPointerCancel={() => {
                        lightboxDragRef.current.active = false;
                      }}
                      style={{
                        touchAction: lightboxZoom > 1 ? 'none' : 'pan-y',
                        cursor: lightboxZoom > 1 ? 'grab' : 'zoom-in',
                      }}
                    >
                      <img
                        src={currentLbArt.imageUrl}
                        alt={currentLbArt.scene.title}
                        decoding="sync"
                        className="seas-lightbox-img"
                        draggable={false}
                        onClick={() => {
                          if (lightboxDragRef.current.moved) {
                            lightboxDragRef.current.moved = false;
                            return;
                          }
                          if (lightboxZoom < 2) applyZoom(2);
                          else if (lightboxZoom < 3) applyZoom(3);
                          else if (lightboxZoom < 4) applyZoom(4);
                          else applyZoom(1);
                        }}
                        title={
                          lightboxZoom > 1
                            ? 'Arraste para ver o rosto de perto · clique para avançar o zoom'
                            : 'Clique para dar zoom de perto (2x, 3x, 4x)'
                        }
                        style={{
                          transform: `translate3d(${lightboxPan.x}px, ${lightboxPan.y}px, 0) scale(${lightboxZoom})`,
                          transition: lightboxDragRef.current.active
                            ? 'none'
                            : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </div>

                    {hasMany && (
                      <button
                        type="button"
                        className="seas-lightbox-nav is-next"
                        onClick={goNext}
                        aria-label="Próxima foto"
                      >
                        <ChevronRight size={22} />
                      </button>
                    )}
                  </div>

                  {exportNotice && <p role="status" className="album-export-notice">{exportNotice}</p>}
                  <div className="seas-lightbox-bar">
                    <div>
                      <strong>{currentLbArt.scene.title}</strong>
                      <span style={{ display: 'block', fontSize: 11.5, color: 'rgba(255,255,255,0.65)', marginTop: 2 }}>
                        {lightboxZoom > 1
                          ? `Zoom ${lightboxZoom}x ativo · arraste a foto para inspecionar rosto, olhos e detalhes`
                          : currentLbArt.watermarked
                            ? 'Clique na foto ou use 2x–4x para ver o rosto de perto · Prévia protegida'
                            : 'Clique na foto ou use 2x–4x para ver o rosto de perto · Setas ← → para navegar'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      style={{
                        background: '#ffffff',
                        color: '#09090b',
                        border: 'none',
                        fontWeight: 700,
                      }}
                      onClick={() => void handleDownloadFormatted(currentLbArt, lbFormat)}
                    >
                      <Download size={13} />{' '}
                      {currentLbArt.watermarked
                        ? 'Liberar fotos · Ver preço'
                        : `Baixar em HD (${lbSpec.shortLabel})`}
                    </button>
                    {!currentLbArt.watermarked && <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={Boolean(exportingKey)} onClick={() => void handleSharePhoto(currentLbArt)}>
                      <Share2 size={15}/>{preparedPhotoShare?.id === currentLbArt.id && preparedPhotoShare.url === currentLbArt.imageUrl ? 'Compartilhar agora' : 'Compartilhar'}
                    </button>}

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
                            setActiveResultIdx(idx);
                            openLightboxAt(idx, 1);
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
                      ...(albumScenes.some((s) => s.subjectType === 'familia')
                        ? [
                            {
                              id: 'familia' as const,
                              label: `Casal / Família (${albumScenes.filter((s) => s.subjectType === 'familia').length})`,
                            },
                          ]
                        : []),
                      { id: 'all', label: `Todos (${albumScenes.length})` },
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
                        if (f.id !== 'all') {
                          clearPhotoIfIncompatible(f.id);
                          setSubject(f.id);
                        }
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
              {filteredScenes.map((scene, idx) => {
                const displayTitle = albumSceneDisplayTitle(scene.title, idx);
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
                      aria-label={inPack ? `Desmarcar ${displayTitle}` : `Selecionar ${displayTitle}`}
                    >
                      <img src={scene.src} alt={displayTitle} loading="lazy" onError={(event) => { event.currentTarget.dataset.imageUnavailable = 'true'; }} onLoad={(event) => { delete event.currentTarget.dataset.imageUnavailable; }} />
                      <span className="album-image-unavailable">Imagem indisponível</span>
                      <span className="seas-scene-tag">{scene.seasonTag}</span>
                      <button
                        type="button"
                        className={`seas-pack-check ${inPack ? 'is-checked' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSceneInPack(scene.id);
                        }}
                        aria-label={inPack ? `Remover ${displayTitle} do lote` : `Incluir ${displayTitle} no lote`}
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
                      <strong>{displayTitle}</strong>
                      {displayTitle === scene.title && <p>{scene.alt}</p>}
                      {scene.subjectType === 'pet' && <p className="font-medium">{petCompatibilityLabel(scene)}</p>}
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
                  disabled={isBusy || validatingPhoto}
                  onClick={handleTriggerFullPack}
                >
                  <IconFrame size={13} />
                  {albumPrimaryAction({
                    hasPhoto: Boolean(uploadedBase64),
                    hasPreview: hasWatermarkedResults,
                    photosRemaining: studioCredits?.isAdmin ? null : studioCredits?.photosRemaining ?? null,
                    freePreviewAvailable: Boolean(studioCredits?.freePreviewAvailable),
                    busy: isBusy || validatingPhoto,
                  }) === 'checkout'
                    ? 'Liberar álbum'
                    : uploadedBase64
                      ? studioCredits?.freePreviewAvailable && !hasWatermarkedResults
                        ? 'Gerar 1ª prévia grátis'
                        : `Gerar ${selectedSceneIds.length} escolhidos`
                      : studioCredits?.freePreviewAvailable
                        ? 'Enviar foto e ver 1ª prévia grátis'
                        : `Enviar foto e gerar ${selectedSceneIds.length} escolhidos`}
                </button>
              </div>
            )}
          </section>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  Coins,
  ImageIcon,
  Images,
  Info,
  LayoutDashboard,
  Lock,
  Search,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { IconPrecisionStar, IconUploadTray } from "@/components/studio/studio-icons";
import { QuickAccountModal } from "@/components/auth/quick-account-modal";
import { UnifiedStudioChat } from "@/components/studio/unified-studio-chat";
import { useRouter } from "@/lib/next-compat/navigation";
import { supabase } from "@/lib/supabase";
import {
  createCompactPreviewDataUrl,
  mapStudioTypeToAlbumId,
  saveStudioAlbumDraft,
} from "@/lib/onboarding/unified-session";
import {
  CAMPAIGN_ACTIONS,
  CAMPAIGN_STYLES,
  CAMPAIGN_TYPES,
  CAMPAIGN_THEMES,
  DEMO_CONFIG,
  DEMO_MODE,
  DEMO_PRODUCTS,
  EMPTY_DRAFT,
  IMAGE_COUNT_OPTIONS,
  PRODUCT_CATEGORIES,
  type CampaignActionId,
  type CampaignDraft,
  type CampaignStyle,
  type UploadedImage,
  type VideoSelection,
  formatBRL,
  buildGeneratedImages,
} from "@/lib/studio-campaign";
import { StudioResult } from "@/components/studio/studio-result";
import { StudioConcept } from "@/components/studio/studio-concept";
import { GLOBAL_PLANS, SINGLE_ALBUM_OFFER } from "@/lib/billing/pricing-catalog";
import { cn } from "@/lib/utils";

type Stage = "config" | "result" | "checkout";
type WizardStep = "campaign" | "action" | "upload" | "theme" | "settings";

const STEPS: { id: WizardStep; label: string }[] = [
  { id: "campaign", label: "Campanha" },
  { id: "action", label: "Ação" },
  { id: "upload", label: "Imagem" },
  { id: "theme", label: "Tema" },
  { id: "settings", label: "Ajustes" },
];

const ACCEPTED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

const FIELD_CLASS =
  "w-full rounded-xl border border-white/12 bg-white/[0.03] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none transition-colors duration-200 focus:border-white/35 focus:bg-white/[0.05]";

const PRIMARY_BUTTON_CLASS =
  "inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#070708] transition-all duration-200 hover:-translate-y-px hover:bg-zinc-200 active:translate-y-0 disabled:pointer-events-none disabled:opacity-35 disabled:hover:translate-y-0";

const SECONDARY_BUTTON_CLASS =
  "inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/14 bg-white/[0.02] px-6 py-3.5 text-sm font-medium text-zinc-200 transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.06] sm:w-auto";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isProcessable(file: File): boolean {
  return ACCEPTED_TYPES.includes(file.type) && file.size <= DEMO_CONFIG.maxUploadMb * 1024 * 1024;
}

function SectionLabel({ step, title, hint }: { step: string; title: string; hint?: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-500">{step}</p>
      <h3 className="mt-2 font-[family-name:var(--font-sora)] text-xl font-semibold tracking-tight text-white sm:text-2xl">
        {title}
      </h3>
      {hint ? <p className="mt-2 text-sm leading-relaxed text-zinc-400">{hint}</p> : null}
    </div>
  );
}

function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
    >
      {children}
    </motion.div>
  );
}

function WatermarkOverlay({ label = "PRÉVIA" }: { label?: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-8 overflow-hidden bg-black/25 p-4">
      {Array.from({ length: 12 }).map((_, i) => (
        <span
          key={i}
          className="-rotate-[24deg] text-[11px] font-bold uppercase tracking-[0.3em] text-white/45 sm:text-xs"
        >
          {label}
        </span>
      ))}
    </div>
  );
}

function BlurOverlay() {
  return <div className="pointer-events-none absolute inset-0 z-10 bg-black/45 backdrop-blur-md" />;
}

function SectionCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-white/10 bg-[#111]/80 p-5 shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)] sm:p-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

function UploadBox({
  label,
  image,
  onPick,
  onRemove,
  acceptCamera,
}: {
  label: string;
  image: UploadedImage | null;
  onPick: (file: File) => void;
  onRemove: () => void;
  acceptCamera?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      if (!isProcessable(file)) {
        setError(`Use JPG, PNG ou WEBP de até ${DEMO_CONFIG.maxUploadMb} MB.`);
        return;
      }
      setError(null);
      onPick(file);
    },
    [onPick],
  );

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {acceptCamera ? (
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      ) : null}

      {image ? (
        <div className="flex flex-col gap-4 rounded-3xl border border-[#E5484D]/30 bg-[#E5484D]/[0.06] p-4 sm:flex-row sm:items-center">
          <img
            src={image.url}
            alt={`Referência: ${image.name}`}
            className="h-24 w-full rounded-2xl object-cover sm:h-20 sm:w-20"
          />
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[#E5484D]/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#FCA5A5]">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Referência recebida
            </p>
            <p className="mt-1.5 truncate text-sm font-medium text-white">{image.name}</p>
            <p className="text-xs text-zinc-400">
              {image.mimeType.replace("image/", "").toUpperCase()} · {formatBytes(image.sizeBytes)}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10"
            >
              Trocar
            </button>
            <button
              type="button"
              onClick={() => {
                onRemove();
                setError(null);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-white/10 px-4 py-2 text-xs font-medium text-zinc-400 transition-colors hover:border-[#E5484D]/40 hover:text-[#FCA5A5]"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Remover
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-6 text-center transition-colors duration-200 sm:p-8",
            dragging
              ? "border-white/50 bg-white/[0.06]"
              : "border-white/15 bg-white/[0.02] hover:border-white/30",
          )}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-zinc-200">
            <IconUploadTray size={20} strokeWidth={1.4} />
          </span>
          <p className="text-sm font-medium text-white">{label}</p>
          <p className="max-w-xs text-xs leading-relaxed text-zinc-400">
            Envie uma imagem nítida para preservar melhor os detalhes. JPG, PNG ou WEBP até{" "}
            {DEMO_CONFIG.maxUploadMb} MB.
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#070708] transition-colors hover:bg-zinc-200"
            >
              Enviar imagem
            </button>
            {acceptCamera ? (
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Abrir câmera
              </button>
            ) : null}
          </div>
        </div>
      )}
      {error ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-[#FCA5A5]">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ThumbStrip({
  images,
  onRemove,
  onAdd,
  max,
}: {
  images: UploadedImage[];
  onRemove: (id: string) => void;
  onAdd: (file: File) => void;
  max: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPTED_TYPES.join(",")}
      multiple
      className="hidden"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        files.forEach((file) => {
          if (isProcessable(file)) onAdd(file);
        });
        e.target.value = "";
      }}
    />
  );
  if (images.length === 0 && max > 0) {
    return (
      <>
        {fileInput}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-[#E5484D]/40 hover:text-white"
        >
          <Images className="h-3.5 w-3.5" aria-hidden="true" />
          Adicionar até {max} imagens de apoio
        </button>
      </>
    );
  }
  return (
    <div className="mt-1">
      {fileInput}
      <div className="flex flex-wrap items-center gap-2">
        {images.map((img) => (
          <div key={img.id} className="group relative">
            <img
              src={img.url}
              alt={`Referência complementar: ${img.name}`}
              className="h-14 w-14 rounded-xl object-cover"
            />
            <button
              type="button"
              onClick={() => onRemove(img.id)}
              aria-label={`Remover ${img.name}`}
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-[#0A0A0B] text-zinc-300 transition-colors hover:text-[#FCA5A5]"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ))}
        {images.length < max ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex h-14 w-14 items-center justify-center rounded-xl border border-dashed border-white/20 text-zinc-400 transition-colors hover:border-white/40 hover:text-white"
            aria-label="Adicionar imagens de apoio"
          >
            <IconUploadTray size={16} strokeWidth={1.5} />
          </button>
        ) : null}
      </div>
      <p className="mt-2 text-xs text-zinc-500">
        {images.length} de {max} imagens de apoio
      </p>
    </div>
  );
}

function ConsentCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition-colors hover:border-white/20">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-[#E5484D]"
      />
      <span className="text-sm leading-relaxed text-zinc-200">{label}</span>
    </label>
  );
}

function Stepper({ current, onJump }: { current: WizardStep; onJump: (step: WizardStep) => void }) {
  const currentIndex = STEPS.findIndex((s) => s.id === current);
  return (
    <ol className="grid grid-cols-5 gap-1 sm:gap-2">
      {STEPS.map((step, i) => {
        const done = i < currentIndex;
        const active = i === currentIndex;
        const clickable = done || i === currentIndex;
        return (
          <li key={step.id} className="min-w-0">
            <button
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onJump(step.id)}
              aria-current={active ? "step" : undefined}
              className={cn(
                "flex w-full min-w-0 flex-col items-center gap-1.5 rounded-xl px-0.5 py-2 text-[10px] font-medium tracking-tight transition-colors duration-200 sm:flex-row sm:justify-center sm:gap-2 sm:px-3 sm:text-xs sm:tracking-normal",
                active
                  ? "bg-white/[0.08] text-white"
                  : done
                    ? "text-zinc-300 hover:bg-white/[0.04]"
                    : "text-zinc-500",
                !clickable && "cursor-default",
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                  active
                    ? "bg-white text-[#070708]"
                    : done
                      ? "bg-white/15 text-white"
                      : "bg-white/[0.06] text-zinc-500",
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
              </span>
              <span className="max-w-full truncate">{step.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function StepperConnector({ current }: { current: WizardStep }) {
  const currentIndex = STEPS.findIndex((s) => s.id === current);
  return (
    <div className="mt-3 h-px w-full overflow-hidden rounded-full bg-white/10">
      <div
        className="h-full rounded-full bg-white transition-all duration-500"
        style={{ width: `${((currentIndex + 1) / STEPS.length) * 100}%` }}
      />
    </div>
  );
}

function getTheme(themeId: string | null) {
  return CAMPAIGN_THEMES.find((t) => t.id === themeId) ?? null;
}
function getType(typeId: string | null) {
  return CAMPAIGN_TYPES.find((t) => t.id === typeId) ?? null;
}

export function StudioCreator() {
  const [stage, setStage] = useState<Stage>("config");
  const [videoSelection, setVideoSelection] = useState<VideoSelection | null>(null);
  const [step, setStep] = useState<WizardStep>("upload");
  const [draft, setDraft] = useState<CampaignDraft>(() => ({
    ...EMPTY_DRAFT,
    typeId: CAMPAIGN_TYPES[0]?.id ?? null,
    actionId: CAMPAIGN_ACTIONS[0]?.id ?? null,
    themeId: CAMPAIGN_THEMES[0]?.id ?? null,
    consentGiven: true,
  }));
  const [productSearch, setProductSearch] = useState("");
  const [productCategory, setProductCategory] = useState<string>("Todas");

  // Identification

  const [previewIndex, setPreviewIndex] = useState(0);
  const creatorRef = useRef<HTMLDivElement>(null);
  const stepAnchorRef = useRef<HTMLDivElement>(null);

  const type = getType(draft.typeId);
  const theme = getTheme(draft.themeId);
  const needsRef =
    !type ||
    !type.showProductSelector ||
    draft.productNotRegistered ||
    (!!draft.productId && draft.productId !== null);
  const action = CAMPAIGN_ACTIONS.find((a) => a.id === draft.actionId) ?? null;

  const consentOk =
    !type?.showChildConsent && !type?.showPersonFields && !type?.showPetFields
      ? true
      : draft.consentGiven;

  const stepDone: Record<WizardStep, boolean> = {
    campaign: !!draft.typeId,
    action: !!draft.actionId,
    upload: !!draft.mainRef || (!!draft.productId && !draft.productNotRegistered),
    theme: !!draft.themeId,
    settings: !!draft.themeId,
  };

  const canProceed = stepDone[step];
  const pieceCount = buildGeneratedImages(draft).length;

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return DEMO_PRODUCTS.filter((p) => {
      const matchesCategory = productCategory === "Todas" || p.category === productCategory;
      const matchesQuery =
        !q || p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [productSearch, productCategory]);

  const scrollToStep = useCallback(() => {
    stepAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const goToStep = useCallback(
    (next: WizardStep) => {
      setStep(next);
      requestAnimationFrame(scrollToStep);
    },
    [scrollToStep],
  );

  const router = useRouter();
  const [quickAuthOpen, setQuickAuthOpen] = useState(false);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | undefined>(undefined);
  const [capturedPrompt, setCapturedPrompt] = useState("");

  const resolvedAlbumId = mapStudioTypeToAlbumId(draft.typeId);
  const albumContextLabel = theme?.name
    ? `${theme.name}${type?.title ? ` · ${type.title}` : ""}`
    : "Álbum de Natal";

  const persistCurrentAlbumDraft = useCallback(
    (nextStage: Stage = stage) => {
      saveStudioAlbumDraft({
        albumId: resolvedAlbumId,
        stage: nextStage,
        step,
        typeId: draft.typeId,
        actionId: draft.actionId,
        themeId: draft.themeId,
        themeName: theme?.name,
        typeTitle: type?.title,
        imageCount: draft.imageCount,
        prompt: capturedPrompt || undefined,
        uploadedImageDataUrl: uploadedDataUrl,
        uploadedImageName: draft.mainRef?.name,
        generatedImages: theme?.demoImages?.slice(0, 6).map((url, idx) => ({
          id: `preview-${idx + 1}`,
          title: `${theme.name} #${idx + 1}`,
          url,
        })),
      });
    },
    [
      stage,
      resolvedAlbumId,
      step,
      draft.typeId,
      draft.actionId,
      draft.themeId,
      draft.imageCount,
      draft.mainRef?.name,
      theme,
      type?.title,
      capturedPrompt,
      uploadedDataUrl,
    ],
  );

  useEffect(() => {
    if (!draft.typeId && !draft.mainRef && !draft.themeId && !capturedPrompt) return;
    persistCurrentAlbumDraft(stage);
  }, [draft.typeId, draft.mainRef, draft.themeId, capturedPrompt, stage, persistCurrentAlbumDraft]);

  const handleSaveAndContinue = useCallback(async () => {
    persistCurrentAlbumDraft(stage);
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        router.push(`/space?view=studio&album=${encodeURIComponent(resolvedAlbumId)}&from=album`);
        return;
      }
    } catch {
      /* open modal */
    }
    setQuickAuthOpen(true);
  }, [persistCurrentAlbumDraft, stage, router, resolvedAlbumId]);

  const handleQuickAuthSuccess = useCallback(() => {
    persistCurrentAlbumDraft(stage);
    setQuickAuthOpen(false);
    router.push(`/space?view=studio&album=${encodeURIComponent(resolvedAlbumId)}&from=album`);
  }, [persistCurrentAlbumDraft, stage, router, resolvedAlbumId]);

  const handlePickFile = (file: File) => {
    const url = URL.createObjectURL(file);
    setDraft((prev) => ({
      ...prev,
      mainRef: {
        id: `ref-${Date.now()}`,
        file,
        url,
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type,
      },
    }));
    void createCompactPreviewDataUrl(file).then((dataUrl) => {
      if (dataUrl) setUploadedDataUrl(dataUrl);
    });
  };

  const goToStage = (next: Stage) => {
    setStage(next);
    persistCurrentAlbumDraft(next);
    requestAnimationFrame(() =>
      creatorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  const openResult = () => goToStage("result");

  const sharedOverlays = (
    <>
      <QuickAccountModal
        open={quickAuthOpen}
        source="album"
        albumLabel={albumContextLabel}
        onClose={() => setQuickAuthOpen(false)}
        onSuccess={handleQuickAuthSuccess}
      />
      <UnifiedStudioChat
        albumContextLabel={albumContextLabel}
        currentStepLabel={
          stage === "result"
            ? "Prévia pronta"
            : stage === "checkout"
              ? "Salvar álbum"
              : STEPS.find((s) => s.id === step)?.label
        }
        onPromptCaptured={(text) => setCapturedPrompt(text)}
        onRequestSaveAccount={() => void handleSaveAndContinue()}
      />
    </>
  );

  if (stage === "result") {
    return (
      <section
        id="criar"
        ref={creatorRef}
        className="relative scroll-mt-20 overflow-hidden border-y border-white/10 bg-[#0D0D0F] py-16 sm:py-20"
      >
        <div className="pointer-events-none absolute -left-32 top-10 h-[400px] w-[400px] rounded-full bg-[#7C1D1F]/20 blur-[120px]" />
        <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
          <StudioResult
            draft={draft}
            initialSelection={videoSelection}
            onEdit={() => {
              setVideoSelection(null);
              goToStage("config");
            }}
            onUpgrade={(selection) => {
              setVideoSelection(selection);
              void handleSaveAndContinue();
            }}
          />
          <div className="mt-8 flex flex-col items-center justify-center gap-3 rounded-3xl border border-white/10 bg-white/[0.03] p-6 text-center sm:flex-row sm:justify-between sm:text-left">
            <div>
              <p className="text-base font-semibold text-white">
                Suas artes estão prontas! Vamos salvar suas criações?
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                Crie sua conta em poucos segundos e continue exatamente de onde parou no painel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveAndContinue()}
              className={cn(PRIMARY_BUTTON_CLASS, "w-full sm:w-auto sm:px-7")}
            >
              Salvar e continuar no painel
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {DEMO_MODE ? (
            <p className="mt-6 text-center text-[11px] uppercase tracking-widest text-zinc-600">
              Modo de demonstração.
            </p>
          ) : null}
        </div>
        {sharedOverlays}
      </section>
    );
  }

  if (stage === "checkout") {
    return (
      <div
        ref={creatorRef}
        className="relative overflow-hidden border-y border-white/10 bg-[#0D0D0F] py-16 sm:py-20"
      >
        <div className="pointer-events-none absolute -right-32 top-10 h-[400px] w-[400px] rounded-full bg-[#7C1D1F]/20 blur-[120px]" />
        <div className="relative mx-auto max-w-5xl px-5 sm:px-8">
          <div className="text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-1.5 text-xs font-medium text-[#FCA5A5]">
              <Lock className="h-4 w-4" aria-hidden="true" />
              Salvar criações
            </span>
            <h2 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white sm:text-4xl">
              {videoSelection
                ? "Salve sua conta para gerar seu vídeo"
                : "Salve suas criações e escolha como liberar"}
            </h2>
            <p className="mt-3 text-sm text-zinc-300 sm:text-base">
              {type?.title} · {theme?.name} ·{" "}
              {videoSelection
                ? `vídeo de ${videoSelection.duration.seconds}s`
                : `${draft.imageCount} imagens`}
            </p>
          </div>

          {videoSelection ? (
            <div className="mt-8 flex flex-col items-center gap-5 rounded-3xl border border-white/10 bg-[#111]/80 p-5 sm:flex-row sm:p-6">
              <div className="relative aspect-[9/16] w-28 shrink-0 overflow-hidden rounded-2xl border border-white/10">
                <img
                  src={videoSelection.image.src}
                  alt={videoSelection.image.title}
                  className="h-full w-full object-cover"
                />
                <WatermarkOverlay />
              </div>
              <div className="flex-1 text-center sm:text-left">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E5484D]">
                  Seu pedido
                </p>
                <p className="mt-2 text-lg font-semibold text-white">
                  Vídeo de {videoSelection.duration.seconds}s da imagem escolhida
                </p>
                <p className="mt-1 text-sm text-zinc-400">
                  {videoSelection.image.title} · em alta resolução, sem marca d’água
                </p>
              </div>
              <p className="font-[family-name:var(--font-sora)] text-3xl font-semibold text-white">
                {formatBRL(videoSelection.duration.priceCents)}
              </p>
            </div>
          ) : null}

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div className="relative flex flex-col rounded-3xl border border-[#E5484D]/50 bg-gradient-to-b from-[#1A0D0E] to-[#111] p-6 shadow-[0_0_80px_-20px_rgba(229,72,77,0.5)] sm:p-8">
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#E5484D] to-[#DC2626] px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
                Recomendado · Acesso completo
              </span>
              <h3 className="font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
                Assinatura Clauthor
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                Salve seu álbum e desbloqueie agentes de IA, chat unificado, Influencer IA e novos
                álbuns todos os meses.
              </p>
              <ul className="mt-5 flex flex-1 flex-col gap-2.5 text-sm text-zinc-200">
                {[
                  `Planos a partir de R$ ${GLOBAL_PLANS[0].monthlyPriceBrl}/mês`,
                  "Álbuns + vídeos animados inclusos",
                  "Chat unificado com agentes especialistas",
                  "Cancele quando quiser",
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D]" aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => void handleSaveAndContinue()}
                className={cn(PRIMARY_BUTTON_CLASS, "mt-6")}
              >
                Criar conta rápida e continuar
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col rounded-3xl border border-white/10 bg-[#111]/80 p-6 sm:p-8">
              <h3 className="font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
                Somente este álbum · {SINGLE_ALBUM_OFFER.priceLabel}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                Pagamento único via Pix ou até {SINGLE_ALBUM_OFFER.installmentsCount}x no cartão para {SINGLE_ALBUM_OFFER.postsCount} postagens, sem mensalidade.
              </p>
              <ul className="mt-5 flex flex-1 flex-col gap-2.5 text-sm text-zinc-200">
                {[
                  "15 postagens em alta resolução",
                  "Pagamento único via Pix",
                  "Sem assinatura mensal",
                  "Continue exatamente de onde parou",
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D]" aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => void handleSaveAndContinue()}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/25 px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-white/10"
              >
                Salvar álbum e continuar
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => goToStage(videoSelection ? "result" : "config")}
              className="inline-flex items-center gap-2 text-sm font-medium text-zinc-400 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {videoSelection ? "Voltar para as imagens" : "Voltar e editar campanha"}
            </button>
            {DEMO_MODE ? (
              <p className="mt-4 text-[11px] uppercase tracking-widest text-zinc-600">
                Modo de demonstração.
              </p>
            ) : null}
          </div>
        </div>
        {sharedOverlays}
      </div>
    );
  }

  const isLastStep = step === "settings";
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const stepContent: Record<WizardStep, React.ReactNode> = {
    campaign: (
      <SectionCard>
        <SectionLabel
          step="Etapa 1"
          title="O que você quer criar?"
          hint="Escolha o tipo de campanha. As ações aparecem na próxima etapa."
        />
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-3">
          {CAMPAIGN_TYPES.map((t) => {
            const selected = draft.typeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  setDraft((p) => ({ ...p, typeId: t.id, consentGiven: false, actionId: null }))
                }
                aria-pressed={selected}
                className={cn(
                  "relative flex min-w-0 flex-col items-start gap-2.5 rounded-2xl border p-3.5 text-left transition-all duration-200 sm:flex-row sm:gap-3 sm:p-4",
                  selected
                    ? "border-white/40 bg-white/[0.08]"
                    : "border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]",
                )}
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                    selected
                      ? "border-white/20 bg-white text-[#070708]"
                      : "border-white/[0.08] bg-white/[0.03] text-zinc-300",
                  )}
                >
                  <t.icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </span>
                <span className="min-w-0 pr-5 sm:pr-6">
                  <span className="block text-[13px] font-semibold leading-snug text-white sm:text-sm">
                    {t.title}
                  </span>
                  <span className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-400 sm:line-clamp-none sm:text-xs">
                    {t.description}
                  </span>
                </span>
                {selected ? (
                  <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#070708] sm:right-3 sm:top-3">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </SectionCard>
    ),
    action: (
      <SectionCard>
        <SectionLabel
          step="Etapa 2"
          title="O que deseja fazer?"
          hint={`Dentro de "${type?.title ?? ""}", escolha a ação que o time vai executar.`}
        />
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CAMPAIGN_ACTIONS.map((a) => {
            const selected = draft.actionId === a.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setDraft((p) => ({ ...p, actionId: a.id }))}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-5 text-left transition-all duration-200",
                  selected
                    ? "border-white/40 bg-white/[0.08]"
                    : "border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]",
                )}
              >
                <span
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                    selected
                      ? "border-white/20 bg-white text-[#070708]"
                      : "border-white/[0.08] bg-white/[0.03] text-zinc-300",
                  )}
                >
                  <a.icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-white">{a.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-zinc-400">
                    {a.description}
                  </span>
                </span>
                {selected ? (
                  <Check
                    className="ml-auto mt-0.5 h-4 w-4 shrink-0 text-white"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </SectionCard>
    ),
    upload: (
      <>
        <SectionCard>
          <SectionLabel
            step="Etapa 3"
            title="Envie sua imagem"
            hint="A primeira imagem será a referência principal. Você pode adicionar até 5 imagens de apoio."
          />
          <div className="mt-5">
            <UploadBox
              label="Arraste uma foto ou toque no botão"
              image={draft.mainRef}
              onPick={handlePickFile}
              onRemove={() => { setDraft((p) => ({ ...p, mainRef: null })); setUploadedDataUrl(undefined); }}
              acceptCamera
            />
          </div>
          {draft.mainRef ? (
            <div className="mt-4">
              <ThumbStrip
                images={draft.extraRefs}
                max={DEMO_CONFIG.maxExtraReferences}
                onAdd={(file) =>
                  setDraft((p) =>
                    p.extraRefs.length >= DEMO_CONFIG.maxExtraReferences
                      ? p
                      : {
                          ...p,
                          extraRefs: [
                            ...p.extraRefs,
                            {
                              id: `extra-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                              file,
                              url: URL.createObjectURL(file),
                              name: file.name,
                              sizeBytes: file.size,
                              mimeType: file.type,
                            },
                          ],
                        },
                  )
                }
                onRemove={(id) =>
                  setDraft((p) => ({ ...p, extraRefs: p.extraRefs.filter((r) => r.id !== id) }))
                }
              />
              <div className="mt-4 rounded-2xl border border-white/15 bg-white/[0.04] p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="text-left">
                  <p className="text-xs font-semibold text-white">Foto pronta! Quer gerar agora no Estúdio?</p>
                  <p className="text-[11px] text-white/65">Crie sua conta rápida com WhatsApp ou E-mail e vá direto para o painel escolher seus cenários.</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSaveAndContinue()}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 min-h-[44px] shrink-0"
                >
                  <span>Entrar e abrir meu álbum</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </SectionCard>

        {type?.showProductSelector ? (
          <SectionCard className="mt-5">
            <SectionLabel
              step="Produto"
              title={
                draft.productNotRegistered
                  ? "Produto não cadastrado"
                  : "Escolha um produto cadastrado"
              }
              hint={
                draft.productNotRegistered
                  ? "Os agentes preservarão embalagem, cores e detalhes da sua foto."
                  : 'Selecione um produto ou marque "não cadastrado" para enviar a imagem.'
              }
            />
            {!draft.productNotRegistered ? (
              <>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Pesquisar por nome ou marca..."
                      className={cn(FIELD_CLASS, "pl-11")}
                    />
                  </div>
                  <select
                    value={productCategory}
                    onChange={(e) => setProductCategory(e.target.value)}
                    className={cn(FIELD_CLASS, "sm:w-56")}
                  >
                    <option value="Todas">Todas as categorias</option>
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {filteredProducts.map((p) => {
                    const selected = draft.productId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, productId: selected ? null : p.id }))
                        }
                        className={cn(
                          "flex items-center gap-3 rounded-2xl border p-3 text-left transition-all duration-300",
                          selected
                            ? "border-[#E5484D]/60 bg-[#E5484D]/10"
                            : "border-white/10 bg-white/[0.03] hover:border-white/25",
                        )}
                      >
                        <img
                          src={p.image}
                          alt={p.name}
                          className="h-14 w-14 shrink-0 rounded-xl object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-white">
                            {p.name}
                          </span>
                          <span className="block text-xs text-zinc-400">
                            {p.brand} · {p.category}
                          </span>
                        </span>
                        {selected ? (
                          <Check className="h-4 w-4 shrink-0 text-[#E5484D]" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                  {filteredProducts.length === 0 ? (
                    <p className="col-span-full rounded-2xl border border-dashed border-white/15 p-4 text-center text-sm text-zinc-400">
                      Nenhum produto encontrado. Use a opção abaixo.
                    </p>
                  ) : null}
                </div>
                <label className="mt-4 flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
                  <input
                    type="checkbox"
                    checked={draft.productNotRegistered}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        productNotRegistered: e.target.checked,
                        productId: null,
                      }))
                    }
                    className="h-5 w-5 accent-[#E5484D]"
                  />
                  Produto não cadastrado — quero enviar a imagem
                </label>
              </>
            ) : (
              <div className="mt-4">
                <UploadBox
                  label="Envie a imagem do produto"
                  image={draft.mainRef}
                  onPick={handlePickFile}
                  onRemove={() => { setDraft((p) => ({ ...p, mainRef: null })); setUploadedDataUrl(undefined); }}
                  acceptCamera
                />
                <button
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, productNotRegistered: false }))}
                  className="mt-3 text-xs font-medium text-zinc-400 underline-offset-2 hover:text-white hover:underline"
                >
                  Ver produtos cadastrados
                </button>
              </div>
            )}
          </SectionCard>
        ) : null}

        {type?.showPersonFields ? (
          <SectionCard className="mt-5">
            <SectionLabel step="Contexto" title="Detalhes da pessoa" />
            <div className="mt-5 space-y-4">
              <input
                type="text"
                value={draft.subjectName}
                onChange={(e) => setDraft((p) => ({ ...p, subjectName: e.target.value }))}
                placeholder="Nome (opcional)"
                className={FIELD_CLASS}
              />
              <ConsentCheckbox
                checked={draft.consentGiven}
                onChange={(v) => setDraft((p) => ({ ...p, consentGiven: v }))}
                label="Confirmo que tenho autorização para usar esta imagem em uma campanha gerada por IA."
              />
            </div>
          </SectionCard>
        ) : null}

        {type?.showChildConsent ? (
          <SectionCard className="mt-5">
            <SectionLabel step="Contexto" title="Sobre a criança" />
            <div className="mt-5 space-y-4">
              <input
                type="text"
                value={draft.subjectName}
                onChange={(e) => setDraft((p) => ({ ...p, subjectName: e.target.value }))}
                placeholder="Nome ou apelido (opcional)"
                className={FIELD_CLASS}
              />
              <ConsentCheckbox
                checked={draft.consentGiven}
                onChange={(v) => setDraft((p) => ({ ...p, consentGiven: v }))}
                label="Sou responsável pela criança ou tenho autorização do responsável legal para usar esta imagem."
              />
              <p className="flex items-start gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs leading-relaxed text-zinc-400">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#E5484D]" aria-hidden="true" />
                Não criamos campanhas adultas, sensuais, perigosas ou inadequadas envolvendo
                crianças. Os temas disponíveis são seguros e familiares.
              </p>
            </div>
          </SectionCard>
        ) : null}

        {type?.showPetFields ? (
          <SectionCard className="mt-5">
            <SectionLabel step="Contexto" title="Sobre o pet" />
            <div className="mt-5 space-y-4">
              <input
                type="text"
                value={draft.subjectName}
                onChange={(e) => setDraft((p) => ({ ...p, subjectName: e.target.value }))}
                placeholder="Nome do animal"
                className={FIELD_CLASS}
              />
              <input
                type="text"
                value={draft.petType}
                onChange={(e) => setDraft((p) => ({ ...p, petType: e.target.value }))}
                placeholder="Tipo de animal (cachorro, gato...)"
                className={FIELD_CLASS}
              />
              <input
                type="text"
                value={draft.petPersonality}
                onChange={(e) => setDraft((p) => ({ ...p, petPersonality: e.target.value }))}
                placeholder="Personalidade (brincalhão, calmo, curioso...)"
                className={FIELD_CLASS}
              />
              <ConsentCheckbox
                checked={draft.consentGiven}
                onChange={(v) => setDraft((p) => ({ ...p, consentGiven: v }))}
                label="Confirmo que sou responsável por esta imagem e autorizo o uso na campanha."
              />
              <p className="text-xs leading-relaxed text-zinc-500">
                Pelagem, manchas, formato do rosto, olhos, focinho, orelhas, porte e características
                únicas serão preservados.
              </p>
            </div>
          </SectionCard>
        ) : null}
      </>
    ),
    theme: (
      <SectionCard>
        <SectionLabel
          step="Etapa 4"
          title="Escolher tema"
          hint="Templates prontos criados para cada ocasião."
        />
        <div className="mt-5 -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-3">
          {CAMPAIGN_THEMES.map((t) => {
            const selected = draft.themeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    themeId: t.id,
                    imageCount: t.suggestedCount,
                    actionId: t.suggestedCount > 1 ? "album" : p.actionId,
                    style: t.style as CampaignStyle,
                  }))
                }
                className={cn(
                  "relative w-[72%] max-w-[260px] shrink-0 snap-start sm:max-w-none overflow-hidden rounded-2xl border text-left transition-all duration-300 sm:w-auto",
                  selected
                    ? "border-[#E5484D]/60 shadow-[0_0_30px_-10px_rgba(229,72,77,0.6)]"
                    : "border-white/10 hover:border-white/25",
                )}
              >
                <img
                  src={t.demoImages[0]}
                  alt={`Tema: ${t.name}`}
                  className="aspect-[4/3] w-full object-cover sm:aspect-[16/10]"
                />
                {selected ? (
                  <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#E5484D] text-white">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                ) : null}
                <div className="bg-white/[0.04] p-3">
                  <p className="text-sm font-semibold text-white">{t.name}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {t.description}
                  </p>
                  <p className="mt-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    {t.style} · {t.suggestedCount} imagens
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </SectionCard>
    ),
    settings: (
      <>
        <StudioConcept
          brief={draft.brief}
          concept={draft.concept}
          pieceCount={pieceCount}
          productSuggestion={DEMO_PRODUCTS.find((p) => p.id === draft.productId)?.name}
          context={{
            campaignType: type?.title,
            action: action?.title,
            theme: theme?.name,
            style: draft.style,
            instruction: draft.instruction.trim() || undefined,
          }}
          onBriefChange={(brief) => setDraft((p) => ({ ...p, brief }))}
          onConcept={(concept) => setDraft((p) => ({ ...p, concept }))}
        />

        <SectionCard className="mt-5">
          <SectionLabel
            step="Pedido extra (opcional)"
            title="Conte o que você quer criar"
            hint="Os agentes transformam sua instrução em prompts profissionais automaticamente."
          />
          <textarea
            value={draft.instruction}
            onChange={(e) => setDraft((p) => ({ ...p, instruction: e.target.value }))}
            rows={4}
            placeholder="Exemplo: quero meu cachorro em cenas engraçadas de Natal, Ano Novo e verão."
            className={cn(FIELD_CLASS, "mt-5 resize-none")}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              "Quero este produto em uma campanha de Natal luxuosa.",
              "Quero meu filho em um álbum de Natal alegre e familiar.",
              "Quero esta pessoa usando o produto em uma campanha profissional.",
              "Quero criar 8 imagens para divulgar minha marca no Instagram.",
            ].map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setDraft((p) => ({ ...p, instruction: ex }))}
                className="rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-xs text-zinc-300 transition-colors hover:border-[#E5484D]/40 hover:text-white"
              >
                {ex.length > 44 ? `${ex.slice(0, 44)}...` : ex}
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard className="mt-5">
          <SectionLabel step="Ajustes" title="Configurações rápidas" />
          <div className="mt-5 space-y-5">
            <div>
              <p className="text-sm font-medium text-zinc-300">Quantidade de imagens</p>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {IMAGE_COUNT_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        imageCount: n,
                        actionId: n > 1 ? "album" : "imagem",
                      }))
                    }
                    className={cn(
                      "rounded-xl border py-2.5 text-sm font-semibold transition-all duration-200",
                      draft.imageCount === n
                        ? "border-[#E5484D]/60 bg-[#E5484D]/15 text-white"
                        : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-300">Estilo</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {CAMPAIGN_STYLES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, style: s }))}
                    className={cn(
                      "rounded-full border px-4 py-2 text-xs font-medium transition-all duration-200",
                      draft.style === s
                        ? "border-[#E5484D]/60 bg-[#E5484D]/15 text-white"
                        : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25",
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5484D]/25 bg-[#E5484D]/[0.07] px-4 py-3 text-sm">
              <Coins className="h-4 w-4 shrink-0 text-[#E5484D]" aria-hidden="true" />
              <span className="min-w-0 flex-1 font-medium text-white">
                Formato da campanha: vertical 4:5 — {DEMO_CONFIG.finalWidth}x
                {DEMO_CONFIG.finalHeight} px
              </span>
              <span className="ml-auto hidden items-center gap-1.5 text-xs text-zinc-400 sm:inline-flex">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Preservação: máxima
              </span>
            </div>
          </div>
        </SectionCard>

        <SectionCard className="mt-5 border-[#E5484D]/30 bg-gradient-to-b from-[#1A0D0E]/60 to-[#111]/80">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E5484D]">
            Resumo da campanha
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-zinc-300">
            <li>Tipo: {type?.title}</li>
            <li>Ação: {action?.title}</li>
            <li>Tema: {theme?.name}</li>
            <li>
              Referência:{" "}
              {draft.mainRef
                ? draft.mainRef.name
                : draft.productId
                  ? "Produto cadastrado"
                  : "Sem imagem"}
            </li>
            <li>
              {draft.imageCount} imagens · estilo {draft.style} · vertical 4:5
            </li>
            {draft.concept ? <li>Conceito: {draft.concept.conceptName}</li> : null}
          </ul>
        </SectionCard>
      </>
    ),
  };

  const nextStep = () => {
    const order: WizardStep[] = ["campaign", "action", "upload", "theme", "settings"];
    const idx = order.indexOf(step);
    if (idx < order.length - 1) goToStep(order[idx + 1]);
  };
  const prevStep = () => {
    const order: WizardStep[] = ["campaign", "action", "upload", "theme", "settings"];
    const idx = order.indexOf(step);
    if (idx > 0) goToStep(order[idx - 1]);
  };

  const previewPool = theme?.demoImages ?? [
    "/images/christmas/natal-produto-bengala-serum.jpg",
    "/images/christmas/natal-produto-bandeja-prateada-gorro.jpg",
    "/images/christmas/natal-produto-telhado-gigante-neve.jpg",
  ];
  const previewSrc = draft.mainRef?.url ?? previewPool[previewIndex % previewPool.length];
  const summaryChips = [type?.title, action?.title, theme?.name].filter(Boolean) as string[];

  const navButtons = (
    <div className="flex items-center gap-2 sm:gap-3">
      {stepIndex > 0 ? (
        <button
          type="button"
          onClick={prevStep}
          aria-label="Voltar"
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 text-white transition-colors hover:bg-white/5 sm:h-auto sm:w-auto sm:gap-2 sm:px-6 sm:py-3.5 sm:text-sm sm:font-semibold"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Voltar</span>
        </button>
      ) : null}
      <p className="hidden min-w-0 flex-1 text-sm text-zinc-400 md:block">
        {canProceed
          ? isLastStep
            ? "Tudo pronto. Os agentes já podem criar."
            : "Pronto, siga para a próxima etapa."
          : "Faça sua escolha para continuar."}
      </p>
      {!isLastStep ? (
        <button
          type="button"
          disabled={!canProceed}
          onClick={nextStep}
          className={cn(PRIMARY_BUTTON_CLASS, "py-3.5 sm:ml-auto sm:max-w-xs")}
        >
          Continuar
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          disabled={!canProceed || !consentOk}
          onClick={openResult}
          className={cn(PRIMARY_BUTTON_CLASS, "py-3.5 sm:ml-auto sm:max-w-xs")}
        >
          <IconPrecisionStar size={15} strokeWidth={1.6} />
          Criar meu álbum
        </button>
      )}
    </div>
  );

  return (
    <section
      id="criar"
      ref={creatorRef}
      className="relative scroll-mt-20 overflow-clip border-b border-white/[0.06] bg-[#09090B] py-16 sm:py-24 lg:py-28"
    >
      <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
              Estúdio interativo
            </p>
            <h2 className="mt-4 font-[family-name:var(--font-sora)] text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl lg:text-[2.75rem]">
              Monte sua campanha em minutos.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-zinc-400 sm:mt-5 sm:text-base">
              Escolha o objetivo, envie sua referência e visualize o álbum com direção de arte antes
              de finalizar.
            </p>
          </div>
        </Reveal>

        <div ref={stepAnchorRef} className="mt-8 scroll-mt-20 sm:mt-10">
          <SectionCard className="border-white/[0.08] bg-[#0C0C0E] p-3 sm:p-4">
            <Stepper current={step} onJump={goToStep} />
            <div className="mt-3 px-1">
              <StepperConnector current={step} />
            </div>
          </SectionCard>

          {/* Compact preview on phones and tablets */}
          <div className="mt-3 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#0C0C0E] p-3 lg:hidden">
            <div className="relative h-16 w-[52px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#070708]">
              <img
                src={previewSrc}
                alt="Prévia da campanha"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
                Etapa {stepIndex + 1} de {STEPS.length}
              </p>
              {summaryChips.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {summaryChips.map((chip) => (
                    <span
                      key={chip}
                      className="max-w-full truncate rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[11px] text-zinc-200"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-sm text-zinc-400">
                  Sua prévia aparece aqui conforme você escolhe.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-6 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
          <div className="min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.3 }}
              >
                {stepContent[step]}
              </motion.div>
            </AnimatePresence>

            {/* Step navigation: stays visible at the bottom while the creator is on screen */}
            <div className="relative z-10 mt-5 rounded-2xl border border-white/10 bg-[#0E0E11]/95 p-3 sm:pl-4">
              {navButtons}
            </div>
          </div>

          <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <SectionCard className="border-white/[0.08] bg-[#0C0C0E]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
                Prévia ao vivo
              </p>
              <div className="mt-4">
                <div className="relative mx-auto aspect-[4/5] w-full max-w-[240px] overflow-hidden rounded-2xl border border-white/10 bg-[#070708]">
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={previewSrc}
                      src={previewSrc}
                      alt="Prévia da campanha"
                      initial={{ opacity: 0, scale: 1.03 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.4 }}
                      className="h-full w-full object-cover"
                    />
                  </AnimatePresence>
                  <WatermarkOverlay label="DEMO" />
                </div>
                {theme && theme.demoImages.length > 1 && !draft.mainRef ? (
                  <div className="mt-3 flex justify-center gap-1.5">
                    {theme.demoImages.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPreviewIndex(i)}
                        aria-label={`Ver prévia ${i + 1}`}
                        className={cn(
                          "h-1.5 rounded-full transition-all duration-300",
                          previewIndex % theme.demoImages.length === i
                            ? "w-6 bg-white"
                            : "w-1.5 bg-white/25 hover:bg-white/50",
                        )}
                      />
                    ))}
                  </div>
                ) : null}
              </div>

              <ul className="mt-5 space-y-2.5 text-xs text-zinc-300">
                {STEPS.map((s, i) => (
                  <li key={s.id} className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                        stepDone[s.id]
                          ? "bg-white text-[#070708]"
                          : i === stepIndex
                            ? "bg-white/20 text-white"
                            : "bg-white/[0.06] text-zinc-500",
                      )}
                    >
                      {stepDone[s.id] ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}
                    </span>
                    <span className="min-w-0 truncate">
                      {s.label} {stepDone[s.id] ? "— concluído" : i === stepIndex ? "— atual" : ""}
                    </span>
                  </li>
                ))}
              </ul>

              {DEMO_MODE ? (
                <p className="mt-4 text-center text-[10px] uppercase tracking-[0.2em] text-zinc-600">
                  Modo demonstração
                </p>
              ) : null}
            </SectionCard>
          </aside>
        </div>
      </div>
      {sharedOverlays}
    </section>
  );
}

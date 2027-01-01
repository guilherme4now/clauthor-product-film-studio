import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Clapperboard,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers3,
  LoaderCircle,
  Pencil,
  Redo2,
  Scissors,
  Search,
  ShieldCheck,
  Bookmark,
  Type,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { ClauthorLivingOrb } from "./animated-agent-icon";
import { ReelsPreview } from "./reels-preview";
import { ReelsBannerEditor } from "./reels-banner-editor";
import { ReelsAutopilotPanel, type AutopilotQueueItem } from "./reels-autopilot-panel";
import { REELS_CHAT_LAYOUTS } from "@/lib/reels/reels-chat";
import { QUALITY_LABELS, type ReelsQuality } from "@/lib/reels/reels-quality";
import {
  ASPECT_RATIO_PRESETS,
  DUALITY_STYLE_PRESETS,
  DUALITY_TAG_PRESETS,
  defaultBanner,
  isVideo,
  type ReelsBrandKit,
  type ReelsDesign,
  type ReelsDualityStyle,
  type ReelsLayout,
  type ReelsProject,
  type ReelsReference,
} from "@/lib/reels/reels-types";
import type { WebReferenceResult } from "@/lib/reels/reels-references.server";

export type ReelsChatStage = "media" | "brand" | "template" | "text" | "review" | "done";
type Notice = { type: "success" | "error"; text: string } | null;
type EditableText = "hook" | "captionText" | "cta";

export type ReelsCreatePreset = {
  layout?: ReelsLayout;
  dualityStyle?: ReelsDualityStyle;
  dualityTopLabel?: string;
  dualityBottomLabel?: string;
  bannerText?: string;
  requestText?: string;
};

const STEPS: Array<{ id: ReelsChatStage; label: string }> = [
  { id: "media", label: "Mídias & Layout" },
  { id: "brand", label: "Marca" },
  { id: "template", label: "Modelo" },
  { id: "text", label: "Textos" },
];

const VISUAL_LAYOUTS: Array<{
  id: ReelsLayout;
  label: string;
  hint: string;
  kind: "single" | "split-h" | "split-v" | "triple" | "pip";
}> = [
  { id: "single", label: "Tela Cheia", hint: "1 vídeo 9:16", kind: "single" },
  { id: "split-horizontal", label: "Dualidade 50/50", hint: "Cima + Baixo", kind: "split-h" },
  { id: "split-vertical", label: "Lado a Lado", hint: "Esq + Dir", kind: "split-v" },
  { id: "split-triple", label: "3 Telas", hint: "Triple Stack", kind: "triple" },
  { id: "picture-in-picture", label: "PiP Reação", hint: "Principal + Box", kind: "pip" },
];

function FileThumb({
  path,
  name,
  mimeType,
  url,
}: {
  path?: string;
  name?: string;
  mimeType?: string;
  url?: string;
}) {
  if (!path || !url) return null;
  return isVideo(mimeType) ? (
    <video
      className="reels-slot-thumb"
      src={url}
      muted
      playsInline
      preload="metadata"
      aria-label={name}
    />
  ) : (
    <img className="reels-slot-thumb" src={url} alt={name ?? "Mídia enviada"} />
  );
}

export function ReelsChatFlow({
  project,
  brand,
  initialRequest,
  stage,
  notice,
  mediaUrls,
  saving,
  generating,
  exporting,
  exportProgress,
  quality,
  onStage,
  onCreate,
  onSwapMedia,
  onUploadMedia,
  onUploadBatchMedia,
  onSelectBatchMedia,
  onRemoveBatchMedia,
  onUploadBrand,
  onBrandChange,
  onSaveBrand,
  onLayout,
  onGenerate,
  onSelectVariation,
  onEditVariation,
  onCaptionChange,
  onApprove,
  onExport,
  onExportAllBatch,
  onDismissNotice,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onUpdateDesign,
  onUpdateDuration: _onUpdateDuration,
  onUpdateTitle,
  onMediaMetadata,
  references = [],
  referenceQuery = "",
  onReferenceQueryChange,
  onQuickSaveReference,
  webReferences = [],
  webRefSearching = false,
  webRefNote = "",
  onSearchWebReferences,
}: {
  project: ReelsProject | null;
  brand: ReelsBrandKit;
  initialRequest: string;
  stage: ReelsChatStage;
  notice: Notice;
  mediaUrls: Record<string, string>;
  saving: boolean;
  generating: boolean;
  exporting: boolean;
  exportProgress: number;
  quality: ReelsQuality | null;
  onStage: (stage: ReelsChatStage) => void;
  onCreate: (preset?: ReelsCreatePreset) => void;
  onSwapMedia?: () => void;
  onUploadMedia: (slot: "primary" | "secondary" | "tertiary", file: File | undefined) => void;
  onUploadBatchMedia?: (files: File[]) => void;
  onSelectBatchMedia?: (index: number) => void;
  onRemoveBatchMedia?: (index: number) => void;
  onUploadBrand: (kind: "logo" | "signature", file: File | undefined) => void;
  onBrandChange: (patch: Partial<ReelsBrandKit>) => void;
  onSaveBrand: () => Promise<boolean>;
  onLayout: (layout: ReelsLayout) => void;
  onGenerate: () => Promise<boolean>;
  onSelectVariation: (index: number) => void;
  onEditVariation: (field: EditableText, value: string) => void;
  onCaptionChange: (caption: string) => void;
  onApprove: () => Promise<void>;
  onExport: () => void;
  onExportAllBatch?: () => void;
  onDismissNotice: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onUpdateDesign?: (patch: Partial<ReelsDesign>) => void;
  onUpdateDuration?: (duration: number) => void;
  onUpdateTitle?: (title: string) => void;
  onMediaMetadata?: (meta: { duration: number; width: number; height: number }) => void;
  references?: ReelsReference[];
  referenceQuery?: string;
  onReferenceQueryChange?: (q: string) => void;
  onQuickSaveReference?: (url: string, theme: string) => Promise<void>;
  webReferences?: WebReferenceResult[];
  webRefSearching?: boolean;
  webRefNote?: string;
  onSearchWebReferences?: (q: string) => void;
}) {
  const flowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const thread = flowRef.current?.closest(".ms-conversation-thread");
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [stage]);

  const count = project?.brief.videoCount ?? 1;
  const variations = project?.content.variations ?? [];
  const selectedIndex = Math.min(
    project?.selected_variation ?? 0,
    Math.max(0, variations.length - 1),
  );
  const primary = project?.media.primary;
  const secondary = project?.media.secondary;
  const tertiary = project?.media.tertiary;
  const logoUrl = brand.logo_path ? mediaUrls[brand.logo_path] : undefined;
  const signatureUrl = brand.signature_path ? mediaUrls[brand.signature_path] : undefined;
  const currentStep =
    stage === "review" || stage === "done"
      ? 4
      : Math.max(
          0,
          STEPS.findIndex((step) => step.id === stage),
        );

  const layout = project?.design.layout ?? "single";
  const isHorizontalSplit = layout === "split-horizontal";
  const isVerticalSplit = layout === "split-vertical";
  const isDuality = isHorizontalSplit || isVerticalSplit;
  const needsSecondary = layout !== "single";
  const needsTertiary = layout === "split-triple";
  const mediaReady = Boolean(primary && (!needsSecondary || secondary) && (!needsTertiary || tertiary));

  const [adjusting, setAdjusting] = useState(false);
  const [studioMode, setStudioMode] = useState<"manual" | "autopilot">("manual");
  const [bannerEditorOpen, setBannerEditorOpen] = useState(false);
  const [refsOpen, setRefsOpen] = useState(false);
  const [trimOpen, setTrimOpen] = useState(false);
  const [refUrlInput, setRefUrlInput] = useState("");
  const [refThemeInput, setRefThemeInput] = useState("");
  const [favorites, setFavorites] = useState<number[]>([]);
  const approveBlocked = saving || quality?.classification === "precisa_alteracao";

  useEffect(() => {
    if (referenceQuery.trim()) setRefsOpen(true);
  }, [referenceQuery]);

  const activeBanner = { ...defaultBanner(brand), ...(project?.design.banner ?? {}) };
  const activeRatio = project?.design.aspectRatio ?? "9:16";
  const activeDualityStyle: ReelsDualityStyle = project?.design.dualityStyle ?? "editorial";
  const filteredReferences = references.filter((ref) => {
    const q = referenceQuery.trim().toLowerCase();
    if (!q) return true;
    return `${ref.profile_name} ${ref.theme} ${ref.hook} ${ref.notes} ${ref.url}`.toLowerCase().includes(q);
  });

  const applyLayoutSelection = (nextLayout: ReelsLayout) => {
    if (!onUpdateDesign) {
      onLayout(nextLayout);
      return;
    }
    if (nextLayout === "split-horizontal" || nextLayout === "split-vertical") {
      const stylePreset =
        DUALITY_STYLE_PRESETS.find((p) => p.id === activeDualityStyle) ?? DUALITY_STYLE_PRESETS[0];
      onUpdateDesign({
        layout: nextLayout,
        dualityStyle: stylePreset.id,
        dualityGap: stylePreset.gap,
        signatureEnabled: true,
        banner: {
          ...activeBanner,
          ...stylePreset.bannerPatch,
          enabled: Boolean(activeBanner.text.trim()),
          verticalPosition: 50,
        },
      });
      return;
    }
    onLayout(nextLayout);
  };

  const applyDualityPreset = (styleId: ReelsDualityStyle) => {
    if (!onUpdateDesign) return;
    const preset = DUALITY_STYLE_PRESETS.find((p) => p.id === styleId) ?? DUALITY_STYLE_PRESETS[0];
    onUpdateDesign({
      dualityStyle: preset.id,
      dualityGap: preset.gap,
      banner: {
        ...activeBanner,
        ...preset.bannerPatch,
        enabled: Boolean(activeBanner.text.trim() || true),
        text: activeBanner.text || "",
      },
    });
  };

  const preview = project ? (
    <ReelsPreview
      project={project}
      brand={brand}
      primaryUrl={primary ? (mediaUrls[primary.path] ?? "") : ""}
      secondaryUrl={secondary ? (mediaUrls[secondary.path] ?? "") : ""}
      tertiaryUrl={tertiary ? (mediaUrls[tertiary.path] ?? "") : ""}
      logoUrl={logoUrl ?? null}
      signatureUrl={signatureUrl ?? null}
      bannerSelected={bannerEditorOpen}
      onSelectBanner={() => setBannerEditorOpen((v) => !v)}
      onMediaMetadata={onMediaMetadata}
    />
  ) : null;

  return (
    <div className="reels-chat-flow reels-v2-flow" ref={flowRef} data-tour="reels-stage">
      {/* Sleek Studio Header */}
      <div className="reels-v2-topbar">
        <div className="reels-v2-brand">
          <span className="reels-v2-badge-icon">
            <Clapperboard size={15} />
          </span>
          <div>
            <strong>Reels Studio IA</strong>
            <span>Edição visual ao vivo · Dualidade, Cortes e Exportação 9:16</span>
          </div>
        </div>
        <div className="rap-mode-switch" role="tablist" aria-label="Modo do Estúdio de Reels">
          <button
            type="button"
            role="tab"
            aria-selected={studioMode === "manual"}
            className={`rap-mode-btn${studioMode === "manual" ? " is-active" : ""}`}
            onClick={() => setStudioMode("manual")}
          >
            Estúdio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioMode === "autopilot"}
            className={`rap-mode-btn${studioMode === "autopilot" ? " is-active" : ""}`}
            onClick={() => setStudioMode("autopilot")}
          >
            <ClauthorLivingOrb thinking={studioMode === "autopilot"} size={14} /> Piloto Automático
          </button>
        </div>
      </div>

      {studioMode === "autopilot" ? (
        <ReelsAutopilotPanel
          webReferences={webReferences}
          webRefSearching={webRefSearching}
          onSearchWebReferences={onSearchWebReferences}
          onOpenInEditor={(item: AutopilotQueueItem) => {
            if (!project) {
              onCreate({
                layout: item.layout,
                dualityStyle: "editorial",
                bannerText: item.bannerText,
                requestText: item.title,
              });
            } else {
              onLayout(item.layout);
              onUpdateTitle?.(item.title);
              onCaptionChange(item.caption);
              onUpdateDesign?.({
                layout: item.layout,
                hook: item.hook,
                showCaptions: true,
                banner: {
                  ...activeBanner,
                  enabled: true,
                  verticalPosition: 50,
                  text: item.bannerText,
                },
              });
            }
            setStudioMode("manual");
          }}
        />
      ) : (
        <>
          {notice && (
            <div className={`reels-notice ${notice.type}`} role="status">
              {notice.type === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
              <span>{notice.text}</span>
              <button onClick={onDismissNotice} aria-label="Fechar aviso">
                <X size={14} />
              </button>
            </div>
          )}

          {!project ? (
            <section className="reels-v2-launchpad">
              <div className="reels-v2-launch-head">
                <span className="reels-v2-kicker">REELS STUDIO 2040 · FORMATOS DE PRODUÇÃO</span>
                <h3>Escolha o formato do seu vídeo — Dualidade em destaque ou produção completa</h3>
                <p>Prévia mobile ao vivo com reprodução sincronizada, controle milimétrico de divisória e exportação em Full HD 1080p.</p>
              </div>
              <div className="reels-v2-launch-grid">
                <button
                  type="button"
                  className="reels-v2-launch-card is-featured"
                  disabled={saving}
                  onClick={() =>
                    onCreate({
                      layout: "split-horizontal",
                      dualityStyle: "editorial",
                      dualityTopLabel: "ANTES",
                      dualityBottomLabel: "DEPOIS",
                      requestText: "Reel de dualidade 50/50 Antes e Depois",
                    })
                  }
                >
                  <span className="reels-v2-wireframe is-split-h" aria-hidden="true">
                    <i />
                    <b />
                    <i />
                  </span>
                  <div className="reels-v2-launch-copy">
                    <em>DESTAQUE · DUALIDADE 50/50</em>
                    <strong>Dualidade (Cima + Baixo)</strong>
                    <span>2 telas sincronizadas com proporção ajustável, divisória editorial, tags Antes/Depois e faixa central</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="reels-v2-launch-card"
                  disabled={saving}
                  onClick={() =>
                    onCreate({
                      layout: "split-vertical",
                      dualityStyle: "glass",
                      dualityTopLabel: "SEM",
                      dualityBottomLabel: "COM",
                      requestText: "Reel de dualidade lado a lado comparativo",
                    })
                  }
                >
                  <span className="reels-v2-wireframe is-split-v" aria-hidden="true">
                    <i />
                    <i />
                  </span>
                  <div className="reels-v2-launch-copy">
                    <em>DUALIDADE · COMPARATIVO</em>
                    <strong>Dualidade Lado a Lado</strong>
                    <span>Esquerda vs Direita com divisória ajustável, vidro fosco e legenda integrada</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="reels-v2-launch-card"
                  disabled={saving}
                  onClick={() =>
                    onCreate({
                      layout: "single",
                      requestText: "Reel vertical 9:16 tela cheia",
                    })
                  }
                >
                  <span className="reels-v2-wireframe is-single" aria-hidden="true">
                    <i />
                  </span>
                  <div className="reels-v2-launch-copy">
                    <em>9:16 · TELA CHEIA</em>
                    <strong>Reel Editorial Limpo</strong>
                    <span>Vídeo vertical em tela cheia com gancho de 3s, legenda e assinatura da marca</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="reels-v2-launch-card"
                  disabled={saving}
                  onClick={() =>
                    onCreate({
                      layout: "split-triple",
                      requestText: "Reel com 3 telas empilhadas mostrando ângulos e detalhes",
                    })
                  }
                >
                  <span className="reels-v2-wireframe is-triple" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <div className="reels-v2-launch-copy">
                    <em>STORYTELLING · 3 TELAS</em>
                    <strong>Triple Stack (3 Cortes)</strong>
                    <span>3 cenas simultâneas no quadro vertical para vitrines, bastidores e detalhes</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="reels-v2-launch-card"
                  disabled={saving}
                  onClick={() =>
                    onCreate({
                      layout: "single",
                      requestText: "Crie 5 reels em lote com variações de roteiro",
                    })
                  }
                >
                  <span className="reels-v2-wireframe is-batch" aria-hidden="true">
                    <i />
                    <i />
                  </span>
                  <div className="reels-v2-launch-copy">
                    <em>ESCALA · LOTE</em>
                    <strong>Série em Lote (5 a 20 Reels)</strong>
                    <span>Suba vários clipes de uma vez e gere roteiros independentes em sequência</span>
                  </div>
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* Stepper + Compact Single Studio Control Bar */}
              <div className="reels-v2-nav-bar">
                <div className="reels-chat-steps" aria-label="Etapas da produção">
                  {STEPS.map((step, index) => (
                    <button
                      key={step.id}
                      type="button"
                      className={
                        index === currentStep ? "is-active" : index < currentStep ? "is-done" : ""
                      }
                      onClick={() => onStage(step.id)}
                      disabled={stage === "done" || index > currentStep || generating}
                    >
                      <span>{index < currentStep ? <Check size={10} /> : index + 1}</span>
                      {step.label}
                    </button>
                  ))}
                </div>

                <div className="reels-v2-controls" role="toolbar" aria-label="Controles do estúdio">
                  <div className="reels-v2-ratio-group" aria-label="Proporção e resolução">
                    {ASPECT_RATIO_PRESETS.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        className={`reels-v2-pill ${activeRatio === fmt.id ? "is-active" : ""}`}
                        title={fmt.platform}
                        onClick={() => onUpdateDesign?.({ aspectRatio: fmt.id })}
                      >
                        {fmt.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className={`reels-v2-pill ${(project.design.exportResolution ?? "1080p") === "1080p" ? "is-active" : ""}`}
                      title="Alternar resolução de exportação 720p / 1080p Full HD"
                      onClick={() =>
                        onUpdateDesign?.({
                          exportResolution:
                            (project.design.exportResolution ?? "1080p") === "1080p" ? "720p" : "1080p",
                        })
                      }
                    >
                      {(project.design.exportResolution ?? "1080p") === "1080p" ? "1080p FHD" : "720p HD"}
                    </button>
                  </div>
                  <div className="reels-v2-tool-group">
                    <button
                      type="button"
                      className={`reels-v2-pill ${bannerEditorOpen ? "is-active" : ""}`}
                      onClick={() => setBannerEditorOpen((v) => !v)}
                    >
                      <Type size={12} /> Faixa
                    </button>
                    <button
                      type="button"
                      className={`reels-v2-pill ${trimOpen ? "is-active" : ""}`}
                      onClick={() => setTrimOpen((v) => !v)}
                    >
                      <Scissors size={12} /> Corte
                    </button>
                    <button
                      type="button"
                      className={`reels-v2-pill ${refsOpen ? "is-active" : ""}`}
                      onClick={() => setRefsOpen((v) => !v)}
                    >
                      <Search size={12} /> Refs ({references.length})
                    </button>
                    <button
                      type="button"
                      className="reels-studio-icon-btn"
                      disabled={!canUndo}
                      onClick={() => onUndo?.()}
                      title="Desfazer"
                      aria-label="Desfazer"
                    >
                      <Undo2 size={12} />
                    </button>
                    <button
                      type="button"
                      className="reels-studio-icon-btn"
                      disabled={!canRedo}
                      onClick={() => onRedo?.()}
                      title="Refazer"
                      aria-label="Refazer"
                    >
                      <Redo2 size={12} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Optional Collapsible Tool Drawers */}
              {bannerEditorOpen && onUpdateDesign && (
                <ReelsBannerEditor
                  banner={activeBanner}
                  onChange={(nextBanner) => onUpdateDesign({ banner: nextBanner })}
                  onClose={() => setBannerEditorOpen(false)}
                />
              )}

              {trimOpen && onUpdateDesign && (
                <div className="reels-trim-panel" role="region" aria-label="Corte e enquadramento inteligente">
                  <label>
                    <span>Início do corte ({project.design.trimStart}s)</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(30, project.duration_seconds - 1)}
                      value={project.design.trimStart}
                      onChange={(e) => onUpdateDesign({ trimStart: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span>Fim do corte ({project.design.trimEnd ? `${project.design.trimEnd}s` : "auto"})</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(30, project.duration_seconds)}
                      value={project.design.trimEnd ?? 0}
                      onChange={(e) => onUpdateDesign({ trimEnd: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span>Foco horizontal ({project.design.focusX ?? 50}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={project.design.focusX ?? 50}
                      onChange={(e) => onUpdateDesign({ focusX: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span>Foco vertical ({project.design.focusY ?? 50}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={project.design.focusY ?? 50}
                      onChange={(e) => onUpdateDesign({ focusY: Number(e.target.value) })}
                    />
                  </label>
                </div>
              )}

              {refsOpen && (
                <div className="reels-inline-refs" role="region" aria-label="Referências audiovisuais">
                  <div className="reels-inline-refs-head">
                    <div>
                      <strong>Referências audiovisuais</strong>
                      <span>Links e padrões visuais para inspiração (sem download de mídia protegida).</span>
                    </div>
                    <button type="button" className="reels-banner-icon-btn" onClick={() => setRefsOpen(false)} aria-label="Fechar referências">
                      <X size={14} />
                    </button>
                  </div>
                  <div className="reels-inline-refs-controls" style={{ display: "flex", gap: 8 }}>
                    <input
                      className="ds-input"
                      value={referenceQuery}
                      onChange={(e) => onReferenceQueryChange?.(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && referenceQuery.trim()) {
                          e.preventDefault();
                          onSearchWebReferences?.(referenceQuery);
                        }
                      }}
                      placeholder="Pesquisar referências (ex.: perfumes premium, transições criativas)..."
                    />
                    {onSearchWebReferences && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-primary ds-btn-sm"
                        disabled={webRefSearching || !referenceQuery.trim()}
                        onClick={() => onSearchWebReferences(referenceQuery)}
                      >
                        {webRefSearching ? <LoaderCircle size={13} className="ms-spinner" /> : <Search size={13} />}
                        Buscar
                      </button>
                    )}
                  </div>
                  {webRefNote && <small style={{ color: "var(--text-3)", fontSize: 11 }}>{webRefNote}</small>}
                  {webReferences.length > 0 && (
                    <div className="reels-inline-refs-grid">
                      {webReferences.map((item) => (
                        <div key={item.id} className="reels-inline-ref-card">
                          {item.thumbnailUrl && (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.title}
                              style={{ width: "100%", height: 96, objectFit: "cover", borderRadius: 8 }}
                            />
                          )}
                          <div className="reels-inline-ref-top">
                            <span className="ds-badge">{item.source}</span>
                            <a href={item.url} target="_blank" rel="noreferrer" title="Visualizar referência">
                              <ExternalLink size={12} />
                            </a>
                          </div>
                          <strong>{item.title}</strong>
                          {onQuickSaveReference && (
                            <button
                              type="button"
                              className="reels-studio-chip"
                              onClick={() => void onQuickSaveReference(item.url, item.title)}
                            >
                              Salvar referência
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {onQuickSaveReference && (
                    <div className="reels-inline-refs-add">
                      <input
                        className="ds-input"
                        value={refUrlInput}
                        onChange={(e) => setRefUrlInput(e.target.value)}
                        placeholder="Cole um link de vídeo de referência..."
                      />
                      <input
                        className="ds-input"
                        value={refThemeInput}
                        onChange={(e) => setRefThemeInput(e.target.value)}
                        placeholder="Tema"
                      />
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        disabled={!refUrlInput.trim()}
                        onClick={async () => {
                          await onQuickSaveReference(refUrlInput.trim(), refThemeInput.trim());
                          setRefUrlInput("");
                          setRefThemeInput("");
                        }}
                      >
                        Salvar
                      </button>
                    </div>
                  )}
                  {filteredReferences.length > 0 && (
                    <div className="reels-inline-refs-grid">
                      {filteredReferences.slice(0, 4).map((ref) => (
                        <div key={ref.id} className="reels-inline-ref-card">
                          <div className="reels-inline-ref-top">
                            <span className="ds-badge">{ref.profile_name || "Referência"}</span>
                            <a href={ref.url} target="_blank" rel="noreferrer" title="Abrir referência">
                              <ExternalLink size={12} />
                            </a>
                          </div>
                          <strong>{ref.theme || "Referência audiovisual"}</strong>
                          {ref.hook && <p>{ref.hook}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── 2-COLUMN STUDIO STAGE: Controls Left + Sticky Live Phone Preview Right ── */}
              <div className="reels-v2-stage">
                <div className="reels-v2-controls-col">
                  {/* STAGE 1: MEDIA & DUALITY ARCHITECTURE */}
                  {stage === "media" && (
                    <section className="reels-v2-panel" aria-label="Etapa de mídias e layout">
                      <div className="reels-v2-block">
                        <div className="reels-v2-block-head">
                          <span>1 · ESTRUTURA DA TELA</span>
                          <small>Veja o resultado ao vivo no celular ao lado</small>
                        </div>
                        <div className="reels-v2-layout-picker" role="group" aria-label="Formato da tela">
                          {VISUAL_LAYOUTS.map((item) => {
                            const active = layout === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                className={`reels-v2-layout-card ${active ? "is-active" : ""}`}
                                onClick={() => applyLayoutSelection(item.id)}
                              >
                                <span className={`reels-v2-mini-frame is-${item.kind}`} aria-hidden="true">
                                  <i />
                                  {item.kind !== "single" && <i />}
                                  {item.kind === "triple" && <i />}
                                </span>
                                <strong>{item.label}</strong>
                                <small>{item.hint}</small>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* DEDICATED DUALIDADE STUDIO CONTROLS */}
                      {isDuality && onUpdateDesign && (
                        <div className="reels-v2-duality-card">
                          <div className="reels-v2-duality-head">
                            <div>
                              <span className="reels-v2-duality-kicker">ESTÚDIO DE DUALIDADE</span>
                              <strong>Acabamento editorial da tela dividida</strong>
                            </div>
                            {onSwapMedia && (primary || secondary) && (
                              <button
                                type="button"
                                className="reels-v2-swap-btn"
                                onClick={onSwapMedia}
                                title="Inverter ordem das duas telas"
                              >
                                {isHorizontalSplit ? <ArrowUpDown size={13} /> : <ArrowLeftRight size={13} />}
                                Inverter telas
                              </button>
                            )}
                          </div>

                          {/* 4 Curated Dualidade Styles */}
                          <div className="reels-v2-style-grid" role="group" aria-label="Estilo visual da Dualidade">
                            {DUALITY_STYLE_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                className={`reels-v2-style-card ${activeDualityStyle === preset.id ? "is-active" : ""}`}
                                onClick={() => applyDualityPreset(preset.id)}
                              >
                                <span className="reels-v2-style-dot" style={{ background: preset.swatch }} />
                                <div>
                                  <strong>{preset.label}</strong>
                                  <small>{preset.description}</small>
                                </div>
                              </button>
                            ))}
                          </div>

                          {/* Quick Context Tag Presets (ANTES / DEPOIS etc.) */}
                          <div className="reels-v2-tags-section">
                            <span className="reels-v2-sublabel">Rótulos nos cantos da tela</span>
                            <div className="reels-v2-tag-pills">
                              {DUALITY_TAG_PRESETS.map((tag) => {
                                const isActive =
                                  (project.design.dualityTopLabel ?? "") === tag.top &&
                                  (project.design.dualityBottomLabel ?? "") === tag.bottom;
                                return (
                                  <button
                                    key={tag.id}
                                    type="button"
                                    className={`reels-v2-pill ${isActive ? "is-active" : ""}`}
                                    onClick={() =>
                                      onUpdateDesign({
                                        dualityTopLabel: tag.top,
                                        dualityBottomLabel: tag.bottom,
                                      })
                                    }
                                  >
                                    {tag.label}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="reels-v2-tag-inputs">
                              <input
                                className="ds-input"
                                value={project.design.dualityTopLabel ?? ""}
                                onChange={(e) => onUpdateDesign({ dualityTopLabel: e.target.value })}
                                placeholder={isHorizontalSplit ? "Rótulo superior (ex.: ANTES)" : "Rótulo esquerdo (ex.: SEM)"}
                              />
                              <input
                                className="ds-input"
                                value={project.design.dualityBottomLabel ?? ""}
                                onChange={(e) => onUpdateDesign({ dualityBottomLabel: e.target.value })}
                                placeholder={isHorizontalSplit ? "Rótulo inferior (ex.: DEPOIS)" : "Rótulo direito (ex.: COM)"}
                              />
                            </div>
                          </div>

                          {/* Precision Split Ratio & Seam Spacing */}
                          <div className="reels-v2-duality-precision">
                            <div className="reels-v2-precision-col">
                              <div className="reels-v2-precision-head">
                                <span className="reels-v2-sublabel" style={{ marginBottom: 0 }}>
                                  Proporção ({project.design.dualitySplit ?? 50}% / {100 - (project.design.dualitySplit ?? 50)}%)
                                </span>
                                {(project.design.dualitySplit ?? 50) !== 50 && (
                                  <button
                                    type="button"
                                    className="reels-v2-pill"
                                    style={{ height: 20, padding: "0 7px", fontSize: 10 }}
                                    onClick={() =>
                                      onUpdateDesign({
                                        dualitySplit: 50,
                                        banner: isHorizontalSplit
                                          ? { ...activeBanner, verticalPosition: 50 }
                                          : activeBanner,
                                      })
                                    }
                                  >
                                    50/50
                                  </button>
                                )}
                              </div>
                              <input
                                type="range"
                                className="reels-v2-range"
                                min={35}
                                max={65}
                                step={1}
                                value={project.design.dualitySplit ?? 50}
                                onChange={(e) => {
                                  const nextSplit = Number(e.target.value);
                                  onUpdateDesign({
                                    dualitySplit: nextSplit,
                                    banner: isHorizontalSplit
                                      ? { ...activeBanner, verticalPosition: nextSplit }
                                      : activeBanner,
                                  });
                                }}
                                aria-label="Proporção da tela dividida"
                              />
                            </div>

                            <div className="reels-v2-precision-col">
                              <span className="reels-v2-sublabel">Espessura da divisória</span>
                              <div className="reels-v2-tag-pills">
                                {(
                                  [
                                    { px: 0, label: "Sem borda" },
                                    { px: 2, label: "Fina" },
                                    { px: 4, label: "Editorial" },
                                    { px: 8, label: "Moldura" },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.px}
                                    type="button"
                                    className={`reels-v2-pill ${(project.design.dualityGap ?? 4) === opt.px ? "is-active" : ""}`}
                                    onClick={() => onUpdateDesign({ dualityGap: opt.px })}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Live Center Seam Headline */}
                          <label className="reels-v2-center-input">
                            <span className="reels-v2-sublabel">Frase central sobre a divisória (opcional)</span>
                            <input
                              className="ds-input"
                              value={activeBanner.text}
                              onChange={(e) =>
                                onUpdateDesign({
                                  banner: {
                                    ...activeBanner,
                                    enabled: Boolean(e.target.value.trim()),
                                    verticalPosition: isHorizontalSplit ? (project.design.dualitySplit ?? 50) : 50,
                                    text: e.target.value,
                                  },
                                })
                              }
                              placeholder="Ex.: O DETALHE QUE MUDA TUDO"
                            />
                          </label>
                        </div>
                      )}

                      {/* GEOMETRIC MEDIA SLOTS */}
                      <div className="reels-v2-block">
                        <div className="reels-v2-block-head">
                          <span>
                            2 · SUAS MÍDIAS ({needsTertiary ? "3 TELAS" : needsSecondary ? "2 TELAS" : "1 OU MAIS EM LOTE"})
                          </span>
                          {onUploadBatchMedia && (
                            <label className="reels-v2-batch-trigger">
                              <Upload size={12} />
                              <span>{saving ? "Enviando…" : "Subir várias de uma vez"}</span>
                              <input
                                type="file"
                                hidden
                                multiple
                                accept="video/*,image/*,.mp4,.mov,.webm,.m4v,.png,.jpg,.jpeg,.webp"
                                onChange={(event) => {
                                  const selected = Array.from(event.target.files ?? []);
                                  event.target.value = "";
                                  if (selected.length === 0) return;
                                  setAdjusting(false);
                                  onUploadBatchMedia(selected);
                                }}
                              />
                            </label>
                          )}
                        </div>

                        <div
                          className={`reels-v2-slots ${
                            isVerticalSplit
                              ? "is-side-by-side"
                              : isHorizontalSplit || needsTertiary
                                ? "is-stacked"
                                : "is-single"
                          }`}
                        >
                          <label className={`reels-v2-slot ${primary ? "has-file" : ""}`}>
                            <div className="reels-v2-slot-media">
                              {primary ? (
                                <FileThumb
                                  path={primary.path}
                                  name={primary.name}
                                  mimeType={primary.mimeType}
                                  url={mediaUrls[primary.path]}
                                />
                              ) : (
                                <Upload size={16} />
                              )}
                            </div>
                            <div className="reels-v2-slot-copy">
                              <em>
                                {isHorizontalSplit
                                  ? "TELA 1 · SUPERIOR"
                                  : isVerticalSplit
                                    ? "TELA 1 · ESQUERDA"
                                    : "MÍDIA PRINCIPAL"}
                              </em>
                              <strong>{primary ? primary.name : "Clique para subir foto ou vídeo"}</strong>
                              <small>{primary ? "Clique para substituir" : "MP4, MOV, WebM, JPG ou PNG"}</small>
                            </div>
                            <input
                              type="file"
                              hidden
                              accept="video/*,image/*,.mp4,.mov,.webm,.m4v,.png,.jpg,.jpeg,.webp"
                              onChange={(event) => {
                                setAdjusting(false);
                                onUploadMedia("primary", event.target.files?.[0]);
                              }}
                            />
                          </label>

                          {needsSecondary && (
                            <label className={`reels-v2-slot ${secondary ? "has-file" : ""}`}>
                              <div className="reels-v2-slot-media">
                                {secondary ? (
                                  <FileThumb
                                    path={secondary.path}
                                    name={secondary.name}
                                    mimeType={secondary.mimeType}
                                    url={mediaUrls[secondary.path]}
                                  />
                                ) : (
                                  <Layers3 size={16} />
                                )}
                              </div>
                              <div className="reels-v2-slot-copy">
                                <em>
                                  {isHorizontalSplit
                                    ? "TELA 2 · INFERIOR"
                                    : isVerticalSplit
                                      ? "TELA 2 · DIREITA"
                                      : layout === "split-triple"
                                        ? "TELA 2 · MEIO"
                                        : "JANELA FLUTUANTE (PiP)"}
                                </em>
                                <strong>{secondary ? secondary.name : "Clique para subir a 2ª mídia"}</strong>
                                <small>{secondary ? "Clique para substituir" : "Foto ou vídeo para compor a dualidade"}</small>
                              </div>
                              <input
                                type="file"
                                hidden
                                accept="video/*,image/*,.mp4,.mov,.webm,.m4v,.png,.jpg,.jpeg,.webp"
                                onChange={(event) => {
                                  setAdjusting(false);
                                  onUploadMedia("secondary", event.target.files?.[0]);
                                }}
                              />
                            </label>
                          )}

                          {needsTertiary && (
                            <label className={`reels-v2-slot ${tertiary ? "has-file" : ""}`}>
                              <div className="reels-v2-slot-media">
                                {tertiary ? (
                                  <FileThumb
                                    path={tertiary.path}
                                    name={tertiary.name}
                                    mimeType={tertiary.mimeType}
                                    url={mediaUrls[tertiary.path]}
                                  />
                                ) : (
                                  <Layers3 size={16} />
                                )}
                              </div>
                              <div className="reels-v2-slot-copy">
                                <em>TELA 3 · INFERIOR</em>
                                <strong>{tertiary ? tertiary.name : "Clique para subir a 3ª mídia"}</strong>
                                <small>{tertiary ? "Clique para substituir" : "Completa o formato 3 Telas"}</small>
                              </div>
                              <input
                                type="file"
                                hidden
                                accept="video/*,image/*,.mp4,.mov,.webm,.m4v,.png,.jpg,.jpeg,.webp"
                                onChange={(event) => {
                                  setAdjusting(false);
                                  onUploadMedia("tertiary", event.target.files?.[0]);
                                }}
                              />
                            </label>
                          )}
                        </div>

                        {project.media.gallery && project.media.gallery.length > 1 && (
                          <div className="reels-visual-batch-grid" style={{ marginTop: 10 }} aria-label="Lote carregado">
                            {project.media.gallery.map((item, idx) => {
                              const isActive = project.media.primary?.path === item.path;
                              const itemUrl = mediaUrls[item.path];
                              return (
                                <div key={item.path} className={`reels-visual-batch-card ${isActive ? "is-active" : ""}`}>
                                  <button
                                    type="button"
                                    className="reels-visual-batch-thumb"
                                    onClick={() => onSelectBatchMedia?.(idx)}
                                    title={`Visualizar #${idx + 1}: ${item.name}`}
                                  >
                                    {itemUrl ? (
                                      isVideo(item.mimeType) ? (
                                        <video src={itemUrl} muted playsInline preload="metadata" />
                                      ) : (
                                        <img src={itemUrl} alt={item.name} />
                                      )
                                    ) : (
                                      <LoaderCircle size={14} className="ms-spinner" />
                                    )}
                                    <span className="reels-visual-batch-num">#{idx + 1}</span>
                                  </button>
                                  <div className="reels-visual-batch-meta">
                                    <span>{item.name}</span>
                                    {onRemoveBatchMedia && (
                                      <button type="button" aria-label={`Remover ${item.name}`} onClick={() => onRemoveBatchMedia(idx)}>
                                        <X size={11} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Quick Inline Signature */}
                      {onUpdateDesign && (
                        <div className="reels-quick-sig-bar" role="region" aria-label="Assinatura rápida">
                          <label className="reels-quick-sig-toggle">
                            <input
                              type="checkbox"
                              checked={project.design.signatureEnabled}
                              onChange={(e) => onUpdateDesign({ signatureEnabled: e.target.checked })}
                            />
                            <span>Assinatura</span>
                          </label>
                          <input
                            type="text"
                            className="reels-quick-sig-input"
                            value={brand.signature_text || brand.instagram_handle || ""}
                            onChange={(e) => onBrandChange({ signature_text: e.target.value })}
                            placeholder="@suamarca"
                          />
                          <div className="reels-quick-sig-pos">
                            {(
                              [
                                { id: "top-left", label: "Topo Esq" },
                                { id: "top-right", label: "Topo Dir" },
                                { id: "bottom-left", label: "Base Esq" },
                              ] as const
                            ).map((pos) => (
                              <button
                                key={pos.id}
                                type="button"
                                className={`reels-v2-pill ${project.design.signaturePosition === pos.id ? "is-active" : ""}`}
                                onClick={() => onUpdateDesign({ signatureEnabled: true, signaturePosition: pos.id })}
                              >
                                {pos.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {mediaReady && !adjusting && (
                        <ApprovalCard
                          title="Mídias prontas no palco"
                          description={`Confira o visual no telefone ao lado (${count} ${count === 1 ? "Reel" : "Reels"}). Podemos avançar para a marca?`}
                          approveLabel="Avançar para Marca"
                          editLabel="Ajustar mídias"
                          disabled={saving}
                          onApprove={() => onStage("brand")}
                          onEdit={() => setAdjusting(true)}
                        />
                      )}
                      {mediaReady && adjusting && (
                        <div className="reels-convo-choices">
                          <button className="reels-convo-choice is-primary" onClick={() => setAdjusting(false)}>
                            <Check size={13} /> Pronto, continuar
                          </button>
                        </div>
                      )}
                    </section>
                  )}

                  {/* STAGE 2: BRAND */}
                  {stage === "brand" && (
                    <section className="reels-v2-panel">
                      <div className="reels-chat-section-heading">
                        <span>ETAPA 2 · IDENTIDADE</span>
                        <h3>Aplique sua marca no vídeo</h3>
                        <p>Logo e @ entram limpos na área segura de todos os modelos.</p>
                      </div>
                      <div className="reels-chat-brand-grid">
                        {(["logo", "signature"] as const).map((kind) => {
                          const path = kind === "logo" ? brand.logo_path : brand.signature_path;
                          const url = path ? mediaUrls[path] : undefined;
                          return (
                            <label className={`reels-chat-brand-upload ${path ? "has-file" : ""}`} key={kind}>
                              {url ? (
                                <img src={url} alt={kind === "logo" ? "Seu logo" : "Sua assinatura"} />
                              ) : (
                                <ImageIcon size={18} />
                              )}
                              <strong>
                                {path
                                  ? `Trocar ${kind === "logo" ? "logo" : "assinatura"}`
                                  : `Subir ${kind === "logo" ? "logo" : "assinatura"}`}
                              </strong>
                              <span>PNG, JPG ou WebP</span>
                              <input
                                type="file"
                                hidden
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(event) => onUploadBrand(kind, event.target.files?.[0])}
                              />
                            </label>
                          );
                        })}
                      </div>
                      <div className="reels-chat-brand-fields">
                        <label>
                          Nome da marca
                          <input
                            className="ds-input"
                            value={brand.brand_name}
                            onChange={(event) => onBrandChange({ brand_name: event.target.value })}
                            placeholder="Sua marca"
                          />
                        </label>
                        <label>
                          Assinatura (@)
                          <input
                            className="ds-input"
                            value={brand.signature_text}
                            onChange={(event) => onBrandChange({ signature_text: event.target.value })}
                            placeholder="@suamarca"
                          />
                        </label>
                      </div>
                      <div className="reels-chat-actions">
                        <button className="ds-btn ds-btn-ghost" onClick={() => onStage("media")}>
                          <ArrowLeft size={14} /> Voltar
                        </button>
                        <button
                          className="ds-btn ds-btn-primary"
                          disabled={saving}
                          onClick={async () => {
                            if (await onSaveBrand()) onStage("template");
                          }}
                        >
                          Salvar marca e continuar <ArrowRight size={14} />
                        </button>
                      </div>
                    </section>
                  )}

                  {/* STAGE 3: TEMPLATE */}
                  {stage === "template" && (
                    <section className="reels-v2-panel">
                      <div className="reels-chat-section-heading">
                        <span>ETAPA 3 · MODELO</span>
                        <h3>Confirme o modelo e gere os roteiros com IA</h3>
                        <p>Troque entre os 4 modelos a qualquer momento com prévia instantânea.</p>
                      </div>
                      <div className="reels-chat-layouts">
                        {REELS_CHAT_LAYOUTS.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={layout === item.id ? "is-selected" : ""}
                            onClick={() => applyLayoutSelection(item.id)}
                          >
                            <span className={`reels-chat-layout-thumb layout-${item.id}`}>
                              <i />
                              <i />
                              <b />
                            </span>
                            <strong>{item.name}</strong>
                            <small>{item.description}</small>
                            {layout === item.id && <CheckCircle2 size={15} />}
                          </button>
                        ))}
                      </div>
                      <div className="reels-chat-actions">
                        <button className="ds-btn ds-btn-ghost" onClick={() => onStage("brand")}>
                          <ArrowLeft size={14} /> Voltar
                        </button>
                        <button
                          className="ds-btn ds-btn-primary"
                          disabled={generating || saving}
                          onClick={() => {
                            if (variations.length === count) onStage("text");
                            else void onGenerate();
                          }}
                        >
                          {generating ? <LoaderCircle size={14} className="ms-spinner" /> : <ClauthorLivingOrb size={15} />}
                          {generating
                            ? `Criando ${count} ${count === 1 ? "roteiro" : "roteiros"}...`
                            : variations.length === count
                              ? "Ir para textos"
                              : "Criar textos com IA"}
                        </button>
                      </div>
                    </section>
                  )}

                  {/* STAGE 4: TEXTS */}
                  {stage === "text" && (
                    <section className="reels-v2-panel">
                      <div className="reels-chat-section-heading">
                        <span>
                          ETAPA 4 · {count} {count === 1 ? "VERSÃO" : "VERSÕES"}
                        </span>
                        <h3>Ajuste os textos com prévia em tempo real</h3>
                      </div>

                      {variations.length > 1 && (
                        <div className="reels-chat-version-tabs">
                          {variations.map((variation, index) => (
                            <button
                              key={`${variation.name}-${index}`}
                              type="button"
                              className={selectedIndex === index ? "is-selected" : ""}
                              onClick={() => onSelectVariation(index)}
                            >
                              Reel {index + 1}
                              {favorites.includes(index) ? " · Favorito" : ""}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="reels-chat-text-fields">
                        {onUpdateDesign && (
                          <div className="reels-v2-banner-inline">
                            <div className="reels-v2-banner-inline-head">
                              <strong>Faixa central</strong>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, cursor: "pointer" }}>
                                  <input
                                    type="checkbox"
                                    checked={project.design.showCaptions}
                                    onChange={(e) => onUpdateDesign({ showCaptions: e.target.checked })}
                                  />
                                  <span>Legenda na tela</span>
                                </label>
                                <button
                                  type="button"
                                  className="reels-v2-pill"
                                  onClick={() => setBannerEditorOpen((v) => !v)}
                                >
                                  {bannerEditorOpen ? "Fechar ajuste" : "Personalizar"}
                                </button>
                              </div>
                            </div>
                            <input
                              className="ds-input"
                              value={activeBanner.text}
                              onChange={(e) =>
                                onUpdateDesign({
                                  banner: {
                                    ...activeBanner,
                                    enabled: Boolean(e.target.value.trim()),
                                    verticalPosition: 50,
                                    text: e.target.value,
                                  },
                                })
                              }
                              placeholder="Frase curta sobre a divisória..."
                            />
                          </div>
                        )}

                        <label>
                          Gancho inicial
                          <input
                            className="ds-input"
                            value={project.design.hook}
                            onChange={(event) => onEditVariation("hook", event.target.value)}
                          />
                        </label>
                        <label>
                          Texto sobre a mídia
                          <textarea
                            className="ds-textarea"
                            value={project.design.captionText || project.design.middleText}
                            onChange={(event) => onEditVariation("captionText", event.target.value)}
                          />
                        </label>
                        <label>
                          Chamada final (CTA)
                          <input
                            className="ds-input"
                            value={project.design.cta}
                            onChange={(event) => onEditVariation("cta", event.target.value)}
                          />
                        </label>
                        <label>
                          Legenda da publicação
                          <textarea
                            className="ds-textarea"
                            value={project.caption}
                            onChange={(event) => onCaptionChange(event.target.value)}
                          />
                        </label>
                      </div>

                      <div className="reels-chat-actions">
                        <button className="ds-btn ds-btn-ghost" onClick={() => onStage("template")}>
                          <ArrowLeft size={14} /> Modelo
                        </button>
                        <button className="ds-btn ds-btn-primary" onClick={() => onStage("review")}>
                          Revisar e aprovar <ArrowRight size={14} />
                        </button>
                      </div>
                    </section>
                  )}

                  {/* STAGE 5: REVIEW */}
                  {stage === "review" && (
                    <section className="reels-v2-panel">
                      <div className="reels-chat-section-heading">
                        <span>REVISÃO FINAL</span>
                        <h3>Aprove para liberar a exportação</h3>
                        <p>
                          A aprovação salva {count} {count === 1 ? "Reel" : "Reels"} independentes na sua conta.
                        </p>
                      </div>

                      {variations.length > 1 && (
                        <div className="reels-chat-version-tabs">
                          {variations.map((variation, index) => (
                            <button
                              key={`${variation.name}-${index}`}
                              type="button"
                              className={selectedIndex === index ? "is-selected" : ""}
                              onClick={() => onSelectVariation(index)}
                            >
                              Reel {index + 1}
                              <Bookmark
                                size={10}
                                fill={favorites.includes(index) ? "currentColor" : "none"}
                                style={{ marginLeft: 4 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setFavorites((prev) =>
                                    prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
                                  );
                                }}
                              />
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="reels-chat-quality">
                        <span className={`ds-badge quality-${quality?.classification}`}>
                          {quality ? QUALITY_LABELS[quality.classification] : "Revisão pendente"}
                        </span>
                        {quality?.checks
                          .filter((check) => ["media", "signature", "hook", "cta", "caption"].includes(check.key))
                          .map((check) => (
                            <div key={check.key} className={check.passed ? "is-ok" : "is-pending"}>
                              {check.passed ? <Check size={13} /> : <AlertCircle size={13} />}
                              <span>{check.label}</span>
                            </div>
                          ))}
                      </div>

                      <ApprovalCard
                        title={`${count > 1 ? `${count} Reels prontos` : "Reel pronto"} para aprovação`}
                        description="Nada é publicado automaticamente. Aprove para liberar o download em alta."
                        approveLabel={`Aprovar ${count > 1 ? `${count} Reels` : "Reel"}`}
                        editLabel="Editar textos"
                        disabled={approveBlocked}
                        busy={saving}
                        onApprove={() => void onApprove()}
                        onEdit={() => onStage("text")}
                      />
                    </section>
                  )}

                  {/* STAGE 6: DONE / EXPORT */}
                  {stage === "done" && (
                    <section className="reels-v2-panel">
                      <div className="reels-chat-section-heading">
                        <span>APROVADO E PRONTO</span>
                        <h3>
                          {count} {count === 1 ? "Reel pronto" : "Reels prontos"} para exportar
                        </h3>
                      </div>
                      <div className="reels-export-box">
                        <div className="reels-v2-export-badge">
                          <ShieldCheck size={16} />
                          <span>Identidade, dualidade e textos aplicados ({activeRatio})</span>
                        </div>
                        <label className="reels-export-field">
                          <span>Nome do arquivo</span>
                          <input
                            className="ds-input"
                            value={project.title}
                            onChange={(e) => onUpdateTitle?.(e.target.value)}
                          />
                        </label>
                        <div className="reels-export-res">
                          <span>Resolução:</span>
                          {(["720p", "1080p"] as const).map((res) => (
                            <button
                              key={res}
                              type="button"
                              className={`reels-v2-pill ${(project.design.exportResolution ?? "720p") === res ? "is-active" : ""}`}
                              onClick={() => onUpdateDesign?.({ exportResolution: res })}
                            >
                              {res}
                            </button>
                          ))}
                        </div>
                        <div className="reels-export-actions">
                          <button className="ds-btn ds-btn-primary" onClick={onExport} disabled={exporting}>
                            {exporting ? <LoaderCircle size={14} className="ms-spinner" /> : <Download size={14} />}
                            {exporting ? `Renderizando ${exportProgress}%` : `Baixar vídeo (${activeRatio})`}
                          </button>
                          {onExportAllBatch && project.media.gallery && project.media.gallery.length > 1 && (
                            <button
                              type="button"
                              className="ds-btn ds-btn-secondary"
                              onClick={onExportAllBatch}
                              disabled={exporting}
                            >
                              <Download size={14} /> Baixar lote ({project.media.gallery.length})
                            </button>
                          )}
                          <button
                            type="button"
                            className="ds-btn ds-btn-ghost"
                            onClick={() => onStage("media")}
                          >
                            <Pencil size={13} /> Editar
                          </button>
                        </div>
                      </div>
                    </section>
                  )}
                </div>

                {/* STICKY LIVE PHONE STAGE — ALWAYS VISIBLE FROM STEP 1 */}
                <aside className="reels-v2-preview-col" aria-label="Prévia ao vivo do Reel">
                  {preview}
                </aside>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function ApprovalCard({
  title,
  description,
  approveLabel,
  editLabel,
  disabled,
  busy,
  onApprove,
  onEdit,
}: {
  title: string;
  description: string;
  approveLabel: string;
  editLabel: string;
  disabled?: boolean;
  busy?: boolean;
  onApprove: () => void;
  onEdit: () => void;
}) {
  return (
    <div className="reels-approval-card" role="group" aria-label={title}>
      <div className="reels-approval-copy">
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
      <div className="reels-approval-actions">
        <button className="reels-convo-choice is-primary" disabled={disabled} onClick={onApprove}>
          {busy ? <LoaderCircle size={13} className="ms-spinner" /> : <Check size={13} />} {approveLabel}
        </button>
        <button className="reels-convo-choice" onClick={onEdit}>
          <Pencil size={12} /> {editLabel}
        </button>
      </div>
    </div>
  );
}

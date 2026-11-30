import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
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
  Star,
  Type,
  Undo2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { ReelsPreview } from "./reels-preview";
import { BANNER_STYLE_PRESETS, ReelsBannerEditor } from "./reels-banner-editor";
import { ReelsAutopilotPanel, type AutopilotQueueItem } from "./reels-autopilot-panel";
import { REELS_CHAT_LAYOUTS } from "@/lib/reels/reels-chat";
import { QUALITY_LABELS, type ReelsQuality } from "@/lib/reels/reels-quality";
import {
  ASPECT_RATIO_PRESETS,
  defaultBanner,
  isVideo,
  type ReelsBrandKit,
  type ReelsDesign,
  type ReelsLayout,
  type ReelsProject,
  type ReelsReference,
} from "@/lib/reels/reels-types";
import type { WebReferenceResult } from "@/lib/reels/reels-references.server";

export type ReelsChatStage = "media" | "brand" | "template" | "text" | "review" | "done";
type Notice = { type: "success" | "error"; text: string } | null;
type EditableText = "hook" | "captionText" | "cta";

const STEPS: Array<{ id: ReelsChatStage; label: string }> = [
  { id: "media", label: "Mídias" },
  { id: "brand", label: "Marca" },
  { id: "template", label: "Modelo" },
  { id: "text", label: "Textos" },
];

const REELS_VIBE_PRESETS = [
  {
    id: "clauthor-signal",
    label: "Clauthor Red",
    swatch: "#e11d48",
    bannerPatch: {
      enabled: true,
      backgroundColor: "#e11d48",
      textColor: "#ffffff",
      borderColor: "#fda4af",
      borderRadius: 999,
      verticalPosition: 50,
    },
  },
  {
    id: "minimal-dark",
    label: "Minimal Dark",
    swatch: "#18181b",
    bannerPatch: {
      enabled: true,
      backgroundColor: "#09090b",
      textColor: "#fafafa",
      borderColor: "#3f3f46",
      borderRadius: 14,
      verticalPosition: 50,
    },
  },
  {
    id: "editorial-white",
    label: "Editorial Clean",
    swatch: "#f4f4f5",
    bannerPatch: {
      enabled: true,
      backgroundColor: "#ffffff",
      textColor: "#09090b",
      borderColor: "#e4e4e7",
      borderRadius: 12,
      verticalPosition: 48,
    },
  },
  {
    id: "cinema-gold",
    label: "Luxury Gold",
    swatch: "#eab308",
    bannerPatch: {
      enabled: true,
      backgroundColor: "#18181b",
      textColor: "#fde047",
      borderColor: "#eab308",
      borderRadius: 10,
      verticalPosition: 52,
    },
  },
] as const;

function FilePreview({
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
      className="reels-chat-file-preview"
      src={url}
      muted
      playsInline
      preload="metadata"
      aria-label={name}
    />
  ) : (
    <img className="reels-chat-file-preview" src={url} alt={name ?? "Imagem enviada"} />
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
  onUpdateDuration,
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
  onCreate: () => void;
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
  // Keep the latest step (and its approval card) visible at the bottom of the conversation.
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
  const needsSecondary = project?.design.layout !== "single";
  const needsTertiary = project?.design.layout === "split-triple";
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
  const filteredReferences = references.filter((ref) => {
    const q = referenceQuery.trim().toLowerCase();
    if (!q) return true;
    return `${ref.profile_name} ${ref.theme} ${ref.hook} ${ref.notes} ${ref.url}`.toLowerCase().includes(q);
  });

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
    <div className="reels-chat-flow" ref={flowRef}>
      <div className="reels-chat-intro">
        <span className="reels-chat-agent-icon">
          <Clapperboard size={16} />
        </span>
        <div style={{ flex: 1 }}>
          <span>TIME DE PRODUÇÃO DE REELS IA</span>
          <p>
            {initialRequest ||
              "Produza manualmente com 5 layouts ou ative o Piloto Automático para gerar o mês inteiro do seu segmento."}
          </p>
        </div>
        <div className="rap-mode-switch" role="tablist" aria-label="Modo do Estúdio de Reels">
          <button
            type="button"
            role="tab"
            aria-selected={studioMode === "manual"}
            className={`rap-mode-btn${studioMode === "manual" ? " is-active" : ""}`}
            onClick={() => setStudioMode("manual")}
          >
            Estúdio Manual
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioMode === "autopilot"}
            className={`rap-mode-btn${studioMode === "autopilot" ? " is-active" : ""}`}
            onClick={() => setStudioMode("autopilot")}
          >
            <Zap size={12} /> Piloto Automático
          </button>
        </div>
      </div>

      {studioMode === "autopilot" ? (
        <ReelsAutopilotPanel
          webReferences={webReferences}
          webRefSearching={webRefSearching}
          onSearchWebReferences={onSearchWebReferences}
          onOpenInEditor={(item: AutopilotQueueItem) => {
            if (!project) onCreate();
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
        <section className="reels-chat-empty reels-launchpad">
          <div className="reels-launchpad-head">
            <span className="reels-launchpad-kicker">REELS STUDIO · 9:16</span>
            <h3>
              {initialRequest ? "Pedido entendido. Vamos montar essa série." : "Crie Reels virais em 1 clique"}
            </h3>
            <p>Escolha um formato pronto abaixo ou comece subindo seus vídeos — com edição ao vivo e exportação imediata.</p>
          </div>
          <div className="reels-launchpad-grid">
            <button type="button" className="reels-launchpad-card" onClick={onCreate} disabled={saving}>
              <span className="reels-launchpad-icon"><Clapperboard size={16} /></span>
              <div>
                <em>9:16 · TELA CHEIA</em>
                <strong>Reels Viral com Faixa</strong>
                <span>1 vídeo vertical com gancho de 3s e legenda moderna</span>
              </div>
            </button>
            <button type="button" className="reels-launchpad-card" onClick={onCreate} disabled={saving}>
              <span className="reels-launchpad-icon"><Layers3 size={16} /></span>
              <div>
                <em>50/50 · DUALIDADE</em>
                <strong>Antes &amp; Depois Dividido</strong>
                <span>2 vídeos na mesma tela com faixa central de impacto</span>
              </div>
            </button>
            <button type="button" className="reels-launchpad-card" onClick={onCreate} disabled={saving}>
              <span className="reels-launchpad-icon"><Upload size={16} /></span>
              <div>
                <em>ESCALA · LOTE</em>
                <strong>Produção em Lote (10+ Vídeos)</strong>
                <span>Suba vários clipes e gere variações em sequência</span>
              </div>
            </button>
            <button type="button" className="reels-launchpad-card" onClick={onCreate} disabled={saving}>
              <span className="reels-launchpad-icon"><Zap size={16} /></span>
              <div>
                <em>TRÁFEGO · ADS</em>
                <strong>Anúncio de Alta Conversão</strong>
                <span>Estrutura Hook 3s → Prova Visual → CTA pronto</span>
              </div>
            </button>
          </div>
          <button className="ds-btn ds-btn-primary reels-launchpad-cta" onClick={onCreate} disabled={saving}>
            {saving ? <LoaderCircle size={14} className="ms-spinner" /> : <ArrowRight size={14} />}{" "}
            Começar agora pelas mídias
          </button>
        </section>
      ) : (
        <>
          <div className="reels-chat-steps" aria-label="Etapas da produção">
            {STEPS.map((step, index) => (
              <button
                key={step.id}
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

          {/* Interactive Studio Toolbar inside Chat */}
          <div className="reels-studio-toolbar" role="toolbar" aria-label="Controles rápidos do estúdio">
            <div className="reels-studio-formats" aria-label="Proporção do vídeo">
              {ASPECT_RATIO_PRESETS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  className={`reels-studio-chip ${activeRatio === fmt.id ? "is-active" : ""}`}
                  title={fmt.platform}
                  onClick={() => onUpdateDesign?.({ aspectRatio: fmt.id })}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
            <div className="reels-studio-actions">
              <button
                type="button"
                className={`reels-studio-chip ${bannerEditorOpen ? "is-active" : ""}`}
                onClick={() => setBannerEditorOpen((v) => !v)}
              >
                <Type size={13} /> Faixa de texto
              </button>
              <button
                type="button"
                className={`reels-studio-chip ${trimOpen ? "is-active" : ""}`}
                onClick={() => setTrimOpen((v) => !v)}
              >
                <Scissors size={13} /> Corte & Foco
              </button>
              <button
                type="button"
                className={`reels-studio-chip ${refsOpen ? "is-active" : ""}`}
                onClick={() => setRefsOpen((v) => !v)}
              >
                <Search size={13} /> Referências ({references.length})
              </button>
              <button
                type="button"
                className="reels-studio-icon-btn"
                disabled={!canUndo}
                onClick={() => onUndo?.()}
                title="Desfazer última edição"
                aria-label="Desfazer"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                className="reels-studio-icon-btn"
                disabled={!canRedo}
                onClick={() => onRedo?.()}
                title="Refazer edição"
                aria-label="Refazer"
              >
                <Redo2 size={13} />
              </button>
            </div>
          </div>

          {/* 1-Click Viral Visual Style Presets */}
          {onUpdateDesign && (
            <div className="reels-vibe-bar" role="group" aria-label="Estilos visuais em 1 clique">
              <span className="reels-vibe-label">Estilo 1-Clique</span>
              <div className="reels-vibe-pills">
                {REELS_VIBE_PRESETS.map((preset) => {
                  const isActive =
                    activeBanner.enabled &&
                    activeBanner.backgroundColor.toLowerCase() === preset.bannerPatch.backgroundColor.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`reels-vibe-pill${isActive ? " is-active" : ""}`}
                      onClick={() =>
                        onUpdateDesign({
                          showCaptions: true,
                          banner: {
                            ...activeBanner,
                            ...preset.bannerPatch,
                            text: activeBanner.text || project.design.hook || "SEU GANCHO AQUI",
                          },
                        })
                      }
                    >
                      <span className="reels-vibe-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {primary && (primary.duration || primary.width || primary.aspectRatio) && (
            <div className="reels-media-meta-strip">
              <span><strong>Mídia:</strong> {primary.name}</span>
              {primary.duration ? <span>{primary.duration.toFixed(1)}s</span> : null}
              {primary.width && primary.height ? <span>{primary.width}×{primary.height}</span> : null}
              {primary.aspectRatio ? <span>Original {primary.aspectRatio}</span> : null}
            </div>
          )}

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
                  <span>Links e padrões visuais para inspiração. Respeita licenças e não baixa vídeos protegidos.</span>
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
                  onKeyDown={(e) => { if (e.key === "Enter" && referenceQuery.trim()) { e.preventDefault(); onSearchWebReferences?.(referenceQuery); } }}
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
                    Buscar na web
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
                        <span className="ds-badge">{item.source} · {item.author}</span>
                        <a href={item.url} target="_blank" rel="noreferrer" title="Visualizar referência">
                          <ExternalLink size={12} />
                        </a>
                      </div>
                      <strong>{item.title}</strong>
                      <small>{item.licenseLabel}</small>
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
                    placeholder="Cole um link de vídeo para analisar/salvar referência..."
                  />
                  <input
                    className="ds-input"
                    value={refThemeInput}
                    onChange={(e) => setRefThemeInput(e.target.value)}
                    placeholder="Tema (ex.: Perfume luxo)"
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
                    Salvar link
                  </button>
                </div>
              )}
              <div className="reels-inline-refs-grid">
                {filteredReferences.length ? (
                  filteredReferences.slice(0, 6).map((ref) => (
                    <div key={ref.id} className="reels-inline-ref-card">
                      <div className="reels-inline-ref-top">
                        <span className="ds-badge">{ref.profile_name || "Referência"}</span>
                        <a href={ref.url} target="_blank" rel="noreferrer" title="Abrir referência original">
                          <ExternalLink size={12} />
                        </a>
                      </div>
                      <strong>{ref.theme || "Referência audiovisual"}</strong>
                      {ref.hook && <p>Gancho: {ref.hook}</p>}
                      <small>Apenas referência visual · {ref.status}</small>
                    </div>
                  ))
                ) : (
                  <p className="reels-inline-refs-empty">Nenhuma referência encontrada. Cole um link acima para salvar e analisar.</p>
                )}
              </div>
            </div>
          )}

          {currentStep > 0 && (
            <div className="reels-convo-history is-compact" aria-label="Etapas concluídas">
              {STEPS.slice(0, currentStep).map((step) => (
                <button
                  key={step.id}
                  type="button"
                  className="reels-convo-approved-chip"
                  onClick={() => onStage(step.id)}
                  disabled={stage === "done" || generating}
                >
                  <Check size={11} />
                  <span>{step.label}</span>
                </button>
              ))}
            </div>
          )}

          {stage === "media" && (
            <section className="reels-convo" aria-label="Etapa de mídias">
              <div className="reels-convo-msg">
                <span className="reels-convo-author">Passo 1 · Formato da tela</span>
                {onUpdateDesign && (
                  <div className="reels-dual-mode-bar" role="group" aria-label="Formato da tela do Reels">
                    <button
                      type="button"
                      className={`reels-banner-preset-pill ${project.design.layout === "single" ? "is-active" : ""}`}
                      onClick={() => onLayout("single")}
                    >
                      Tela Cheia (9:16)
                    </button>
                    <button
                      type="button"
                      className={`reels-banner-preset-pill ${project.design.layout === "split-horizontal" ? "is-active" : ""}`}
                      onClick={() =>
                        onUpdateDesign({
                          layout: "split-horizontal",
                          banner: {
                            ...activeBanner,
                            enabled: true,
                            verticalPosition: 50,
                            backgroundColor: activeBanner.backgroundColor === "#09090b" ? "#e11d48" : activeBanner.backgroundColor,
                            borderRadius: activeBanner.backgroundColor === "#09090b" ? 999 : activeBanner.borderRadius,
                            text: activeBanner.text || "ESCREVA AQUI NO MEIO",
                          },
                        })
                      }
                    >
                      Dualidade 50/50
                    </button>
                    <button
                      type="button"
                      className={`reels-banner-preset-pill ${project.design.layout === "split-vertical" ? "is-active" : ""}`}
                      onClick={() => onLayout("split-vertical")}
                    >
                      Lado a Lado
                    </button>
                    <button
                      type="button"
                      className={`reels-banner-preset-pill ${project.design.layout === "split-triple" ? "is-active" : ""}`}
                      onClick={() => onLayout("split-triple")}
                    >
                      3 Telas (Triple)
                    </button>
                    <button
                      type="button"
                      className={`reels-banner-preset-pill ${project.design.layout === "picture-in-picture" ? "is-active" : ""}`}
                      onClick={() => onLayout("picture-in-picture")}
                    >
                      PiP / Reação
                    </button>
                  </div>
                )}

                <span className="reels-convo-author" style={{ marginTop: 14, display: "block" }}>
                  Passo 2 · Envie {needsTertiary ? "seus 3 vídeos ou fotos" : needsSecondary ? "seus 2 vídeos ou fotos" : "seu vídeo ou lote de vídeos"}
                </span>

                {onUploadBatchMedia && (
                  <div className="reels-batch-box">
                    <div className="reels-batch-head">
                      <div>
                        <strong style={{ fontSize: 12 }}>
                          {project.media.gallery?.length
                            ? `${project.media.gallery.length} mídia(s) carregada(s)`
                            : primary
                              ? "1 mídia carregada"
                              : "Suba 1 ou vários vídeos de uma vez"}
                        </strong>
                        <p style={{ fontSize: 11, margin: "2px 0 0", opacity: 0.78 }}>
                          {needsTertiary
                            ? "Ao subir 3 mídias de uma vez, as 3 telas já são preenchidas automaticamente."
                            : needsSecondary
                              ? "Ao subir 2 mídias de uma vez, a tela dividida já é montada automaticamente."
                              : "Clique em qualquer miniatura abaixo para visualizar e editar."}
                        </p>
                      </div>
                      <label className="ds-btn ds-btn-primary ds-btn-sm" style={{ cursor: "pointer" }}>
                        <Upload size={13} />
                        <span>{saving ? "Enviando..." : project.media.gallery?.length ? "+ Adicionar mídias" : "Subir vídeos ou fotos"}</span>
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
                    </div>

                    {project.media.gallery && project.media.gallery.length > 0 && (
                      <div className="reels-visual-batch-grid" aria-label="Visualização dos vídeos enviados">
                        {project.media.gallery.map((item, idx) => {
                          const isActive = project.media.primary?.path === item.path;
                          const itemUrl = mediaUrls[item.path];
                          return (
                            <div key={item.path} className={`reels-visual-batch-card ${isActive ? "is-active" : ""}`}>
                              <button
                                type="button"
                                className="reels-visual-batch-thumb"
                                onClick={() => onSelectBatchMedia?.(idx)}
                                title={`Visualizar Vídeo ${idx + 1}: ${item.name}`}
                              >
                                {itemUrl ? (
                                  isVideo(item.mimeType) ? (
                                    <video src={itemUrl} muted playsInline preload="metadata" />
                                  ) : (
                                    <img src={itemUrl} alt={item.name} />
                                  )
                                ) : (
                                  <LoaderCircle size={16} className="ms-spinner" />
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
                )}

                {(!onUploadBatchMedia || needsSecondary) && (
                  <div className="reels-convo-uploads" style={{ marginTop: 10 }}>
                    {!onUploadBatchMedia && (
                      <label className={`reels-convo-file ${primary ? "has-file" : ""}`}>
                        {primary ? (
                          <FilePreview path={primary.path} name={primary.name} mimeType={primary.mimeType} url={mediaUrls[primary.path]} />
                        ) : (
                          <span className="reels-convo-file-icon"><Upload size={14} /></span>
                        )}
                        <span className="reels-convo-file-text">
                          <strong>{primary ? primary.name : "Mídia 1 (Principal)"}</strong>
                          <small>{primary ? "Trocar arquivo" : "Topo / Tela cheia"}</small>
                        </span>
                        <input type="file" hidden accept="video/*,image/*" onChange={(event) => { setAdjusting(false); onUploadMedia("primary", event.target.files?.[0]); }} />
                      </label>
                    )}
                    {needsSecondary && (
                      <label className={`reels-convo-file ${secondary ? "has-file" : ""}`}>
                        {secondary ? (
                          <FilePreview
                            path={secondary.path}
                            name={secondary.name}
                            mimeType={secondary.mimeType}
                            url={mediaUrls[secondary.path]}
                          />
                        ) : (
                          <span className="reels-convo-file-icon"><Layers3 size={14} /></span>
                        )}
                        <span className="reels-convo-file-text">
                          <strong>
                            {secondary
                              ? secondary.name
                              : project.design.layout === "split-triple"
                                ? "2ª Mídia (Tela do meio)"
                                : project.design.layout === "split-vertical"
                                  ? "2ª Mídia (Lado direito)"
                                  : project.design.layout === "picture-in-picture"
                                    ? "2ª Mídia (Janela flutuante)"
                                    : "2ª Mídia (Metade de baixo)"}
                          </strong>
                          <small>{secondary ? "Trocar arquivo" : "Clique para enviar"}</small>
                        </span>
                        <input
                          type="file"
                          hidden
                          accept="video/*,image/*,.mp4,.mov,.webm,.m4v,.png,.jpg,.jpeg,.webp"
                          onChange={(event) => { setAdjusting(false); onUploadMedia("secondary", event.target.files?.[0]); }}
                        />
                      </label>
                    )}
                    {needsTertiary && (
                      <label className={`reels-convo-file ${tertiary ? "has-file" : ""}`}>
                        {tertiary ? (
                          <FilePreview
                            path={tertiary.path}
                            name={tertiary.name}
                            mimeType={tertiary.mimeType}
                            url={mediaUrls[tertiary.path]}
                          />
                        ) : (
                          <span className="reels-convo-file-icon"><Layers3 size={14} /></span>
                        )}
                        <span className="reels-convo-file-text">
                          <strong>{tertiary ? tertiary.name : "3ª Mídia (Tela de baixo)"}</strong>
                          <small>{tertiary ? "Trocar arquivo" : "Clique para enviar"}</small>
                        </span>
                        <input
                          type="file"
                          hidden
                          accept="video/*,image/*,.mp4,.mov,.webm,.m4v,.png,.jpg,.jpeg,.webp"
                          onChange={(event) => { setAdjusting(false); onUploadMedia("tertiary", event.target.files?.[0]); }}
                        />
                      </label>
                    )}
                  </div>
                )}

                {onUpdateDesign && (
                  <>
                    <span className="reels-convo-author" style={{ marginTop: 14, display: "block" }}>
                      Passo 3 · Assinatura da marca (opcional)
                    </span>
                    <div className="reels-quick-sig-bar" role="region" aria-label="Assinatura rápida do Reels">
                      <label className="reels-quick-sig-toggle">
                        <input
                          type="checkbox"
                          checked={project.design.signatureEnabled}
                          onChange={(e) => onUpdateDesign({ signatureEnabled: e.target.checked })}
                        />
                        <span>Exibir</span>
                      </label>
                      <input
                        type="text"
                        className="reels-quick-sig-input"
                        value={brand.signature_text || brand.instagram_handle || ""}
                        onChange={(e) => onBrandChange({ signature_text: e.target.value })}
                        placeholder="@suamarca"
                      />
                      <div className="reels-quick-sig-pos">
                        {([
                          { id: "top-left", label: "Topo Esq" },
                          { id: "top-right", label: "Topo Dir" },
                          { id: "bottom-left", label: "Base Esq" },
                        ] as const).map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            className={`reels-studio-chip ${project.design.signaturePosition === pos.id ? "is-active" : ""}`}
                            onClick={() => onUpdateDesign({ signatureEnabled: true, signaturePosition: pos.id })}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {mediaReady && !adjusting && (
                <div className="reels-convo-msg">
                  <span className="reels-convo-author">Time de Reels</span>
                  <p>
                    Confira os materiais enviados. Podemos seguir para a próxima etapa?
                    <small> {count} {count === 1 ? "Reel planejado" : "Reels planejados"}</small>
                  </p>
                  <ApprovalCard
                    title="Mídias prontas"
                    description="Confira as mídias e aprove para seguir para a marca."
                    approveLabel="Sim, continuar"
                    editLabel="Não, ajustar"
                    disabled={saving}
                    onApprove={() => onStage("brand")}
                    onEdit={() => setAdjusting(true)}
                  />
                </div>
              )}
              {mediaReady && adjusting && (
                <div className="reels-convo-msg">
                  <span className="reels-convo-author">Time de Reels</span>
                  <p>Sem problema. Toque em uma mídia acima para trocar. Quando estiver tudo certo:</p>
                  <div className="reels-convo-choices">
                    <button className="reels-convo-choice" onClick={() => setAdjusting(false)}>
                      <Check size={13} /> Pronto, revisar de novo
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {stage === "brand" && (
            <section className="reels-chat-section">
              <div className="reels-chat-section-heading">
                <span>ETAPA 2</span>
                <h3>Agora, sua marca.</h3>
                <p>Logo e assinatura entram automaticamente nos quatro modelos.</p>
              </div>
              <div className="reels-chat-brand-grid">
                {(["logo", "signature"] as const).map((kind) => {
                  const path = kind === "logo" ? brand.logo_path : brand.signature_path;
                  const url = path ? mediaUrls[path] : undefined;
                  return (
                    <label
                      className={`reels-chat-brand-upload ${path ? "has-file" : ""}`}
                      key={kind}
                    >
                      {url ? (
                        <img src={url} alt={kind === "logo" ? "Seu logo" : "Sua assinatura"} />
                      ) : (
                        <ImageIcon size={19} />
                      )}
                      <strong>
                        {path
                          ? `Substituir ${kind === "logo" ? "logo" : "assinatura"}`
                          : `Enviar ${kind === "logo" ? "logo" : "assinatura"}`}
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
                  Assinatura em texto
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
                  Aplicar minha marca <ArrowRight size={14} />
                </button>
              </div>
            </section>
          )}

          {stage === "template" && (
            <section className="reels-chat-section">
              <div className="reels-chat-section-heading">
                <span>ETAPA 3</span>
                <h3>Escolha um dos quatro modelos.</h3>
                <p>Todos mantêm seu logo, sua assinatura e um fundo de leitura atrás dos textos.</p>
              </div>
              <div className="reels-chat-layouts">
                {REELS_CHAT_LAYOUTS.map((layout) => (
                  <button
                    key={layout.id}
                    className={project.design.layout === layout.id ? "is-selected" : ""}
                    onClick={() => onLayout(layout.id)}
                  >
                    <span className={`reels-chat-layout-thumb layout-${layout.id}`}>
                      <i />
                      <i />
                      <b />
                    </span>
                    <strong>{layout.name}</strong>
                    <small>{layout.description}</small>
                    {project.design.layout === layout.id && <CheckCircle2 size={15} />}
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
                  {generating ? (
                    <LoaderCircle size={14} className="ms-spinner" />
                  ) : (
                    <Zap size={14} />
                  )}
                  {generating
                    ? `Criando ${count} ${count === 1 ? "roteiro" : "roteiros"}...`
                    : variations.length === count
                      ? "Editar textos"
                      : "Criar textos com IA"}
                </button>
              </div>
            </section>
          )}

          {stage === "text" && (
            <section className="reels-chat-section reels-chat-editor">
              <div className="reels-chat-section-heading">
                <span>
                  ETAPA 4 · {count} {count === 1 ? "VERSÃO" : "VERSÕES"}
                </span>
                <h3>Deixe os textos do seu jeito.</h3>
                <p>Selecione cada Reel, edite o que quiser e veja o resultado antes de aprovar.</p>
              </div>
              <div className="reels-chat-version-tabs">
                {variations.map((variation, index) => (
                  <button
                    key={`${variation.name}-${index}`}
                    className={selectedIndex === index ? "is-selected" : ""}
                    onClick={() => onSelectVariation(index)}
                  >
                    Reel {index + 1}
                  </button>
                ))}
              </div>
              {variations.length > 1 && (
                <div className="reels-versions-gallery" aria-label="Galeria de versões geradas">
                  {variations.map((variation, index) => {
                    const isFav = favorites.includes(index);
                    return (
                      <div
                        key={`gallery-${variation.name}-${index}`}
                        className={`reels-version-card ${selectedIndex === index ? "is-selected" : ""}`}
                      >
                        <div className="reels-version-card-head">
                          <span className="ds-badge">{activeRatio} · {project.duration_seconds}s</span>
                          <button
                            type="button"
                            className={`reels-version-fav ${isFav ? "is-fav" : ""}`}
                            onClick={() => setFavorites((prev) => prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index])}
                            aria-label="Favoritar versão"
                          >
                            <Star size={12} fill={isFav ? "currentColor" : "none"} />
                          </button>
                        </div>
                        <strong>{variation.name || `Versão ${index + 1}`}</strong>
                        <p>{variation.hook}</p>
                        <div className="reels-version-card-actions">
                          <button type="button" className="reels-studio-chip" onClick={() => { onSelectVariation(index); onStage("text"); }}>
                            <Pencil size={11} /> Editar
                          </button>
                          <button type="button" className="reels-studio-chip" onClick={() => onSelectVariation(index)}>
                            Visualizar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {project.media.gallery && project.media.gallery.length > 1 && (
                <div className="reels-batch-strip" aria-label="Vídeos carregados no lote">
                  {project.media.gallery.map((item, idx) => (
                    <button
                      key={item.path}
                      type="button"
                      className={`reels-batch-chip ${project.media.primary?.path === item.path ? "is-active" : ""}`}
                      onClick={() => onSelectBatchMedia?.(idx)}
                    >
                      <strong>Vídeo {idx + 1}</strong>
                      <span>{item.name.length > 16 ? `${item.name.slice(0, 16)}…` : item.name}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="reels-chat-editor-grid">
                <div className="reels-chat-text-fields">
                  {onUpdateDesign && (
                    <div className="reels-modern-banner-card">
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <strong style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <Zap size={13} /> Faixa Central da Dualidade (Design Moderno)
                        </strong>
                        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={project.design.showCaptions}
                            onChange={(e) => onUpdateDesign({ showCaptions: e.target.checked })}
                          />
                          <span>Legenda na tela</span>
                        </label>
                      </div>
                      <input
                        className="ds-input"
                        value={activeBanner.text}
                        onChange={(e) =>
                          onUpdateDesign({
                            banner: {
                              ...activeBanner,
                              enabled: true,
                              verticalPosition: 50,
                              text: e.target.value,
                            },
                          })
                        }
                        placeholder="Escreva o texto bem no meio da dualidade..."
                      />
                      <div className="reels-banner-preset-row">
                        {BANNER_STYLE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className={`reels-banner-preset-pill ${activeBanner.backgroundColor === preset.patch.backgroundColor && activeBanner.borderRadius === preset.patch.borderRadius ? "is-active" : ""}`}
                            onClick={() =>
                              onUpdateDesign({
                                banner: {
                                  ...activeBanner,
                                  ...preset.patch,
                                  text: activeBanner.text || "ESCREVA AQUI NO MEIO",
                                },
                              })
                            }
                          >
                            <i className="reels-banner-swatch" style={{ background: preset.patch.backgroundColor, borderColor: preset.patch.borderColor }} />
                            <span>{preset.label}</span>
                          </button>
                        ))}
                        <button
                          type="button"
                          className="reels-banner-preset-pill"
                          onClick={() => setBannerEditorOpen((prev) => !prev)}
                        >
                          {bannerEditorOpen ? "Fechar ajustes" : "Ajuste fino"}
                        </button>
                      </div>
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
                    Chamada final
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
                  <button className="ds-btn ds-btn-secondary" onClick={() => onStage("media")}>
                    <Pencil size={13} /> Trocar vídeo ou imagem
                  </button>
                </div>
                <div className="reels-chat-preview">{preview}</div>
              </div>
              <div className="reels-chat-actions">
                <button className="ds-btn ds-btn-ghost" onClick={() => onStage("template")}>
                  <ArrowLeft size={14} /> Modelo
                </button>
                <button className="ds-btn ds-btn-primary" onClick={() => onStage("review")}>
                  Revisar {count > 1 ? "a série" : "o Reel"} <ArrowRight size={14} />
                </button>
              </div>
            </section>
          )}

          {stage === "review" && (
            <section className="reels-chat-section">
              <div className="reels-chat-section-heading">
                <span>REVISÃO FINAL</span>
                <h3>Você aprova. O time finaliza.</h3>
                <p>
                  Confira cada versão. A aprovação cria {count}{" "}
                  {count === 1 ? "Reel independente" : "Reels independentes"} para exportação.
                </p>
              </div>
              <div className="reels-chat-version-tabs">
                {variations.map((variation, index) => (
                  <button
                    key={`${variation.name}-${index}`}
                    className={selectedIndex === index ? "is-selected" : ""}
                    onClick={() => onSelectVariation(index)}
                  >
                    Reel {index + 1}
                  </button>
                ))}
              </div>
              {variations.length > 1 && (
                <div className="reels-versions-gallery" aria-label="Galeria de versões geradas">
                  {variations.map((variation, index) => {
                    const isFav = favorites.includes(index);
                    return (
                      <div
                        key={`gallery-${variation.name}-${index}`}
                        className={`reels-version-card ${selectedIndex === index ? "is-selected" : ""}`}
                      >
                        <div className="reels-version-card-head">
                          <span className="ds-badge">{activeRatio} · {project.duration_seconds}s</span>
                          <button
                            type="button"
                            className={`reels-version-fav ${isFav ? "is-fav" : ""}`}
                            onClick={() => setFavorites((prev) => prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index])}
                            aria-label="Favoritar versão"
                          >
                            <Star size={12} fill={isFav ? "currentColor" : "none"} />
                          </button>
                        </div>
                        <strong>{variation.name || `Versão ${index + 1}`}</strong>
                        <p>{variation.hook}</p>
                        <div className="reels-version-card-actions">
                          <button type="button" className="reels-studio-chip" onClick={() => { onSelectVariation(index); onStage("text"); }}>
                            <Pencil size={11} /> Editar
                          </button>
                          <button type="button" className="reels-studio-chip" onClick={() => onSelectVariation(index)}>
                            Visualizar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="reels-chat-review-grid">
                <div className="reels-chat-preview">{preview}</div>
                <div className="reels-chat-quality">
                  <span className={`ds-badge quality-${quality?.classification}`}>
                    {quality ? QUALITY_LABELS[quality.classification] : "Revisão pendente"}
                  </span>
                  {quality?.checks
                    .filter((check) =>
                      ["media", "signature", "hook", "cta", "caption"].includes(check.key),
                    )
                    .map((check) => (
                      <div key={check.key} className={check.passed ? "is-ok" : "is-pending"}>
                        {check.passed ? <Check size={13} /> : <AlertCircle size={13} />}
                        <span>{check.label}</span>
                      </div>
                    ))}
                  <button className="ds-btn ds-btn-ghost" onClick={() => onStage("text")}>
                    <Pencil size={13} /> Editar textos
                  </button>
                  <button className="ds-btn ds-btn-ghost" onClick={() => onStage("media")}>
                    <Upload size={13} /> Editar mídias
                  </button>
                </div>
              </div>
              <ApprovalCard
                title={`${count > 1 ? `${count} Reels prontos` : "Reel pronto"} para aprovação`}
                description="Nada é publicado automaticamente. Aprove para salvar ou ajuste os textos."
                approveLabel={`Aprovar ${count > 1 ? `${count} Reels` : "Reel"}`}
                editLabel="Editar textos"
                disabled={approveBlocked}
                busy={saving}
                onApprove={() => void onApprove()}
                onEdit={() => onStage("text")}
              />
            </section>
          )}

          {stage === "done" && (
            <section className="reels-chat-section reels-chat-done">
              <div className="reels-chat-section-heading">
                <span>SÉRIE APROVADA</span>
                <h3>
                  {count} {count === 1 ? "Reel aprovado" : "Reels aprovados"}.
                </h3>
                <p>
                  A série está salva na sua conta. Exporte a versão aberta ou continue conversando
                  para criar outra.
                </p>
              </div>
              <div className="reels-chat-done-grid">
                <div className="reels-chat-preview">{preview}</div>
                <div className="reels-export-box">
                  <ShieldCheck size={24} />
                  <strong>Identidade e textos aplicados ({activeRatio}).</strong>
                  <p>Renderização real no navegador em MP4/WebM sem publicar nada automaticamente.</p>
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
                        className={`reels-studio-chip ${(project.design.exportResolution ?? "720p") === res ? "is-active" : ""}`}
                        onClick={() => onUpdateDesign?.({ exportResolution: res })}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                  <div className="reels-export-actions">
                    <button className="ds-btn ds-btn-primary" onClick={onExport} disabled={exporting}>
                      {exporting ? (
                        <LoaderCircle size={14} className="ms-spinner" />
                      ) : (
                        <Download size={14} />
                      )}
                      {exporting ? `Renderizando ${exportProgress}%` : `Exportar ${activeRatio}`}
                    </button>
                    {onExportAllBatch && project.media.gallery && project.media.gallery.length > 1 && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary"
                        onClick={onExportAllBatch}
                        disabled={exporting}
                      >
                        <Download size={14} /> Exportar todos os {project.media.gallery.length} vídeos
                      </button>
                    )}
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary"
                      onClick={() => void onGenerate()}
                      disabled={generating}
                    >
                      <Zap size={14} /> Nova variação
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}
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

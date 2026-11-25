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
  Image as ImageIcon,
  Layers3,
  LoaderCircle,
  Pencil,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { ReelsPreview } from "./reels-preview";
import { REELS_CHAT_LAYOUTS } from "@/lib/reels/reels-chat";
import { QUALITY_LABELS, type ReelsQuality } from "@/lib/reels/reels-quality";
import {
  isVideo,
  type ReelsBrandKit,
  type ReelsLayout,
  type ReelsProject,
} from "@/lib/reels/reels-types";

export type ReelsChatStage = "media" | "brand" | "template" | "text" | "review" | "done";
type Notice = { type: "success" | "error"; text: string } | null;
type EditableText = "hook" | "captionText" | "cta";

const STEPS: Array<{ id: ReelsChatStage; label: string }> = [
  { id: "media", label: "Mídias" },
  { id: "brand", label: "Marca" },
  { id: "template", label: "Modelo" },
  { id: "text", label: "Textos" },
];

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
  onDismissNotice,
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
  onUploadMedia: (slot: "primary" | "secondary", file: File | undefined) => void;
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
  onDismissNotice: () => void;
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
  const mediaReady = Boolean(primary && (!needsSecondary || secondary));
  const [adjusting, setAdjusting] = useState(false);
  const approveBlocked = saving || quality?.classification === "precisa_alteracao";

  const preview = project ? (
    <ReelsPreview
      project={project}
      brand={brand}
      primaryUrl={primary ? (mediaUrls[primary.path] ?? "") : ""}
      secondaryUrl={secondary ? (mediaUrls[secondary.path] ?? "") : ""}
      logoUrl={logoUrl ?? null}
      signatureUrl={signatureUrl ?? null}
    />
  ) : null;

  return (
    <div className="reels-chat-flow" ref={flowRef}>
      <div className="reels-chat-intro">
        <span className="reels-chat-agent-icon">
          <Clapperboard size={16} />
        </span>
        <div>
          <span>TIME DE PRODUÇÃO DE REELS IA</span>
          <p>
            {initialRequest ||
              "Conte sua ideia no chat. Eu organizo a série e você só revisa e aprova."}
          </p>
        </div>
      </div>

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
        <section className="reels-chat-empty">
          <Sparkles size={18} />
          <h3>
            {initialRequest ? "Pedido entendido. Vamos montar essa série." : "O que vamos criar?"}
          </h3>
          <p>Envie suas mídias, logo e assinatura por etapas. Sem abrir outra tela.</p>
          <button className="ds-btn ds-btn-primary" onClick={onCreate} disabled={saving}>
            {saving ? <LoaderCircle size={14} className="ms-spinner" /> : <ArrowRight size={14} />}{" "}
            Começar pelas mídias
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

          {currentStep > 0 && (
            <div className="reels-convo-history" aria-label="Etapas aprovadas">
              {STEPS.slice(0, currentStep).map((step) => (
                <div key={step.id} className="reels-convo-approved">
                  <span><Check size={11} /> {step.label}</span>
                  <p>Aprovado! Pode seguir.</p>
                </div>
              ))}
            </div>
          )}

          {stage === "media" && (
            <section className="reels-convo" aria-label="Etapa de mídias">
              <div className="reels-convo-msg">
                <span className="reels-convo-author">Time de Reels</span>
                <p>
                  Vamos começar. Envie o vídeo ou imagem principal
                  {needsSecondary ? " e a segunda mídia para a dualidade." : ". A segunda mídia é opcional."}
                </p>
                <div className="reels-convo-uploads">
                  <label className={`reels-convo-file ${primary ? "has-file" : ""}`}>
                    {primary ? (
                      <FilePreview
                        path={primary.path}
                        name={primary.name}
                        mimeType={primary.mimeType}
                        url={mediaUrls[primary.path]}
                      />
                    ) : (
                      <span className="reels-convo-file-icon"><Upload size={14} /></span>
                    )}
                    <span className="reels-convo-file-text">
                      <strong>{primary ? primary.name : "Mídia principal"}</strong>
                      <small>{primary ? "Trocar arquivo" : "Vídeo ou imagem"}</small>
                    </span>
                    <input
                      type="file"
                      hidden
                      accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                      onChange={(event) => { setAdjusting(false); onUploadMedia("primary", event.target.files?.[0]); }}
                    />
                  </label>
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
                      <strong>{secondary ? secondary.name : "Segunda mídia"}</strong>
                      <small>
                        {secondary ? "Trocar arquivo" : needsSecondary ? "Necessária" : "Opcional"}
                      </small>
                    </span>
                    <input
                      type="file"
                      hidden
                      accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                      onChange={(event) => { setAdjusting(false); onUploadMedia("secondary", event.target.files?.[0]); }}
                    />
                  </label>
                </div>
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
                    <Sparkles size={14} />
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
              <div className="reels-chat-editor-grid">
                <div className="reels-chat-text-fields">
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
                <div>
                  <ShieldCheck size={24} />
                  <strong>Identidade e textos aplicados.</strong>
                  <p>O download usa formato vertical 9:16 e não publica nada sem você.</p>
                  <button className="ds-btn ds-btn-primary" onClick={onExport} disabled={exporting}>
                    {exporting ? (
                      <LoaderCircle size={14} className="ms-spinner" />
                    ) : (
                      <Download size={14} />
                    )}
                    {exporting ? `Exportando ${exportProgress}%` : "Exportar este Reel"}
                  </button>
                </div>
              </div>
            </section>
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
      <span className="reels-approval-icon" aria-hidden="true"><Clapperboard size={18} /></span>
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

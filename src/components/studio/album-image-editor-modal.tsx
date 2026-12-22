import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Coins,
  Eye,
  History,
  LoaderCircle,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MAX_IMAGE_VARIATIONS,
  SINGLE_IMAGE_CREDIT_COST,
  VARIATION_LIMIT_MESSAGE,
  buildRegenerationPromptPreview,
  computeCreditOperationPreview,
  getImageVariationState,
  type AlbumVisualContext,
} from '@/lib/studio/album-visual-context';
import type { AlbumImageVersion } from '@/lib/studio/user-albums';

export interface EditableAlbumImageItem {
  id: string;
  sceneId: string;
  sceneTitle: string;
  imageUrl: string;
  formatLabel: string;
  watermarked?: boolean;
  variationCount: number;
  activeVersionId: string;
  originalPrompt: string;
  currentPrompt?: string;
  versions: AlbumImageVersion[];
}

export interface RegenerateImageRequestPayload {
  imageId: string;
  originalPrompt: string;
  editedPrompt: string;
  feedback: string;
  finalPrompt: string;
  idempotencyKey: string;
}

export type RegenerateImageOutcome =
  | {
      ok: true;
      newVersion: AlbumImageVersion;
      variationCount: number;
    }
  | {
      ok: false;
      code?: string;
      message: string;
      retrySafe?: boolean;
    };

export interface AlbumImageEditorModalProps {
  open: boolean;
  initialMode: 'edit' | 'regenerate';
  image: EditableAlbumImageItem | null;
  albumTitle: string;
  isPaidAlbum: boolean;
  visualContext: AlbumVisualContext;
  availableCredits: number;
  isAdmin: boolean;
  onClose: () => void;
  onRegenerate: (payload: RegenerateImageRequestPayload) => Promise<RegenerateImageOutcome>;
  onSelectVersion: (imageId: string, versionId: string) => Promise<void> | void;
  onOpenAddCredits?: () => void;
}

const QUICK_FEEDBACK_CHIPS = [
  'Ajustar a iluminação',
  'Melhorar o enquadramento',
  'Simplificar o fundo',
  'Preservar melhor a aparência original',
] as const;

function formatVersionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Agora';
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AlbumImageEditorModal({
  open,
  initialMode,
  image,
  albumTitle,
  isPaidAlbum,
  visualContext,
  availableCredits,
  isAdmin,
  onClose,
  onRegenerate,
  onSelectVersion,
  onOpenAddCredits,
}: AlbumImageEditorModalProps) {
  const [activeTab, setActiveTab] = useState<'editor' | 'compare'>('editor');
  const [feedback, setFeedback] = useState('');
  const [editedPrompt, setEditedPrompt] = useState('');
  const [showPromptDetails, setShowPromptDetails] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [showVisualContext, setShowVisualContext] = useState(false);

  const [genStatus, setGenStatus] = useState<'idle' | 'generating' | 'completed' | 'failed'>('idle');
  const [genError, setGenError] = useState('');
  const [retryBlocked, setRetryBlocked] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const selectingRef = useRef(false);
  const [pendingCandidateVersion, setPendingCandidateVersion] = useState<AlbumImageVersion | null>(null);
  const [previousVersionBeforeGen, setPreviousVersionBeforeGen] = useState<AlbumImageVersion | null>(null);
  const [compareMode, setCompareMode] = useState<'side-by-side' | 'slider'>('side-by-side');
  const [sliderPos, setSliderPos] = useState(50);
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');
  const [selectingVersionId, setSelectingVersionId] = useState<string | null>(null);

  const submittingRef = useRef(false);

  // Reset modal working state whenever a different image is opened
  useEffect(() => {
    if (!open || !image) return;
    setFeedback('');
    setEditedPrompt(image.originalPrompt || image.sceneTitle);
    setGenStatus('idle');
    setGenError('');
    setRetryBlocked(false);
    setSelectionError('');
    setAdvancedOpen(false);
    setPendingCandidateVersion(null);
    setPreviousVersionBeforeGen(null);
    setShowPromptDetails(false);
    setActiveTab('editor');
    const versions = image.versions;
    if (versions.length >= 2) {
      setCompareLeftId(versions[0].id);
      setCompareRightId(image.activeVersionId || versions[versions.length - 1].id);
    } else if (versions.length === 1) {
      setCompareLeftId(versions[0].id);
      setCompareRightId(versions[0].id);
    }
  }, [open, image?.id, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && genStatus !== 'generating' && !selectingRef.current && !submittingRef.current) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, genStatus, onClose]);

  const variationState = useMemo(
    () => getImageVariationState(image?.variationCount),
    [image?.variationCount],
  );

  const creditPreview = useMemo(
    () =>
      computeCreditOperationPreview({
        availableCredits,
        operationCost: SINGLE_IMAGE_CREDIT_COST,
        isAdmin,
      }),
    [availableCredits, isAdmin],
  );

  const promptPreview = useMemo(() => {
    if (!image) return null;
    return buildRegenerationPromptPreview({
      originalPrompt: image.originalPrompt || image.sceneTitle,
      editedPrompt,
      feedback,
      visualContext,
      sceneTitle: image.sceneTitle,
    });
  }, [image, editedPrompt, feedback, visualContext]);

  useEffect(() => {
    if (open) scrollRef.current?.scrollTo?.({top:0,behavior:'auto'});
  }, [open, activeTab, genStatus === 'completed']);

  if (!open || !image || typeof document === 'undefined') return null;

  const versions = image.versions;
  const currentActiveVersion =
    versions.find((v) => v.id === image.activeVersionId) ?? versions[versions.length - 1];

  const leftCompareVersion =
    previousVersionBeforeGen ??
    versions.find((v) => v.id === compareLeftId) ??
    versions[0] ??
    currentActiveVersion;
  const rightCompareVersion =
    pendingCandidateVersion ??
    versions.find((v) => v.id === compareRightId) ??
    currentActiveVersion;

  const handleConfirmRegenerate = async () => {
    if (submittingRef.current || selectingRef.current || retryBlocked || genStatus === 'generating' || pendingCandidateVersion) return;
    if (variationState.limitReached) {
      setGenError(VARIATION_LIMIT_MESSAGE);
      return;
    }
    if (!creditPreview.hasEnoughCredits) {
      setGenError('Sem créditos suficientes para gerar esta variação (custo: 1 crédito).');
      return;
    }
    if (!promptPreview || feedback.length > 600 || (editedPrompt !== image.originalPrompt && editedPrompt.length > 2400)) return;

    submittingRef.current = true;
    setGenStatus('generating');
    setGenError('');
    setPreviousVersionBeforeGen(currentActiveVersion ?? null);

    try {
      const idempotencyKey = `regen_${crypto.randomUUID()}`;
      const res = await onRegenerate({
        imageId: image.id,
        originalPrompt: promptPreview.originalPrompt,
        editedPrompt: promptPreview.editedPrompt,
        feedback: promptPreview.feedback,
        finalPrompt: promptPreview.finalPrompt,
        idempotencyKey,
      });

      if (res.ok) {
        setPendingCandidateVersion(res.newVersion);
        setCompareLeftId(currentActiveVersion?.id ?? versions[0]?.id ?? '');
        setCompareRightId(res.newVersion.id);
        setGenStatus('completed');
        setActiveTab('compare');
      } else {
        setGenStatus('failed');
        setRetryBlocked(res.retrySafe !== true);
        setGenError(res.message || 'Não foi possível confirmar a edição. Confira o saldo e o histórico antes de repetir.');
      }
    } catch {
      setGenStatus('failed');
      setRetryBlocked(true);
      setGenError('Não foi possível confirmar a edição. Confira o saldo e o histórico antes de repetir.');
    } finally {
      submittingRef.current = false;
    }
  };

  const chooseVersion = async (versionId: string, close: boolean) => {
    if (selectingRef.current || submittingRef.current) return;
    selectingRef.current = true;
    setSelectingVersionId(versionId);
    setSelectionError('');
    try {
      await onSelectVersion(image.id, versionId);
      setPendingCandidateVersion(null);
      setPreviousVersionBeforeGen(null);
      if (close) onClose();
    } catch {
      setSelectionError('Não foi possível confirmar a escolha. Tente novamente; nenhuma nova geração será iniciada.');
    } finally {
      selectingRef.current = false;
      setSelectingVersionId(null);
    }
  };
  const handleAcceptVersion = (versionId: string) => chooseVersion(versionId, true);
  const handleRevertToPrevious = () => {
    const prevId = previousVersionBeforeGen?.id ?? currentActiveVersion?.id;
    if (prevId) return chooseVersion(prevId, false);
  };

  const handleCancelDecision = () => {
    setPendingCandidateVersion(null);
    setPreviousVersionBeforeGen(null);
    onClose();
  };

  const canTriggerRegen =
    !variationState.limitReached &&
    creditPreview.hasEnoughCredits &&
    genStatus !== 'generating' && !pendingCandidateVersion && !retryBlocked && !selectingVersionId && feedback.length <= 600 && (editedPrompt === image.originalPrompt || editedPrompt.length <= 2400);

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="album-image-editor-title"
      data-testid="album-image-editor-modal"
      onClick={() => {
        if (genStatus !== 'generating' && !selectingRef.current && !submittingRef.current) onClose();
      }}
    >
      <div
        className="album-edit-shell flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0c0c10] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/85">
                {image.formatLabel}
              </span>
              {isPaidAlbum && (
                <span
                  data-testid="editor-paid-album-badge"
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300"
                >
                  <CheckCircle2 size={11} /> Álbum já pago
                </span>
              )}
              <span
                data-testid="editor-variation-counter"
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                  variationState.limitReached
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    : 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                }`}
              >
                {variationState.currentCounterLabel} · {variationState.statusLabel}
              </span>
            </div>
            <h3 id="album-image-editor-title" className="mt-1.5 truncate text-base font-bold text-white">
              {image.sceneTitle}
            </h3>
            <p className="text-xs text-white/60">
              {albumTitle} · Edite e regenere somente esta imagem sem alterar nem cobrar pelo restante do álbum.
            </p>
          </div>
          <button
            type="button"
            disabled={genStatus === 'generating' || selectingVersionId !== null}
            onClick={onClose}
            aria-label="Fechar editor da imagem"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 hover:bg-white/15 disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-white/10 px-5 py-2.5" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'editor'}
            disabled={genStatus === 'generating' || selectingVersionId !== null || Boolean(pendingCandidateVersion)}
            onClick={() => setActiveTab('editor')}
            data-testid="editor-tab-edit"
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'editor'
                ? 'bg-white text-black'
                : 'border border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
            }`}
          >
            <Pencil size={12} /> Editar foto
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'compare'}
            disabled={genStatus === 'generating' || selectingVersionId !== null}
            onClick={() => setActiveTab('compare')}
            data-testid="editor-tab-compare"
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'compare'
                ? 'bg-white text-black'
                : 'border border-white/15 bg-white/5 text-white/80 hover:bg-white/10'
            }`}
          >
            <History size={12} /> Versões ({versions.length})
          </button>
        </div>

        {/* Scrollable Content */}
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
          {activeTab === 'editor' ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
              {/* Left Column: Current Active Image Preview + Inherited Album Context */}
              <div className="space-y-3">
                <div className="overflow-hidden rounded-xl border border-white/15 bg-black">
                  <img
                    src={currentActiveVersion?.imageUrl || image.imageUrl}
                    alt={image.sceneTitle}
                    className="album-edit-preview aspect-[4/5] w-full object-contain"
                  />
                  <div className="flex items-center justify-between border-t border-white/10 px-3 py-2 text-[11px] text-white/75">
                    <span>{currentActiveVersion?.label || 'Original'}</span>
                    <span className="text-emerald-300">Ativa no álbum</span>
                  </div>
                </div>

                {/* Inherited Global Album Visual Context */}
                <div className="hidden rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] lg:block">
                  <button
                    type="button"
                    onClick={() => setShowVisualContext((v) => !v)}
                    className="flex w-full items-center justify-between text-left font-semibold text-white/90"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles size={12} className="text-emerald-400" /> Contexto visual herdado
                    </span>
                    <span className="text-[10px] text-white/55">{showVisualContext ? 'Ocultar' : 'Detalhes'}</span>
                  </button>
                  <p className="mt-1 text-white/60">
                    Produto, cenário, iluminação, cores, proporção ({visualContext.aspectRatio}) e estilo do álbum são reutilizados automaticamente.
                  </p>
                  {showVisualContext && (
                    <dl className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2 text-[10.5px] text-white/70">
                      <div>
                        <dt className="font-semibold text-white/90">Paleta</dt>
                        <dd>{visualContext.colorPalette}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-white/90">Iluminação</dt>
                        <dd>{visualContext.lighting.temperature} · {visualContext.lighting.direction}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-white/90">Estilo</dt>
                        <dd>{visualContext.photographicStyle}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-white/90">Consistência</dt>
                        <dd>{visualContext.productIdentityRules}</dd>
                      </div>
                    </dl>
                  )}
                </div>
              </div>

              {/* Right Column: Feedback, Editable Prompt, Diff Preview & Credit Confirmation */}
              <div className="space-y-4">
                {/* Variation Limit Banner */}
                {variationState.limitReached && (
                  <div
                    role="alert"
                    data-testid="variation-limit-banner"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-xs text-amber-100"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-300" />
                      <div>
                        <strong className="block">{VARIATION_LIMIT_MESSAGE}</strong>
                        <span className="text-amber-100/80">
                          Você ainda pode visualizar, comparar, escolher qualquer versão anterior e consultar o histórico sem custo.
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('compare')}
                      className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-black hover:bg-white/90"
                    >
                      Comparar versões
                    </button>
                  </div>
                )}

                {/* Generating State */}
                {genStatus === 'generating' && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="regen-status-generating"
                    className="flex items-center gap-3 rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-3 text-xs text-sky-100"
                  >
                    <LoaderCircle size={16} className="shrink-0 animate-spin text-sky-300" />
                    <div>
                      <strong className="block">
                        Gerando {variationState.nextVariationLabel || 'nova variação'} somente para esta imagem…
                      </strong>
                      <span className="text-sky-100/75">
                        Mantenha esta aba aberta. A foto original e as outras imagens continuam intactas.
                      </span>
                    </div>
                  </div>
                )}

                {/* Failed State */}
                {genStatus === 'failed' && genError && (
                  <div
                    role="alert"
                    data-testid="regen-status-failed"
                    className="flex items-start gap-2.5 rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-xs text-red-100"
                  >
                    <AlertCircle size={15} className="mt-0.5 shrink-0 text-red-300" />
                    <div>
                      <strong className="block">Não foi possível concluir a edição</strong>
                      <p className="mt-0.5 text-red-100/85">{genError}</p>
                    </div>
                  </div>
                )}

                {/* Feedback: What did you dislike? */}
                <div>
                  <label htmlFor="regen-feedback-input" className="block text-xs font-semibold text-white">
                    O que deseja mudar?
                  </label>
                  <p className="mt-0.5 text-[11px] text-white/55">
                    Descreva a mudança para esta foto.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_FEEDBACK_CHIPS.map((chip) => {
                      const selected = feedback.includes(chip);
                      return (
                        <button
                          key={chip}
                          type="button"
                          disabled={variationState.limitReached || genStatus === 'generating'}
                          onClick={() =>
                            setFeedback((prev) =>
                              prev.includes(chip)
                                ? prev.replace(chip, '').replace(/;\s*;|^\s*;\s*|\s*;\s*$/g, '').trim()
                                : prev
                                  ? `${prev}; ${chip}`
                                  : chip,
                            )
                          }
                          className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors disabled:opacity-45 ${
                            selected
                              ? 'border-white/50 bg-white/20 text-white'
                              : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                          }`}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    id="regen-feedback-input"
                    maxLength={600}
                    data-testid="regen-feedback-input"
                    rows={2}
                    disabled={variationState.limitReached || genStatus === 'generating'}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Ex.: Suavize a luz e deixe o fundo mais natural."
                    className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none disabled:opacity-50"
                  />
                </div>

                <button type="button" className="text-xs text-white/70 underline" aria-expanded={advancedOpen} onClick={() => setAdvancedOpen(prev => !prev)} data-testid="editor-advanced-toggle">{advancedOpen ? 'Ocultar opções avançadas' : 'Opções avançadas'}</button>
                {advancedOpen && <>
                {/* Per-image Editable Prompt */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="regen-prompt-input" className="text-xs font-semibold text-white">
                      Prompt somente desta imagem (editável · 0 créditos)
                    </label>
                    {editedPrompt !== image.originalPrompt && (
                      <button
                        type="button"
                        onClick={() => setEditedPrompt(image.originalPrompt)}
                        className="text-[11px] text-white/60 underline hover:text-white"
                      >
                        Restaurar prompt original
                      </button>
                    )}
                  </div>
                  <textarea
                    id="regen-prompt-input"
                    maxLength={2400}
                    data-testid="regen-prompt-input"
                    rows={3}
                    disabled={variationState.limitReached || genStatus === 'generating'}
                    value={editedPrompt}
                    onChange={(e) => setEditedPrompt(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-mono text-[11.5px] leading-relaxed text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none disabled:opacity-50"
                  />
                </div>

                {/* Transparent Prompt Breakdown: Original / Changes / Final */}
                {promptPreview && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setShowPromptDetails((v) => !v)}
                      data-testid="editor-prompt-details-toggle"
                      className="flex w-full items-center justify-between font-semibold text-white/90"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Eye size={12} /> Transparência do prompt (original, alterações e final)
                      </span>
                      <span className="text-[10px] text-white/55">{showPromptDetails ? 'Ocultar' : 'Mostrar'}</span>
                    </button>

                    {showPromptDetails && (
                      <div className="mt-2.5 space-y-2.5 border-t border-white/10 pt-2.5">
                        <div>
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/55">
                            Prompt original
                          </span>
                          <p
                            data-testid="prompt-preview-original"
                            className="mt-0.5 rounded-lg bg-black/40 p-2 text-white/75"
                          >
                            {promptPreview.originalPrompt}
                          </p>
                        </div>
                        <div>
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/55">
                            Alterações feitas
                          </span>
                          <div
                            data-testid="prompt-preview-changes"
                            className="mt-0.5 rounded-lg bg-black/40 p-2 text-white/80"
                          >
                            {promptPreview.changesSummary.length > 0 ? (
                              <ul className="list-disc space-y-0.5 pl-4">
                                {promptPreview.changesSummary.map((line) => (
                                  <li key={line}>{line}</li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-white/50">
                                Nenhuma alteração manual ainda — será regenerada mantendo o prompt original e o contexto do álbum.
                              </span>
                            )}
                          </div>
                        </div>
                        <div>
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/55">
                            Prompt final (com contexto visual global do álbum)
                          </span>
                          <pre
                            data-testid="prompt-preview-final"
                            className="mt-0.5 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/50 p-2 font-mono text-[10.5px] leading-relaxed text-emerald-200/90"
                          >
                            {promptPreview.finalPrompt}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                </>}
                {/* Credit Transparency & Explicit Confirmation Box */}
                <div
                  data-testid="regen-credit-summary"
                  className="rounded-xl border border-white/15 bg-white/[0.04] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                      <Coins size={14} className="text-emerald-400" /> Resumo de créditos desta imagem
                    </span>
                    <span className="text-[11px] text-white/60">
                      Cobra somente após geração bem-sucedida
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-white/10 bg-black/40 px-2 py-2">
                      <span className="block text-[10px] text-white/55">Disponíveis</span>
                      <strong data-testid="regen-credits-available" className="text-sm font-bold text-white">
                        {creditPreview.isAdmin ? 'Ilimitado' : creditPreview.availableCredits}
                      </strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-black/40 px-2 py-2">
                      <span className="block text-[10px] text-white/55">Custo desta foto</span>
                      <strong data-testid="regen-credits-cost" className="text-sm font-bold text-amber-300">
                        {creditPreview.isAdmin ? '0' : `${creditPreview.operationCost} crédito`}
                      </strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-black/40 px-2 py-2">
                      <span className="block text-[10px] text-white/55">Saldo restante</span>
                      <strong
                        data-testid="regen-credits-after"
                        className={`text-sm font-bold ${
                          creditPreview.hasEnoughCredits ? 'text-emerald-400' : 'text-red-300'
                        }`}
                      >
                        {creditPreview.isAdmin
                          ? 'Ilimitado'
                          : creditPreview.hasEnoughCredits
                            ? creditPreview.remainingAfter
                            : 'Sem créditos'}
                      </strong>
                    </div>
                  </div>

                  {!creditPreview.hasEnoughCredits && !variationState.limitReached && (
                    <div
                      role="alert"
                      data-testid="regen-no-credits-banner"
                      className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-400/35 bg-red-500/15 px-3 py-2 text-xs text-red-100"
                    >
                      <span>
                        <strong>Sem créditos disponíveis.</strong> Você precisa de 1 crédito para refazer esta imagem (visualizar e editar prompts continua grátis).
                      </span>
                      {onOpenAddCredits && (
                        <button
                          type="button"
                          onClick={() => { onClose(); onOpenAddCredits(); }}
                          className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-black hover:bg-white/90"
                        >
                          Adicionar créditos
                        </button>
                      )}
                    </div>
                  )}

                  {/* The price is shown directly above the explicit generation action. */}
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={genStatus === 'generating' || selectingVersionId !== null}
                      onClick={onClose}
                      className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-white/85 hover:bg-white/10 disabled:opacity-40"
                    >
                      Cancelar
                    </button>

                      <button
                        type="button"
                        data-testid="confirm-regen-submit-btn"
                        disabled={!canTriggerRegen}
                        onClick={() => void handleConfirmRegenerate()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400 px-4 py-2 text-xs font-bold text-black hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {genStatus === 'generating' ? (
                          <>
                            <LoaderCircle size={13} className="animate-spin" /> Gerando variação…
                          </>
                        ) : (
                          <>
                            <Check size={13} /> Gerar nova versão ·{' '}
                            {creditPreview.isAdmin ? 'sem custo' : '1 crédito'}
                          </>
                        )}
                      </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* TAB 2: COMPARE & VERSION HISTORY */
            <div className="space-y-4">
              {selectionError && <p role="alert" className="rounded-lg bg-red-500/15 p-3 text-sm text-red-100">{selectionError}</p>}
              {pendingCandidateVersion && (
                <div
                  role="status"
                  data-testid="regen-status-completed"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100"
                >
                  <div>
                    <strong className="block">
                      Concluído! {pendingCandidateVersion.label} gerada com sucesso.
                    </strong>
                    <span className="text-emerald-100/80">
                      Compare abaixo com a versão anterior e escolha se deseja aceitar a nova versão, voltar para a anterior ou cancelar.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="accept-new-version-btn"
                      disabled={selectingVersionId !== null}
                      onClick={() => void handleAcceptVersion(pendingCandidateVersion.id)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-black hover:bg-emerald-300 disabled:opacity-50"
                    >
                      <Check size={13} /> Aceitar nova versão
                    </button>
                    <button
                      type="button"
                      data-testid="revert-previous-version-btn"
                      disabled={selectingVersionId !== null}
                      onClick={() => void handleRevertToPrevious()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
                    >
                      <RotateCcw size={13} /> Voltar para a anterior
                    </button>
                    <button
                      type="button"
                      data-testid="cancel-version-decision-btn"
                      disabled={selectingVersionId !== null}
                      onClick={handleCancelDecision}
                      className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              {/* Comparator Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white">
                  Comparador de versões ({leftCompareVersion?.label || 'Anterior'} vs.{' '}
                  {rightCompareVersion?.label || 'Nova'})
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCompareMode('side-by-side')}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                      compareMode === 'side-by-side'
                        ? 'bg-white text-black'
                        : 'border border-white/15 bg-white/5 text-white/80'
                    }`}
                  >
                    Lado a lado
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareMode('slider')}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                      compareMode === 'slider'
                        ? 'bg-white text-black'
                        : 'border border-white/15 bg-white/5 text-white/80'
                    }`}
                  >
                    <SlidersHorizontal size={11} /> Deslizar
                  </button>
                </div>
              </div>

              {/* Comparator Visual Area */}
              {compareMode === 'side-by-side' ? (
                <div className="grid grid-cols-2 gap-2 sm:gap-3" data-testid="version-compare-side-by-side">
                  <div className="overflow-hidden rounded-xl border border-white/15 bg-black">
                    <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-[11px]">
                      <strong className="text-white">Versão anterior · {leftCompareVersion?.label}</strong>
                      {leftCompareVersion?.id === image.activeVersionId && (
                        <span className="text-emerald-300">Ativa</span>
                      )}
                    </div>
                    <img
                      src={leftCompareVersion?.imageUrl || image.imageUrl}
                      alt={`Versão anterior: ${leftCompareVersion?.label || 'Original'}`}
                      className="aspect-[4/5] w-full object-contain bg-black"
                    />
                  </div>
                  <div className="overflow-hidden rounded-xl border border-emerald-400/35 bg-black">
                    <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-[11px]">
                      <strong className="text-emerald-200">
                        {pendingCandidateVersion ? 'Nova versão' : 'Versão selecionada'} ·{' '}
                        {rightCompareVersion?.label}
                      </strong>
                      {rightCompareVersion?.id === image.activeVersionId && (
                        <span className="text-emerald-300">Ativa</span>
                      )}
                    </div>
                    <img
                      src={rightCompareVersion?.imageUrl || image.imageUrl}
                      alt={`Nova versão: ${rightCompareVersion?.label || 'Nova'}`}
                      className="aspect-[4/5] w-full object-contain bg-black"
                    />
                  </div>
                </div>
              ) : (
                <div
                  className="relative mx-auto aspect-[4/5] max-h-[420px] w-full max-w-sm overflow-hidden rounded-xl border border-white/15 bg-black"
                  data-testid="version-compare-slider"
                >
                  <img
                    src={rightCompareVersion?.imageUrl || image.imageUrl}
                    alt={rightCompareVersion?.label || 'Nova versão'}
                    className="h-full w-full object-contain"
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                  >
                    <img
                      src={leftCompareVersion?.imageUrl || image.imageUrl}
                      alt={leftCompareVersion?.label || 'Versão anterior'}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90"
                    style={{ left: `${sliderPos}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sliderPos}
                    onChange={(e) => setSliderPos(Number(e.target.value))}
                    aria-label="Deslizar comparador entre versão anterior e nova versão"
                    className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                  />
                  <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold">
                    {leftCompareVersion?.label}
                  </span>
                  <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {rightCompareVersion?.label}
                  </span>
                </div>
              )}

              {/* Version History List */}
              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-white">
                    Histórico de versões desta imagem ({versions.length} {versions.length === 1 ? 'versão' : 'versões'})
                  </h4>
                  <span className="text-[11px] text-white/55">
                    Trocar de versão salva não consome créditos
                  </span>
                </div>
                <div className="space-y-2" data-testid="version-history-list">
                  {versions.map((ver) => {
                    const isActive = ver.id === image.activeVersionId;
                    return (
                      <div
                        key={ver.id}
                        data-testid={`version-history-item-${ver.versionNumber}`}
                        className={`flex flex-wrap items-center gap-3 rounded-xl border p-2.5 ${
                          isActive
                            ? 'border-emerald-400/40 bg-emerald-500/10'
                            : 'border-white/10 bg-black/30'
                        }`}
                      >
                        <img
                          src={ver.imageUrl || image.imageUrl}
                          alt={ver.label}
                          className="h-14 w-11 shrink-0 rounded-lg object-cover bg-black"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-xs text-white">{ver.label}</strong>
                            {isActive && (
                              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Ativa no álbum
                              </span>
                            )}
                            <span className="text-[10.5px] text-white/50">{formatVersionTime(ver.createdAt)}</span>
                          </div>
                          {ver.feedback && (
                            <p className="mt-0.5 truncate text-[11px] text-white/75">
                              Ajuste: “{ver.feedback}”
                            </p>
                          )}
                          <p className="mt-0.5 truncate text-[10.5px] text-white/50">
                            Prompt: {ver.editedPrompt || ver.originalPrompt}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPendingCandidateVersion(null);
                              setPreviousVersionBeforeGen(null);
                              setCompareRightId(ver.id);
                            }}
                            className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/10"
                          >
                            Comparar
                          </button>
                          {!isActive && (
                            <button
                              type="button"
                              data-testid={`use-version-btn-${ver.versionNumber}`}
                              disabled={selectingVersionId !== null}
                              onClick={() => void handleAcceptVersion(ver.id)}
                              className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-black hover:bg-white/90 disabled:opacity-50"
                            >
                              {selectingVersionId === ver.id ? 'Aplicando…' : 'Usar versão'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

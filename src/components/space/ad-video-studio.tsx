import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Clock,
  Download,
  Edit3,
  Film,
  History,
  ImagePlus,
  Layers,
  LoaderCircle,
  Mic,
  Package,
  Play,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Sparkles,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  approveAndStartAdVideo,
  createCustomAdPreset,
  generateAdBriefing,
  getAdStudioWorkspace,
  pollAdVideoStatus,
  saveAdBriefingDraft,
} from '@/lib/ad-studio/ad-studio.functions';
import {
  AD_DURATIONS,
  AD_FORMATS,
  AD_OBJECTIVES,
  AD_PRODUCTION_MODES,
  AD_STUDIO_AGENTS,
  getAdFormatSpec,
  type AdBriefing,
  type AdDurationSeconds,
  type AdFormatId,
  type AdPreset,
  type AdProject,
} from '@/lib/ad-studio/types';
import type { KnowledgeBrand, KnowledgeProduct } from '@/lib/knowledge/types';

type StudioTab = 'create' | 'briefing' | 'history' | 'providers';

type ProviderStatus = {
  id: string;
  label: string;
  model: string;
  configured: boolean;
  note: string;
};

type UploadedProductImage = {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
  previewUrl: string;
};

type ActivityPayload = {
  state: 'idle' | 'working' | 'done';
  activeStep: number;
  request: string;
};

function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

const PROJECT_STATUS_LABEL: Record<AdProject['status'], string> = {
  rascunho: 'Rascunho',
  aguardando_aprovacao: 'Aguardando aprovação',
  aprovado: 'Aprovado',
  gerando: 'Gerando vídeo',
  concluido: 'Vídeo concluído',
  erro: 'Erro na geração',
};

function SafeAreaPreview({
  formatId,
  customWidth,
  customHeight,
  headline,
  cta,
  brandName,
  productImagePreview,
}: {
  formatId: AdFormatId;
  customWidth?: number;
  customHeight?: number;
  headline?: string;
  cta?: string;
  brandName?: string;
  productImagePreview?: string | null;
}) {
  const spec = getAdFormatSpec(formatId);
  const w = formatId === 'custom' && customWidth ? customWidth : spec.width;
  const h = formatId === 'custom' && customHeight ? customHeight : spec.height;
  const isHorizontal = w > h;
  const isSquare = w === h;

  return (
    <div className="adv-safe-wrap">
      <div
        className={`adv-safe-frame ${isHorizontal ? 'is-wide' : isSquare ? 'is-square' : 'is-vertical'}`}
        style={{ aspectRatio: `${w} / ${h}` }}
      >
        {productImagePreview && (
          <img src={productImagePreview} alt="Prévia do produto no enquadramento" className="adv-safe-bg" />
        )}
        <div
          className="adv-safe-zone"
          style={{
            top: `${spec.safeTopPct}%`,
            bottom: `${spec.safeBottomPct}%`,
            left: `${spec.safeSidePct}%`,
            right: `${spec.safeSidePct}%`,
          }}
        >
          <span className="adv-safe-badge">ÁREA SEGURA</span>
          {brandName && <span className="adv-safe-brand">{brandName}</span>}
          {headline && <p className="adv-safe-headline">{headline}</p>}
          {cta && <span className="adv-safe-cta">{cta}</span>}
        </div>
      </div>
      <div className="adv-safe-meta">
        <strong>{spec.label}</strong>
        <span>
          {w}×{h} · {spec.aspectRatio} · Veo: {spec.veoAspectRatio}
        </span>
        <small>{spec.hint}</small>
      </div>
    </div>
  );
}

export function AdVideoStudio({
  embedded = false,
  initialProductId = null,
  initialBrandId = null,
  externalPrompt,
  onActivityChange,
  onAssistantReply,
  onOpenLibrary,
}: {
  embedded?: boolean;
  initialProductId?: string | null;
  initialBrandId?: string | null;
  externalPrompt?: { id: number; text: string };
  onActivityChange?: (activity: ActivityPayload) => void;
  onAssistantReply?: (text: string) => void;
  onOpenLibrary?: () => void;
}) {
  const fetchWorkspace = useServerFn(getAdStudioWorkspace);
  const runGenerateBriefing = useServerFn(generateAdBriefing);
  const runSaveDraft = useServerFn(saveAdBriefingDraft);
  const runApproveVideo = useServerFn(approveAndStartAdVideo);
  const runPollVideo = useServerFn(pollAdVideoStatus);
  const runCreatePreset = useServerFn(createCustomAdPreset);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const lastExternalPromptId = useRef<number>(0);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState('');
  const [tab, setTab] = useState<StudioTab>('create');
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Server data
  const [presets, setPresets] = useState<AdPreset[]>([]);
  const [projects, setProjects] = useState<AdProject[]>([]);
  const [products, setProducts] = useState<KnowledgeProduct[]>([]);
  const [brands, setBrands] = useState<KnowledgeBrand[]>([]);
  const [signedMediaUrls, setSignedMediaUrls] = useState<Record<string, string>>({});
  const [providers, setProviders] = useState<ProviderStatus[]>([]);

  // Creation state
  const [prompt, setPrompt] = useState('');
  const [autoDecide, setAutoDecide] = useState(true);
  const [showQuestions, setShowQuestions] = useState(false);
  const [selectedPresetIds, setSelectedPresetIds] = useState<string[]>(['cinematico-neon-azul-alta-energia']);
  const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId ?? '');
  const [selectedBrandId, setSelectedBrandId] = useState<string>(initialBrandId ?? '');
  const [formatId, setFormatId] = useState<AdFormatId>('reels');
  const [customWidth, setCustomWidth] = useState<number>(1080);
  const [customHeight, setCustomHeight] = useState<number>(1920);
  const [durationSeconds, setDurationSeconds] = useState<AdDurationSeconds>(10);
  const [objective, setObjective] = useState<string>('vender');
  const [audience, setAudience] = useState<string>('');
  const [cta, setCta] = useState<string>('');
  const [productionModes, setProductionModes] = useState<string[]>(['somente o produto', 'estilo cinematográfico']);
  const [productImages, setProductImages] = useState<UploadedProductImage[]>([]);
  const [referenceNotes, setReferenceNotes] = useState<string[]>([]);
  const [newReferenceNote, setNewReferenceNote] = useState('');

  // Custom preset modal/inline creator
  const [showNewPreset, setShowNewPreset] = useState(false);
  const [presetForm, setPresetForm] = useState({
    name: '',
    tag: 'MEU PRESET',
    description: '',
    defaultFormat: 'reels' as AdFormatId,
    defaultDuration: 10 as AdDurationSeconds,
    cameraStyle: '',
    lightingAndPalette: '',
    editingRhythm: '',
    soundDirection: '',
    endingStyle: '',
    visualTraitsRaw: '',
    accentColor: '#e11d48',
  });

  // Active project & editable briefing
  const [activeProject, setActiveProject] = useState<AdProject | null>(null);
  const [editBriefing, setEditBriefing] = useState<AdBriefing | null>(null);
  const [isEditingBriefing, setIsEditingBriefing] = useState(false);
  const [generateVoiceover, setGenerateVoiceover] = useState(true);
  const [pollingVideo, setPollingVideo] = useState(false);

  // Progressive disclosure states for cleaner Chat experience
  const [showCustomize, setShowCustomize] = useState(false);
  const [showMoreTabs, setShowMoreTabs] = useState(false);
  const [showBriefingDetails, setShowBriefingDetails] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchWorkspace();
      setPresets(data.presets);
      setProjects(data.projects);
      setProducts(data.products);
      setBrands(data.brands);
      setSignedMediaUrls(data.signedMediaUrls);
      const p = data.providers;
      setProviders([
        { id: 'text', label: p.text.provider, model: p.text.model, configured: p.text.ready, note: 'Orquestração dos 8 agentes, roteiro, storyboard e análise.' },
        { id: 'vision', label: p.vision.provider, model: p.vision.model, configured: p.vision.ready, note: 'Análise visual do produto enviado e OCR na Biblioteca.' },
        { id: 'embeddings', label: p.embeddings.provider, model: p.embeddings.model, configured: p.embeddings.ready, note: 'Busca semântica híbrida (RAG) na Biblioteca de Conhecimento.' },
        { id: 'video', label: p.video.provider, model: p.video.model, configured: p.video.ready, note: p.video.note },
        { id: 'speech', label: p.speech.provider, model: p.speech.model, configured: p.speech.ready, note: 'Locução real em português (TTS) e transcrição de áudio/vídeo.' },
        { id: 'music', label: p.music.provider, model: 'music-adapter', configured: p.music.ready, note: p.music.note },
        { id: 'storage', label: 'Supabase Private Storage', model: p.storage.bucket, configured: p.storage.ready, note: 'Armazenamento privado isolado por usuário com URLs assinadas.' },
      ]);
      if (data.projects.length > 0 && !activeProject) {
        setActiveProject(data.projects[0]);
        setEditBriefing(data.projects[0].briefing);
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível carregar o estúdio de Vídeo Publicitário.',
      });
    } finally {
      setLoading(false);
    }
  }, [fetchWorkspace, activeProject]);

  useEffect(() => {
    void loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialProductId) {
      setSelectedProductId(initialProductId);
      setTab('create');
    }
    if (initialBrandId) {
      setSelectedBrandId(initialBrandId);
    }
  }, [initialProductId, initialBrandId]);

  const togglePreset = (presetId: string) => {
    setSelectedPresetIds((prev) =>
      prev.includes(presetId) ? prev.filter((id) => id !== presetId) : [...prev, presetId].slice(0, 4),
    );
  };

  const toggleMode = (mode: string) => {
    setProductionModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode],
    );
  };

  const handleProductImageFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: UploadedProductImage[] = [];
    for (const file of Array.from(files).slice(0, 3 - productImages.length)) {
      if (!file.type.startsWith('image/')) continue;
      if (file.size > 8 * 1024 * 1024) {
        setNotice({ type: 'error', text: `A imagem "${file.name}" excede o limite de 8MB.` });
        continue;
      }
      const dataUrl = await readFileDataUrl(file);
      next.push({
        id: crypto.randomUUID(),
        name: file.name,
        mimeType: file.type,
        base64: dataUrl,
        previewUrl: dataUrl,
      });
    }
    setProductImages((prev) => [...prev, ...next].slice(0, 3));
  };

  const handleReferenceFile = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const labels = Array.from(files).map((f) => `Referência anexada: ${f.name} (${f.type || 'mídia'})`);
    setReferenceNotes((prev) => [...prev, ...labels].slice(0, 8));
  };

  const handleAddReferenceNote = () => {
    const clean = newReferenceNote.trim();
    if (!clean) return;
    setReferenceNotes((prev) => [...prev, clean].slice(0, 8));
    setNewReferenceNote('');
  };

  const triggerBriefingGeneration = useCallback(
    async (options?: {
      overridePrompt?: string;
      variationMode?: 'new' | 'another_idea' | 'variation';
      existingProjectId?: string;
    }) => {
      const effectivePrompt = (options?.overridePrompt ?? prompt).trim();
      if (!effectivePrompt && !selectedProductId && !selectedBrandId && productImages.length === 0) {
        setNotice({
          type: 'error',
          text: 'Envie uma foto do produto, selecione um produto/marca da Biblioteca ou descreva o anúncio que deseja criar.',
        });
        return;
      }

      setBusy(true);
      setNotice(null);
      const stepLabels = [
        'Consultando Biblioteca de Conhecimento e analisando produto…',
        'Definindo público, direção criativa e roteiro…',
        'Montando storyboard, prompts Veo 3.1 e Controle de Qualidade…',
      ];
      setBusyMessage(stepLabels[0]);
      onActivityChange?.({
        state: 'working',
        activeStep: 0,
        request: effectivePrompt || 'Criar vídeo publicitário com IA',
      });

      const stepTimer1 = window.setTimeout(() => {
        setBusyMessage(stepLabels[1]);
        onActivityChange?.({ state: 'working', activeStep: 3, request: effectivePrompt || 'Direção criativa e roteiro' });
      }, 2200);
      const stepTimer2 = window.setTimeout(() => {
        setBusyMessage(stepLabels[2]);
        onActivityChange?.({ state: 'working', activeStep: 6, request: effectivePrompt || 'Storyboard e QA' });
      }, 4500);

      try {
        const res = await runGenerateBriefing({
          data: {
            prompt: effectivePrompt,
            autoDecide,
            presetIds: selectedPresetIds,
            productId: selectedProductId || null,
            brandId: selectedBrandId || null,
            formatId,
            customWidth: formatId === 'custom' ? customWidth : undefined,
            customHeight: formatId === 'custom' ? customHeight : undefined,
            durationSeconds,
            objective: showQuestions || !autoDecide ? objective : undefined,
            audience: audience.trim() || undefined,
            cta: cta.trim() || undefined,
            productionModes,
            referenceNotes,
            productImages: productImages.map((img) => ({
              name: img.name,
              mimeType: img.mimeType,
              base64: img.base64,
            })),
            variationMode: options?.variationMode ?? 'new',
            existingProjectId: options?.existingProjectId,
          },
        });

        if (!res.ok) {
          setNotice({ type: 'error', text: res.error });
          onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
          return;
        }

        const project = res.project;
        setActiveProject(project);
        setEditBriefing(project.briefing);
        setIsEditingBriefing(false);
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === project.id);
          return exists ? prev.map((p) => (p.id === project.id ? project : p)) : [project, ...prev];
        });
        setTab('briefing');
        setNotice({
          type: 'success',
          text: `Briefing "${project.briefing.adName}" (v${project.version}) pronto! Revise, edite ou aprove para gerar o vídeo.`,
        });
        onActivityChange?.({ state: 'done', activeStep: 7, request: project.briefing.adName });
        onAssistantReply?.(
          `Briefing "${project.briefing.adName}" criado pelos 8 agentes (${project.sourcesUsed.length} fonte(s) consultadas na Biblioteca · QA ${project.briefing.quality.score}%). Revise o storyboard abaixo e clique em "Aprovar e gerar vídeo" quando estiver pronto.`,
        );
      } catch (err) {
        setNotice({
          type: 'error',
          text: err instanceof Error ? err.message : 'Erro ao gerar o briefing publicitário.',
        });
        onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
      } finally {
        window.clearTimeout(stepTimer1);
        window.clearTimeout(stepTimer2);
        setBusy(false);
        setBusyMessage('');
      }
    },
    [
      prompt,
      selectedProductId,
      selectedBrandId,
      productImages,
      autoDecide,
      selectedPresetIds,
      formatId,
      customWidth,
      customHeight,
      durationSeconds,
      showQuestions,
      objective,
      audience,
      cta,
      productionModes,
      referenceNotes,
      runGenerateBriefing,
      onActivityChange,
      onAssistantReply,
    ],
  );

  // React to messages sent from the unified workspace chat composer
  useEffect(() => {
    if (!externalPrompt || externalPrompt.id === 0 || externalPrompt.id === lastExternalPromptId.current) return;
    lastExternalPromptId.current = externalPrompt.id;
    setPrompt(externalPrompt.text);
    void triggerBriefingGeneration({ overridePrompt: externalPrompt.text, variationMode: 'new' });
  }, [externalPrompt, triggerBriefingGeneration]);

  const handleSaveBriefing = async (targetStatus: AdProject['status'], note: string) => {
    if (!activeProject || !editBriefing) return;
    setBusy(true);
    setBusyMessage('Salvando alterações do briefing…');
    try {
      const res = await runSaveDraft({
        data: {
          projectId: activeProject.id,
          briefing: editBriefing as unknown as Record<string, unknown>,
          status: targetStatus,
          note,
        },
      });
      if (!res.ok || !res.project) {
        setNotice({ type: 'error', text: 'Não foi possível salvar o briefing.' });
        return;
      }
      setActiveProject(res.project);
      setEditBriefing(res.project.briefing);
      setProjects((prev) => prev.map((p) => (p.id === res.project!.id ? res.project! : p)));
      setIsEditingBriefing(false);
      setNotice({
        type: 'success',
        text:
          targetStatus === 'rascunho'
            ? `Rascunho salvo (versão v${res.project.version}).`
            : `Briefing atualizado e revalidado pelo Controle de Qualidade (v${res.project.version}).`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao salvar rascunho.' });
    } finally {
      setBusy(false);
      setBusyMessage('');
    }
  };

  const handleApproveAndGenerate = async () => {
    if (!activeProject || !editBriefing) return;
    setBusy(true);
    setNotice(null);
    setBusyMessage('Salvando briefing aprovado e iniciando geração real no provedor de vídeo…');
    onActivityChange?.({ state: 'working', activeStep: 5, request: `Gerando vídeo: ${editBriefing.adName}` });

    try {
      // Persist any pending manual edits first
      if (isEditingBriefing) {
        const saved = await runSaveDraft({
          data: {
            projectId: activeProject.id,
            briefing: editBriefing as unknown as Record<string, unknown>,
            status: 'aprovado',
            note: 'Aprovado para geração de vídeo',
          },
        });
        if (saved.ok && saved.project) {
          setActiveProject(saved.project);
          setEditBriefing(saved.project.briefing);
          setIsEditingBriefing(false);
        }
      }

      const res = await runApproveVideo({
        data: {
          projectId: activeProject.id,
          generateVoiceover,
        },
      });

      if (res.project) {
        setActiveProject(res.project);
        setProjects((prev) => prev.map((p) => (p.id === res.project!.id ? res.project! : p)));
      }

      if (!res.ok) {
        setNotice({ type: 'error', text: res.error });
        onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
        return;
      }

      setNotice({
        type: 'info',
        text: 'Job real iniciado no Google Veo 3.1! O status abaixo é atualizado automaticamente até o arquivo MP4 ficar pronto.',
      });
      onAssistantReply?.(
        `Aprovação registrada! Iniciei a geração real do vídeo "${res.project.briefing.adName}" (${res.project.videoJob.model ?? 'Veo 3.1'}). Assim que o arquivo MP4 ficar pronto, o player aparecerá aqui.`,
      );
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao iniciar geração de vídeo.' });
      onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
    } finally {
      setBusy(false);
      setBusyMessage('');
    }
  };

  const pollCurrentVideo = useCallback(
    async (projectId: string) => {
      setPollingVideo(true);
      try {
        const res = await runPollVideo({ data: { projectId } });
        if (res.ok && res.project) {
          const updated = res.project;
          setActiveProject(updated);
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          if (updated.videoJob.status === 'completed') {
            setNotice({ type: 'success', text: 'Vídeo publicitário concluído e salvo com segurança na sua biblioteca!' });
            onActivityChange?.({ state: 'done', activeStep: 7, request: updated.briefing.adName });
          } else if (updated.videoJob.status === 'failed') {
            setNotice({
              type: 'error',
              text: updated.videoJob.errorMessage || 'O provedor de vídeo retornou erro.',
            });
            onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
          }
        }
      } catch {
        // Keep polling gracefully on transient network blips
      } finally {
        setPollingVideo(false);
      }
    },
    [runPollVideo, onActivityChange],
  );

  // Automatic polling while Veo job is queued/processing
  useEffect(() => {
    if (!activeProject) return;
    if (activeProject.videoJob.status !== 'processing' && activeProject.videoJob.status !== 'queued') return;
    const timer = window.setInterval(() => {
      void pollCurrentVideo(activeProject.id);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [activeProject, pollCurrentVideo]);

  const handleCreateCustomPreset = async () => {
    if (!presetForm.name.trim() || !presetForm.description.trim()) {
      setNotice({ type: 'error', text: 'Informe o nome e a descrição do seu preset.' });
      return;
    }
    setBusy(true);
    try {
      const created = await runCreatePreset({
        data: {
          name: presetForm.name.trim(),
          tag: presetForm.tag.trim() || 'MEU PRESET',
          description: presetForm.description.trim(),
          defaultFormat: presetForm.defaultFormat,
          defaultDuration: presetForm.defaultDuration,
          cameraStyle: presetForm.cameraStyle.trim(),
          lightingAndPalette: presetForm.lightingAndPalette.trim(),
          editingRhythm: presetForm.editingRhythm.trim(),
          soundDirection: presetForm.soundDirection.trim(),
          endingStyle: presetForm.endingStyle.trim(),
          visualTraits: presetForm.visualTraitsRaw
            .split(/[,;\n]+/)
            .map((t) => t.trim())
            .filter(Boolean),
          accentColor: presetForm.accentColor,
        },
      });
      setPresets((prev) => [created, ...prev]);
      setSelectedPresetIds((prev) => [created.id, ...prev.filter((id) => id !== created.id)].slice(0, 4));
      setShowNewPreset(false);
      setPresetForm({
        name: '',
        tag: 'MEU PRESET',
        description: '',
        defaultFormat: 'reels',
        defaultDuration: 10,
        cameraStyle: '',
        lightingAndPalette: '',
        editingRhythm: '',
        soundDirection: '',
        endingStyle: '',
        visualTraitsRaw: '',
        accentColor: '#e11d48',
      });
      setNotice({ type: 'success', text: `Preset "${created.name}" criado e selecionado!` });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erro ao criar preset.' });
    } finally {
      setBusy(false);
    }
  };

  const activeProductPreview = useMemo(() => {
    if (productImages[0]?.previewUrl) return productImages[0].previewUrl;
    if (activeProject?.productImagePath && signedMediaUrls[activeProject.productImagePath]) {
      return signedMediaUrls[activeProject.productImagePath];
    }
    return null;
  }, [productImages, activeProject, signedMediaUrls]);

  if (loading) {
    return (
      <div className="adv-studio adv-loading">
        <LoaderCircle size={22} className="ms-spinner" />
        <p>Carregando Estúdio de Vídeo Publicitário, 15 presets e Biblioteca de Conhecimento…</p>
      </div>
    );
  }

  return (
    <div className={`adv-studio ${embedded ? 'is-embedded' : ''}`}>
      {/* Compact Header */}
      <header className="adv-header is-compact">
        <div>
          <h2>Time Publicitário</h2>
          <p>Posso escolher automaticamente o melhor formato, estilo e direção criativa com base no seu produto e objetivo.</p>
        </div>
        <div className="adv-header-actions">
          {onOpenLibrary && (
            <button type="button" className="adv-btn-ghost" onClick={onOpenLibrary} title="Abrir Biblioteca de Conhecimento">
              <BookOpen size={14} /> Biblioteca
            </button>
          )}
          <button
            type="button"
            className="adv-btn-ghost"
            onClick={() => setShowMoreTabs((prev) => !prev)}
            aria-expanded={showMoreTabs}
          >
            {showMoreTabs ? 'Menos opções' : 'Mais opções'}
          </button>
        </div>
      </header>

      {/* Primary Tabs (History & Providers revealed on demand under Mais opções) */}
      <div className="adv-tabs" role="tablist" aria-label="Etapas do Time Publicitário">
        <button type="button" role="tab" aria-selected={tab === 'create'} className={`adv-tab ${tab === 'create' ? 'is-active' : ''}`} onClick={() => setTab('create')}>
          <Sparkles size={13} /> Novo anúncio
        </button>
        {activeProject && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'briefing'}
            className={`adv-tab ${tab === 'briefing' ? 'is-active' : ''}`}
            onClick={() => setTab('briefing')}
          >
            <Clapperboard size={13} /> Briefing &amp; Storyboard (v{activeProject.version})
          </button>
        )}
        {showMoreTabs && (
          <>
            <button type="button" role="tab" aria-selected={tab === 'history'} className={`adv-tab ${tab === 'history' ? 'is-active' : ''}`} onClick={() => setTab('history')}>
              <History size={13} /> Histórico ({projects.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'providers'} className={`adv-tab ${tab === 'providers' ? 'is-active' : ''}`} onClick={() => setTab('providers')}>
              <Server size={13} /> Provedores
            </button>
          </>
        )}
      </div>

      {/* Notices */}
      {notice && (
        <div className={`adv-notice is-${notice.type}`} role="status">
          {notice.type === 'error' ? <AlertTriangle size={15} /> : notice.type === 'success' ? <CheckCircle2 size={15} /> : <Sparkles size={15} />}
          <span>{notice.text}</span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setNotice(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* Busy Progress Banner */}
      {busy && (
        <div className="adv-busy-banner">
          <LoaderCircle size={16} className="ms-spinner" />
          <div>
            <strong>Time Publicitário em produção…</strong>
            <span>{busyMessage || 'Analisando produto e consultando sua Biblioteca'}</span>
          </div>
        </div>
      )}

      {/* ──────────────── TAB 1: CREATE ──────────────── */}
      {tab === 'create' && (
        <div className="adv-create-grid">
          {/* Prompt + Product + Brand + Upload */}
          <section className="adv-card">
            <div className="adv-card-head">
              <h3>Briefing rápido do anúncio</h3>
              <label className="adv-switch">
                <input type="checkbox" checked={autoDecide} onChange={(e) => setAutoDecide(e.target.checked)} />
                <span>Decidir automaticamente</span>
              </label>
            </div>

            <textarea
              className="adv-prompt-input"
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='Ex: "Crie um vídeo publicitário cinematográfico para o meu produto, voltado para mulheres de 25 a 40 anos, para Instagram."'
            />

            <div className="adv-input-row">
              <label className="adv-field">
                <span>
                  <Package size={12} /> Produto salvo na Biblioteca
                </span>
                <select
                  value={selectedProductId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setSelectedProductId(pid);
                    const found = products.find((p) => p.id === pid);
                    if (found?.brandId && !selectedBrandId) setSelectedBrandId(found.brandId);
                  }}
                >
                  <option value="">— Nenhum (usar imagem ou descrição) —</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.price ? `· ${p.price}` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="adv-field">
                <span>
                  <Layers size={12} /> Marca cadastrada
                </span>
                <select value={selectedBrandId} onChange={(e) => setSelectedBrandId(e.target.value)}>
                  <option value="">— Detectar automaticamente da Biblioteca —</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} {b.slogan ? `· ${b.slogan}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Product Images Upload */}
            <div className="adv-upload-row">
              <input
                ref={imageInputRef}
                type="file"
                hidden
                multiple
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  void handleProductImageFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button type="button" className="adv-upload-trigger" onClick={() => imageInputRef.current?.click()}>
                <ImagePlus size={16} />
                <div>
                  <strong>Enviar foto(s) do produto</strong>
                  <span>JPG, PNG ou WEBP (até 3 imagens · preserva embalagem e rótulo originais)</span>
                </div>
              </button>

              <input
                ref={refInputRef}
                type="file"
                hidden
                multiple
                accept="video/*,image/*"
                onChange={(e) => {
                  handleReferenceFile(e.target.files);
                  e.target.value = '';
                }}
              />
              <button type="button" className="adv-upload-trigger is-subtle" onClick={() => refInputRef.current?.click()}>
                <Upload size={16} />
                <div>
                  <strong>Anexar referência visual</strong>
                  <span>Vídeo, imagem ou campanha de inspiração (sem cópia literal)</span>
                </div>
              </button>
            </div>

            {productImages.length > 0 && (
              <div className="adv-thumb-strip">
                {productImages.map((img) => (
                  <div key={img.id} className="adv-thumb">
                    <img src={img.previewUrl} alt={img.name} />
                    <span>{img.name}</span>
                    <button
                      type="button"
                      aria-label={`Remover ${img.name}`}
                      onClick={() => setProductImages((prev) => prev.filter((item) => item.id !== img.id))}
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Textual Visual References */}
            <div className="adv-ref-adder">
              <input
                type="text"
                value={newReferenceNote}
                onChange={(e) => setNewReferenceNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddReferenceNote();
                  }
                }}
                placeholder="Adicionar referência de estilo, ritmo, campanha ou atmosfera (opcional)…"
              />
              <button type="button" className="adv-btn-ghost" onClick={handleAddReferenceNote}>
                <Plus size={13} /> Adicionar
              </button>
            </div>
            {referenceNotes.length > 0 && (
              <div className="adv-chip-list">
                {referenceNotes.map((note, idx) => (
                  <span key={`${note}-${idx}`} className="adv-chip">
                    {note}
                    <button type="button" onClick={() => setReferenceNotes((prev) => prev.filter((_, i) => i !== idx))}>
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Optional Guided Questions (only when user wants to customize) */}
            <div className="adv-questions-box">
              <button
                type="button"
                className="adv-questions-toggle"
                onClick={() => setShowQuestions((prev) => !prev)}
              >
                <span>
                  Perguntas opcionais de campanha (objetivo, formato, duração, estilo e CTA)
                  <em>{autoDecide ? ' · Modo automático ativo' : ' · Personalizado'}</em>
                </span>
                {showQuestions ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showQuestions && (
                <div className="adv-questions-body">
                  <div className="adv-q-grid">
                    <label className="adv-field">
                      <span>1. Qual é o objetivo?</span>
                      <select value={objective} onChange={(e) => setObjective(e.target.value)}>
                        {AD_OBJECTIVES.map((obj) => (
                          <option key={obj} value={obj}>
                            {obj.charAt(0).toUpperCase() + obj.slice(1)}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="adv-field">
                      <span>2. Qual é o público-alvo?</span>
                      <input
                        type="text"
                        value={audience}
                        onChange={(e) => setAudience(e.target.value)}
                        placeholder="Ex: Mulheres de 25 a 40 anos interessadas em skincare"
                      />
                    </label>

                    <label className="adv-field">
                      <span>3. Onde o vídeo será publicado?</span>
                      <select value={formatId} onChange={(e) => setFormatId(e.target.value as AdFormatId)}>
                        {AD_FORMATS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="adv-field">
                      <span>4. Qual duração?</span>
                      <div className="adv-pill-row">
                        {AD_DURATIONS.map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            className={`adv-pill ${durationSeconds === sec ? 'is-active' : ''}`}
                            onClick={() => setDurationSeconds(sec)}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </label>
                  </div>

                  {formatId === 'custom' && (
                    <div className="adv-input-row">
                      <label className="adv-field">
                        <span>Largura personalizada (px)</span>
                        <input
                          type="number"
                          min={320}
                          max={3840}
                          value={customWidth}
                          onChange={(e) => setCustomWidth(Number(e.target.value) || 1080)}
                        />
                      </label>
                      <label className="adv-field">
                        <span>Altura personalizada (px)</span>
                        <input
                          type="number"
                          min={320}
                          max={3840}
                          value={customHeight}
                          onChange={(e) => setCustomHeight(Number(e.target.value) || 1920)}
                        />
                      </label>
                    </div>
                  )}

                  <div className="adv-field">
                    <span>5. Deseja usar:</span>
                    <div className="adv-pill-row">
                      {AD_PRODUCTION_MODES.map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          className={`adv-pill ${productionModes.includes(mode) ? 'is-active' : ''}`}
                          onClick={() => toggleMode(mode)}
                        >
                          {productionModes.includes(mode) && <Check size={11} />} {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="adv-field">
                    <span>6. Qual chamada para ação (CTA)?</span>
                    <input
                      type="text"
                      value={cta}
                      onChange={(e) => setCta(e.target.value)}
                      placeholder="Ex: Garanta o seu com frete grátis hoje"
                    />
                  </label>

                  <SafeAreaPreview
                    formatId={formatId}
                    customWidth={customWidth}
                    customHeight={customHeight}
                    headline="Gancho e texto principal ficam aqui"
                    cta={cta || 'Garanta o seu agora'}
                    brandName={brands.find((b) => b.id === selectedBrandId)?.name || 'Sua Marca'}
                    productImagePreview={productImages[0]?.previewUrl ?? null}
                  />
                </div>
              )}
            </div>

            <div className="adv-primary-cta-bar">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="adv-btn-ghost"
                  onClick={() => setShowCustomize((prev) => !prev)}
                  aria-expanded={showCustomize}
                >
                  {showCustomize ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  Personalizar estilo ({selectedPresetIds.length} ativo{selectedPresetIds.length === 1 ? '' : 's'})
                </button>
              </div>
              <button
                type="button"
                className="adv-btn-primary"
                disabled={busy}
                onClick={() => void triggerBriefingGeneration({ variationMode: 'new' })}
              >
                {busy ? <LoaderCircle size={15} className="ms-spinner" /> : <Wand2 size={15} />}
                <span>Criar briefing e storyboard</span>
              </button>
            </div>
          </section>

          {/* Preset Gallery (15 Built-in + User Custom Presets) revealed under Personalizar */}
          {showCustomize && (
          <section className="adv-card">
            <div className="adv-card-head">
              <div>
                <h3>Presets e Referências Visuais ({presets.length})</h3>
                <p className="adv-card-sub">
                  Combine 1 ou mais estilos ou crie o seu próprio preset.
                </p>
              </div>
              <button type="button" className="adv-btn-ghost" onClick={() => setShowNewPreset((prev) => !prev)}>
                <Plus size={14} /> Criar meu preset
              </button>
            </div>

            {showNewPreset && (
              <div className="adv-custom-preset-form">
                <h4>Novo preset personalizado</h4>
                <div className="adv-input-row">
                  <label className="adv-field">
                    <span>Nome do preset *</span>
                    <input
                      type="text"
                      value={presetForm.name}
                      onChange={(e) => setPresetForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Ex: Estética Café Artesanal Dourado"
                    />
                  </label>
                  <label className="adv-field">
                    <span>Etiqueta</span>
                    <input
                      type="text"
                      value={presetForm.tag}
                      onChange={(e) => setPresetForm((f) => ({ ...f, tag: e.target.value }))}
                      placeholder="Ex: EDITORIAL · 15S"
                    />
                  </label>
                </div>
                <label className="adv-field">
                  <span>Descrição visual *</span>
                  <textarea
                    rows={2}
                    value={presetForm.description}
                    onChange={(e) => setPresetForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Descreva o ritmo, iluminação, atmosfera e linguagem de edição..."
                  />
                </label>
                <div className="adv-input-row">
                  <label className="adv-field">
                    <span>Movimento de câmera</span>
                    <input
                      type="text"
                      value={presetForm.cameraStyle}
                      onChange={(e) => setPresetForm((f) => ({ ...f, cameraStyle: e.target.value }))}
                      placeholder="Ex: Macro lenta com dolly suave"
                    />
                  </label>
                  <label className="adv-field">
                    <span>Iluminação e paleta</span>
                    <input
                      type="text"
                      value={presetForm.lightingAndPalette}
                      onChange={(e) => setPresetForm((f) => ({ ...f, lightingAndPalette: e.target.value }))}
                      placeholder="Ex: Luz quente âmbar com vapor em contraluz"
                    />
                  </label>
                </div>
                <div className="adv-input-row">
                  <label className="adv-field">
                    <span>Trilha e som</span>
                    <input
                      type="text"
                      value={presetForm.soundDirection}
                      onChange={(e) => setPresetForm((f) => ({ ...f, soundDirection: e.target.value }))}
                      placeholder="Ex: Lo-fi acústico + foley de café"
                    />
                  </label>
                  <label className="adv-field">
                    <span>Traços visuais (separados por vírgula)</span>
                    <input
                      type="text"
                      value={presetForm.visualTraitsRaw}
                      onChange={(e) => setPresetForm((f) => ({ ...f, visualTraitsRaw: e.target.value }))}
                      placeholder="Vapor real, Close-up macro, Luz quente"
                    />
                  </label>
                </div>
                <div className="adv-form-actions">
                  <button type="button" className="adv-btn-ghost" onClick={() => setShowNewPreset(false)}>
                    Cancelar
                  </button>
                  <button type="button" className="adv-btn-primary" disabled={busy} onClick={() => void handleCreateCustomPreset()}>
                    <Save size={14} /> Salvar preset
                  </button>
                </div>
              </div>
            )}

            <div className="adv-preset-grid">
              {presets.map((preset) => {
                const selected = selectedPresetIds.includes(preset.id);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`adv-preset-card ${selected ? 'is-selected' : ''} ${preset.isReferencePreset ? 'is-featured' : ''}`}
                    style={{ ['--preset-accent' as string]: preset.accentColor }}
                    onClick={() => togglePreset(preset.id)}
                  >
                    <div className="adv-preset-top">
                      <span className="adv-preset-tag">{preset.tag}</span>
                      {selected && (
                        <span className="adv-preset-check">
                          <Check size={11} /> Ativo
                        </span>
                      )}
                    </div>
                    <strong>{preset.name}</strong>
                    <p>{preset.description}</p>
                    <div className="adv-preset-traits">
                      {preset.visualTraits.slice(0, 4).map((trait) => (
                        <span key={trait}>{trait}</span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
          )}
        </div>
      )}

      {/* ──────────────── TAB 2: BRIEFING & STORYBOARD ──────────────── */}
      {tab === 'briefing' && activeProject && editBriefing && (
        <div className="adv-briefing-layout">
          {/* Action Bar with the exact 5 required actions */}
          <div className="adv-briefing-bar">
            <div>
              <span className={`adv-status-pill is-${activeProject.status}`}>
                {PROJECT_STATUS_LABEL[activeProject.status]} · v{activeProject.version}
              </span>
              <h3>{editBriefing.adName}</h3>
              <p>
                {editBriefing.productName} · {editBriefing.brandName} · {getAdFormatSpec(editBriefing.formatId).label} ·{' '}
                {editBriefing.durationSeconds}s
              </p>
            </div>
            <div className="adv-briefing-actions">
              <button
                type="button"
                className="adv-btn-ghost"
                onClick={() => setIsEditingBriefing((prev) => !prev)}
              >
                <Edit3 size={14} /> {isEditingBriefing ? 'Fechar edição' : 'Editar briefing'}
              </button>
              <button
                type="button"
                className="adv-btn-ghost"
                disabled={busy}
                onClick={() =>
                  void triggerBriefingGeneration({
                    overridePrompt: activeProject.userPrompt || editBriefing.concept,
                    variationMode: 'another_idea',
                    existingProjectId: activeProject.id,
                  })
                }
              >
                <Sparkles size={14} /> Gerar outra ideia
              </button>
              <button
                type="button"
                className="adv-btn-ghost"
                disabled={busy}
                onClick={() =>
                  void triggerBriefingGeneration({
                    overridePrompt: activeProject.userPrompt || editBriefing.concept,
                    variationMode: 'variation',
                    existingProjectId: activeProject.id,
                  })
                }
              >
                <RefreshCw size={14} /> Criar variação
              </button>
              <button
                type="button"
                className="adv-btn-ghost"
                disabled={busy}
                onClick={() => void handleSaveBriefing('rascunho', 'Salvo como rascunho')}
              >
                <Save size={14} /> Salvar como rascunho
              </button>
              <button
                type="button"
                className="adv-btn-primary"
                disabled={busy || editBriefing.quality.status === 'bloqueado'}
                onClick={() => void handleApproveAndGenerate()}
              >
                <Play size={14} /> Aprovar e gerar vídeo
              </button>
            </div>
          </div>

          <div className="adv-voiceover-opt">
            <label>
              <input
                type="checkbox"
                checked={generateVoiceover}
                onChange={(e) => setGenerateVoiceover(e.target.checked)}
              />
              <Mic size={13} />
              <span>Sintetizar locução real em áudio (Gemini TTS) junto com o vídeo Veo 3.1</span>
            </label>
          </div>

          {/* Real Video Generation Status & Player */}
          {activeProject.videoJob.status !== 'idle' && (
            <section className={`adv-video-job is-${activeProject.videoJob.status}`}>
              <div className="adv-video-job-head">
                <div>
                  <strong>
                    {activeProject.videoJob.status === 'completed'
                      ? 'Vídeo publicitário gerado com sucesso'
                      : activeProject.videoJob.status === 'processing' || activeProject.videoJob.status === 'queued'
                        ? 'Renderizando vídeo real no Google Veo 3.1…'
                        : activeProject.videoJob.status === 'not_configured'
                          ? 'Provedor de vídeo não configurado'
                          : 'Falha na geração de vídeo'}
                  </strong>
                  <span>
                    Provedor: {activeProject.videoJob.provider ?? 'Lovable AI Gateway'} · Modelo:{' '}
                    {activeProject.videoJob.model ?? 'google/veo-3.1-fast'}
                    {activeProject.videoJob.jobId ? ` · Job ${activeProject.videoJob.jobId.slice(0, 14)}…` : ''}
                  </span>
                </div>
                {(activeProject.videoJob.status === 'processing' || activeProject.videoJob.status === 'queued') && (
                  <button
                    type="button"
                    className="adv-btn-ghost"
                    disabled={pollingVideo}
                    onClick={() => void pollCurrentVideo(activeProject.id)}
                  >
                    {pollingVideo ? <LoaderCircle size={13} className="ms-spinner" /> : <RefreshCw size={13} />} Atualizar status
                  </button>
                )}
              </div>

              {activeProject.videoJob.errorMessage && (
                <p className="adv-video-job-error">
                  <AlertTriangle size={14} /> {activeProject.videoJob.errorMessage}
                </p>
              )}

              {activeProject.videoJob.status === 'completed' && activeProject.videoJob.videoSignedUrl && (
                <div className="adv-video-player-box">
                  <video src={activeProject.videoJob.videoSignedUrl} controls playsInline className="adv-video-player" />
                  <a
                    href={activeProject.videoJob.videoSignedUrl}
                    download={`${editBriefing.adName.replace(/[^a-zA-Z0-9_-]/g, '_')}.mp4`}
                    className="adv-btn-primary"
                  >
                    <Download size={14} /> Baixar vídeo MP4
                  </a>
                </div>
              )}

              {activeProject.videoJob.voiceoverAudioDataUrl && (
                <div className="adv-audio-player-box">
                  <span>
                    <Volume2 size={14} /> Locução gerada em áudio real (TTS):
                  </span>
                  <audio controls src={activeProject.videoJob.voiceoverAudioDataUrl} />
                </div>
              )}
            </section>
          )}

          {/* Compact Quality & Library Summary Bar (Full diagnostics revealed via Ver detalhes) */}
          <div className="adv-details-strip">
            <span>
              <strong>Controle de qualidade:</strong> {editBriefing.quality.score}% ({editBriefing.quality.status}) ·{' '}
              <strong>Fontes da Biblioteca:</strong> {activeProject.sourcesUsed.length}
            </span>
            <button
              type="button"
              className="adv-btn-ghost"
              onClick={() => setShowBriefingDetails((prev) => !prev)}
              aria-expanded={showBriefingDetails}
            >
              {showBriefingDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {showBriefingDetails ? 'Ocultar detalhes' : 'Ver detalhes'}
            </button>
          </div>

          {(showBriefingDetails || editBriefing.quality.status === 'bloqueado') && (
          <div className="adv-diag-grid">
            <section className="adv-card">
              <div className="adv-card-head">
                <h4>
                  <BookOpen size={14} /> Fontes utilizadas nesta resposta ({activeProject.sourcesUsed.length})
                </h4>
              </div>
              {activeProject.sourcesUsed.length === 0 ? (
                <p className="adv-muted">
                  Nenhum documento específico da Biblioteca foi associado ainda. Cadastre produtos, marcas ou guias na Biblioteca para enriquecer seus anúncios com dados oficiais.
                </p>
              ) : (
                <ul className="adv-source-list">
                  {activeProject.sourcesUsed.map((src, idx) => (
                    <li key={`${src.documentId}-${idx}`}>
                      <strong>{src.documentTitle}</strong>
                      <span>
                        {src.categoryId} · {src.sectionLabel} · relevância {Math.round(src.relevanceScore * 100)}%
                      </span>
                      <p>{src.snippet}</p>
                    </li>
                  ))}
                </ul>
              )}
              {activeProject.knowledgeConflicts.length > 0 && (
                <div className="adv-alert-block is-warn">
                  <strong>Conflitos detectados na Biblioteca:</strong>
                  {activeProject.knowledgeConflicts.map((c, idx) => (
                    <p key={idx}>• {c}</p>
                  ))}
                </div>
              )}
              {activeProject.knowledgeGaps.length > 0 && (
                <div className="adv-alert-block is-info">
                  <strong>Informações ausentes / recomendações:</strong>
                  {[...activeProject.knowledgeGaps, ...activeProject.knowledgeRecommendations].slice(0, 4).map((g, idx) => (
                    <p key={idx}>• {g}</p>
                  ))}
                </div>
              )}
            </section>

            <section className="adv-card">
              <div className="adv-card-head">
                <h4>
                  <ShieldCheck size={14} /> Agente de Controle de Qualidade
                </h4>
                <span className={`adv-qa-score is-${editBriefing.quality.status}`}>
                  {editBriefing.quality.score}% · {editBriefing.quality.status.toUpperCase()}
                </span>
              </div>
              <p className="adv-muted">{editBriefing.quality.summary}</p>
              <ul className="adv-qa-list">
                {editBriefing.quality.checks.map((check) => (
                  <li key={check.key} className={check.passed ? 'is-pass' : 'is-fail'}>
                    {check.passed ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                    <div>
                      <strong>{check.label}</strong>
                      <span>{check.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          )}

          {/* Main Briefing Details + Live Safe-Area Frame */}
          <div className="adv-briefing-main">
            <section className="adv-card">
              <div className="adv-card-head">
                <h4>Briefing Criativo e Roteiro</h4>
                {isEditingBriefing && (
                  <button
                    type="button"
                    className="adv-btn-primary"
                    disabled={busy}
                    onClick={() => void handleSaveBriefing('aguardando_aprovacao', 'Briefing editado e revalidado')}
                  >
                    <Save size={13} /> Aplicar alterações &amp; Revalidar QA
                  </button>
                )}
              </div>

              {isEditingBriefing ? (
                <div className="adv-edit-form">
                  <div className="adv-input-row">
                    <label className="adv-field">
                      <span>Nome do anúncio</span>
                      <input
                        value={editBriefing.adName}
                        onChange={(e) => setEditBriefing({ ...editBriefing, adName: e.target.value })}
                      />
                    </label>
                    <label className="adv-field">
                      <span>Estilo visual</span>
                      <input
                        value={editBriefing.visualStyle}
                        onChange={(e) => setEditBriefing({ ...editBriefing, visualStyle: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="adv-input-row">
                    <label className="adv-field">
                      <span>Produto</span>
                      <input
                        value={editBriefing.productName}
                        onChange={(e) => setEditBriefing({ ...editBriefing, productName: e.target.value })}
                      />
                    </label>
                    <label className="adv-field">
                      <span>Marca</span>
                      <input
                        value={editBriefing.brandName}
                        onChange={(e) => setEditBriefing({ ...editBriefing, brandName: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="adv-input-row">
                    <label className="adv-field">
                      <span>Público-alvo</span>
                      <input
                        value={editBriefing.targetAudience}
                        onChange={(e) => setEditBriefing({ ...editBriefing, targetAudience: e.target.value })}
                      />
                    </label>
                    <label className="adv-field">
                      <span>Objetivo</span>
                      <input
                        value={editBriefing.objective}
                        onChange={(e) => setEditBriefing({ ...editBriefing, objective: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="adv-input-row">
                    <label className="adv-field">
                      <span>Formato</span>
                      <select
                        value={editBriefing.formatId}
                        onChange={(e) => setEditBriefing({ ...editBriefing, formatId: e.target.value as AdFormatId })}
                      >
                        {AD_FORMATS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="adv-field">
                      <span>Duração (segundos)</span>
                      <select
                        value={editBriefing.durationSeconds}
                        onChange={(e) =>
                          setEditBriefing({
                            ...editBriefing,
                            durationSeconds: Number(e.target.value) as AdDurationSeconds,
                          })
                        }
                      >
                        {AD_DURATIONS.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec} segundos
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="adv-field">
                    <span>Conceito</span>
                    <textarea
                      rows={2}
                      value={editBriefing.concept}
                      onChange={(e) => setEditBriefing({ ...editBriefing, concept: e.target.value })}
                    />
                  </label>
                  <label className="adv-field">
                    <span>Promessa principal</span>
                    <input
                      value={editBriefing.mainPromise}
                      onChange={(e) => setEditBriefing({ ...editBriefing, mainPromise: e.target.value })}
                    />
                  </label>
                  <label className="adv-field">
                    <span>Gancho inicial (0–2s)</span>
                    <input
                      value={editBriefing.hook}
                      onChange={(e) => setEditBriefing({ ...editBriefing, hook: e.target.value })}
                    />
                  </label>
                  <label className="adv-field">
                    <span>Roteiro</span>
                    <textarea
                      rows={4}
                      value={editBriefing.script}
                      onChange={(e) => setEditBriefing({ ...editBriefing, script: e.target.value })}
                    />
                  </label>
                  <label className="adv-field">
                    <span>Locução</span>
                    <textarea
                      rows={3}
                      value={editBriefing.voiceover}
                      onChange={(e) => setEditBriefing({ ...editBriefing, voiceover: e.target.value })}
                    />
                  </label>
                  <label className="adv-field">
                    <span>Textos na tela (um por linha)</span>
                    <textarea
                      rows={3}
                      value={editBriefing.onScreenTexts.join('\n')}
                      onChange={(e) =>
                        setEditBriefing({
                          ...editBriefing,
                          onScreenTexts: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </label>
                  <div className="adv-input-row">
                    <label className="adv-field">
                      <span>Chamada para ação (CTA)</span>
                      <input
                        value={editBriefing.cta}
                        onChange={(e) => setEditBriefing({ ...editBriefing, cta: e.target.value })}
                      />
                    </label>
                    <label className="adv-field">
                      <span>Avatar / Influenciador (se houver)</span>
                      <input
                        value={editBriefing.avatarDescription}
                        onChange={(e) => setEditBriefing({ ...editBriefing, avatarDescription: e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="adv-field">
                    <span>Prompt técnico principal para o provedor de vídeo (Veo 3.1)</span>
                    <textarea
                      rows={3}
                      value={editBriefing.videoPrompts[0] ?? ''}
                      onChange={(e) =>
                        setEditBriefing({
                          ...editBriefing,
                          videoPrompts: [e.target.value, ...editBriefing.videoPrompts.slice(1)],
                        })
                      }
                    />
                  </label>
                </div>
              ) : (
                <div className="adv-briefing-read">
                  <div className="adv-kv-grid">
                    <div>
                      <span>Produto</span>
                      <strong>{editBriefing.productName}</strong>
                    </div>
                    <div>
                      <span>Marca</span>
                      <strong>{editBriefing.brandName}</strong>
                    </div>
                    <div>
                      <span>Público-alvo</span>
                      <strong>{editBriefing.targetAudience}</strong>
                    </div>
                    <div>
                      <span>Objetivo</span>
                      <strong>{editBriefing.objective}</strong>
                    </div>
                    <div>
                      <span>Estilo visual</span>
                      <strong>{editBriefing.visualStyle}</strong>
                    </div>
                    <div>
                      <span>CTA</span>
                      <strong>{editBriefing.cta}</strong>
                    </div>
                  </div>

                  <div className="adv-block">
                    <span>Conceito &amp; Promessa Principal</span>
                    <p>
                      <strong>{editBriefing.concept}</strong>
                    </p>
                    <p>{editBriefing.mainPromise}</p>
                  </div>

                  <div className="adv-block">
                    <span>Gancho inicial (0–2s)</span>
                    <p className="adv-hook-quote">“{editBriefing.hook}”</p>
                  </div>

                  <div className="adv-block">
                    <span>Roteiro completo</span>
                    <p className="adv-prewrap">{editBriefing.script}</p>
                  </div>

                  <div className="adv-block">
                    <span>Locução &amp; Direção de Áudio</span>
                    <p className="adv-prewrap">{editBriefing.voiceover}</p>
                    <div className="adv-audio-meta">
                      <span>Voz: {editBriefing.audio.voiceProfile} ({editBriefing.audio.accent})</span>
                      <span>Trilha: {editBriefing.audio.musicStyle}</span>
                      <span>Intensidade: {editBriefing.audio.musicIntensity}</span>
                    </div>
                  </div>

                  {editBriefing.onScreenTexts.length > 0 && (
                    <div className="adv-block">
                      <span>Textos na tela (área segura)</span>
                      <div className="adv-chip-list">
                        {editBriefing.onScreenTexts.map((txt, idx) => (
                          <span key={idx} className="adv-chip">
                            {idx + 1}. {txt}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {editBriefing.avatarDescription && (
                    <div className="adv-block">
                      <span>Avatar / Apresentador</span>
                      <p>{editBriefing.avatarDescription}</p>
                    </div>
                  )}

                  {editBriefing.referencesUsed.length > 0 && (
                    <div className="adv-block">
                      <span>Referências visuais aplicadas</span>
                      <div className="adv-chip-list">
                        {editBriefing.referencesUsed.map((ref, idx) => (
                          <span key={idx} className="adv-chip">
                            {ref}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Right Column: Safe Area Preview + Creative Direction */}
            <aside className="adv-card">
              <div className="adv-card-head">
                <h4>Enquadramento &amp; Área Segura</h4>
              </div>
              <SafeAreaPreview
                formatId={editBriefing.formatId}
                customWidth={editBriefing.customWidth}
                customHeight={editBriefing.customHeight}
                headline={editBriefing.onScreenTexts[0] || editBriefing.hook}
                cta={editBriefing.cta}
                brandName={editBriefing.brandName}
                productImagePreview={activeProductPreview}
              />

              <div className="adv-direction-box">
                <h5>Direção de Fotografia</h5>
                <p>
                  <strong>Lentes:</strong> {editBriefing.creativeDirection.lenses}
                </p>
                <p>
                  <strong>Iluminação:</strong> {editBriefing.creativeDirection.lighting}
                </p>
                <p>
                  <strong>Câmera:</strong> {editBriefing.creativeDirection.cameraMovements}
                </p>
                <p>
                  <strong>Ritmo:</strong> {editBriefing.creativeDirection.editingRhythm}
                </p>
                <p>
                  <strong>Fidelidade do Produto:</strong> {editBriefing.productAnalysis.packagingDetails}
                </p>
              </div>
            </aside>
          </div>

          {/* Storyboard Scene by Scene */}
          <section className="adv-card">
            <div className="adv-card-head">
              <h4>Storyboard cena a cena ({editBriefing.storyboard.length} cenas)</h4>
              <span className="adv-muted">Gerado pelo Agente de Storyboard + Agente de Vídeo</span>
            </div>
            <div className="adv-storyboard-grid">
              {editBriefing.storyboard.map((scene) => (
                <article key={scene.sceneNumber} className="adv-scene-card">
                  <div className="adv-scene-head">
                    <strong>
                      Cena {scene.sceneNumber} · {scene.title}
                    </strong>
                    <span>
                      <Clock size={11} /> {scene.durationSeconds}s
                    </span>
                  </div>
                  <p className="adv-scene-action">{scene.action}</p>
                  <div className="adv-scene-meta">
                    <span>
                      <strong>Enquadramento:</strong> {scene.framing}
                    </span>
                    <span>
                      <strong>Câmera:</strong> {scene.cameraMovement}
                    </span>
                    <span>
                      <strong>Luz:</strong> {scene.lighting}
                    </span>
                    <span>
                      <strong>Produto:</strong> {scene.productPresence}
                    </span>
                    {scene.onScreenText && (
                      <span>
                        <strong>Texto:</strong> “{scene.onScreenText}”
                      </span>
                    )}
                    <span>
                      <strong>Áudio:</strong> {scene.audioCue}
                    </span>
                    <span>
                      <strong>Transição:</strong> {scene.transition}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {editBriefing.videoPrompts.length > 0 && (
              <details className="adv-prompts-details">
                <summary>Ver prompts técnicos enviados ao provedor de vídeo ({editBriefing.videoPrompts.length})</summary>
                {editBriefing.videoPrompts.map((vp, idx) => (
                  <pre key={idx} className="adv-prompt-code">
                    {vp}
                  </pre>
                ))}
              </details>
            )}
          </section>
        </div>
      )}

      {/* ──────────────── TAB 3: HISTORY & VERSIONS ──────────────── */}
      {tab === 'history' && (
        <section className="adv-card">
          <div className="adv-card-head">
            <h3>Histórico de Anúncios e Versões</h3>
            <span className="adv-muted">Cada alteração ou nova variação preserva todas as versões anteriores</span>
          </div>
          {projects.length === 0 ? (
            <div className="adv-empty">
              <Film size={24} />
              <p>Nenhum anúncio criado ainda. Comece enviando seu produto na aba Criar Anúncio.</p>
            </div>
          ) : (
            <div className="adv-history-list">
              {projects.map((proj) => (
                <article key={proj.id} className="adv-history-card">
                  <div className="adv-history-top">
                    <div>
                      <span className={`adv-status-pill is-${proj.status}`}>{PROJECT_STATUS_LABEL[proj.status]}</span>
                      <strong>{proj.briefing.adName}</strong>
                      <p>
                        {proj.briefing.productName} · {proj.briefing.brandName} ·{' '}
                        {getAdFormatSpec(proj.briefing.formatId).label} · {proj.briefing.durationSeconds}s · QA{' '}
                        {proj.briefing.quality.score}%
                      </p>
                      <small>
                        Atualizado em {formatDateTime(proj.updatedAt)} · {proj.sourcesUsed.length} fonte(s) RAG ·{' '}
                        {proj.versions.length} versão(ões)
                      </small>
                    </div>
                    <button
                      type="button"
                      className="adv-btn-ghost"
                      onClick={() => {
                        setActiveProject(proj);
                        setEditBriefing(proj.briefing);
                        setIsEditingBriefing(false);
                        setTab('briefing');
                      }}
                    >
                      Abrir projeto
                    </button>
                  </div>

                  {proj.versions.length > 1 && (
                    <div className="adv-version-strip">
                      {proj.versions.slice(0, 5).map((ver) => (
                        <button
                          key={ver.version}
                          type="button"
                          className="adv-version-pill"
                          onClick={() => {
                            setActiveProject(proj);
                            setEditBriefing(ver.briefing);
                            setIsEditingBriefing(false);
                            setTab('briefing');
                            setNotice({
                              type: 'info',
                              text: `Carregada versão v${ver.version} (${ver.note}). Salve ou aprove se desejar torná-la a versão ativa.`,
                            });
                          }}
                        >
                          v{ver.version} · {ver.note}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ──────────────── TAB 4: PROVIDERS & AGENTS ──────────────── */}
      {tab === 'providers' && (
        <div className="adv-providers-grid">
          <section className="adv-card">
            <div className="adv-card-head">
              <h3>Status Real dos Provedores (Server-Side)</h3>
              <span className="adv-muted">Nenhuma chave de IA é exposta no navegador</span>
            </div>
            <div className="adv-provider-list">
              {providers.map((prov) => (
                <div key={prov.id} className={`adv-provider-row ${prov.configured ? 'is-ready' : 'is-off'}`}>
                  <div>
                    <strong>{prov.label}</strong>
                    <code>{prov.model}</code>
                    <p>{prov.note}</p>
                  </div>
                  <span className={`adv-prov-badge ${prov.configured ? 'is-ready' : 'is-off'}`}>
                    {prov.configured ? 'Ativo' : 'Indisponível / Opcional'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="adv-card">
            <div className="adv-card-head">
              <h3>Arquitetura dos 8 Agentes Especializados</h3>
              <span className="adv-muted">Todos conectados à Biblioteca de Conhecimento</span>
            </div>
            <div className="adv-agents-list">
              {AD_STUDIO_AGENTS.map((agent, index) => (
                <div key={agent.id} className="adv-agent-row">
                  <span className="adv-agent-num">{index + 1}</span>
                  <div>
                    <strong>{agent.name}</strong>
                    <p>{agent.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

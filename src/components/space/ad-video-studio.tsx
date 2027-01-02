import '@/styles/video-creation-studio.css';
import { toJpegOrPng } from '@/lib/influencer-draft';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { VideoQualityReview } from '@/components/shared/video-quality-review';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Edit3,
  Film,
  History,
  ImagePlus,
  LoaderCircle,
  Mic,
  MicOff,
  Monitor,
  Package,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Smartphone,
  Aperture,
  Square,
  Volume2,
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
  AD_OBJECTIVES,
  getAdFormatSpec,
  type AdBriefing,
  type AdDurationSeconds,
  type AdFormatId,
  type AdPreset,
  type AdProject,
} from '@/lib/ad-studio/types';
import { INFLUENCER_VIDEO_CREDITS_COST } from '@/lib/billing/pricing-catalog';
import type { KnowledgeBrand, KnowledgeProduct } from '@/lib/knowledge/types';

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
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });
}

function commercialVideoError(message: string): string {
  if (/does not support system instructions|unable to submit request because/i.test(message)) {
    return 'O motor de vídeo recusou a solicitação. Nenhum vídeo foi gerado. Seu roteiro continua salvo; confira o saldo antes de tentar novamente.';
  }
  return message;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}

const COMPACT_FORMATS: Array<{ id: AdFormatId; label: string; ratio: string; icon: typeof Smartphone }> = [
  { id: 'reels', label: 'Vertical', ratio: '9:16', icon: Smartphone },
  { id: 'youtube_horizontal', label: 'Cinema', ratio: '16:9', icon: Monitor },
  { id: 'feed_vertical', label: 'Feed', ratio: '4:5', icon: Square },
];

const QUICK_DIRECTIONS = [
  {
    label: 'Cinematográfico 10s',
    prompt: 'Crie um vídeo publicitário cinematográfico de 10 segundos com iluminação dramática, close-up no produto e final marcante.',
  },
  {
    label: 'Anúncio viral 9:16',
    prompt: 'Crie um vídeo-anúncio vertical 9:16 de alta conversão com gancho irresistível nos primeiros 2 segundos e CTA direto.',
  },
  {
    label: 'Comercial luxo minimalista',
    prompt: 'Crie um comercial minimalista de estética luxo editorial destacando textura, design e desejo imediato pelo produto.',
  },
];

const COMMERCIAL_DIRECTIONS = [
  { id: 'premium', label: 'Premium', hint: 'Elegante e minimalista', image: '/site-models/alva-botanica/img/creme.webp', prompt: 'Direção premium editorial: composição limpa, luz suave, macro de textura e movimentos precisos; destaque a qualidade visual sem inventar atributos.' },
  { id: 'cinema', label: 'Cinema', hint: 'Luz, contraste e emoção', image: '/site-models/tempo-nobre/img/detail.webp', prompt: 'Direção cinematográfica: luz com contraste controlado, profundidade de campo, movimento de câmera motivado e revelação dramática; mantenha o produto legível.' },
  { id: 'impact', label: 'Impactante', hint: 'Dinâmico e memorável', image: '/site-models/noir-burger/img/especial.webp', prompt: 'Direção impactante: gancho visual imediato, cor adequada à categoria, movimento físico dinâmico e final memorável, sem efeitos que alterem o produto.' },
] as const;
type CommercialDirection = typeof COMMERCIAL_DIRECTIONS[number]['id'];

export function RecentCommercial({ project, onResume }: { project: Pick<AdProject, 'briefing' | 'videoJob'>; onResume: () => void }) {
  const status = project.videoJob.status;
  const label = status === 'completed' ? 'Vídeo salvo' : status === 'queued' || status === 'processing' ? 'Vídeo em andamento' : status === 'failed' ? 'Geração interrompida' : 'Roteiro salvo';
  return <section aria-label="Retomar último vídeo publicitário" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/[0.035] p-3">
    <div className="min-w-0 flex-1"><p className="text-xs text-white/65">{label}</p><p className="break-words text-sm font-semibold text-white">{project.briefing.adName}</p></div>
    <button type="button" className="vc-pill-btn !min-h-11" onClick={onResume}>{status === 'completed' ? 'Ver vídeo' : 'Retomar'}</button>
  </section>;
}

export function AdVideoStudio({
  embedded = false,
  initialProductId = null,
  initialBrandId = null,
  externalPrompt,
  externalImageBatch,
  onActivityChange,
  onComposerAvailableChange,
  onAssistantReply,
  onOpenLibrary,
  brandContext,
  quickCommercial = false,
}: {
  embedded?: boolean;
  quickCommercial?: boolean;
  brandContext?: { projectId: string; productPreviewUrl?: string; onManageMedia: () => void };
  initialProductId?: string | null;
  initialBrandId?: string | null;
  externalPrompt?: { id: number; text: string };
  externalImageBatch?: { id: number; files: File[] };
  onActivityChange?: (activity: ActivityPayload) => void;
  onComposerAvailableChange?: (available: boolean) => void;
  onAssistantReply?: (text: string) => void;
  onOpenLibrary?: () => void;
}) {
  const simpleCommercial = Boolean(brandContext || quickCommercial);
  const fetchWorkspace = useServerFn(getAdStudioWorkspace);
  const runGenerateBriefing = useServerFn(generateAdBriefing);
  const runSaveDraft = useServerFn(saveAdBriefingDraft);
  const runApproveVideo = useServerFn(approveAndStartAdVideo);
  const runPollVideo = useServerFn(pollAdVideoStatus);
  const runCreatePreset = useServerFn(createCustomAdPreset);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const completedVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastExternalPromptId = useRef<number>(0);
  const lastExternalImageBatchId = useRef<number>(0);
  const actionLock = useRef(false);
  const pollLocks = useRef(new Set<string>());
  const workspaceRequest = useRef(0);

  const [loading, setLoading] = useState(true);
  const [workspaceLoadFailed, setWorkspaceLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyPhase, setBusyPhase] = useState<number>(0);
  const [busyLabel, setBusyLabel] = useState('');
  const [errorText, setErrorText] = useState('');

  // Workspace data
  const [presets, setPresets] = useState<AdPreset[]>([]);
  const [projects, setProjects] = useState<AdProject[]>([]);
  const [products, setProducts] = useState<KnowledgeProduct[]>([]);
  const [brands, setBrands] = useState<KnowledgeBrand[]>([]);
  const [signedMediaUrls, setSignedMediaUrls] = useState<Record<string, string>>({});

  // Minimalist Director state
  const [stage, setStage] = useState<'canvas' | 'storyboard'>('canvas');
  const directionDetailsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    onComposerAvailableChange?.(simpleCommercial && stage === 'canvas' && !busy && !loading);
    return () => onComposerAvailableChange?.(false);
  }, [simpleCommercial, stage, busy, loading, onComposerAvailableChange]);
  const [standalonePrompt, setStandalonePrompt] = useState('');
  const [commercialDirection, setCommercialDirection] = useState<CommercialDirection>('cinema');
  const [autoDecide, setAutoDecide] = useState(true);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId ?? '');
  const [selectedBrandId, setSelectedBrandId] = useState<string>(initialBrandId ?? '');
  const [formatId, setFormatId] = useState<AdFormatId>('reels');
  const [durationSeconds, setDurationSeconds] = useState<AdDurationSeconds>(10);
  const [objective, setObjective] = useState<string>('vender');
  const [audience, setAudience] = useState<string>('');
  const [cta, setCta] = useState<string>('');
  const [photoPreparing, setPhotoPreparing] = useState(false);
  const photoLock = useRef(false);
  const [photoBroken, setPhotoBroken] = useState(false);
  const [productImages, setProductImages] = useState<UploadedProductImage[]>([]);
  const [dragOver, setDragOver] = useState(false);
  useEffect(() => { setPhotoBroken(false); }, [brandContext?.productPreviewUrl]);

  // Subtle progressive drawers (closed by default = Menos é Mais)
  const [stylesOpen, setStylesOpen] = useState(false);
  const [tuneOpen, setTuneOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [newPresetOpen, setNewPresetOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetDesc, setNewPresetDesc] = useState('');

  // Active storyboard / video
  const [activeProject, setActiveProject] = useState<AdProject | null>(null);
  const activeProjectId = useRef<string | null>(null);
  const [generatedPreview, setGeneratedPreview] = useState<{ projectId: string; url: string } | null>(null);
  const [editBriefing, setEditBriefing] = useState<AdBriefing | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [generateVoiceover, setGenerateVoiceover] = useState(true);
  const [pollingVideo, setPollingVideo] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [videoPlaybackFailed, setVideoPlaybackFailed] = useState(false);

  const loadWorkspace = useCallback(async () => {
    const request = ++workspaceRequest.current;
    setLoading(true);
    setWorkspaceLoadFailed(false);
    try {
      const data = await fetchWorkspace({data:{brandProjectId:brandContext?.projectId,quickCommercial}});
      if (request !== workspaceRequest.current) return;
      setPresets(data.presets);
      setProjects(brandContext ? data.projects.filter(p => p.brandProjectId === brandContext.projectId) : quickCommercial ? data.projects.filter(p => p.quickCommercial && !p.brandProjectId) : data.projects);
      setProducts(data.products);
      setBrands(data.brands);
      setSignedMediaUrls(data.signedMediaUrls);
    } catch (err) {
      if (request !== workspaceRequest.current) return;
      setWorkspaceLoadFailed(true);
      setErrorText(err instanceof Error ? err.message : 'Não foi possível carregar o estúdio.');
    } finally {
      if (request === workspaceRequest.current) setLoading(false);
    }
  }, [fetchWorkspace, brandContext?.projectId, quickCommercial]);

  useEffect(() => {
    void loadWorkspace();
    return () => { workspaceRequest.current++; };
  }, [loadWorkspace]);

  useEffect(() => {
    if (initialProductId) {
      setSelectedProductId(initialProductId);
      setStage('canvas');
    }
    if (initialBrandId) setSelectedBrandId(initialBrandId);
  }, [initialProductId, initialBrandId]);

  const handleProductImageFiles = useCallback(async (files: FileList | File[] | null) => {
    if (!files?.length || photoLock.current) return;
    photoLock.current = true;
    setPhotoPreparing(true);
    setErrorText('');
    const next: UploadedProductImage[] = [];
    try {
      for (const file of Array.from(files).slice(0, quickCommercial ? 1 : 3)) {
        if (!file.type.startsWith('image/')) { setErrorText('Escolha uma imagem JPG, PNG ou WebP.'); continue; }
        if (file.size > 8 * 1024 * 1024) { setErrorText(`"${file.name}" excede 8 MB.`); continue; }
        const normalized = quickCommercial ? await toJpegOrPng(file) : file;
        if (normalized.size > 8 * 1024 * 1024) throw new Error('A imagem preparada excede 8 MB. Escolha uma foto menor.');
        const dataUrl = await readFileDataUrl(normalized);
        next.push({ id: crypto.randomUUID(), name: normalized.name, mimeType: normalized.type, base64: dataUrl, previewUrl: dataUrl });
      }
      if (next.length) {
        setPhotoBroken(false);
        setProductImages(prev => quickCommercial ? next.slice(0,1) : [...prev,...next].slice(0,3));
        setStage('canvas');
      }
    } catch (error) { setErrorText(error instanceof Error ? error.message : 'Não foi possível preparar a foto.'); }
    finally { photoLock.current = false; setPhotoPreparing(false); }
  }, [quickCommercial]);

  useEffect(() => {
    if (
      !externalImageBatch ||
      externalImageBatch.id === 0 ||
      externalImageBatch.id === lastExternalImageBatchId.current ||
      externalImageBatch.files.length === 0
    ) {
      return;
    }
    lastExternalImageBatchId.current = externalImageBatch.id;
    void handleProductImageFiles(externalImageBatch.files);
  }, [externalImageBatch, handleProductImageFiles]);

  const triggerBriefingGeneration = useCallback(
    async (options?: {
      overridePrompt?: string;
      variationMode?: 'new' | 'another_idea' | 'variation';
      existingProjectId?: string;
    }) => {
      if (actionLock.current) return;
      const userDirection = (options?.overridePrompt ?? standalonePrompt).trim();
      const direction = COMMERCIAL_DIRECTIONS.find(item => item.id === commercialDirection)!;
      const effectivePrompt = simpleCommercial ? [direction.prompt, userDirection].filter(Boolean).join('\n').slice(0, 900) : userDirection;
      if (photoLock.current || (simpleCommercial && photoBroken)) { setErrorText('Verifique a foto do produto antes de criar o roteiro.'); return; }
      if (brandContext && !brandContext.productPreviewUrl) {
        setErrorText('Adicione a foto do produto em Minha marca.');
        return;
      }
      if (quickCommercial && productImages.length === 0) {
        setErrorText('Envie a foto do produto antes de criar o roteiro.');
        return;
      }
      if (!effectivePrompt && !brandContext && !selectedProductId && !selectedBrandId && productImages.length === 0) {
        setErrorText('Envie a foto do produto acima ou descreva sua ideia no chat abaixo.');
        return;
      }

      actionLock.current = true;
      setBusy(true);
      setErrorText('');
      setBusyPhase(0);
      setBusyLabel('Preparando roteiro e direção criativa…');
      setHistoryOpen(false);
      setStylesOpen(false);
      setTuneOpen(false);
      onActivityChange?.({ state: 'working', activeStep: 0, request: effectivePrompt || 'Novo vídeo publicitário' });

      try {
        const res = await runGenerateBriefing({
          data: {
            brandProjectId: brandContext?.projectId,
            quickCommercial: quickCommercial || undefined,
            prompt: simpleCommercial ? effectivePrompt : effectivePrompt || 'Crie o melhor anúncio comercial de alta conversão para este produto.',
            autoDecide: autoDecide && !selectedPresetId,
            presetIds: selectedPresetId ? [selectedPresetId] : ['cinematico-neon-azul-alta-energia'],
            productId: selectedProductId || null,
            brandId: selectedBrandId || null,
            formatId,
            durationSeconds,
            objective: tuneOpen ? objective : undefined,
            audience: audience.trim() || undefined,
            cta: cta.trim() || undefined,
            productionModes: ['somente o produto', 'estilo cinematográfico'],
            referenceNotes: [],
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
          setErrorText(res.error);
          onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
          return;
        }

        const project = res.project;
        activeProjectId.current = project.id;
        setGeneratedPreview(!brandContext && productImages[0]?.previewUrl ? { projectId: project.id, url: productImages[0].previewUrl } : null);
        setActiveProject(project);
        setVideoPlaybackFailed(false);
        setEditBriefing(project.briefing);
        setIsEditing(false);
        setStage('storyboard');
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === project.id);
          return exists ? prev.map((p) => (p.id === project.id ? project : p)) : [project, ...prev];
        });
        onActivityChange?.({ state: 'done', activeStep: 7, request: project.briefing.adName });
        onAssistantReply?.(
          `Roteiro "${project.briefing.adName}" pronto. Revise as cenas acima e clique em Aprovar e renderizar vídeo.`,
        );
      } catch (err) {
        setErrorText(err instanceof Error ? err.message : 'Erro ao montar o roteiro.');
        onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
      } finally {
        actionLock.current = false;
        setBusy(false);
        setBusyLabel('');
      }
    },
    [
      standalonePrompt,
      brandContext,
      quickCommercial,
      simpleCommercial, photoBroken, commercialDirection,
      selectedProductId,
      selectedBrandId,
      productImages,
      autoDecide,
      selectedPresetId,
      formatId,
      durationSeconds,
      tuneOpen,
      objective,
      audience,
      cta,
      runGenerateBriefing,
      onActivityChange,
      onAssistantReply,
    ],
  );

  // React immediately to messages typed in the main chat bar below
  useEffect(() => {
    if (!externalPrompt || externalPrompt.id === 0 || externalPrompt.id === lastExternalPromptId.current) return;
    lastExternalPromptId.current = externalPrompt.id;
    if (simpleCommercial) {
      if (!externalPrompt.text.trim()) return;
      if (stage !== 'canvas' || busy) { onAssistantReply?.('O roteiro está em revisão. Use Editar para alterar o conteúdo antes de gerar.'); return; }
      setStandalonePrompt(externalPrompt.text);
      if (directionDetailsRef.current) directionDetailsRef.current.open = true;
      onAssistantReply?.('Direção adicionada. Confira a foto e clique em Criar roteiro publicitário quando estiver pronto.');
      return;
    }
    void triggerBriefingGeneration({ overridePrompt: externalPrompt.text, variationMode: 'new' });
  }, [externalPrompt, triggerBriefingGeneration, simpleCommercial, stage, busy, onAssistantReply]);

  const handleSaveEdits = async () => {
    if (!activeProject || !editBriefing || actionLock.current || ['queued','processing','completed'].includes(activeProject.videoJob.status)) return;
    actionLock.current = true;
    setBusy(true);
    setBusyLabel('Salvando ajustes…');
    setErrorText('');
    try {
      const res = await runSaveDraft({
        data: {
          projectId: activeProject.id,
          briefing: editBriefing as unknown as Record<string, unknown>,
          status: 'aguardando_aprovacao',
          note: 'Editado pelo diretor',
        },
      });
      if (!res.ok || !res.project) {
        setErrorText('Não foi possível salvar os ajustes.');
        return;
      }
      setActiveProject(res.project);
      setEditBriefing(res.project.briefing);
      setProjects((prev) => prev.map((p) => (p.id === res.project!.id ? res.project! : p)));
      setIsEditing(false);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Erro ao salvar.');
    } finally {
      actionLock.current = false;
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleApproveAndRender = async () => {
    if (!activeProject || !editBriefing || actionLock.current || ['queued','processing','completed'].includes(activeProject.videoJob.status)) return;
    actionLock.current = true;
    setBusy(true);
    setBusyPhase(3);
    setBusyLabel('Enviando para renderização em alta definição…');
    setErrorText('');
    onActivityChange?.({ state: 'working', activeStep: 5, request: `Renderizando: ${editBriefing.adName}` });

    try {
      if (isEditing) {
        const saved = await runSaveDraft({
          data: {
            projectId: activeProject.id,
            briefing: editBriefing as unknown as Record<string, unknown>,
            status: 'aprovado',
            note: 'Aprovado para renderização',
          },
        });
        if (!saved.ok || !saved.project) {
          setErrorText('Não foi possível salvar o roteiro. O vídeo não foi iniciado.');
          onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
          return;
        }
        setActiveProject(saved.project);
        setEditBriefing(saved.project.briefing);
        setIsEditing(false);
      }

      const res = await runApproveVideo({
        data: { projectId: activeProject.id, generateVoiceover },
      });

      if (res.project) {
        setActiveProject(res.project);
        setProjects((prev) => prev.map((p) => (p.id === res.project!.id ? res.project! : p)));
      }

      if (!res.ok) {
        setErrorText(res.error);
        onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
        return;
      }

      onAssistantReply?.(res.project?.videoJob.status === 'completed' ? 'O vídeo já está salvo. Nenhuma nova renderização foi solicitada.' : 'O pedido está em andamento. O player aparece aqui assim que o vídeo ficar pronto.');
    } catch (err) {
      setErrorText('Não foi possível confirmar o pedido. Verifique o histórico antes de autorizar novamente.');
      onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
    } finally {
      actionLock.current = false;
      setBusy(false);
      setBusyLabel('');
    }
  };

  const pollCurrentVideo = useCallback(
    async (projectId: string) => {
      if (pollLocks.current.has(projectId)) return;
      pollLocks.current.add(projectId);
      if (activeProjectId.current === projectId) setPollingVideo(true);
      try {
        const res = await runPollVideo({ data: { projectId } });
        if (!res.ok) {
          if (activeProjectId.current === projectId) setErrorText(res.error || 'Erro ao verificar o vídeo.');
          return;
        }
        if (res.project) {
          const updated = res.project;
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          if (activeProjectId.current !== projectId || updated.id !== projectId) return;
          setActiveProject(updated);
          if (updated.videoJob.status === 'completed') setVideoPlaybackFailed(!updated.videoJob.videoSignedUrl);
          if (updated.videoJob.status === 'completed') {
            setErrorText('');
            onActivityChange?.({ state: 'done', activeStep: 7, request: updated.briefing.adName });
          } else if (updated.videoJob.status === 'failed') {
            setErrorText(updated.videoJob.errorMessage || 'Falha na renderização.');
            onActivityChange?.({ state: 'idle', activeStep: 0, request: '' });
          }
        }
      } catch (err) {
        if (activeProjectId.current === projectId) setErrorText(err instanceof Error ? err.message : 'Falha temporária ao consultar o status do vídeo.');
      } finally {
        pollLocks.current.delete(projectId);
        if (activeProjectId.current === projectId) setPollingVideo(false);
      }
    },
    [runPollVideo, onActivityChange],
  );

  useEffect(() => {
    if (!activeProject) return;
    if (activeProject.videoJob.status !== 'processing' && activeProject.videoJob.status !== 'queued') return;
    const timer = window.setInterval(() => void pollCurrentVideo(activeProject.id), 5500);
    return () => window.clearInterval(timer);
  }, [activeProject, pollCurrentVideo]);

  const handleSaveCustomStyle = async () => {
    if (!newPresetName.trim() || !newPresetDesc.trim()) return;
    setBusy(true);
    try {
      const created = await runCreatePreset({
        data: {
          name: newPresetName.trim(),
          tag: 'PERSONALIZADO',
          description: newPresetDesc.trim(),
          defaultFormat: formatId,
          defaultDuration: durationSeconds,
          cameraStyle: '',
          lightingAndPalette: '',
          editingRhythm: '',
          soundDirection: '',
          endingStyle: '',
          visualTraits: [],
          accentColor: '#ffffff',
        },
      });
      setPresets((prev) => [created, ...prev]);
      setSelectedPresetId(created.id);
      setAutoDecide(false);
      setNewPresetName('');
      setNewPresetDesc('');
      setNewPresetOpen(false);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Erro ao criar estilo.');
    } finally {
      setBusy(false);
    }
  };

  const activePreset = useMemo(
    () => presets.find((p) => p.id === selectedPresetId) ?? null,
    [presets, selectedPresetId],
  );

  const activeProductPreview = useMemo(() => {
    if (!activeProject) return null;
    if (activeProject.productImagePath && signedMediaUrls[activeProject.productImagePath]) return signedMediaUrls[activeProject.productImagePath];
    // The current canvas upload might belong to a different project.
    return generatedPreview?.projectId === activeProject.id ? generatedPreview.url : null;
  }, [activeProject, signedMediaUrls, generatedPreview]);

  if (loading) {
    return (
      <div className="vc-studio vc-loading">
        <LoaderCircle size={18} className="ms-spinner" />
        <span>Preparando estúdio…</span>
      </div>
    );
  }

  const openSavedCommercial = (project: AdProject) => {
    activeProjectId.current = project.id;
    setActiveProject(project);
    setEditBriefing(project.briefing);
    setIsEditing(false);
    setDetailsOpen(false);
    setVideoPlaybackFailed(false);
    setPollingVideo(pollLocks.current.has(project.id));
    setStage('storyboard');
    setHistoryOpen(false);
    setErrorText('');
  };
  const startNewCommercial = () => {
    if (actionLock.current) return;
    setStage('canvas');
    activeProjectId.current = null;
    setActiveProject(null);
    setEditBriefing(null);
    setIsEditing(false);
    setHistoryOpen(false);
    setPollingVideo(false);
    setErrorText('');
  };
  const latestCommercial = simpleCommercial ? [...projects].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))[0] : undefined;

  const isRendering =
    activeProject?.videoJob.status === 'processing' || activeProject?.videoJob.status === 'queued';
  const completedVideo = activeProject?.videoJob.status === 'completed';
  const hasCompletedVideo = completedVideo && Boolean(activeProject?.videoJob.videoSignedUrl) && !videoPlaybackFailed;
  const completedButUnavailable = completedVideo && !hasCompletedVideo;

  return (
    <div className={`vc-studio ${embedded ? 'is-embedded' : ''}`}>
      <input
        ref={imageInputRef}
        type="file"
        hidden
        multiple={!quickCommercial}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          void handleProductImageFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Razor-minimal top bar (no redundant team title when embedded in chat) */}
      <header className="vc-topbar">
        <div className="vc-brand">
          <span className={`vc-dot ${busy || isRendering ? 'is-live' : ''}`} aria-hidden="true" />
          <strong>{simpleCommercial ? 'Vídeo publicitário' : embedded ? 'Estúdio de Vídeo' : 'Time Publicitário'}</strong>
          {!simpleCommercial && <span className="vc-engine-tag">Cinema IA</span>}
        </div>

        <div className="vc-top-actions">
          {stage === 'storyboard' && (
            <button
              type="button"
              className="vc-pill-btn"
              disabled={busy}
              onClick={startNewCommercial}
            >
              <Plus size={13} strokeWidth={1.7} /> Novo
            </button>
          )}
          {projects.length > 0 && (
            <button
              type="button"
              className={`vc-pill-btn ${historyOpen ? 'is-active' : ''}`}
              disabled={busy}
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((v) => !v)}
            >
              <History size={13} strokeWidth={1.7} />
              <span>Recentes ({projects.length})</span>
            </button>
          )}
          {onOpenLibrary && (
            <button type="button" className="vc-icon-btn" onClick={onOpenLibrary} title="Biblioteca de Produtos e Marcas">
              <BookOpen size={14} strokeWidth={1.65} />
            </button>
          )}
        </div>
      </header>

      {/* Compact History Drawer (on demand only) */}
      {historyOpen && projects.length > 0 && (
        <div className="vc-drawer">
          <div className="vc-drawer-head">
            <span>Anúncios recentes</span>
            <button type="button" className="vc-icon-btn" onClick={() => setHistoryOpen(false)} aria-label="Fechar histórico">
              <X size={13} />
            </button>
          </div>
          <div className="vc-history-rail">
            {projects.slice(0, 8).map((proj) => (
              <button
                key={proj.id}
                type="button"
                className={`vc-history-item ${activeProject?.id === proj.id ? 'is-active' : ''}`}
                disabled={busy}
                onClick={() => openSavedCommercial(proj)}
              >
                <strong>{proj.briefing.adName}</strong>
                <span>
                  {getAdFormatSpec(proj.briefing.formatId).aspectRatio} · {proj.briefing.durationSeconds}s · {formatShortDate(proj.updatedAt)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {workspaceLoadFailed && <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-white/15 p-3 text-sm text-white/75">
        Não foi possível consultar os vídeos salvos.
        <button type="button" className="vc-pill-btn !min-h-11" disabled={busy} onClick={() => { setErrorText(''); void loadWorkspace(); }}>Tentar novamente</button>
      </div>}

      {simpleCommercial && stage === 'canvas' && !busy && !historyOpen && !workspaceLoadFailed && latestCommercial &&
        <RecentCommercial project={latestCommercial} onResume={() => openSavedCommercial(latestCommercial)} />}

      {/* Quiet inline error */}
      {errorText && !(stage === 'storyboard' && activeProject?.videoJob.status === 'failed' && errorText === activeProject.videoJob.errorMessage) && (
        <div className="vc-alert" role="alert">
          <AlertTriangle size={14} />
          <span>{commercialVideoError(errorText)}</span>
          <button type="button" onClick={() => setErrorText('')} aria-label="Fechar aviso">
            <X size={12} />
          </button>
        </div>
      )}

      {/* Serene Live Production Progress */}
      {busy && (
        <div className="vc-progress" role="status" aria-live="polite">
          <div className="vc-progress-steps">
            {['Produto', 'Direção', 'Storyboard', 'Renderização'].map((label, idx) => (
              <span key={label} className={`vc-step ${idx < busyPhase ? 'is-done' : idx === busyPhase ? 'is-now' : ''}`}>
                <i />
                {label}
              </span>
            ))}
          </div>
          <div className="vc-progress-line">
            <div className="vc-progress-sweep" />
          </div>
          <p>{busyLabel || 'Produzindo…'}</p>
        </div>
      )}

      {/* ──────────────── STAGE 1: MINIMALIST DIRECTOR CANVAS ──────────────── */}
      {stage === 'canvas' && !busy && (
        <div className="vc-canvas">
          {simpleCommercial ? <section aria-label="Foto do produto" className="commercial-creation-studio">
            <ol className="video-studio-steps" aria-label="Etapas de criação">
              <li className="is-current" aria-current="step"><span>1</span>Produto</li><li><span>2</span>Roteiro</li><li><span>3</span>Vídeo</li>
            </ol>
            <div className="video-studio-heading"><h2>Seu produto, em cena.</h2><p>8 segundos · Vertical 9:16 · Locução e som</p></div>
            <div className="commercial-setup-grid"><div className="commercial-product-panel">
            <h3>Foto do produto</h3>
            {(brandContext ? brandContext.productPreviewUrl : productImages[0]?.previewUrl) && !photoBroken ? <div className="commercial-photo-ready">
              <img src={brandContext ? brandContext.productPreviewUrl : productImages[0]?.previewUrl} onError={() => setPhotoBroken(true)} alt="Foto do produto"/>
              <div><strong>{brandContext ? 'Foto da marca reutilizada' : 'Foto adicionada'}</strong><p>Referência visual do seu comercial.</p></div>
              <button type="button" className="vc-pill-btn !min-h-11" disabled={photoPreparing} onClick={brandContext ? brandContext.onManageMedia : () => imageInputRef.current?.click()}>Trocar</button>
            </div> : <button type="button" disabled={photoPreparing} onClick={brandContext ? brandContext.onManageMedia : () => imageInputRef.current?.click()} className="commercial-upload">
              {photoPreparing ? <LoaderCircle size={24} className="ms-spinner"/> : <ImagePlus size={25}/>}
              <strong>{photoPreparing ? 'Preparando sua foto…' : photoBroken ? 'Trocar foto indisponível' : 'Enviar foto do produto'}</strong>
              <span>{brandContext ? 'Selecione a foto em Minha marca' : 'JPG, PNG ou WebP · até 8 MB'}</span>
            </button>}
            </div>
            <div className="commercial-direction">
              <h3>Direção criativa</h3>
              <div className="commercial-direction-grid" role="radiogroup" aria-label="Direção criativa do comercial">
                {COMMERCIAL_DIRECTIONS.map(item => <button key={item.id} type="button" role="radio" aria-checked={commercialDirection === item.id} tabIndex={commercialDirection === item.id ? 0 : -1}
                  onKeyDown={event => {
                    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
                    if (!keys.includes(event.key)) return;
                    event.preventDefault();
                    const index = COMMERCIAL_DIRECTIONS.findIndex(direction => direction.id === item.id);
                    const next = (index + (keys.indexOf(event.key) < 2 ? 1 : -1) + COMMERCIAL_DIRECTIONS.length) % COMMERCIAL_DIRECTIONS.length;
                    setCommercialDirection(COMMERCIAL_DIRECTIONS[next].id);
                    (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
                  }}
                  className={`commercial-direction-card${commercialDirection === item.id ? ' is-selected' : ''}`} onClick={() => setCommercialDirection(item.id)}>
                  <div className="commercial-direction-image"><img src={item.image} alt="" loading="lazy"/>{commercialDirection === item.id && <span><Check size={14}/></span>}</div>
                  <strong>{item.label}</strong><small>{item.hint}</small>
                </button>)}
              </div>
              <p className="commercial-direction-note">O estilo é uma referência; seu produto será preservado.</p>
            </div></div>
            <details ref={directionDetailsRef} className="commercial-custom-direction">
              <summary>Personalizar direção <span>opcional</span></summary>
              <textarea aria-label="Direção opcional do comercial" className="vc-standalone-input w-full" rows={2} maxLength={700} value={standalonePrompt} onChange={e => setStandalonePrompt(e.target.value)} placeholder="Ex.: Ambiente sofisticado, luz dourada..." />
            </details>
            <div className="commercial-action">
              <div><strong>Vídeo · {INFLUENCER_VIDEO_CREDITS_COST} créditos</strong><p>{photoPreparing ? 'Preparando a foto…' : photoBroken || !(brandContext ? brandContext.productPreviewUrl : productImages[0]?.previewUrl) ? 'Adicione uma foto para continuar.' : 'Revise o roteiro antes de autorizar a geração.'}</p></div>
              <button type="button" className="vc-primary-cta" disabled={busy || photoPreparing || photoBroken || !(brandContext ? brandContext.productPreviewUrl : productImages[0]?.previewUrl)} onClick={() => void triggerBriefingGeneration({ variationMode: 'new' })}><Aperture size={16}/><span>Criar roteiro publicitário</span></button>
            </div>
          </section> : <>
          {/* Obsidian Viewfinder Dropzone */}
          <div
            className={`vc-viewfinder ${dragOver ? 'is-drag' : ''} ${productImages.length > 0 ? 'has-media' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              void handleProductImageFiles(e.dataTransfer.files);
            }}
          >
            {productImages.length === 0 ? (
              <button type="button" className="vc-drop-trigger" onClick={() => imageInputRef.current?.click()}>
                <span className="vc-drop-glyph">
                  <ImagePlus size={18} strokeWidth={1.55} />
                </span>
                <div className="vc-drop-copy">
                  <strong>Foto do produto</strong>
                  <span>Arraste aqui ou clique para enviar · rótulo 100% preservado</span>
                </div>
              </button>
            ) : (
              <div className="vc-media-bar">
                <div className="vc-thumbs">
                  {productImages.map((img) => (
                    <div key={img.id} className="vc-thumb">
                      <img src={img.previewUrl} alt={img.name} />
                      <button
                        type="button"
                        aria-label={`Remover ${img.name}`}
                        onClick={() => setProductImages((prev) => prev.filter((item) => item.id !== img.id))}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}
                  {productImages.length < 3 && (
                    <button
                      type="button"
                      className="vc-thumb-add"
                      onClick={() => imageInputRef.current?.click()}
                      title="Adicionar outro ângulo"
                    >
                      <Plus size={15} />
                    </button>
                  )}
                  <div className="vc-media-info">
                    <strong>{productImages.length === 1 ? productImages[0].name : `${productImages.length} ângulos carregados`}</strong>
                    <span>
                      <CheckCircle2 size={11} /> Rótulo e embalagem preservados
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="vc-pill-btn"
                  onClick={() => imageInputRef.current?.click()}
                >
                  Trocar foto
                </button>
              </div>
            )}

            {/* Quiet Library product chips (only if user has saved products) */}
            {products.length > 0 && (
              <div className="vc-lib-strip">
                <span className="vc-lib-label">
                  <Package size={11} /> Biblioteca:
                </span>
                {products.slice(0, 5).map((p) => {
                  const active = selectedProductId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`vc-mini-chip ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        setSelectedProductId(active ? '' : p.id);
                        if (!active && p.brandId) setSelectedBrandId(p.brandId);
                      }}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Standalone input ONLY if rendered outside Chat (never duplicated inside Chat!) */}
          {!embedded && (
            <textarea
              className="vc-standalone-input"
              rows={2}
              value={standalonePrompt}
              onChange={(e) => setStandalonePrompt(e.target.value)}
              placeholder="Descreva o vídeo publicitário que você imagina…"
            />
          )}

          {/* Single-Row Veo 3 Style Control Bar */}
          <div className="vc-controls">
            {/* Aspect Ratio */}
            <div className="vc-seg" role="group" aria-label="Formato do vídeo">
              {COMPACT_FORMATS.map((f) => {
                const Icon = f.icon;
                const active = formatId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`vc-seg-btn ${active ? 'is-active' : ''}`}
                    onClick={() => setFormatId(f.id)}
                    title={`${f.label} (${f.ratio})`}
                  >
                    <Icon size={12} strokeWidth={1.7} />
                    <span>{f.ratio}</span>
                  </button>
                );
              })}
            </div>

            {/* Duration */}
            <div className="vc-seg" role="group" aria-label="Duração">
              {([6, 10, 15] as AdDurationSeconds[]).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`vc-seg-btn ${durationSeconds === sec ? 'is-active' : ''}`}
                  onClick={() => setDurationSeconds(sec)}
                >
                  {sec}s
                </button>
              ))}
            </div>

            {/* Style picker trigger */}
            <button
              type="button"
              className={`vc-pill-btn ${stylesOpen || selectedPresetId ? 'is-active' : ''}`}
              onClick={() => {
                setStylesOpen((v) => !v);
                setTuneOpen(false);
              }}
            >
              <Palette size={12} strokeWidth={1.7} />
              <span>{activePreset ? activePreset.name : 'Estilo: Auto'}</span>
              <ChevronDown size={12} />
            </button>

            {/* Optional fine-tuning icon */}
            <button
              type="button"
              className={`vc-icon-btn ${tuneOpen ? 'is-active' : ''}`}
              onClick={() => {
                setTuneOpen((v) => !v);
                setStylesOpen(false);
              }}
              title="Ajustes opcionais (público, objetivo, CTA)"
              aria-label="Ajustes opcionais"
            >
              <SlidersHorizontal size={13} strokeWidth={1.7} />
            </button>

            {/* Primary luminous action when photo/product ready */}
            {(productImages.length > 0 || selectedProductId || !embedded) && (
              <button
                type="button"
                className="vc-primary-cta"
                disabled={busy}
                onClick={() => void triggerBriefingGeneration({ variationMode: 'new' })}
              >
                <Aperture size={13} />
                <span>Criar roteiro</span>
              </button>
            )}
          </div>

          {/* Optional Minimalist Style Rail */}
          {stylesOpen && (
            <div className="vc-drawer">
              <div className="vc-drawer-head">
                <span>Direção visual</span>
                <button
                  type="button"
                  className="vc-mini-chip"
                  onClick={() => setNewPresetOpen((v) => !v)}
                >
                  <Plus size={11} /> Novo estilo
                </button>
              </div>
              {newPresetOpen && (
                <div className="vc-inline-form">
                  <input
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="Nome do estilo (ex.: Café Dourado)"
                  />
                  <input
                    value={newPresetDesc}
                    onChange={(e) => setNewPresetDesc(e.target.value)}
                    placeholder="Atmosfera, câmera e luz…"
                  />
                  <button
                    type="button"
                    className="vc-primary-cta is-sm"
                    disabled={!newPresetName.trim() || !newPresetDesc.trim()}
                    onClick={() => void handleSaveCustomStyle()}
                  >
                    Salvar
                  </button>
                </div>
              )}
              <div className="vc-style-grid">
                <button
                  type="button"
                  className={`vc-style-card ${!selectedPresetId ? 'is-active' : ''}`}
                  onClick={() => {
                    setSelectedPresetId('');
                    setAutoDecide(true);
                    setStylesOpen(false);
                  }}
                >
                  <strong>Automático IA</strong>
                  <span>Escolhe a melhor estética para seu produto</span>
                </button>
                {presets.slice(0, 9).map((preset) => {
                  const active = selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`vc-style-card ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        setSelectedPresetId(active ? '' : preset.id);
                        setAutoDecide(active);
                        setStylesOpen(false);
                      }}
                    >
                      <strong>{preset.name}</strong>
                      <span>{preset.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Fine-Tuning Mini Drawer */}
          {tuneOpen && (
            <div className="vc-drawer">
              <div className="vc-tune-grid">
                <label>
                  <span>Objetivo</span>
                  <select value={objective} onChange={(e) => setObjective(e.target.value)}>
                    {AD_OBJECTIVES.map((obj) => (
                      <option key={obj} value={obj}>
                        {obj.charAt(0).toUpperCase() + obj.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Público</span>
                  <input
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    placeholder="Ex.: Mulheres 25–40 anos"
                  />
                </label>
                <label>
                  <span>CTA</span>
                  <input
                    value={cta}
                    onChange={(e) => setCta(e.target.value)}
                    placeholder="Ex.: Garanta o seu hoje"
                  />
                </label>
              </div>
            </div>
          )}

          {/* 1-click creative direction pills */}
          <div className="vc-starters">
            {QUICK_DIRECTIONS.map((item) => (
              <button
                key={item.label}
                type="button"
                className="vc-starter-pill"
                onClick={() => void triggerBriefingGeneration({ overridePrompt: item.prompt, variationMode: 'new' })}
              >
                <Film size={11} strokeWidth={1.7} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          </>}
        </div>
      )}

      {/* ──────────────── STAGE 2: CINEMATIC STORYBOARD & VEO 3.1 THEATER ──────────────── */}
      {stage === 'storyboard' && activeProject && editBriefing && !busy && (
        <div className={`vc-result${simpleCommercial ? " commercial-result" : ""}`}>
          {simpleCommercial && <ol className="video-studio-steps commercial-result-steps" aria-label="Etapas de criação">
            <li className="is-done"><span><Check size={13}/></span>Produto</li>
            <li className={isRendering||completedVideo?'is-done':'is-current'} aria-current={isRendering||completedVideo?undefined:'step'}><span>{isRendering||completedVideo?<Check size={13}/>:2}</span>Roteiro</li>
            <li className={hasCompletedVideo?'is-done':isRendering?'is-current':''} aria-current={isRendering||hasCompletedVideo?'step':undefined}><span>{hasCompletedVideo?<Check size={13}/>:3}</span>{hasCompletedVideo?'Vídeo pronto':isRendering?'Renderizando':'Vídeo'}</li>
          </ol>}
          {/* Theater Video Frame (Rendering or Completed) */}
          {(isRendering || completedVideo || activeProject.videoJob.status === 'failed') && (
            <div className="vc-theater">
              {hasCompletedVideo && activeProject.videoJob.videoSignedUrl ? (
                <>
                  <video
                    ref={completedVideoRef}
                    src={activeProject.videoJob.videoSignedUrl}
                    controls
                    preload="metadata"
                    playsInline
                    onError={() => setVideoPlaybackFailed(true)}
                    className="vc-video"
                  />
                  <div className="vc-theater-bar">
                    <span className="vc-theater-meta">
                      <CheckCircle2 size={13} /> Vídeo renderizado
                    </span>
                    <a
                      href={activeProject.videoJob.videoSignedUrl}
                      download={`${editBriefing.adName.replace(/[^a-zA-Z0-9_-]/g, '_')}.mp4`}
                      className="vc-primary-cta is-sm"
                    >
                      <Download size={13} /> Baixar MP4
                    </a>
                  </div>
                  {simpleCommercial && <div className="p-3">
                    <VideoQualityReview key={activeProject.videoJob.jobId ?? activeProject.id} source={activeProject.videoJob.videoSignedUrl} player={completedVideoRef} expectedSeconds={8} expectedRatio={9 / 16} />
                  </div>}
                </>
              ) : completedButUnavailable ? (
                <div className="vc-theater-error flex flex-wrap items-center gap-2">
                  <AlertTriangle size={16}/><span>O vídeo está salvo, mas não abriu. Recupere o acesso antes de gerar outro.</span>
                  <button type="button" className="vc-pill-btn !min-h-11" disabled={pollingVideo} onClick={() => void pollCurrentVideo(activeProject.id)}>Recuperar vídeo salvo</button>
                </div>
              ) : isRendering ? (
                <div className="vc-theater-rendering" role="status" aria-live="polite">
                  <div className="vc-orb-pulse" />
                  <strong>Renderizando vídeo em alta definição</strong>
                  <span>{activeProject.videoJob.statusMessage || 'O acompanhamento é automático. Não inicie outra geração enquanto o vídeo estiver em processamento.'}</span>
                  <button
                    type="button"
                    className="vc-pill-btn"
                    disabled={pollingVideo}
                    onClick={() => void pollCurrentVideo(activeProject.id)}
                  >
                    {pollingVideo ? <LoaderCircle size={12} className="ms-spinner" /> : <RefreshCw size={12} />}
                    Verificar agora
                  </button>
                </div>
              ) : (
                <div className="vc-theater-error" role="alert">
                  <AlertTriangle size={16} />
                  <span>{commercialVideoError(activeProject.videoJob.errorMessage || 'Não foi possível concluir a renderização.')}</span>
                </div>
              )}

              {!simpleCommercial && hasCompletedVideo && activeProject.videoJob.voiceoverAudioDataUrl && (
                <div className="vc-audio-bar">
                  <Volume2 size={13} />
                  <span>Locução separada</span>
                  <audio controls src={activeProject.videoJob.voiceoverAudioDataUrl} />
                </div>
              )}
            </div>
          )}

          {/* Clean Editorial Header + Single Luminous Approve Button */}

          <div className="vc-story-head">
            <div className="vc-story-title">
              {activeProductPreview && (
                <img src={activeProductPreview} alt={editBriefing.productName} className="vc-story-thumb" />
              )}
              <div>
                <h3>{editBriefing.adName}</h3>
                <p>{editBriefing.concept}</p>
                <div className="vc-meta-row">
                  <span>{getAdFormatSpec(editBriefing.formatId).aspectRatio}</span>
                  <span>·</span>
                  <span>{simpleCommercial ? 8 : editBriefing.durationSeconds}s</span>
                  <span>·</span>
                  <span>{editBriefing.visualStyle}</span>
                </div>
              </div>
            </div>

            <div className="vc-story-cta-row">
              {!simpleCommercial && !isRendering && !completedVideo && (
                <button
                  type="button"
                  className="vc-primary-cta"
                  disabled={busy || editBriefing.quality.status === 'bloqueado'}
                  onClick={() => void handleApproveAndRender()}
                >
                  <Play size={13} fill="currentColor" />
                  <span>{activeProject.videoJob.status === 'failed' ? 'Tentar gerar novamente' : 'Aprovar e gerar vídeo'}{simpleCommercial ? ` · ${INFLUENCER_VIDEO_CREDITS_COST} créditos` : ''}</span>
                </button>
              )}
              {!isRendering && !completedVideo && <button
                type="button"
                className={`vc-pill-btn ${generateVoiceover ? 'is-active' : ''}`}
                onClick={() => setGenerateVoiceover((v) => !v)}
                aria-pressed={generateVoiceover}
                title="Ativar ou desativar narração em áudio"
              >
                {generateVoiceover ? <Mic size={12} /> : <MicOff size={12} />}
                <span>{generateVoiceover ? 'Com voz' : 'Sem voz'}</span>
              </button>}
              {!isRendering && !completedVideo && <button
                type="button"
                className={`vc-pill-btn ${isEditing ? 'is-active' : ''}`}
                aria-expanded={isEditing}
                onClick={() => { if (isEditing) setEditBriefing(activeProject.briefing); setIsEditing(v => !v); }}
              >
                <Edit3 size={12} />
                <span>{isEditing ? 'Fechar' : 'Editar'}</span>
              </button>}
              {!simpleCommercial && !isRendering && !completedVideo && <button
                type="button"
                className="vc-pill-btn"
                disabled={busy}
                onClick={() =>
                  void triggerBriefingGeneration({
                    overridePrompt: activeProject.userPrompt || editBriefing.concept,
                    variationMode: 'another_idea',
                    existingProjectId: activeProject.id,
                  })
                }
              >
                <RefreshCw size={12} />
                <span>Outra ideia</span>
              </button>}
            </div>
          </div>

          {/* Inline Clean Editor (only when Editar is clicked) */}
          {isEditing ? (
            <div className="vc-editor">
              <div className="vc-editor-grid">
                <label>
                  <span>Título</span>
                  <input
                    value={editBriefing.adName}
                    onChange={(e) => setEditBriefing({ ...editBriefing, adName: e.target.value })}
                  />
                </label>
                <label>
                  <span>CTA</span>
                  <input
                    value={editBriefing.cta}
                    onChange={(e) => setEditBriefing({ ...editBriefing, cta: e.target.value })}
                  />
                </label>
              </div>
              <label>
                <span>Gancho inicial (0–2s)</span>
                <input
                  value={editBriefing.hook}
                  onChange={(e) => setEditBriefing({ ...editBriefing, hook: e.target.value })}
                />
              </label>
              <label>
                <span>Locução / Fala</span>
                <textarea
                  rows={2}
                  value={editBriefing.voiceover}
                  onChange={(e) => setEditBriefing({ ...editBriefing, voiceover: e.target.value })}
                />
              </label>
              <label>
                <span>Prompt de câmera</span>
                <textarea
                  rows={2}
                  value={editBriefing.videoPrompts[0] ?? ''}
                  onChange={(e) =>
                    setEditBriefing({
                      ...editBriefing,
                      videoPrompts: [e.target.value, ...editBriefing.videoPrompts.slice(1)],
                    })
                  }
                />
              </label>
              <div className="vc-editor-actions">
                <button type="button" className="vc-pill-btn" onClick={() => { setEditBriefing(activeProject.briefing); setIsEditing(false); }}>
                  Cancelar
                </button>
                <button type="button" className="vc-primary-cta is-sm" onClick={() => void handleSaveEdits()}>
                  <Save size={12} /> Salvar
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Hook + CTA Micro Highlights */}
              <div className="vc-highlights">
                <div className="vc-hl-card">
                  <span>Gancho · 0–2s</span>
                  <strong>“{editBriefing.hook}”</strong>
                </div>
                <div className="vc-hl-card">
                  <span>Chamada final</span>
                  <strong>{editBriefing.cta}</strong>
                </div>
              </div>

              {simpleCommercial && !hasCompletedVideo && generateVoiceover && <section className="commercial-narration" aria-label="Locução prevista"><h4>Locução prevista</h4><p>{editBriefing.voiceover || 'Sem fala definida. Edite o roteiro antes de gerar, se desejar uma locução.'}</p></section>}
              {/* Horizontal Cinema Filmstrip Storyboard */}
              <div className="vc-filmstrip" aria-label="Storyboard cena a cena">
                {editBriefing.storyboard.map((scene) => (
                  <article key={scene.sceneNumber} className="vc-frame">
                    <div className="vc-frame-top">
                      <span className="vc-frame-num">0{scene.sceneNumber}</span>
                      <span className="vc-frame-time">
                        <Clock size={10} /> {scene.durationSeconds}s
                      </span>
                    </div>
                    <strong>{scene.title}</strong>
                    <p>{scene.action}</p>
                    {scene.onScreenText && <em className="vc-frame-text">“{scene.onScreenText}”</em>}
                    <small>{scene.cameraMovement}</small>
                  </article>
                ))}
              </div>

              {/* Quiet Technical Disclosure */}
              <div className="vc-tech-foot">
                <button
                  type="button"
                  className="vc-tech-toggle"
                  onClick={() => setDetailsOpen((v) => !v)}
                  aria-expanded={detailsOpen}
                >
                  <span>
                    Detalhes técnicos · Revisão do briefing {editBriefing.quality.score}%
                    {activeProject.sourcesUsed.length > 0 ? ` · ${activeProject.sourcesUsed.length} fonte(s)` : ''}
                  </span>
                  <ChevronDown size={12} className={detailsOpen ? 'is-rotated' : ''} />
                </button>

                {detailsOpen && (
                  <div className="vc-tech-body">
                    <p>
                      <strong>Locução:</strong> {editBriefing.voiceover}
                    </p>
                    {editBriefing.videoPrompts[0] && (
                      <pre className="vc-code">{editBriefing.videoPrompts[0]}</pre>
                    )}
                    {editBriefing.quality.checks.length > 0 && (
                      <div className="vc-qa-pills">
                        {editBriefing.quality.checks.map((chk) => (
                          <span key={chk.key} className={chk.passed ? 'is-pass' : 'is-fail'}>
                            {chk.passed ? <Check size={10} /> : <AlertTriangle size={10} />}
                            {chk.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
              {simpleCommercial && !isRendering && !completedVideo && (
              <section className="commercial-action commercial-review-action" aria-label="Autorizar geração do vídeo">
                <div><strong>Pronto para gerar?</strong><p>{editBriefing.quality.status === 'bloqueado' ? 'Revise os detalhes do roteiro antes de continuar.' : '8 segundos · ' + INFLUENCER_VIDEO_CREDITS_COST + ' créditos por vídeo'}</p></div>
                <button
                  type="button"
                  className="vc-primary-cta"
                  disabled={busy || editBriefing.quality.status === 'bloqueado'}
                  onClick={() => void handleApproveAndRender()}
                >
                  <Play size={13} fill="currentColor" />
                  <span>{activeProject.videoJob.status === 'failed' ? 'Tentar gerar novamente' : 'Aprovar e gerar vídeo'}{simpleCommercial ? ` · ${INFLUENCER_VIDEO_CREDITS_COST} créditos` : ''}</span>
                </button>
              </section>
              )}
              {hasCompletedVideo && <section className="commercial-action commercial-review-action" aria-label="Criar outro vídeo">
                <div><strong>Seu vídeo está pronto</strong><p>Crie outro roteiro sem substituir este vídeo no histórico.</p></div>
                <button type="button" className="vc-pill-btn !min-h-11" onClick={startNewCommercial}><Plus size={15}/> Criar outro vídeo</button>
              </section>}
        </div>
      )}
    </div>
  );
}

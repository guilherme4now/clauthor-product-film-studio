import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  AlertCircle, ArrowLeft, ArrowRight, BadgeCheck, BarChart3, Check, CheckCircle2, ChevronRight,
  Clapperboard, Copy, Download, FileText, Film, Image as ImageIcon, Instagram, LayoutGrid,
  Layers3, LoaderCircle, Palette, Pencil, Play, Plus, RefreshCw, Save, Search, Send, ShieldCheck,
  Sparkles, SplitSquareHorizontal, SplitSquareVertical, Trash2, Upload, UserRound, Video, WandSparkles, X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Json as DatabaseJson } from '@/integrations/supabase/types';
import { ReelsPreview } from './reels-preview';
import { ReelsChatFlow, type ReelsChatStage } from './reels-chat-flow';
import { parseReelsRequest, projectForChatVariation } from '@/lib/reels/reels-chat';
import { parseConversationalEdit } from '@/lib/reels/reels-commands';
import { generateReelsContent } from '@/lib/reels/reels-ai.functions';
import { searchAudiovisualReferences } from '@/lib/reels/reels-references.functions';
import type { WebReferenceResult } from '@/lib/reels/reels-references.server';
import { requestCloudRender } from '@/lib/reels/reels-render.functions';
import { evaluateReelsQuality, QUALITY_LABELS, type ReelsQuality } from '@/lib/reels/reels-quality';
import { renderReelsExport, shareReelsVideoBlob } from '@/lib/reels/reels-export';
import {
  defaultBanner, defaultDesign, emptyBrandKit, isVideo, REELS_AGENTS, REELS_BUCKET, REELS_LAYOUTS, REELS_STATUSES,
  REELS_TEAM_NAME, statusLabel, templateLayout, EMPTY_BRIEF,
  type ReelsActivity, type ReelsApproval, type ReelsBrandKit, type ReelsBrief, type ReelsCopyTone,
  type ReelsDesign, type ReelsLayout, type ReelsMediaRef, type ReelsProject, type ReelsReference, type ReelsStatus, type ReelsTemplate,
} from '@/lib/reels/reels-types';

type Tab = 'dashboard' | 'editor' | 'templates' | 'references' | 'approvals' | 'brand';
type EditorStep = 'brief' | 'script' | 'design';
type Notice = { type: 'success' | 'error'; text: string } | null;
// Reels writes only objects/arrays to required JSON columns, never SQL NULL.
type Json = NonNullable<DatabaseJson>;

const TABS: Array<{ id: Tab; label: string; icon: typeof BarChart3 }> = [
  { id: 'dashboard', label: 'Visão geral', icon: BarChart3 },
  { id: 'editor', label: 'Criar Reel', icon: Clapperboard },
  { id: 'templates', label: 'Templates de Reels', icon: LayoutGrid },
  { id: 'references', label: 'Referências', icon: Search },
  { id: 'approvals', label: 'Aprovação', icon: BadgeCheck },
  { id: 'brand', label: 'Brand Kit', icon: Palette },
];

const ACCEPTED_MEDIA = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'];
const COPY_TONE_LABELS: Record<ReelsCopyTone, string> = { educativo: 'Educativo', emocional: 'Emocional', direto: 'Direto', comercial: 'Comercial' };

function mapTemplate(row: Record<string, unknown>): ReelsTemplate {
  return row as unknown as ReelsTemplate;
}
function mapProject(row: Record<string, unknown>): ReelsProject {
  return { ...row, brief: { ...EMPTY_BRIEF, ...(row.brief as object) }, design: { ...defaultDesign(), ...(row.design as object) } } as unknown as ReelsProject;
}
function projectPayload(project: ReelsProject) {
  return {
    title: project.title, status: project.status, template_id: project.template_id,
    brief: project.brief as unknown as Json, content: project.content as unknown as Json,
    media: project.media as unknown as Json, design: project.design as unknown as Json,
    caption: project.caption, hashtags: project.hashtags, selected_variation: project.selected_variation,
    duration_seconds: project.duration_seconds, version: project.version, quality: project.quality as Json,
    export_path: project.export_path, cover_path: project.cover_path, export_mime_type: project.export_mime_type,
  };
}
function safeFileName(name: string): string {
  return name.normalize('NFD').replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase();
}
function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}
function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = fileName; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

type ReelsWorkspaceActivity = {
  state: 'idle' | 'working' | 'done';
  activeStep: number;
  request: string;
};

export function ReelsStudio({
  userId,
  embedded = false,
  onActivityChange,
  initialRequest = '',
  requestId = 0,
  command,
  onCommandResult,
}: {
  userId: string;
  embedded?: boolean;
  onActivityChange?: (activity: ReelsWorkspaceActivity) => void;
  initialRequest?: string;
  requestId?: number;
  command?: { id: number; text: string };
  onCommandResult?: (reply: string) => void;
}) {
  const searchWebRefs = useServerFn(searchAudiovisualReferences);
  const triggerCloudRender = useServerFn(requestCloudRender);
  const generate = useServerFn(generateReelsContent);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [editorStep, setEditorStep] = useState<EditorStep>('brief');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [projects, setProjects] = useState<ReelsProject[]>([]);
  const [templates, setTemplates] = useState<ReelsTemplate[]>([]);
  const [brand, setBrand] = useState<ReelsBrandKit>(() => emptyBrandKit(userId));
  const brandRef = useRef<ReelsBrandKit>(brand);
  const brandUploadQueue = useRef<Promise<void>>(Promise.resolve());
  const [references, setReferences] = useState<ReelsReference[]>([]);
  const [activities, setActivities] = useState<ReelsActivity[]>([]);
  const [approvals, setApprovals] = useState<ReelsApproval[]>([]);
  const [draft, setDraft] = useState<ReelsProject | null>(null);
  const draftRef = useRef<ReelsProject | null>(null);
  const mediaUploadQueue = useRef<Promise<void>>(Promise.resolve());
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [approvalComment, setApprovalComment] = useState('');
  const [templateForm, setTemplateForm] = useState<{ id: string | null; name: string; description: string; category: string; duration: number; layout: ReelsLayout; active: boolean } | null>(null);
  const [referenceForm, setReferenceForm] = useState({ url: '', profile_name: '', theme: '', hook: '', structure: '', notes: '', views_count: 0, likes_count: 0, comments_count: 0, rating: 0 });
  const [referenceFilter, setReferenceFilter] = useState('');
  const [chatStage, setChatStage] = useState<ReelsChatStage>('media');
  const [undoStack, setUndoStack] = useState<ReelsDesign[]>([]);
  const [redoStack, setRedoStack] = useState<ReelsDesign[]>([]);
  const [referenceQuery, setReferenceQuery] = useState('');
  const [webReferences, setWebReferences] = useState<WebReferenceResult[]>([]);
  const [webRefSearching, setWebRefSearching] = useState(false);
  const [webRefNote, setWebRefNote] = useState('');
  const startedRequestRef = useRef(0);
  const handledCommandRef = useRef(0);

  const loadData = useCallback(async () => {
    setLoading(true); setNotice(null);
    try {
      const [templateResult, brandResult, projectResult, referenceResult, activityResult, approvalResult] = await Promise.all([
        supabase.from('reels_templates').select('*').order('created_at', { ascending: true }),
        supabase.from('reels_brand_kits').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('reels_projects').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
        supabase.from('reels_references').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
        supabase.from('reels_activities').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(60),
        supabase.from('reels_approvals').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(60),
      ]);
      const failure = [templateResult, brandResult, projectResult, referenceResult, activityResult, approvalResult].find((result) => result.error);
      if (failure?.error) throw failure.error;
      const loadedProjects = ((projectResult.data ?? []) as unknown as Record<string, unknown>[]).map(mapProject);
      setTemplates(((templateResult.data ?? []) as unknown as Record<string, unknown>[]).map(mapTemplate));
      setProjects(loadedProjects);
      setReferences((referenceResult.data ?? []) as unknown as ReelsReference[]);
      setActivities((activityResult.data ?? []) as unknown as ReelsActivity[]);
      setApprovals((approvalResult.data ?? []) as unknown as ReelsApproval[]);
      if (brandResult.data) setBrand(brandResult.data as unknown as ReelsBrandKit);
      setDraft((current) => current ? loadedProjects.find((project) => project.id === current.id) ?? current : loadedProjects[0] ?? null);
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível carregar o Time de Produção de Reels IA. Tente novamente.' });
    } finally { setLoading(false); }
  }, [userId]);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => { draftRef.current = draft; }, [draft]);
  useEffect(() => { brandRef.current = brand; }, [brand]);

  useEffect(() => {
    if (!embedded || !command?.id || !command.text || handledCommandRef.current === command.id) return;
    handledCommandRef.current = command.id;
    const current = draftRef.current;
    const parsed = parseConversationalEdit(command.text, current);
    if (!parsed) {
      onCommandResult?.('Posso editar a faixa de texto, mudar formato (9:16, 4:5, 1:1, 16:9), cortar segundos, criar variações ou pesquisar referências. O que deseja ajustar?');
      return;
    }
    if (parsed.kind === 'undo') {
      const ok = undoDesign();
      onCommandResult?.(ok ? parsed.summary : 'Não há alterações anteriores para desfazer.');
      return;
    }
    if (parsed.kind === 'redo') {
      const ok = redoDesign();
      onCommandResult?.(ok ? parsed.summary : 'Não há alterações para refazer.');
      return;
    }
    if (parsed.kind === 'search_references') {
      setReferenceQuery(parsed.query);
      void handleWebReferenceSearch(parsed.query);
      onCommandResult?.(parsed.summary);
      return;
    }
    if (parsed.kind === 'generate_variations') {
      if (current) {
        const nextBrief = { ...current.brief, videoCount: parsed.count };
        setDraft({ ...current, brief: nextBrief });
        draftRef.current = { ...current, brief: nextBrief };
        void generateContent();
      }
      onCommandResult?.(parsed.summary);
      return;
    }
    if (parsed.kind === 'edit_design' && current) {
      updateDesign(parsed.designPatch);
      if (chatStage === 'media' && current.media.primary) setChatStage('text');
      onCommandResult?.(parsed.summary);
    }
  }, [command, embedded]);

  const restoredChatDraftRef = useRef<string | null>(null);
  useEffect(() => {
    if (!embedded || initialRequest || !draft || restoredChatDraftRef.current === draft.id) return;
    restoredChatDraftRef.current = draft.id;
    if (draft.status === 'aprovado') setChatStage('done');
    else if (draft.content.variations?.length) setChatStage('text');
  }, [draft, embedded, initialRequest]);

  useEffect(() => {
    if (!embedded || !onActivityChange) return;
    const status = draft?.status ?? 'ideia';
    const activeStep = generating ? 3 : exporting ? 8 : status === 'aguardando_revisao' ? 9 : editorStep === 'script' ? 3 : editorStep === 'design' ? 8 : 0;
    onActivityChange({
      state: generating || exporting ? 'working' : status === 'aprovado' || status === 'publicado' ? 'done' : 'idle',
      activeStep,
      request: draft?.brief.product ? `Criar Reels para ${draft.brief.product}` : 'Criar um Reel vertical com o time de produção',
    });
  }, [draft?.brief.product, draft?.status, editorStep, embedded, exporting, generating, onActivityChange]);

  const primaryPath = draft?.media.primary?.path ?? '';
  const secondaryPath = draft?.media.secondary?.path ?? '';
  const tertiaryPath = draft?.media.tertiary?.path ?? '';
  const galleryPathsKey = (draft?.media.gallery ?? []).map((g) => g.path).join('|');
  const logoPath = brand.logo_path ?? '';
  const signaturePath = brand.signature_path ?? '';
  useEffect(() => {
    const galleryPaths = galleryPathsKey ? galleryPathsKey.split('|') : [];
    const paths = Array.from(new Set([primaryPath, secondaryPath, tertiaryPath, ...galleryPaths, logoPath, signaturePath].filter(Boolean)));
    if (!paths.length) { setMediaUrls({}); return; }
    let active = true;
    void Promise.all(paths.map(async (path) => {
      const { data } = await supabase.storage.from(REELS_BUCKET).createSignedUrl(path, 3600);
      return [path, data?.signedUrl ?? ''] as const;
    })).then((entries) => {
      if (active) setMediaUrls((prev) => ({ ...prev, ...Object.fromEntries(entries.filter((entry) => entry[1])) }));
    });
    return () => { active = false; };
  }, [primaryPath, secondaryPath, tertiaryPath, galleryPathsKey, logoPath, signaturePath]);

  const selectedTemplate = templates.find((template) => template.id === draft?.template_id) ?? null;
  const signatureUrl = brand.signature_path ? mediaUrls[brand.signature_path] : null;
  const logoUrl = brand.logo_path ? mediaUrls[brand.logo_path] : null;

  const logActivities = useCallback(async (items: Array<{ projectId: string | null; member: string; task: string; result: string; status?: string }>) => {
    if (!items.length) return;
    const { data, error } = await supabase.from('reels_activities').insert(items.map((item) => ({
      user_id: userId, project_id: item.projectId, member_name: item.member, task: item.task,
      result: item.result, status: item.status ?? 'concluido',
    }))).select();
    if (!error && data) setActivities((current) => [...(data as unknown as ReelsActivity[]), ...current].slice(0, 60));
  }, [userId]);

  const persistProject = async (project: ReelsProject, activity?: { member: string; task: string; result: string }) => {
    setSaving(true); setNotice(null);
    try {
      const { data, error } = await supabase.from('reels_projects').update(projectPayload(project)).eq('id', project.id).eq('user_id', userId).select().single();
      if (error) throw error;
      const saved = mapProject(data as unknown as Record<string, unknown>);
      setProjects((current) => current.map((item) => item.id === saved.id ? saved : item));
      draftRef.current = saved;
      setDraft(saved);
      if (activity) await logActivities([{ projectId: saved.id, ...activity }]);
      return saved;
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível salvar o Reel. Confira sua conexão e tente de novo.' });
      return null;
    } finally { setSaving(false); }
  };

  const createProject = useCallback(async (
    preferredTemplate?: ReelsTemplate,
    request = '',
    preset?: {
      layout?: ReelsLayout;
      dualityStyle?: ReelsDesign['dualityStyle'];
      dualityTopLabel?: string;
      dualityBottomLabel?: string;
      bannerText?: string;
    },
  ) => {
    setSaving(true); setNotice(null);
    const template = preferredTemplate ?? templates.find((item) => item.is_active) ?? null;
    const parsedRequest = parseReelsRequest(request);
    const design = defaultDesign(brand);
    if (template) design.layout = templateLayout(template);
    if (embedded && request) design.layout = parsedRequest.layout;
    if (preset?.layout) design.layout = preset.layout;
    if (preset?.dualityStyle) design.dualityStyle = preset.dualityStyle;
    if (preset?.dualityTopLabel !== undefined) design.dualityTopLabel = preset.dualityTopLabel;
    if (preset?.dualityBottomLabel !== undefined) design.dualityBottomLabel = preset.dualityBottomLabel;
    if (preset?.bannerText) {
      design.banner = {
        ...defaultBanner(brand),
        enabled: true,
        verticalPosition: 50,
        text: preset.bannerText,
      };
    }
    const effectiveLayout = design.layout;
    const brief = embedded && request ? {
      ...EMPTY_BRIEF,
      niche: effectiveLayout === 'single' ? 'Conteúdo para Instagram' : 'Reels de dualidade',
      product: request,
      objective: request,
      audience: 'Pessoas que acompanham este conteúdo no Instagram',
      callToAction: brand.default_cta,
      videoCount: parsedRequest.videoCount,
    } : { ...EMPTY_BRIEF, callToAction: brand.default_cta };
    const payload = {
      user_id: userId, title: embedded && request ? `Série ${projects.length + 1}` : `Reel ${projects.length + 1}`, status: 'ideia', template_id: template?.id ?? null,
      brief: brief as unknown as Json,
      design: design as unknown as Json, duration_seconds: template?.duration_seconds ?? 15,
    };
    const { data, error } = await supabase.from('reels_projects').insert(payload).select().single();
    setSaving(false);
    if (error) { setNotice({ type: 'error', text: 'Não foi possível criar o projeto agora.' }); return null; }
    const project = mapProject(data as unknown as Record<string, unknown>);
    setProjects((current) => [project, ...current]); setDraft(project); setEditorStep('brief'); setTab('editor');
    if (embedded) setChatStage('media');
    await logActivities([{ projectId: project.id, member: 'Líder de Produção', task: 'Criou um novo plano de produção', result: project.title }]);
    return project;
  }, [brand, embedded, logActivities, projects.length, templates, userId]);

  const swapDualMedia = () => {
    const current = draftRef.current;
    if (!current) return;
    if (!current.media.primary && !current.media.secondary) return;
    const next: ReelsProject = {
      ...current,
      media: {
        ...current.media,
        primary: current.media.secondary,
        secondary: current.media.primary,
      },
    };
    setDraft(next);
    draftRef.current = next;
    void persistProject(next, {
      member: 'Editor de Dualidade',
      task: 'Inverteu as duas telas da dualidade',
      result: 'Ordem atualizada',
    });
  };

  useEffect(() => {
    if (!embedded || !initialRequest || loading || startedRequestRef.current === requestId) return;
    startedRequestRef.current = requestId;
    void createProject(undefined, initialRequest);
  }, [createProject, embedded, initialRequest, loading, requestId]);

  const selectProject = (project: ReelsProject, destination: Tab = 'editor') => {
    setDraft(project); setTab(destination); setEditorStep(project.content.variations?.length ? 'design' : 'brief'); setNotice(null);
  };

  const updateDraft = (patch: Partial<ReelsProject>) => setDraft((current) => current ? { ...current, ...patch } : current);
  const updateBrief = (patch: Partial<ReelsBrief>) => setDraft((current) => current ? { ...current, brief: { ...current.brief, ...patch } } : current);
  const updateDesign = (patch: Partial<ReelsDesign>) => setDraft((current) => {
    if (!current) return current;
    setUndoStack((stack) => [...stack.slice(-19), current.design]);
    setRedoStack([]);
    return { ...current, design: { ...current.design, ...patch } };
  });

  const undoDesign = () => {
    const current = draftRef.current;
    if (!current || undoStack.length === 0) return false;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setRedoStack((stack) => [...stack.slice(-19), current.design]);
    setDraft({ ...current, design: previous });
    return true;
  };

  const redoDesign = () => {
    const current = draftRef.current;
    if (!current || redoStack.length === 0) return false;
    const nextDesign = redoStack[redoStack.length - 1];
    setRedoStack((stack) => stack.slice(0, -1));
    setUndoStack((stack) => [...stack.slice(-19), current.design]);
    setDraft({ ...current, design: nextDesign });
    return true;
  };

  const handleMediaMetadata = (meta: { duration: number; width: number; height: number }) => {
    setDraft((current) => {
      if (!current?.media.primary) return current;
      const ratio =
        meta.width && meta.height
          ? Math.abs(meta.width / meta.height - 9 / 16) < 0.08
            ? '9:16'
            : Math.abs(meta.width / meta.height - 4 / 5) < 0.08
              ? '4:5'
              : Math.abs(meta.width / meta.height - 1) < 0.08
                ? '1:1'
                : '16:9'
          : current.media.primary.aspectRatio;
      const nextDuration = meta.duration > 0 ? Math.max(1, Math.min(180, Math.round(meta.duration))) : current.duration_seconds;
      return {
        ...current,
        duration_seconds: nextDuration,
        media: {
          ...current.media,
          primary: {
            ...current.media.primary,
            duration: meta.duration || current.media.primary.duration,
            width: meta.width || current.media.primary.width,
            height: meta.height || current.media.primary.height,
            aspectRatio: ratio,
          },
        },
      };
    });
  };

  const handleWebReferenceSearch = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setWebRefSearching(true);
    try {
      const response = await searchWebRefs({ data: { query: trimmed } });
      setWebReferences(response.results);
      setWebRefNote(response.note);
    } catch {
      setWebRefNote('Não foi possível consultar referências externas agora.');
    } finally {
      setWebRefSearching(false);
    }
  };

  const handleQuickSaveReference = async (url: string, theme: string) => {
    try { new URL(url); } catch { setNotice({ type: 'error', text: 'Cole uma URL válida.' }); return; }
    const { data, error } = await supabase.from('reels_references').insert({
      url,
      profile_name: new URL(url).hostname.replace(/^www\./, ''),
      theme: theme || 'Referência visual',
      hook: '',
      structure: '',
      notes: 'Salva diretamente no chat para inspiração visual.',
      views_count: 0,
      likes_count: 0,
      comments_count: 0,
      rating: 0,
      user_id: userId,
      status: 'salva',
    }).select().single();
    if (!error && data) {
      setReferences((current) => [data as unknown as ReelsReference, ...current]);
      setNotice({ type: 'success', text: 'Referência visual salva para inspiração (sem download de mídia protegida).' });
    }
  };

  const chooseTemplate = (template: ReelsTemplate) => {
    if (!draft) return;
    updateDraft({ template_id: template.id, duration_seconds: template.duration_seconds });
    updateDesign({ layout: templateLayout(template), signatureEnabled: brand.auto_apply, signaturePosition: brand.signature_position });
    if (template.config.layout !== 'single') setEditorStep('design');
  };

  const generateContent = async (): Promise<boolean> => {
    if (!draft) return false;
    if (!draft.brief.product.trim() || !draft.brief.audience.trim() || !draft.brief.objective.trim() || !draft.brief.niche.trim()) {
      setNotice({ type: 'error', text: 'Preencha nicho, produto, público e objetivo antes de chamar o time.' }); return false;
    }
    setGenerating(true); setNotice(null);
    try {
      const usedReferences = references.filter((reference) => reference.status !== 'arquivada').slice(0, 8);
      const result = await generate({ data: {
        brief: draft.brief,
        references: usedReferences.map((reference) => ({ url: reference.url, profileName: reference.profile_name, theme: reference.theme, hook: reference.hook, structure: reference.structure, notes: reference.notes })),
      } });
      if (!result.ok) { setNotice({ type: 'error', text: result.error }); return false; }
      const variation = result.content.variations[0];
      const copy = result.content.copies.find((item) => item.tone === 'direto') ?? result.content.copies[0];
      if (!variation || !copy) throw new Error('Incomplete AI response');
      const next: ReelsProject = {
        ...draft, content: result.content, status: 'roteiro_criado', selected_variation: 0,
        caption: copy.caption, hashtags: copy.hashtags,
        design: { ...draft.design, hook: variation.hook, middleText: variation.onScreenText, captionText: variation.onScreenText, cta: variation.cta },
      };
      const saved = await persistProject(next);
      if (!saved) return false;
      await logActivities([
        { projectId: saved.id, member: 'Líder de Produção', task: 'Organizou o plano de produção', result: result.content.productionPlan },
        { projectId: saved.id, member: 'Estrategista de Conteúdo', task: `Analisou ${usedReferences.length} referências`, result: result.content.strategy.structure },
        { projectId: saved.id, member: 'Roteirista', task: `Criou ${result.content.variations.length} variações de roteiro`, result: result.content.variations.map((item) => item.name).join(', ') },
        { projectId: saved.id, member: 'Copywriter', task: 'Criou legendas em 4 tons', result: 'Educativo, emocional, direto e comercial' },
      ]);
      if (embedded) setChatStage('text'); else setEditorStep('script');
      window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
      setNotice({ type: 'success', text: `O time criou ${result.content.variations.length} ${result.content.variations.length === 1 ? 'roteiro' : 'roteiros'} e 4 opções de legenda.` });
      return true;
    } catch {
      setNotice({ type: 'error', text: 'A geração foi interrompida. Seu briefing continua salvo; tente novamente.' });
      return false;
    } finally { setGenerating(false); }
  };

  const applyVariation = (index: number) => {
    const variation = draft?.content.variations?.[index];
    if (!draft || !variation) return;
    updateDraft({ selected_variation: index });
    updateDesign({ hook: variation.hook, middleText: variation.onScreenText, captionText: variation.onScreenText, cta: variation.cta });
  };

  const applyCopy = (tone: ReelsCopyTone) => {
    const copy = draft?.content.copies?.find((item) => item.tone === tone);
    if (!copy) return;
    updateDraft({ caption: copy.caption, hashtags: copy.hashtags });
    updateDesign({ cta: copy.cta });
  };

  const uploadMediaNow = async (slot: 'primary' | 'secondary' | 'tertiary', file: File | undefined) => {
    const currentDraft = draftRef.current ?? draft;
    if (!file || !currentDraft) return;
    if (!ACCEPTED_MEDIA.includes(file.type)) { setNotice({ type: 'error', text: 'Use MP4, WebM, MOV, PNG, JPG ou WebP.' }); return; }
    if (file.size > 500 * 1024 * 1024) { setNotice({ type: 'error', text: 'O arquivo deve ter no máximo 500 MB.' }); return; }
    setSaving(true); setNotice(null);
    const path = `${userId}/projects/${currentDraft.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error } = await supabase.storage.from(REELS_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setSaving(false); setNotice({ type: 'error', text: 'Não foi possível enviar a mídia. Tente novamente.' }); return; }
    const kind = isVideo(file.type) ? 'video' : 'image';
    await supabase.from('reels_assets').insert({ user_id: userId, project_id: currentDraft.id, kind, path, file_name: file.name, mime_type: file.type, size_bytes: file.size });
    const next = { ...currentDraft, status: 'em_edicao' as ReelsStatus, media: { ...currentDraft.media, [slot]: { path, name: file.name, mimeType: file.type } } };
    await persistProject(next, { member: slot === 'primary' ? 'Editor de Vídeo' : 'Editor de Dualidade', task: `Enviou ${kind === 'video' ? 'um vídeo' : 'uma imagem'}`, result: file.name });
    setSaving(false);
  };

  const uploadMedia = (slot: 'primary' | 'secondary' | 'tertiary', file: File | undefined) => {
    mediaUploadQueue.current = mediaUploadQueue.current.then(() => uploadMediaNow(slot, file));
    return mediaUploadQueue.current;
  };

  const uploadBatchMediaNow = async (files: File[]) => {
    if (!files || files.length === 0) return;
    const isAllowedMedia = (f: File) =>
      f.type.startsWith('video/') ||
      f.type.startsWith('image/') ||
      /\.(mp4|mov|webm|m4v|png|jpe?g|webp)$/i.test(f.name);
    const validFiles = files.filter((f) => isAllowedMedia(f) && f.size <= 500 * 1024 * 1024);
    if (validFiles.length === 0) {
      setNotice({ type: 'error', text: 'Envie vídeos MP4/WebM/MOV ou imagens PNG/JPG/WebP de até 500 MB.' });
      return;
    }

    let currentDraft = draftRef.current;
    if (!currentDraft) {
      currentDraft = await createProject(undefined, initialRequest || 'Lote de vídeos com legenda');
    }
    if (!currentDraft) return;

    setSaving(true);
    setNotice(null);
    const uploadedRefs: ReelsMediaRef[] = [];
    const previewUrlPatch: Record<string, string> = {};
    let lastUploadError = '';

    for (const file of validFiles) {
      const contentType = file.type || (/\.(png|jpe?g|webp)$/i.test(file.name) ? 'image/jpeg' : 'video/mp4');
      const path = `${userId}/projects/${currentDraft.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      const { error } = await supabase.storage.from(REELS_BUCKET).upload(path, file, { contentType, upsert: false });
      if (error) {
        lastUploadError = error.message;
        continue;
      }
      const kind = isVideo(contentType) ? 'video' : 'image';
      await supabase.from('reels_assets').insert({ user_id: userId, project_id: currentDraft.id, kind, path, file_name: file.name, mime_type: contentType, size_bytes: file.size });
      uploadedRefs.push({ path, name: file.name, mimeType: contentType });
      previewUrlPatch[path] = URL.createObjectURL(file);
    }

    if (uploadedRefs.length === 0) {
      setSaving(false);
      setNotice({
        type: 'error',
        text: lastUploadError
          ? `Não foi possível enviar os vídeos (${lastUploadError}).`
          : 'Não foi possível enviar os vídeos do lote agora.',
      });
      return;
    }

    setMediaUrls((prev) => ({ ...prev, ...previewUrlPatch }));
    const existingGallery = currentDraft.media.gallery ?? (currentDraft.media.primary ? [currentDraft.media.primary] : []);
    const nextGallery = [...existingGallery, ...uploadedRefs];
    const nextPrimary = currentDraft.media.primary ?? nextGallery[0];
    const nextSecondary = currentDraft.media.secondary ?? nextGallery[1];
    const nextTertiary = currentDraft.media.tertiary ?? nextGallery[2];
    const currentBanner = currentDraft.design.banner ?? defaultBanner();

    const nextProject: ReelsProject = {
      ...currentDraft,
      status: 'em_edicao',
      brief: {
        ...currentDraft.brief,
        videoCount: Math.max(currentDraft.brief.videoCount || 1, nextGallery.length),
      },
      media: {
        ...currentDraft.media,
        primary: nextPrimary,
        secondary: nextSecondary,
        tertiary: nextTertiary,
        gallery: nextGallery,
      },
      design: {
        ...currentDraft.design,
        showCaptions: true,
        banner: {
          ...currentBanner,
          enabled: currentBanner.enabled,
          verticalPosition: 50,
          text: currentBanner.text || '',
        },
      },
    };

    await persistProject(nextProject, {
      member: 'Editor de Vídeo',
      task: `Carregou lote com ${uploadedRefs.length} mídia(s)`,
      result: `${nextGallery.length} vídeos prontos no lote`,
    });
    setSaving(false);
    setNotice({
      type: 'success',
      text: `${uploadedRefs.length} vídeo(s) carregado(s) no lote (${nextGallery.length} no total) com legenda e faixa moderna ativadas.`,
    });
  };

  const uploadBatchMedia = (files: File[]) => {
    mediaUploadQueue.current = mediaUploadQueue.current.then(() => uploadBatchMediaNow(files));
    return mediaUploadQueue.current;
  };

  const selectBatchMedia = (index: number) => {
    const current = draftRef.current;
    const gallery = current?.media.gallery ?? [];
    const chosen = gallery[index];
    if (!current || !chosen) return;
    const variationIdx = Math.min(index, Math.max(0, (current.content.variations?.length ?? 1) - 1));
    const variation = current.content.variations?.[variationIdx];
    const next: ReelsProject = {
      ...current,
      selected_variation: variationIdx,
      media: { ...current.media, primary: chosen },
      design: variation
        ? {
            ...current.design,
            hook: variation.hook,
            middleText: variation.onScreenText,
            captionText: variation.onScreenText,
            cta: variation.cta,
          }
        : current.design,
    };
    setDraft(next);
    draftRef.current = next;
  };

  const removeBatchMedia = (index: number) => {
    const current = draftRef.current;
    const gallery = current?.media.gallery ?? [];
    if (!current || !gallery[index]) return;
    const nextGallery = gallery.filter((_, i) => i !== index);
    const nextPrimary = current.media.primary?.path === gallery[index].path ? nextGallery[0] : current.media.primary;
    const next: ReelsProject = {
      ...current,
      media: { ...current.media, primary: nextPrimary, gallery: nextGallery },
      brief: { ...current.brief, videoCount: Math.max(1, nextGallery.length) },
    };
    void persistProject(next);
  };

  const uploadBrandFileNow = async (kind: 'logo' | 'signature', file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setNotice({ type: 'error', text: 'A marca deve ser uma imagem PNG, JPG ou WebP.' }); return; }
    setSaving(true);
    const path = `${userId}/brand/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error } = await supabase.storage.from(REELS_BUCKET).upload(path, file, { contentType: file.type });
    if (error) { setSaving(false); setNotice({ type: 'error', text: 'Não foi possível enviar a imagem da marca.' }); return; }
    await supabase.from('reels_assets').insert({ user_id: userId, project_id: null, kind, path, file_name: file.name, mime_type: file.type, size_bytes: file.size });
    const next = { ...(brandRef.current ?? brand), [kind === 'logo' ? 'logo_path' : 'signature_path']: path };
    const { error: saveError } = await supabase.from('reels_brand_kits').upsert({ ...next, colors: next.colors as unknown as Json });
    setSaving(false);
    if (saveError) { setNotice({ type: 'error', text: 'A imagem foi enviada, mas o Brand Kit não pôde ser salvo.' }); return; }
    brandRef.current = next;
    setBrand(next); setNotice({ type: 'success', text: kind === 'logo' ? 'Logo adicionado ao Brand Kit.' : 'Assinatura adicionada ao Brand Kit.' });
  };

  const uploadBrandFile = (kind: 'logo' | 'signature', file: File | undefined) => {
    brandUploadQueue.current = brandUploadQueue.current.then(() => uploadBrandFileNow(kind, file));
    return brandUploadQueue.current;
  };

  const saveBrand = async (): Promise<boolean> => {
    setSaving(true); setNotice(null);
    const { error } = await supabase.from('reels_brand_kits').upsert({ ...brand, colors: brand.colors as unknown as Json });
    setSaving(false);
    if (error) { setNotice({ type: 'error', text: 'Não foi possível salvar o Brand Kit.' }); return false; }
    if (draft) updateDesign({ primaryColor: brand.colors.primary, textColor: brand.colors.text, fontFamily: brand.font_family, signatureEnabled: brand.auto_apply, signaturePosition: brand.signature_position, signatureSize: brand.signature_size, signatureOpacity: brand.signature_opacity, signatureMargin: brand.signature_margin });
    await logActivities([{ projectId: draft?.id ?? null, member: 'Responsável pela Identidade Visual', task: 'Atualizou o Brand Kit', result: brand.brand_name || 'Identidade da conta' }]);
    setNotice({ type: 'success', text: 'Logo e assinatura salvos. Eles serão aplicados ao modelo escolhido.' });
    return true;
  };

  const duplicateProject = async (project: ReelsProject) => {
    const { data, error } = await supabase.from('reels_projects').insert({
      ...projectPayload({ ...project, title: `${project.title} — cópia`, status: 'em_edicao', version: 1, export_path: null, cover_path: null, export_mime_type: null }),
      user_id: userId,
    }).select().single();
    if (error) { setNotice({ type: 'error', text: 'Não foi possível duplicar o projeto.' }); return; }
    const copy = mapProject(data as unknown as Record<string, unknown>);
    setProjects((current) => [copy, ...current]); setDraft(copy); setTab('editor'); setEditorStep('design');
    await logActivities([{ projectId: copy.id, member: 'Líder de Produção', task: 'Duplicou um projeto', result: project.title }]);
  };

  const sendToReview = async () => {
    if (!draft) return;
    const duplicate = projects.some((project) => project.id !== draft.id && project.title === draft.title && project.media.primary?.path === draft.media.primary?.path);
    const quality = evaluateReelsQuality(draft, brand, { hasDuplicate: duplicate });
    const saved = await persistProject({ ...draft, status: 'aguardando_revisao', quality: quality as unknown as Record<string, unknown> });
    if (!saved) return;
    await logActivities([{ projectId: saved.id, member: 'Revisor de Qualidade', task: 'Revisou automaticamente a versão', result: QUALITY_LABELS[quality.classification], status: quality.classification }]);
    setTab('approvals'); setNotice({ type: 'success', text: 'Revisão concluída. Agora você decide se aprova ou pede alteração.' });
  };

  const decideApproval = async (decision: 'approve' | 'changes' | 'reject') => {
    if (!draft) return;
    const previous = draft.status;
    const quality = evaluateReelsQuality(draft, brand, { hasDuplicate: false });
    if (decision === 'reject') quality.classification = 'rejeitado';
    const status: ReelsStatus = decision === 'approve' ? 'aprovado' : 'precisa_alteracao';
    const saved = await persistProject({ ...draft, status, quality: quality as unknown as Record<string, unknown> });
    if (!saved) return;
    const { data } = await supabase.from('reels_approvals').insert({
      user_id: userId, project_id: saved.id, version: saved.version, member_name: 'Aprovador Humano',
      comment: approvalComment, previous_status: previous, new_status: status, quality: quality as unknown as Json,
    }).select().single();
    if (data) setApprovals((current) => [data as unknown as ReelsApproval, ...current]);
    await logActivities([{ projectId: saved.id, member: 'Aprovador Humano', task: decision === 'approve' ? 'Aprovou o vídeo' : decision === 'reject' ? 'Rejeitou a versão' : 'Pediu alteração', result: approvalComment || QUALITY_LABELS[quality.classification], status }]);
    setApprovalComment(''); setNotice({ type: 'success', text: decision === 'approve' ? 'Reel aprovado e pronto para exportar.' : 'Decisão registrada no histórico do projeto.' });
  };

  const selectChatVariation = (index: number) => {
    setDraft((current) => {
      if (!current) return current;
      const variations = [...(current.content.variations ?? [])];
      const currentVariation = variations[current.selected_variation];
      if (currentVariation) variations[current.selected_variation] = {
        ...currentVariation,
        hook: current.design.hook,
        onScreenText: current.design.captionText || current.design.middleText,
        cta: current.design.cta,
      };
      const next = variations[index];
      if (!next) return current;
      return {
        ...current,
        content: { ...current.content, variations },
        selected_variation: index,
        design: { ...current.design, hook: next.hook, middleText: next.onScreenText, captionText: next.onScreenText, cta: next.cta },
      };
    });
  };

  const editChatVariation = (field: 'hook' | 'captionText' | 'cta', value: string) => {
    setDraft((current) => {
      if (!current) return current;
      const variations = [...(current.content.variations ?? [])];
      const selected = variations[current.selected_variation];
      if (selected) variations[current.selected_variation] = {
        ...selected,
        ...(field === 'hook' ? { hook: value } : field === 'cta' ? { cta: value } : { onScreenText: value }),
      };
      return {
        ...current,
        content: { ...current.content, variations },
        design: {
          ...current.design,
          ...(field === 'captionText' ? { captionText: value, middleText: value } : { [field]: value }),
        },
      };
    });
  };

  const approveChatProduction = async () => {
    if (!draft || !draft.content.variations?.length) return;
    const prepared = draft.content.variations.map((_, index) => {
      const project = projectForChatVariation(draft, index, 'aprovado');
      return { ...project, quality: evaluateReelsQuality(project, brand, { hasDuplicate: false }) as unknown as Record<string, unknown> };
    });
    const first = prepared[0];
    if (!first) return;
    setSaving(true); setNotice(null);
    const previousStatus = draft.status;
    const { data: firstData, error: firstError } = await supabase.from('reels_projects').update(projectPayload(first)).eq('id', draft.id).eq('user_id', userId).select().single();
    if (firstError) { setSaving(false); setNotice({ type: 'error', text: 'Não foi possível aprovar a série. Tente novamente.' }); return; }
    const firstSaved = mapProject(firstData as unknown as Record<string, unknown>);
    let siblings: ReelsProject[] = [];
    if (prepared.length > 1) {
      const { data, error } = await supabase.from('reels_projects').insert(prepared.slice(1).map((project) => ({ ...projectPayload(project), user_id: userId }))).select();
      if (error) {
        await supabase.from('reels_projects').update(projectPayload(draft)).eq('id', draft.id).eq('user_id', userId);
        setSaving(false); setNotice({ type: 'error', text: 'A série não foi aprovada porque não foi possível salvar todas as versões. Nenhuma versão parcial foi mantida; tente novamente.' }); return;
      }
      siblings = ((data ?? []) as unknown as Record<string, unknown>[]).map(mapProject);
    }
    const savedSeries = [firstSaved, ...siblings];
    const { error: approvalError } = await supabase.from('reels_approvals').insert(savedSeries.map((project) => ({
      user_id: userId, project_id: project.id, version: project.version, member_name: 'Aprovador Humano',
      comment: approvalComment, previous_status: previousStatus, new_status: 'aprovado', quality: project.quality as unknown as Json,
    })));
    await logActivities(savedSeries.map((project) => ({ projectId: project.id, member: 'Aprovador Humano', task: 'Aprovou o Reel na conversa', result: project.title, status: 'aprovado' })));
    setProjects((current) => [...savedSeries, ...current.filter((project) => project.id !== draft.id)]);
    setDraft(firstSaved); setSaving(false); setChatStage('done');
    setNotice({ type: approvalError ? 'error' : 'success', text: approvalError ? 'A série foi aprovada, mas o histórico da decisão não pôde ser registrado.' : `${savedSeries.length} ${savedSeries.length === 1 ? 'Reel aprovado' : 'Reels aprovados'} e salvos na sua conta.` });
  };

  const exportProject = async () => {
    if (!draft?.media.primary || draft.status !== 'aprovado') return;
    const primaryUrl = mediaUrls[draft.media.primary.path];
    if (!primaryUrl) { setNotice({ type: 'error', text: 'A mídia ainda está sendo preparada. Aguarde um instante.' }); return; }
    setExporting(true); setExportProgress(0); setNotice(null);
    try {
      const saved = await persistProject(draft);
      if (!saved) { setExporting(false); return; }
      const savedPrimary = saved.media.primary;
      if (!savedPrimary) throw new Error('Envie a mídia principal antes de exportar.');
      const secondary = saved.media.secondary;
      const secondaryUrl = secondary ? mediaUrls[secondary.path] : null;
      const tertiary = saved.media.tertiary;
      const tertiaryUrl = tertiary ? mediaUrls[tertiary.path] : null;
      if ((secondary && !secondaryUrl) || (tertiary && !tertiaryUrl)) {
        setNotice({ type: 'error', text: 'Aguarde todas as mídias carregarem antes de exportar.' });
        return;
      }
      const cloud = await triggerCloudRender({
        data: {
          projectId: saved.id,
          title: saved.title,
          durationSeconds: saved.duration_seconds,
          aspectRatio: saved.design.aspectRatio ?? '9:16',
          resolution: saved.design.exportResolution ?? '720p',
          primaryUrl,
          secondaryUrl: secondaryUrl ?? null,
          design: saved.design as unknown as Record<string, unknown>,
        },
      }).catch(() => ({ mode: 'browser' as const, reason: '' }));
      if (cloud.mode === 'cloud' && cloud.downloadUrl) {
        setExportProgress(100);
        window.open(cloud.downloadUrl, '_blank', 'noopener,noreferrer');
        setNotice({ type: 'success', text: 'Renderização em nuvem concluída! Download iniciado.' });
        return;
      }
      const result = await renderReelsExport(
        saved,
        { ...savedPrimary, url: primaryUrl },
        secondary && secondaryUrl ? { ...secondary, url: secondaryUrl } : null,
        brand,
        signatureUrl ?? null,
        setExportProgress,
        logoUrl ?? null,
        tertiary && tertiaryUrl ? { ...tertiary, url: tertiaryUrl } : null,
      );
      const base = `${userId}/exports/${saved.id}/v${saved.version}-${Date.now()}`;
      const exportPath = `${base}.${result.extension}`;
      const coverPath = `${base}-cover.png`;
      const [videoUpload, coverUpload] = await Promise.all([
        supabase.storage.from(REELS_BUCKET).upload(exportPath, result.blob, { contentType: result.mimeType }),
        supabase.storage.from(REELS_BUCKET).upload(coverPath, result.coverBlob, { contentType: 'image/png' }),
      ]);
      if (videoUpload.error || coverUpload.error) throw new Error('Upload failed');
      await supabase.from('reels_assets').insert([
        { user_id: userId, project_id: saved.id, kind: 'export', path: exportPath, file_name: `${saved.title}.${result.extension}`, mime_type: result.mimeType, size_bytes: result.blob.size },
        { user_id: userId, project_id: saved.id, kind: 'cover', path: coverPath, file_name: `${saved.title}-capa.png`, mime_type: 'image/png', size_bytes: result.coverBlob.size },
      ]);
      await persistProject({ ...saved, export_path: exportPath, cover_path: coverPath, export_mime_type: result.mimeType });
      await logActivities([{ projectId: saved.id, member: 'Editor de Vídeo', task: `Exportou o Reel em ${saved.design.aspectRatio ?? '9:16'}`, result: `${result.width} × ${result.height} · ${saved.duration_seconds}s · ${result.extension.toUpperCase()}` }]);
      const delivery = await shareReelsVideoBlob(
        result.blob,
        `${safeFileName(saved.title)}.${result.extension}`,
        saved.title,
      );
      setNotice({
        type: 'success',
        text:
          delivery === 'shared'
            ? 'Reel exportado, salvo no projeto e pronto para compartilhar no WhatsApp/Instagram.'
            : 'Reel exportado e salvo no projeto. O download já começou.',
      });
    } catch {
      setNotice({ type: 'error', text: 'Não foi possível exportar este arquivo. Tente com um vídeo MP4 ou WebM.' });
    } finally { setExporting(false); }
  };

  const exportBatchProjects = async () => {
    if (!draft || draft.status !== 'aprovado') return;
    const gallery = draft.media.gallery ?? [];
    if (gallery.length < 2) {
      await exportProject();
      return;
    }
    setExporting(true);
    setExportProgress(0);
    setNotice(null);
    let exportedCount = 0;
    try {
      const secondary = draft.media.secondary;
      const secondaryUrl = secondary ? mediaUrls[secondary.path] : null;
      const tertiary = draft.media.tertiary;
      const tertiaryUrl = tertiary ? mediaUrls[tertiary.path] : null;
      if ((secondary && !secondaryUrl) || (tertiary && !tertiaryUrl) || gallery.some((item) => !mediaUrls[item.path])) {
        setNotice({ type: 'error', text: 'Aguarde todas as mídias do lote carregarem antes de exportar.' });
        return;
      }
      for (let i = 0; i < gallery.length; i += 1) {
        const item = gallery[i];
        const itemUrl = mediaUrls[item.path];
        if (!itemUrl) continue;
        const itemProject: ReelsProject = {
          ...draft,
          title: `${draft.title}-${String(i + 1).padStart(2, '0')}`,
          media: { ...draft.media, primary: item },
        };
        const result = await renderReelsExport(
          itemProject,
          { ...item, url: itemUrl },
          secondary && secondaryUrl ? { ...secondary, url: secondaryUrl } : null,
          brand,
          signatureUrl ?? null,
          (pct) => {
            const overall = Math.round(((i + pct / 100) / gallery.length) * 100);
            setExportProgress(overall);
          },
          logoUrl ?? null,
          tertiary && tertiaryUrl ? { ...tertiary, url: tertiaryUrl } : null,
        );
        downloadBlob(result.blob, `${safeFileName(itemProject.title)}.${result.extension}`);
        exportedCount += 1;
      }
      if (exportedCount > 0) {
        setNotice({ type: 'success', text: `${exportedCount} vídeos do lote exportados e baixados em sequência!` });
      } else {
        setNotice({ type: 'error', text: 'As mídias do lote ainda estão carregando. Tente novamente em alguns segundos.' });
      }
    } catch {
      setNotice({ type: 'error', text: `Exportação interrompida após ${exportedCount} vídeo(s).` });
    } finally {
      setExporting(false);
    }
  };

  const downloadPath = async (path: string, fileName: string) => {
    const { data, error } = await supabase.storage.from(REELS_BUCKET).createSignedUrl(path, 300);
    if (error || !data?.signedUrl) { setNotice({ type: 'error', text: 'Não foi possível preparar o download.' }); return; }
    const anchor = document.createElement('a'); anchor.href = data.signedUrl; anchor.download = fileName; anchor.target = '_blank'; anchor.rel = 'noreferrer'; anchor.click();
  };

  const copyText = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text); setNotice({ type: 'success', text: `${label} copiada.` });
  };

  const saveTemplate = async () => {
    if (!templateForm?.name.trim()) return;
    setSaving(true);
    const config = { layout: templateForm.layout, signaturePosition: brand.signature_position } as unknown as Json;
    const result = templateForm.id
      ? await supabase.from('reels_templates').update({ name: templateForm.name, description: templateForm.description, category: templateForm.category, duration_seconds: templateForm.duration, config, is_active: templateForm.active }).eq('id', templateForm.id).eq('user_id', userId).select().single()
      : await supabase.from('reels_templates').insert({ user_id: userId, name: templateForm.name, description: templateForm.description, category: templateForm.category, duration_seconds: templateForm.duration, config, is_active: templateForm.active }).select().single();
    setSaving(false);
    if (result.error) { setNotice({ type: 'error', text: 'Não foi possível salvar o template.' }); return; }
    const saved = mapTemplate(result.data as unknown as Record<string, unknown>);
    setTemplates((current) => templateForm.id ? current.map((item) => item.id === saved.id ? saved : item) : [...current, saved]);
    setTemplateForm(null); setNotice({ type: 'success', text: 'Template salvo.' });
    await logActivities([{ projectId: draft?.id ?? null, member: 'Designer de Templates', task: templateForm.id ? 'Editou um template' : 'Criou um template', result: saved.name }]);
  };

  const duplicateTemplate = async (template: ReelsTemplate) => {
    const { data, error } = await supabase.from('reels_templates').insert({ user_id: userId, name: `${template.name} — cópia`, description: template.description, category: template.category, duration_seconds: template.duration_seconds, config: template.config as unknown as Json, is_active: true }).select().single();
    if (error) { setNotice({ type: 'error', text: 'Não foi possível duplicar o template.' }); return; }
    const copy = mapTemplate(data as unknown as Record<string, unknown>);
    setTemplates((current) => [...current, copy]); setTemplateForm({ id: copy.id, name: copy.name, description: copy.description, category: copy.category, duration: copy.duration_seconds, layout: templateLayout(copy), active: copy.is_active });
  };

  const toggleTemplate = async (template: ReelsTemplate) => {
    const { data, error } = await supabase.from('reels_templates').update({ is_active: !template.is_active }).eq('id', template.id).eq('user_id', userId).select().single();
    if (!error && data) setTemplates((current) => current.map((item) => item.id === template.id ? mapTemplate(data as unknown as Record<string, unknown>) : item));
  };

  const deleteTemplate = async (template: ReelsTemplate) => {
    if (!window.confirm(`Excluir “${template.name}”? Os projetos já criados serão mantidos.`)) return;
    const { error } = await supabase.from('reels_templates').delete().eq('id', template.id).eq('user_id', userId);
    if (error) { setNotice({ type: 'error', text: 'Não foi possível excluir o template.' }); return; }
    setTemplates((current) => current.filter((item) => item.id !== template.id));
  };

  const addReference = async () => {
    if (!referenceForm.url.trim()) return;
    try { new URL(referenceForm.url); } catch { setNotice({ type: 'error', text: 'Cole um link válido do Reel.' }); return; }
    const { data, error } = await supabase.from('reels_references').insert({ ...referenceForm, user_id: userId, status: 'salva' }).select().single();
    if (error) { setNotice({ type: 'error', text: 'Não foi possível salvar a referência.' }); return; }
    const reference = data as unknown as ReelsReference;
    setReferences((current) => [reference, ...current]);
    setReferenceForm({ url: '', profile_name: '', theme: '', hook: '', structure: '', notes: '', views_count: 0, likes_count: 0, comments_count: 0, rating: 0 });
    await logActivities([{ projectId: draft?.id ?? null, member: 'Pesquisador de Referências', task: 'Encontrou uma referência pública', result: reference.profile_name || reference.url }]);
    if (draft && draft.status === 'ideia') await persistProject({ ...draft, status: 'referencia_encontrada' });
    setNotice({ type: 'success', text: 'Referência salva para análise, sem baixar o vídeo de terceiros.' });
  };

  const removeReference = async (reference: ReelsReference) => {
    const { error } = await supabase.from('reels_references').delete().eq('id', reference.id).eq('user_id', userId);
    if (!error) setReferences((current) => current.filter((item) => item.id !== reference.id));
  };

  const quality: ReelsQuality | null = useMemo(() => draft ? evaluateReelsQuality(draft, brand, { hasDuplicate: projects.some((project) => project.id !== draft.id && project.title === draft.title && project.media.primary?.path === draft.media.primary?.path) }) : null, [draft, brand, projects]);
  const reviewProjects = projects.filter((project) => ['aguardando_revisao', 'precisa_alteracao', 'aprovado'].includes(project.status));
  const productionCount = projects.filter((project) => !['aprovado', 'publicado', 'arquivado'].includes(project.status)).length;
  const filteredReferences = references.filter((reference) => `${reference.profile_name} ${reference.theme} ${reference.hook} ${reference.url}`.toLowerCase().includes(referenceFilter.toLowerCase()));

  if (loading) return <div className="ds-empty" style={{ minHeight: 420 }}><LoaderCircle className="ms-spinner" size={28} /><p>O time está preparando sua linha de produção...</p></div>;

  if (embedded) return (
    <ReelsChatFlow
      project={draft}
      brand={brand}
      initialRequest={initialRequest}
      stage={chatStage}
      notice={notice}
      mediaUrls={mediaUrls}
      saving={saving}
      generating={generating}
      exporting={exporting}
      exportProgress={exportProgress}
      quality={quality}
      onStage={setChatStage}
      onCreate={(preset) => { void createProject(undefined, preset?.requestText ?? initialRequest, preset); }}
      onSwapMedia={swapDualMedia}
      onUploadMedia={(slot, file) => { void uploadMedia(slot, file); }}
      onUploadBatchMedia={(files) => { void uploadBatchMedia(files); }}
      onSelectBatchMedia={selectBatchMedia}
      onRemoveBatchMedia={removeBatchMedia}
      onUploadBrand={(kind, file) => { void uploadBrandFile(kind, file); }}
      onBrandChange={(patch) => setBrand((current) => { const next = { ...current, ...patch }; brandRef.current = next; return next; })}
      onSaveBrand={saveBrand}
      onLayout={(layout) => updateDesign({ layout, signatureEnabled: true })}
      onGenerate={generateContent}
      onSelectVariation={selectChatVariation}
      onEditVariation={editChatVariation}
      onCaptionChange={(caption) => updateDraft({ caption })}
      onApprove={approveChatProduction}
      onExport={() => { void exportProject(); }}
      onExportAllBatch={() => { void exportBatchProjects(); }}
      onDismissNotice={() => setNotice(null)}
      canUndo={undoStack.length > 0}
      canRedo={redoStack.length > 0}
      onUndo={undoDesign}
      onRedo={redoDesign}
      onUpdateDesign={updateDesign}
      onUpdateDuration={(duration_seconds) => updateDraft({ duration_seconds })}
      onUpdateTitle={(title) => updateDraft({ title })}
      onMediaMetadata={handleMediaMetadata}
      references={references}
      referenceQuery={referenceQuery}
      onReferenceQueryChange={setReferenceQuery}
      onQuickSaveReference={handleQuickSaveReference}
      webReferences={webReferences}
      webRefSearching={webRefSearching}
      webRefNote={webRefNote}
      onSearchWebReferences={(q) => { void handleWebReferenceSearch(q); }}
    />
  );

  return (
    <div className={`reels-studio${embedded ? ' is-embedded' : ''}`}>
      <section className="reels-team-hero">
        <div className="reels-team-hero-icon"><Clapperboard size={25} /></div>
        <div><span className="reels-eyebrow"><Sparkles size={12} /> NOVO TIME · PRODUÇÃO VERTICAL</span><h2>{REELS_TEAM_NAME}</h2><p>Da ideia ao Reel aprovado: referências, roteiros, legendas, dualidade, identidade e exportação 9:16 em um só fluxo.</p></div>
        <button className="ds-btn ds-btn-primary" onClick={() => createProject()} disabled={saving}><Plus size={15} /> Novo Reel</button>
      </section>

      <div className="ds-tabs reels-tabs" role="tablist" aria-label="Áreas do Time de Produção de Reels IA">
        {TABS.map((item) => { const Icon = item.icon; return <button key={item.id} className={`ds-tab ${tab === item.id ? 'is-active' : ''}`} role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}><Icon size={14} />{item.label}{item.id === 'approvals' && reviewProjects.filter((project) => project.status === 'aguardando_revisao').length > 0 && <span className="reels-tab-count">{reviewProjects.filter((project) => project.status === 'aguardando_revisao').length}</span>}</button>; })}
      </div>

      {notice && <div className={`reels-notice ${notice.type}`} role="status">{notice.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}<span>{notice.text}</span><button onClick={() => setNotice(null)} aria-label="Fechar aviso"><X size={14} /></button></div>}

      {tab === 'dashboard' && (
        <div className="reels-dashboard">
          <div className="reels-stats-grid">
            {[
              { label: 'Total de vídeos', value: projects.length, icon: Film },
              { label: 'Em produção', value: productionCount, icon: WandSparkles },
              { label: 'Aguardando revisão', value: projects.filter((project) => project.status === 'aguardando_revisao').length, icon: ShieldCheck },
              { label: 'Aprovados', value: projects.filter((project) => project.status === 'aprovado').length, icon: BadgeCheck },
              { label: 'Publicados', value: projects.filter((project) => project.status === 'publicado').length, icon: Instagram },
              { label: 'Referências', value: references.length, icon: Search },
            ].map((stat) => { const Icon = stat.icon; return <div className="ds-stat" key={stat.label}><div className="ds-stat-header"><span className="ds-stat-label">{stat.label}</span><span className="ds-stat-icon"><Icon size={15} /></span></div><div className="ds-stat-value">{stat.value}</div></div>; })}
          </div>

          {projects.length === 0 ? (
            <section className="ds-card reels-empty-project"><div className="reels-empty-visual"><Clapperboard size={35} /><span>9:16</span></div><div><span className="reels-eyebrow">COMECE PELA SUA IDEIA</span><h3>Seu primeiro Reel começa com um briefing simples.</h3><p>O Líder organiza o pedido, o Roteirista entrega três variações e o Copywriter prepara as legendas. Você edita, revisa e aprova antes de exportar.</p><button className="ds-btn ds-btn-primary" onClick={() => createProject()}><Plus size={15} /> Criar meu primeiro Reel</button></div></section>
          ) : (
            <section className="ds-card ds-card-pad"><div className="ds-section-header"><div><h3 className="ds-section-title">Pipeline de produção</h3><p className="ds-section-sub">Clique em um Reel para continuar de onde parou.</p></div><button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => createProject()}><Plus size={13} /> Novo Reel</button></div><div className="reels-pipeline">{REELS_STATUSES.map((status) => { const items = projects.filter((project) => project.status === status.id); return <div className="reels-pipeline-column" key={status.id}><div className="reels-pipeline-title"><span>{status.label}</span><b>{items.length}</b></div>{items.map((project) => <button className="reels-project-mini" key={project.id} onClick={() => selectProject(project)}><Film size={13} /><strong>{project.title}</strong><span>v{project.version} · {formatDate(project.updated_at)}</span></button>)}</div>; })}</div></section>
          )}

          <div className="reels-dashboard-grid">
            <section className="ds-card ds-card-pad"><div className="ds-section-header"><div><h3 className="ds-section-title">Feed operacional</h3><p className="ds-section-sub">Cada ação registra membro, tarefa, resultado e horário.</p></div><span className="reels-live-badge"><i /> AO VIVO</span></div><div className="reels-feed">{activities.length ? activities.slice(0, 12).map((activity) => <div className="reels-feed-item" key={activity.id}><span className="reels-feed-avatar">{activity.member_name.slice(0, 1)}</span><div><strong>{activity.member_name}</strong><p>{activity.task}</p><span>{activity.result}</span></div><time>{formatDate(activity.created_at)}</time></div>) : <div className="ds-empty"><Sparkles size={22} /><p>As atividades do time aparecerão aqui.</p></div>}</div></section>
            <section className="ds-card ds-card-pad"><div className="ds-section-header"><div><h3 className="ds-section-title">Produtividade do time</h3><p className="ds-section-sub">Ações registradas por membro.</p></div></div><div className="reels-productivity">{REELS_AGENTS.map((agent) => { const count = activities.filter((activity) => activity.member_name === agent.name).length; return <div key={agent.id}><span>{agent.name}</span><div className="ds-progress"><div className="ds-progress-bar" style={{ width: `${Math.min(100, count * 12)}%` }} /></div><b>{count}</b></div>; })}</div><div className="reels-template-usage"><h4>Templates mais usados</h4>{templates.slice(0, 5).map((template) => <span key={template.id}>{template.name}<b>{projects.filter((project) => project.template_id === template.id).length}</b></span>)}</div></section>
          </div>
        </div>
      )}

      {tab === 'editor' && (
        !draft ? <div className="ds-empty ds-card"><Clapperboard size={32} /><h3>Crie um Reel para abrir o estúdio.</h3><button className="ds-btn ds-btn-primary" onClick={() => createProject()}><Plus size={15} /> Novo Reel</button></div> : (
          <div className="reels-editor-layout">
            <aside className="reels-roster"><div className="reels-aside-title"><span>MEMBROS DO TIME</span><b>10</b></div>{REELS_AGENTS.map((agent, index) => { const active = generating ? index <= 4 : exporting ? agent.id === 'reels-video-editor' : draft.status === 'aguardando_revisao' && agent.id === 'reels-quality-reviewer'; return <div className={`reels-agent ${active ? 'is-working' : ''}`} key={agent.id}><span className="reels-agent-icon">{active ? <LoaderCircle size={15} className="ms-spinner" /> : <UserRound size={15} />}</span><div><strong>{agent.name}</strong><span>{active ? agent.activity : agent.role}</span></div><i /></div>; })}</aside>

            <main className="reels-editor-main">
              <div className="reels-project-header"><div><input className="reels-title-input" value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} aria-label="Nome do Reel" /><span>Versão {draft.version} · {statusLabel(draft.status)}</span></div><button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => duplicateProject(draft)}><Copy size={13} /> Duplicar</button></div>
              <div className="reels-stepper">{([{ id: 'brief', label: '1. Briefing' }, { id: 'script', label: '2. Roteiro e legendas' }, { id: 'design', label: '3. Edição' }] as Array<{ id: EditorStep; label: string }>).map((step) => <button key={step.id} className={editorStep === step.id ? 'is-active' : ''} onClick={() => setEditorStep(step.id)}>{step.label}</button>)}</div>

              {editorStep === 'brief' && <section className="ds-card ds-card-pad reels-form-section"><div className="reels-section-heading"><div><span className="reels-eyebrow">LÍDER DE PRODUÇÃO</span><h3>Conte o que essa campanha precisa conquistar.</h3><p>Essas informações orientam todos os membros do time.</p></div></div><div className="reels-form-grid">
                <label>Nicho<input className="ds-input" value={draft.brief.niche} onChange={(e) => updateBrief({ niche: e.target.value })} placeholder="Ex.: estética automotiva" /></label>
                <label>Produto ou serviço<input className="ds-input" value={draft.brief.product} onChange={(e) => updateBrief({ product: e.target.value })} placeholder="Ex.: vitrificação de pintura" /></label>
                <label className="is-wide">Público-alvo<textarea className="ds-textarea" value={draft.brief.audience} onChange={(e) => updateBrief({ audience: e.target.value })} placeholder="Quem deve assistir e o que essa pessoa valoriza?" /></label>
                <label className="is-wide">Objetivo da campanha<textarea className="ds-textarea" value={draft.brief.objective} onChange={(e) => updateBrief({ objective: e.target.value })} placeholder="Ex.: gerar pedidos de orçamento pelo Instagram" /></label>
                <label>Tom de voz<select className="ds-select" value={draft.brief.tone} onChange={(e) => updateBrief({ tone: e.target.value })}><option>Direto e descontraído</option><option>Educativo</option><option>Emocional</option><option>Premium</option><option>Comercial</option></select></label>
                <label>Idioma<select className="ds-select" value={draft.brief.language} onChange={(e) => updateBrief({ language: e.target.value })}><option>Português (Brasil)</option><option>English</option><option>Español</option></select></label>
                <label>Quantidade de vídeos<input className="ds-input" type="number" min={1} max={20} value={draft.brief.videoCount} onChange={(e) => updateBrief({ videoCount: Math.max(1, Math.min(20, Number(e.target.value))) })} /></label>
                <label>Prazo<input className="ds-input" type="date" value={draft.brief.deadline} onChange={(e) => updateBrief({ deadline: e.target.value })} /></label>
                <label className="is-wide">Chamada para ação<input className="ds-input" value={draft.brief.callToAction} onChange={(e) => updateBrief({ callToAction: e.target.value })} placeholder="Ex.: chame no direct e peça seu orçamento" /></label>
              </div><div className="reels-reference-callout"><Search size={16} /><div><strong>{references.length} referências disponíveis para o Estrategista</strong><span>Usamos apenas padrões e aprendizados. Nenhum vídeo de terceiros é copiado.</span></div><button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setTab('references')}>Gerenciar <ChevronRight size={12} /></button></div><div className="reels-form-actions"><button className="ds-btn ds-btn-secondary" onClick={() => persistProject(draft)} disabled={saving}><Save size={14} /> Salvar briefing</button><button className="ds-btn ds-btn-primary" onClick={generateContent} disabled={generating || saving}>{generating ? <LoaderCircle size={15} className="ms-spinner" /> : <Sparkles size={15} />}{generating ? 'Time produzindo...' : 'Criar roteiros e legendas'}</button></div></section>}

              {editorStep === 'script' && <div className="reels-script-section">
                {!draft.content.variations?.length ? <div className="ds-empty ds-card"><FileText size={28} /><h3>O roteiro ainda não foi criado.</h3><p>Complete o briefing e chame o time para gerar três variações.</p><button className="ds-btn ds-btn-primary" onClick={() => setEditorStep('brief')}><ArrowLeft size={14} /> Voltar ao briefing</button></div> : <>
                  <section className="ds-card ds-card-pad"><div className="reels-section-heading"><div><span className="reels-eyebrow">ESTRATEGISTA DE CONTEÚDO</span><h3>Direção criativa</h3></div><button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={generateContent} disabled={generating}><RefreshCw size={13} /> Gerar novamente</button></div><p className="reels-strategy-copy">{draft.content.strategy?.structure}</p><div className="reels-strategy-tags"><span>Gancho: {draft.content.strategy?.hook}</span><span>Ritmo: {draft.content.strategy?.rhythm}</span></div></section>
                  <section className="ds-card ds-card-pad"><div className="reels-section-heading"><div><span className="reels-eyebrow">ROTEIRISTA</span><h3>Escolha uma das 3 variações</h3></div></div><div className="reels-variations">{draft.content.variations.map((variation, index) => <button key={`${variation.name}-${index}`} className={`reels-variation ${draft.selected_variation === index ? 'is-selected' : ''}`} onClick={() => applyVariation(index)}><span>VARIAÇÃO {index + 1}{draft.selected_variation === index && <Check size={13} />}</span><h4>{variation.name}</h4><strong>{variation.hook}</strong><p>{variation.voiceover}</p><small>{variation.scenes.length} cenas · {variation.cta}</small></button>)}</div></section>
                  <section className="ds-card ds-card-pad"><div className="reels-section-heading"><div><span className="reels-eyebrow">COPYWRITER</span><h3>Legenda em quatro tons</h3></div></div><div className="reels-copy-grid">{draft.content.copies?.map((copy) => <button key={copy.tone} className={`reels-copy-card ${draft.caption === copy.caption ? 'is-selected' : ''}`} onClick={() => applyCopy(copy.tone)}><span>{COPY_TONE_LABELS[copy.tone]}</span><h4>{copy.title}</h4><p>{copy.caption}</p><small>{copy.hashtags.join(' ')}</small></button>)}</div><label className="reels-caption-editor">Legenda selecionada<textarea className="ds-textarea" value={draft.caption} onChange={(e) => updateDraft({ caption: e.target.value })} /></label><div className="reels-form-actions"><button className="ds-btn ds-btn-secondary" onClick={() => setEditorStep('brief')}><ArrowLeft size={14} /> Briefing</button><button className="ds-btn ds-btn-primary" onClick={async () => { await persistProject(draft, { member: 'Roteirista', task: 'Confirmou a variação escolhida', result: `Variação ${draft.selected_variation + 1}` }); setEditorStep('design'); }}>Ir para edição <ArrowRight size={14} /></button></div></section>
                </>}
              </div>}

              {editorStep === 'design' && <div className="reels-design-section">
                <section className="ds-card ds-card-pad"><div className="reels-section-heading"><div><span className="reels-eyebrow">EDITOR DE VÍDEO</span><h3>Mídias e template</h3><p>Seus arquivos ficam privados e vinculados a este projeto.</p></div></div><div className="reels-upload-grid"><label className={`reels-upload ${draft.media.primary ? 'has-file' : ''}`}><Upload size={20} /><strong>{draft.media.primary ? draft.media.primary.name : 'Vídeo ou imagem principal'}</strong><span>{draft.media.primary ? 'Clique para substituir' : 'MP4, WebM, MOV, PNG, JPG ou WebP · até 500 MB'}</span><input type="file" hidden accept={ACCEPTED_MEDIA.join(',')} onChange={(e) => uploadMedia('primary', e.target.files?.[0])} /></label><label className={`reels-upload ${draft.media.secondary ? 'has-file' : ''}`}><Layers3 size={20} /><strong>{draft.media.secondary ? draft.media.secondary.name : 'Segunda mídia para dualidade'}</strong><span>{draft.media.secondary ? 'Clique para substituir' : 'Opcional · imagem ou vídeo'}</span><input type="file" hidden accept={ACCEPTED_MEDIA.join(',')} onChange={(e) => uploadMedia('secondary', e.target.files?.[0])} /></label></div><label>Template de Reels<select className="ds-select" value={draft.template_id ?? ''} onChange={(e) => { const template = templates.find((item) => item.id === e.target.value); if (template) chooseTemplate(template); }}>{templates.filter((template) => template.is_active).map((template) => <option value={template.id} key={template.id}>{template.name} — {template.description}</option>)}</select></label><div className="reels-layout-options">{REELS_LAYOUTS.map((layout) => <button key={layout.id} className={draft.design.layout === layout.id ? 'is-selected' : ''} onClick={() => updateDesign({ layout: layout.id })}>{layout.id === 'split-vertical' ? <SplitSquareVertical size={16} /> : layout.id === 'split-horizontal' ? <SplitSquareHorizontal size={16} /> : <Layers3 size={16} />}<span>{layout.label}</span></button>)}</div></section>
                <section className="ds-card ds-card-pad"><div className="reels-section-heading"><div><span className="reels-eyebrow">DESIGNER + IDENTIDADE VISUAL</span><h3>Textos, dualidade e assinatura</h3></div></div><div className="reels-form-grid"><label className="is-wide">Gancho inicial<input className="ds-input" value={draft.design.hook} onChange={(e) => updateDesign({ hook: e.target.value })} /></label><label className="is-wide">Texto intermediário / legenda na tela<textarea className="ds-textarea" value={draft.design.captionText || draft.design.middleText} onChange={(e) => updateDesign({ captionText: e.target.value, middleText: e.target.value })} /></label><label className="is-wide">CTA final<input className="ds-input" value={draft.design.cta} onChange={(e) => updateDesign({ cta: e.target.value })} /></label><label>Duração exportada (segundos)<input className="ds-input" type="number" min={1} max={180} value={draft.duration_seconds} onChange={(e) => updateDraft({ duration_seconds: Math.max(1, Math.min(180, Number(e.target.value))) })} /></label><label>Corte inicial (segundos)<input className="ds-input" type="number" min={0} max={170} value={draft.design.trimStart} onChange={(e) => updateDesign({ trimStart: Math.max(0, Number(e.target.value)) })} /></label><label>Cor de destaque<input className="ds-input reels-color-input" type="color" value={draft.design.primaryColor} onChange={(e) => updateDesign({ primaryColor: e.target.value })} /></label><label>Cor do texto<input className="ds-input reels-color-input" type="color" value={draft.design.textColor} onChange={(e) => updateDesign({ textColor: e.target.value })} /></label><label>Tamanho da segunda mídia ({draft.design.secondarySize}%)<input type="range" min={20} max={50} value={draft.design.secondarySize} onChange={(e) => updateDesign({ secondarySize: Number(e.target.value) })} /></label><label>Transparência ({draft.design.secondaryOpacity}%)<input type="range" min={20} max={100} value={draft.design.secondaryOpacity} onChange={(e) => updateDesign({ secondaryOpacity: Number(e.target.value) })} /></label></div><div className="reels-signature-controls"><label><input type="checkbox" checked={draft.design.signatureEnabled} onChange={(e) => updateDesign({ signatureEnabled: e.target.checked })} /> Aplicar assinatura automaticamente</label><select className="ds-select" value={draft.design.signaturePosition} onChange={(e) => updateDesign({ signaturePosition: e.target.value as ReelsDesign['signaturePosition'] })}><option value="top-left">Superior esquerdo</option><option value="top-right">Superior direito</option><option value="bottom-left">Inferior esquerdo</option><option value="bottom-right">Inferior direito</option></select><button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setTab('brand')}><Palette size={13} /> Abrir Brand Kit</button></div></section>
                <section className="ds-card ds-card-pad"><div className="reels-section-heading"><div><span className="reels-eyebrow">PUBLICAÇÃO</span><h3>Legenda e hashtags</h3><p>A publicação direta depende de uma integração oficial com a Meta. Nesta versão, você copia e baixa os arquivos.</p></div></div><textarea className="ds-textarea" value={draft.caption} onChange={(e) => updateDraft({ caption: e.target.value })} /><input className="ds-input" value={draft.hashtags.join(' ')} onChange={(e) => updateDraft({ hashtags: e.target.value.split(/\s+/).filter(Boolean) })} placeholder="#reels #instagram" /><div className="reels-form-actions"><button className="ds-btn ds-btn-secondary" onClick={() => copyText(`${draft.caption}\n\n${draft.hashtags.join(' ')}`, 'Legenda e hashtags')}><Copy size={14} /> Copiar legenda + hashtags</button>{draft.cover_path && <button className="ds-btn ds-btn-secondary" onClick={() => downloadPath(draft.cover_path ?? '', `${safeFileName(draft.title)}-capa.png`)}><ImageIcon size={14} /> Baixar capa</button>}</div></section>
                <div className="reels-editor-actions"><button className="ds-btn ds-btn-secondary" onClick={() => persistProject(draft, { member: 'Editor de Vídeo', task: 'Salvou um rascunho', result: `Versão ${draft.version}` })} disabled={saving}><Save size={15} /> Salvar rascunho</button><button className="ds-btn ds-btn-secondary" onClick={sendToReview} disabled={saving}><ShieldCheck size={15} /> Revisar e enviar para aprovação</button><button className="ds-btn ds-btn-primary" onClick={exportProject} disabled={draft.status !== 'aprovado' || exporting || saving} title={draft.status !== 'aprovado' ? 'Aprove o Reel antes de exportar' : 'Exportar vídeo vertical'}>{exporting ? <LoaderCircle size={15} className="ms-spinner" /> : <Download size={15} />}{exporting ? `Exportando ${exportProgress}%` : 'Exportar 9:16'}</button></div>{exporting && <div className="ds-progress reels-export-progress"><div className="ds-progress-bar" style={{ width: `${exportProgress}%` }} /></div>}
              </div>}
            </main>

            <aside className="reels-editor-side"><ReelsPreview project={draft} brand={brand} primaryUrl={draft.media.primary ? mediaUrls[draft.media.primary.path] ?? '' : ''} secondaryUrl={draft.media.secondary ? mediaUrls[draft.media.secondary.path] ?? '' : ''} tertiaryUrl={draft.media.tertiary ? mediaUrls[draft.media.tertiary.path] ?? '' : ''} signatureUrl={signatureUrl ?? null} logoUrl={logoUrl ?? null} /><section className="reels-live-panel"><div className="reels-aside-title"><span>LIVE ACTION</span><i /></div><div className="reels-live-status"><span className={`reels-status-dot status-${draft.status}`} /><div><strong>{statusLabel(draft.status)}</strong><span>{generating ? 'O time está produzindo seu conteúdo' : exporting ? `Renderizando vídeo · ${exportProgress}%` : selectedTemplate?.name ?? 'Sem template'}</span></div></div>{quality && <div className="reels-quality-mini"><strong><ShieldCheck size={13} /> Revisor de Qualidade</strong>{quality.checks.slice(1, 7).map((check) => <div key={check.key} className={check.passed ? 'is-ok' : 'is-pending'}>{check.passed ? <Check size={11} /> : <AlertCircle size={11} />}<span>{check.label}</span></div>)}</div>}</section></aside>
          </div>
        )
      )}

      {tab === 'templates' && <section className="reels-library"><div className="ds-section-header"><div><h3 className="ds-section-title">Templates de Reels</h3><p className="ds-section-sub">Cinco formatos iniciais e suas próprias variações reutilizáveis.</p></div><button className="ds-btn ds-btn-primary" onClick={() => setTemplateForm({ id: null, name: '', description: '', category: 'Reels', duration: 15, layout: 'single', active: true })}><Plus size={14} /> Novo template</button></div>{templateForm && <div className="ds-card ds-card-pad reels-template-form"><div className="reels-section-heading"><h3>{templateForm.id ? 'Editar template' : 'Novo template'}</h3><button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setTemplateForm(null)}><X size={14} /></button></div><div className="reels-form-grid"><label>Nome<input className="ds-input" value={templateForm.name} onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })} /></label><label>Categoria<input className="ds-input" value={templateForm.category} onChange={(e) => setTemplateForm({ ...templateForm, category: e.target.value })} /></label><label className="is-wide">Descrição<input className="ds-input" value={templateForm.description} onChange={(e) => setTemplateForm({ ...templateForm, description: e.target.value })} /></label><label>Duração (segundos)<input className="ds-input" type="number" min={1} max={180} value={templateForm.duration} onChange={(e) => setTemplateForm({ ...templateForm, duration: Number(e.target.value) })} /></label><label>Layout<select className="ds-select" value={templateForm.layout} onChange={(e) => setTemplateForm({ ...templateForm, layout: e.target.value as ReelsLayout })}>{REELS_LAYOUTS.map((layout) => <option key={layout.id} value={layout.id}>{layout.label}</option>)}</select></label></div><label className="reels-checkbox"><input type="checkbox" checked={templateForm.active} onChange={(e) => setTemplateForm({ ...templateForm, active: e.target.checked })} /> Template ativo</label><div className="reels-form-actions"><button className="ds-btn ds-btn-secondary" onClick={() => setTemplateForm(null)}>Cancelar</button><button className="ds-btn ds-btn-primary" onClick={saveTemplate} disabled={saving || !templateForm.name.trim()}><Save size={14} /> Salvar template</button></div></div>}<div className="reels-template-grid">{templates.map((template) => <article className={`ds-card reels-template-card ${template.is_active ? '' : 'is-inactive'}`} key={template.id}><div className={`reels-template-thumb layout-${templateLayout(template)}`}><div /><div /><span>{template.name.replace('Template ', '')}</span><i /></div><div className="reels-template-card-body"><span className="ds-badge">{template.category} · {template.duration_seconds}s{!template.user_id && ' · Original'}</span><h3>{template.name}</h3><p>{template.description}</p><div className="reels-template-actions"><button className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => { if (!draft) void createProject(template); else { chooseTemplate(template); setEditorStep('design'); setTab('editor'); } }}><Play size={12} /> Usar</button><button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => duplicateTemplate(template)}><Copy size={12} /> Duplicar</button>{template.user_id && <><button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => setTemplateForm({ id: template.id, name: template.name, description: template.description, category: template.category, duration: template.duration_seconds, layout: templateLayout(template), active: template.is_active })}><Pencil size={12} /> Editar</button><button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => toggleTemplate(template)}>{template.is_active ? 'Desativar' : 'Ativar'}</button><button className="ds-btn ds-btn-ghost ds-btn-sm reels-danger" onClick={() => deleteTemplate(template)} aria-label={`Excluir ${template.name}`}><Trash2 size={12} /></button></>}</div></div></article>)}</div></section>}

      {tab === 'references' && <div className="reels-reference-layout"><section className="ds-card ds-card-pad"><div className="reels-section-heading"><div><span className="reels-eyebrow">PESQUISADOR DE REFERÊNCIAS</span><h3>Salvar referência pública</h3><p>O link e suas anotações alimentam a análise. Não baixamos nem reutilizamos vídeos de terceiros.</p></div></div><div className="reels-form-grid"><label className="is-wide">Link do Reel<input className="ds-input" type="url" value={referenceForm.url} onChange={(e) => setReferenceForm({ ...referenceForm, url: e.target.value })} placeholder="https://www.instagram.com/reel/..." /></label><label>Perfil<input className="ds-input" value={referenceForm.profile_name} onChange={(e) => setReferenceForm({ ...referenceForm, profile_name: e.target.value })} placeholder="@perfil" /></label><label>Tema<input className="ds-input" value={referenceForm.theme} onChange={(e) => setReferenceForm({ ...referenceForm, theme: e.target.value })} /></label><label>Visualizações<input className="ds-input" type="number" min={0} value={referenceForm.views_count} onChange={(e) => setReferenceForm({ ...referenceForm, views_count: Number(e.target.value) })} /></label><label>Curtidas<input className="ds-input" type="number" min={0} value={referenceForm.likes_count} onChange={(e) => setReferenceForm({ ...referenceForm, likes_count: Number(e.target.value) })} /></label><label>Comentários<input className="ds-input" type="number" min={0} value={referenceForm.comments_count} onChange={(e) => setReferenceForm({ ...referenceForm, comments_count: Number(e.target.value) })} /></label><label>Avaliação<select className="ds-select" value={referenceForm.rating} onChange={(e) => setReferenceForm({ ...referenceForm, rating: Number(e.target.value) })}>{[0,1,2,3,4,5].map((rating) => <option value={rating} key={rating}>{rating ? `${rating} de 5` : 'Sem avaliação'}</option>)}</select></label><label className="is-wide">Gancho utilizado<input className="ds-input" value={referenceForm.hook} onChange={(e) => setReferenceForm({ ...referenceForm, hook: e.target.value })} /></label><label className="is-wide">Estrutura do vídeo<textarea className="ds-textarea" value={referenceForm.structure} onChange={(e) => setReferenceForm({ ...referenceForm, structure: e.target.value })} /></label><label className="is-wide">Observações<textarea className="ds-textarea" value={referenceForm.notes} onChange={(e) => setReferenceForm({ ...referenceForm, notes: e.target.value })} /></label></div><button className="ds-btn ds-btn-primary" onClick={addReference} disabled={!referenceForm.url.trim()}><Plus size={14} /> Salvar referência</button></section><section className="reels-reference-list"><div className="ms-agents-search"><Search size={15} /><input value={referenceFilter} onChange={(e) => setReferenceFilter(e.target.value)} placeholder="Buscar por perfil, tema ou gancho..." /></div>{filteredReferences.length ? filteredReferences.map((reference) => <article className="ds-card ds-card-pad reels-reference-card" key={reference.id}><div className="reels-reference-top"><span className="ds-badge"><Instagram size={11} /> {reference.profile_name || 'Perfil não informado'}</span><button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => removeReference(reference)} aria-label="Excluir referência"><Trash2 size={13} /></button></div><a href={reference.url} target="_blank" rel="noreferrer">{reference.url}</a><h3>{reference.theme || 'Referência sem tema'}</h3><p><strong>Gancho:</strong> {reference.hook || 'Não informado'}</p><p>{reference.structure || reference.notes}</p><div className="reels-reference-metrics"><span>{reference.views_count.toLocaleString('pt-BR')} visualizações</span><span>{reference.likes_count.toLocaleString('pt-BR')} curtidas</span><span>{reference.comments_count.toLocaleString('pt-BR')} comentários</span></div>{draft && <button className="ds-btn ds-btn-secondary ds-btn-sm" onClick={async () => { await persistProject({ ...draft, status: 'referencia_encontrada' }); setEditorStep('brief'); setTab('editor'); }}><WandSparkles size={13} /> Usar no Reel atual</button>}</article>) : <div className="ds-empty ds-card"><Search size={25} /><p>Nenhuma referência salva. Adicione a primeira ao lado.</p></div>}</section></div>}

      {tab === 'approvals' && <div className="reels-approval-layout"><section className="reels-approval-list"><div className="ds-section-header"><div><h3 className="ds-section-title">Painel de aprovação</h3><p className="ds-section-sub">Revise, comente, aprove ou peça alteração. Cada decisão fica registrada.</p></div></div>{reviewProjects.length ? reviewProjects.map((project) => <button key={project.id} className={`ds-card reels-approval-project ${draft?.id === project.id ? 'is-selected' : ''}`} onClick={() => setDraft(project)}><span className="reels-approval-thumb"><Video size={19} /></span><div><strong>{project.title}</strong><span>Versão {project.version} · {statusLabel(project.status)}</span><small>{formatDate(project.updated_at)}</small></div><ChevronRight size={16} /></button>) : <div className="ds-empty ds-card"><BadgeCheck size={28} /><p>Nenhum Reel aguardando decisão.</p><button className="ds-btn ds-btn-secondary" onClick={() => setTab('editor')}>Abrir editor</button></div>}</section><section className="ds-card ds-card-pad reels-approval-detail">{draft && reviewProjects.some((project) => project.id === draft.id) ? <><div className="reels-approval-preview"><ReelsPreview project={draft} brand={brand} primaryUrl={draft.media.primary ? mediaUrls[draft.media.primary.path] ?? '' : ''} secondaryUrl={draft.media.secondary ? mediaUrls[draft.media.secondary.path] ?? '' : ''} tertiaryUrl={draft.media.tertiary ? mediaUrls[draft.media.tertiary.path] ?? '' : ''} signatureUrl={signatureUrl ?? null} logoUrl={logoUrl ?? null} /></div><div className="reels-approval-content"><span className="reels-eyebrow">REVISOR DE QUALIDADE</span><h3>{draft.title}</h3><span className={`ds-badge quality-${quality?.classification}`}>{quality ? QUALITY_LABELS[quality.classification] : ''}</span><div className="reels-quality-list">{quality?.checks.map((check) => <div key={check.key} className={check.passed ? 'is-ok' : 'is-pending'}>{check.passed ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}<div><strong>{check.label}</strong><span>{check.detail}</span></div></div>)}</div><label>Comentário da decisão<textarea className="ds-textarea" value={approvalComment} onChange={(e) => setApprovalComment(e.target.value)} placeholder="Descreva o que precisa mudar ou registre uma observação..." /></label><div className="reels-approval-actions"><button className="ds-btn ds-btn-secondary" onClick={() => decideApproval('changes')} disabled={saving}><RefreshCw size={14} /> Pedir alteração</button><button className="ds-btn ds-btn-secondary reels-danger" onClick={() => decideApproval('reject')} disabled={saving}><X size={14} /> Rejeitar</button><button className="ds-btn ds-btn-primary" onClick={() => decideApproval('approve')} disabled={saving}><Check size={14} /> Aprovar</button></div><div className="reels-approval-actions secondary"><button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => { setTab('editor'); setEditorStep('design'); }}><Pencil size={13} /> Editar</button><button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => duplicateProject(draft)}><Copy size={13} /> Duplicar</button>{draft.export_path && <button className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => downloadPath(draft.export_path ?? '', `${safeFileName(draft.title)}.${draft.export_mime_type?.includes('mp4') ? 'mp4' : 'webm'}`)}><Download size={13} /> Baixar exportado</button>}{draft.status === 'aprovado' && <button className="ds-btn ds-btn-primary ds-btn-sm" onClick={exportProject} disabled={exporting}>{exporting ? `${exportProgress}%` : <><Download size={13} /> Exportar 9:16</>}</button>}</div></div></> : <div className="ds-empty"><BadgeCheck size={30} /><p>Selecione um Reel para revisar.</p></div>}</section><section className="ds-card ds-card-pad reels-approval-history"><div className="ds-section-header"><div><h3 className="ds-section-title">Histórico de decisões</h3><p className="ds-section-sub">Usuário, membro, versão, data e mudança de status.</p></div></div>{approvals.length ? approvals.map((approval) => <div className="reels-history-row" key={approval.id}><span className="reels-feed-avatar"><UserRound size={14} /></span><div><strong>{approval.member_name} · {projects.find((project) => project.id === approval.project_id)?.title ?? 'Projeto arquivado'}</strong><span>{statusLabel(approval.previous_status)} → {statusLabel(approval.new_status)} · Versão {approval.version}</span>{approval.comment && <p>“{approval.comment}”</p>}</div><time>{formatDate(approval.created_at)}</time></div>) : <p className="ds-section-sub">Nenhuma decisão registrada ainda.</p>}</section></div>}

      {tab === 'brand' && <div className="reels-brand-layout"><section className="ds-card ds-card-pad"><div className="reels-section-heading"><div><span className="reels-eyebrow">RESPONSÁVEL PELA IDENTIDADE VISUAL</span><h3>Brand Kit</h3><p>Uma identidade única aplicada automaticamente a todos os seus Reels.</p></div></div><div className="reels-form-grid"><label>Nome da marca<input className="ds-input" value={brand.brand_name} onChange={(e) => setBrand({ ...brand, brand_name: e.target.value })} /></label><label>@Instagram<input className="ds-input" value={brand.instagram_handle} onChange={(e) => setBrand({ ...brand, instagram_handle: e.target.value })} placeholder="@suamarca" /></label><label>Slogan<input className="ds-input" value={brand.slogan} onChange={(e) => setBrand({ ...brand, slogan: e.target.value })} /></label><label>CTA padrão<input className="ds-input" value={brand.default_cta} onChange={(e) => setBrand({ ...brand, default_cta: e.target.value })} /></label><label>Fonte<select className="ds-select" value={brand.font_family} onChange={(e) => setBrand({ ...brand, font_family: e.target.value })}><option>Sora</option><option>Inter</option><option>Arial</option><option>Georgia</option></select></label><label>Posição da marca-d’água<select className="ds-select" value={brand.signature_position} onChange={(e) => setBrand({ ...brand, signature_position: e.target.value as ReelsBrandKit['signature_position'] })}><option value="top-left">Superior esquerdo</option><option value="top-right">Superior direito</option><option value="bottom-left">Inferior esquerdo</option><option value="bottom-right">Inferior direito</option></select></label><label>Cor primária<input className="ds-input reels-color-input" type="color" value={brand.colors.primary} onChange={(e) => setBrand({ ...brand, colors: { ...brand.colors, primary: e.target.value } })} /></label><label>Cor do texto<input className="ds-input reels-color-input" type="color" value={brand.colors.text} onChange={(e) => setBrand({ ...brand, colors: { ...brand.colors, text: e.target.value } })} /></label><label className="is-wide">Texto da assinatura<input className="ds-input" value={brand.signature_text} onChange={(e) => setBrand({ ...brand, signature_text: e.target.value })} placeholder="Ex.: @suamarca · conteúdo autoral" /></label><label>Tamanho ({brand.signature_size}%)<input type="range" min={8} max={50} value={brand.signature_size} onChange={(e) => setBrand({ ...brand, signature_size: Number(e.target.value) })} /></label><label>Transparência ({brand.signature_opacity}%)<input type="range" min={10} max={100} value={brand.signature_opacity} onChange={(e) => setBrand({ ...brand, signature_opacity: Number(e.target.value) })} /></label><label>Margem ({brand.signature_margin}px na exportação)<input type="range" min={12} max={120} value={brand.signature_margin} onChange={(e) => setBrand({ ...brand, signature_margin: Number(e.target.value) })} /></label></div><label className="reels-checkbox"><input type="checkbox" checked={brand.auto_apply} onChange={(e) => setBrand({ ...brand, auto_apply: e.target.checked })} /> Aplicar automaticamente quando um template for selecionado</label><div className="reels-form-actions"><button className="ds-btn ds-btn-primary" onClick={saveBrand} disabled={saving}><Save size={14} /> Salvar Brand Kit</button></div></section><aside className="reels-brand-side"><div className="reels-brand-uploads"><label className="reels-upload"><Upload size={20} /><strong>{brand.logo_path ? 'Substituir logo' : 'Enviar logo'}</strong><span>PNG, JPG ou WebP</span><input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => uploadBrandFile('logo', e.target.files?.[0])} /></label>{brand.logo_path && mediaUrls[brand.logo_path] && <img src={mediaUrls[brand.logo_path]} alt="Logo da marca" />}</div><div className="reels-brand-uploads"><label className="reels-upload"><Upload size={20} /><strong>{brand.signature_path ? 'Substituir assinatura' : 'Enviar assinatura em imagem'}</strong><span>Use fundo transparente para melhor resultado</span><input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => uploadBrandFile('signature', e.target.files?.[0])} /></label>{brand.signature_path && mediaUrls[brand.signature_path] && <img src={mediaUrls[brand.signature_path]} alt="Assinatura da marca" />}</div><div className="reels-brand-note"><ShieldCheck size={17} /><p>A assinatura respeita posição, tamanho, transparência e margem. A revisão alerta quando ela pode cobrir o conteúdo.</p></div></aside></div>}
    </div>
  );
}

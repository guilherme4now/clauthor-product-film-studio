import { isSharedBrandProductPath } from '@/lib/branding/brand-project-media';
import { loadBrandProjectMediaFn } from '@/lib/branding/brand-project-media.functions';
import '@/styles/workspace.css';
import '@/styles/influencer-studio.css';
import '@/styles/video-creation-studio.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createInfluencerDraftSaveQueue } from '@/lib/influencer-draft-save-queue';
import { useServerFn } from '@tanstack/react-start';
import { loadBrandInfluencerIdentityFn, saveBrandInfluencerIdentityFn } from '@/lib/branding/brand-influencer-identity.functions';
import { applyOfficialInfluencer, brandInfluencerProfileSchema, matchesOfficialInfluencer, newBrandInfluencerCampaign, prefillNewCampaignProduct, validateOfficialInfluencer, type BrandInfluencerIdentity } from '@/lib/branding/brand-influencer-identity';
import { ArrowLeft, ArrowRight, Camera, Check, CheckCircle2, Clapperboard, LoaderCircle, Save, Sliders, Trash2, X, Zap } from 'lucide-react';
import type { TeamTemplate } from '@/lib/product-squads-data';
import { supabase } from '@/lib/supabase';
import {
  deleteDraft,
  emptyDraft,
  loadLatestDraft,
  listBrandInfluencerDrafts,
  saveDraft,
  validateInfluencerStep,
  validateProductStep,
  type BrandInfluencerContext,
  type InfluencerAnswers,
  type InfluencerDraft,
  type ProductAnswers,
} from '@/lib/influencer-draft';
import type { InfluencerWorkspaceActivity } from '@/lib/influencer-activity';
import { VIDEO_DURATIONS, type CampaignBrief } from '@/lib/influencer-campaign';
import { AgentWorkspaceLayout } from '@/components/shared/agent-workspace-layout';
import { TimeAuthModal } from './time-auth-modal';
import { InfluencerProductStep } from './influencer-product-step';
import { InfluencerProfileStep } from './influencer-profile-step';
import { InfluencerPlanStep } from './influencer-plan-step';
import { InfluencerImageField, type ImagePreviewStatus } from './influencer-image-field';
import { VideoProgressPanel } from './influencer-video-progress';

type AvatarPreset = {
  id: string;
  name: string;
  tag: string;
  summary: string;
  profile: Partial<InfluencerAnswers>;
};

const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'luna-ugc',
    name: 'Luna',
    tag: 'Natural e próxima',
    summary: '26 anos · natural, fala direta e gancho rápido para Reels/TikTok',
    profile: {
      gender: 'woman',
      name: 'Luna',
      age: '26',
      appearance: 'estilo natural, iluminação suave de estúdio em casa, expressão carismática',
      clothing: 'camiseta neutra minimalista e acessórios discretos',
      personality: 'direta, espontânea, confiante e próxima',
      languageAccent: 'Português do Brasil natural',
      speechStyle: 'frases curtas, ritmo dinâmico e gancho forte nos primeiros 3 segundos',
    },
  },
  {
    id: 'sofia-luxury',
    name: 'Sofia',
    tag: 'Elegante e premium',
    summary: '31 anos · estética clean premium para marcas sofisticadas',
    profile: {
      gender: 'woman',
      name: 'Sofia',
      age: '31',
      appearance: 'estética editorial clean, postura elegante, luz cinematográfica suave',
      clothing: 'alfaiataria minimalista em tons neutros',
      personality: 'sofisticada, segura e persuasiva',
      languageAccent: 'Português do Brasil articulado',
      speechStyle: 'calma, autoridade de marca e foco em valor percebido',
    },
  },
  {
    id: 'lucas-tech',
    name: 'Lucas',
    tag: 'Tecnologia e demonstrações',
    summary: '29 anos · demonstração prática com alta autoridade e prova',
    profile: {
      gender: 'man',
      name: 'Lucas',
      age: '29',
      appearance: 'visual moderno minimalista, fundo de estúdio clean desfocado',
      clothing: 'camiseta preta minimalista ou overshirt neutra',
      personality: 'analítico, autêntico e convincente',
      languageAccent: 'Português do Brasil natural',
      speechStyle: 'objetivo, demonstração clara do produto em mãos e CTA firme',
    },
  },
  {
    id: 'maya-beauty',
    name: 'Maya',
    tag: 'Beleza e bem-estar',
    summary: '24 anos · close-up impecável no produto com alta retenção',
    profile: {
      gender: 'woman',
      name: 'Maya',
      age: '24',
      appearance: 'pele iluminada natural, sorriso leve, enquadramento próximo ao produto',
      clothing: 'look leve em tons claros minimalistas',
      personality: 'acolhedora, envolvente e moderna',
      languageAccent: 'Português do Brasil leve',
      speechStyle: 'storytelling pessoal de descoberta do produto com CTA natural',
    },
  },
];

const COMMERCIAL_STYLES = [
  {
    id: 'ugc-viral',
    label: 'Redes sociais',
    hint: 'Natural e espontâneo',
    style: 'UGC viral vertical 9:16 com gancho forte nos 3 primeiros segundos e cortes dinâmicos',
    template: (name: string, highlight: string) =>
      `Criar um comercial UGC viral em 9:16 apresentando ${name}${highlight ? ` destacando ${highlight}` : ''}, com gancho forte nos primeiros 3 segundos, demonstração real do produto em mãos e chamada clara para ação.`,
  },
  {
    id: 'tv-premium',
    label: 'Comercial premium',
    hint: 'Estética cinematográfica',
    style: 'Comercial cinematográfico minimalista de alta produção com foco no produto real',
    template: (name: string, highlight: string) =>
      `Criar um comercial premium cinematográfico apresentando ${name}${highlight ? ` com foco em ${highlight}` : ''}, estética minimalista, iluminação de estúdio e encerramento memorável.`,
  },
  {
    id: 'review-real',
    label: 'Demonstração',
    hint: 'Mostre como funciona',
    style: 'Review autêntico em primeira pessoa demonstrando o produto na prática',
    template: (name: string, highlight: string) =>
      `Criar um vídeo de review autêntico apresentando ${name}${highlight ? ` explicando ${highlight}` : ''}, mostrando embalagem real, uso prático e motivo claro para comprar agora.`,
  },
  {
    id: 'ads-offer',
    label: 'Anúncio de venda',
    hint: 'Destaque sua oferta',
    style: 'Vídeo-anúncio direto para Meta e TikTok Ads focado em conversão (Dor, Prova e Oferta)',
    template: (name: string, highlight: string) =>
      `Criar um vídeo-anúncio de alta conversão para ${name}${highlight ? ` com destaque para ${highlight}` : ''}, estrutura Dor → Demonstração Real → Oferta e CTA direto.`,
  },
] as const;

interface Props {
  team: TeamTemplate;
  onClose: () => void;
  variant?: 'modal' | 'workspace';
  embedded?: boolean;
  onCreditsChange?: (credits: number) => void;
  onWorkspaceActivityChange?: (activity: InfluencerWorkspaceActivity) => void;
  onStepChange?: (step: number) => void;
  onUseSavedBrand?: () => void;
  brandContext?: BrandInfluencerContext;
}

type Phase = 'loading' | 'gate' | 'editing' | 'saved' | 'error';

const STEP_LABELS = ['Produto', 'Apresentador e estilo', 'Roteiro e vídeo'];

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Algo deu errado. Tente novamente.';
}

export function InfluencerWizard({ team, onClose, variant = 'modal', embedded = false, onCreditsChange, onWorkspaceActivityChange, onStepChange, brandContext, onUseSavedBrand }: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [draft, setDraft] = useState<InfluencerDraft>(() => emptyDraft(brandContext));
  const loadIdentity = useServerFn(loadBrandInfluencerIdentityFn);
  const loadBrandMedia = useServerFn(loadBrandProjectMediaFn);
  const [loadingProduct, setLoadingProduct] = useState(false);
  const productLoadLock = useRef(false);
  async function useBrandProduct() {
    if (!brandContext || productLoadLock.current || busy) return;
    productLoadLock.current = true;
    setLoadingProduct(true);
    setErrors([]);
    try {
      const media = await loadBrandMedia({ data: { projectId: brandContext.projectId } });
      if (!media.product) { setErrors(['Cadastre uma foto de produto em Minha marca antes de reutilizá-la.']); return; }
      setDraft(current => ({ ...current, productImagePath: media.product!.storagePath }));
    } catch { setErrors(['Não foi possível recuperar a foto da marca.']); }
    finally { productLoadLock.current = false; setLoadingProduct(false); }
  }
  const saveIdentity = useServerFn(saveBrandInfluencerIdentityFn);
  const [officialIdentity, setOfficialIdentity] = useState<BrandInfluencerIdentity | null>(null);
  const [brandDrafts, setBrandDrafts] = useState<InfluencerDraft[]>([]);
  const [historyError, setHistoryError] = useState(false);
  const identityAction = useRef(false);
  const identityMatches = officialIdentity ? matchesOfficialInfluencer(draft, officialIdentity) : false;
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mode, setMode] = useState<'express' | 'custom'>(brandContext ? 'custom' : 'express');
  const [expressStep, setExpressStep] = useState<1 | 2>(1);
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(AVATAR_PRESETS[0].id);
  const [useOwnFace, setUseOwnFace] = useState(false);
  const [avatarEdits, setAvatarEdits] = useState<Record<string, Partial<InfluencerAnswers>>>({});
  const [editingAvatar, setEditingAvatar] = useState(false);
  const avatarProfile = (id: string): Partial<InfluencerAnswers> => {
    const base = AVATAR_PRESETS.find((a) => a.id === id) ?? AVATAR_PRESETS[0];
    return { ...base.profile, ...(avatarEdits[id] ?? {}) };
  };
  const editAvatar = (patch: Partial<InfluencerAnswers>) =>
    setAvatarEdits((prev) => ({ ...prev, [selectedAvatarId]: { ...(prev[selectedAvatarId] ?? {}), ...patch } }));
  const [selectedStyleId, setSelectedStyleId] = useState<string>(COMMERCIAL_STYLES[0].id);
  const [prefillBrief, setPrefillBrief] = useState<CampaignBrief | null>(null);
  const [productPreviewStatus, setProductPreviewStatus] = useState<ImagePreviewStatus>('empty');
  const [facePreviewStatus, setFacePreviewStatus] = useState<ImagePreviewStatus>('empty');
  const [videoDirection, setVideoDirection] = useState('');
  const saveOwner = useRef<string | null>(null);
  const saveQueue = useRef(createInfluencerDraftSaveQueue(saveDraft));
  const initialSaveBaseline = useRef(true);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const [saveStatus, setSaveStatus] = useState<'idle'|'saving'|'saved'|'error'>('idle');
  const snapshotFor = (value: InfluencerDraft): InfluencerDraft => brandContext ? value : ({
    ...value, product: { ...value.product, ugcSetup: {
      mode, expressStep, avatarId: selectedAvatarId, useOwnFace, avatarEdits,
      styleId: selectedStyleId, videoDirection,
    } },
  });
  const snapshot = snapshotFor(draft);
  const latestSnapshot = useRef(snapshot);
  latestSnapshot.current = snapshot;
  const signature = saveQueue.current.signature(snapshot);
  const clearAutosave = () => { if (autosaveTimer.current) clearTimeout(autosaveTimer.current); autosaveTimer.current = null; };
  const flushAutosave = async () => {
    clearAutosave();
    const queue = saveQueue.current, next = latestSnapshot.current;
    if (initialSaveBaseline.current || queue.lastSaved === queue.signature(next)) return true;
    if (mounted.current) setSaveStatus('saving');
    try {
      const saved = await queue.enqueue(next);
      if (mounted.current && saveQueue.current === queue) {
        setDraft(current => current.id ? current : {...current,id:saved.id});
        if (brandContext) setBrandDrafts(previous => [saved,...previous.filter(item=>item.id!==saved.id)].slice(0,20));
        setSaveStatus(queue.signature(latestSnapshot.current)===queue.lastSaved?'saved':'idle');
      }
      return true;
    } catch {
      if (mounted.current && saveQueue.current === queue) setSaveStatus('error');
      return false;
    }
  };
  const resetSaveScope = (id: string | null) => {
    clearAutosave();
    const owner=saveOwner.current;
    saveQueue.current = createInfluencerDraftSaveQueue(value=>owner ? saveDraft(value,owner) : Promise.reject(new Error('Entre para salvar o rascunho.')),id);
    initialSaveBaseline.current = true;
    setSaveStatus('idle');
  };
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; void flushAutosave(); };
    // The refs retain the latest draft and write queue, also when the window closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (phase !== 'editing' || busy) return;
    if (initialSaveBaseline.current) {
      initialSaveBaseline.current = false;
      saveQueue.current.baseline(latestSnapshot.current);
      return;
    }
    if (busy || saveQueue.current.lastSaved === signature) return;
    clearAutosave();
    autosaveTimer.current = setTimeout(() => { void flushAutosave(); }, 650);
    return clearAutosave;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, signature,busy]);
  const expressAction = useRef(false);
  const [activity, setActivity] = useState<InfluencerWorkspaceActivity>({ state: 'idle', activeStep: 0, request: '' });
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const focusMissingField = () => {
    requestAnimationFrame(() => {
      const root = bodyRef.current;
      if (!root) return;
      const emptyField = Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type="file"]):not([type="hidden"]), textarea')).find(
        (el) => !el.closest('[hidden]') && el.type !== 'checkbox' && !el.value.trim(),
      );
      if (emptyField) {
        emptyField.scrollIntoView({ behavior: 'smooth', block: 'center' });
        emptyField.focus();
        emptyField.classList.add('infl-field-highlight');
        setTimeout(() => emptyField.classList.remove('infl-field-highlight'), 2200);
        return;
      }
      root.querySelector('.time-exec-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const Icon = team.icon;
  const step = draft.currentStep;
  const isWorkspace = variant === 'workspace';

  const loadEditor = async () => {
    setPhase('loading');
    setErrors([]);
    setMessage('');
    try {
      const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.user.id) throw new Error('Entre na sua conta para abrir o rascunho.');
      saveOwner.current=sessionData.session.user.id;
      const [existing, official] = await Promise.all([
        loadLatestDraft(brandContext?.projectId),
        brandContext ? loadIdentity({ data: { projectId: brandContext.projectId } }) : Promise.resolve(null),
      ]);
      setOfficialIdentity(official);
      let latestDraft = existing ?? (brandContext && official ? newBrandInfluencerCampaign(brandContext, official) : emptyDraft(brandContext));
      if (brandContext && !existing) {
        try { latestDraft = prefillNewCampaignProduct(latestDraft, await loadBrandMedia({ data: { projectId: brandContext.projectId } })); }
        catch { /* optional asset: manual upload and explicit retry remain available */ }
      }
      resetSaveScope(latestDraft.id);
      setDraft(latestDraft);
      if (!brandContext && existing) {
        setMode(existing.currentStep === 2 || (existing.currentStep === 3 && !existing.product.expressBrief) ? 'custom' : 'express');
        setUseOwnFace(Boolean(existing.referenceImagePath));
        const preset = AVATAR_PRESETS.find(a => a.name === existing.influencer.name) ?? AVATAR_PRESETS[0];
        setSelectedAvatarId(preset.id);
        if (existing.influencer.name) setAvatarEdits({ [preset.id]: existing.influencer });
        const savedStyle = COMMERCIAL_STYLES.find(style => style.style === existing.product.expressBrief?.style);
        if (savedStyle) setSelectedStyleId(savedStyle.id);
        const setup = existing.product.ugcSetup;
        if (setup) {
          setMode(setup.mode === 'custom' ? 'custom' : 'express');
          setExpressStep(setup.expressStep === 2 ? 2 : 1);
          if (AVATAR_PRESETS.some(a=>a.id===setup.avatarId)) setSelectedAvatarId(setup.avatarId);
          if (COMMERCIAL_STYLES.some(a=>a.id===setup.styleId)) setSelectedStyleId(setup.styleId);
          setUseOwnFace(Boolean(setup.useOwnFace));
          setAvatarEdits(setup.avatarEdits ?? {});
          setVideoDirection(setup.videoDirection ?? '');
        }
        if (!setup && existing.product.expressBrief?.description.startsWith(`Apresente ${existing.product.name}. `)) {
          setVideoDirection(existing.product.expressBrief.description.slice(`Apresente ${existing.product.name}. `.length));
        }
      }
      setPhase('editing');
      if (brandContext) {
        try { setBrandDrafts(await listBrandInfluencerDrafts(brandContext.projectId)); setHistoryError(false); }
        catch { setHistoryError(true); }
      }
    } catch (err) {
      setMessage(errorText(err));
      setPhase('error');
    }
  };

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) { setMessage('Não foi possível verificar sua sessão. Tente novamente.'); setPhase('error'); return; }
      if (data.session) void loadEditor();
      else setPhase('gate');
    }).catch(() => { if (active) { setMessage('Não foi possível verificar sua sessão. Tente novamente.'); setPhase('error'); } });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase === 'editing') onStepChange?.(step===3?3:mode==='express'?expressStep:step);
  }, [phase, step, mode, expressStep, onStepChange]);

  useEffect(() => {
    if (!isWorkspace) return;
    const next: InfluencerWorkspaceActivity = {
      state: 'idle',
      activeStep: Math.max(0, step - 1),
      request: draft.product.name ? `Criar um vídeo para ${draft.product.name}` : 'Criar um vídeo UGC',
    };
    setActivity(next);
    // Returning to the product stage must clear the prior campaign's live
    // player status. Step 3 owns its independent server-driven activity.
    if (step < 3) onWorkspaceActivityChange?.(next);
  }, [isWorkspace, step, draft.product.name, onWorkspaceActivityChange]);

  useEffect(() => {
    if (isWorkspace) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [isWorkspace, onClose]);

  const handleActivityChange = useCallback((next: InfluencerWorkspaceActivity) => {
    setActivity(next);
    onWorkspaceActivityChange?.(next);
  }, [onWorkspaceActivityChange]);
  const updateProduct = (product: ProductAnswers) => setDraft((d) => ({ ...d, product }));
  const updateInfluencer = (influencer: InfluencerAnswers) => setDraft((d) => ({ ...d, influencer }));

  const persist = async (next: InfluencerDraft): Promise<InfluencerDraft | null> => {
    setBusy(true);
    setMessage('');
    try {
      clearAutosave();
      const queue=saveQueue.current;
      const saved = await queue.enqueue(snapshotFor(next));
      if (saveQueue.current !== queue) return null;
      setDraft(saved);
      setSaveStatus('saved');
      if (brandContext) setBrandDrafts(previous => [saved, ...previous.filter(item=>item.id!==saved.id)].slice(0,20));
      return saved;
    } catch (err) {
      setMessage(errorText(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async () => {
    const saved = await persist(draft);
    if (saved) setMessage('Rascunho salvo.');
  };

  const handleSaveOfficial = async () => {
    if (!brandContext || identityAction.current || busy) return;
    const problems = validateOfficialInfluencer(draft.influencer, draft.referenceImagePath);
    setErrors(problems);
    if (problems.length || !draft.referenceImagePath) { focusMissingField(); return; }
    identityAction.current = true;
    setBusy(true);
    try {
      const identity = await saveIdentity({ data: {
        projectId: brandContext.projectId,
        profile: brandInfluencerProfileSchema.parse(draft.influencer),
        referencePath: draft.referenceImagePath,
      } });
      setOfficialIdentity(identity);
      const next = applyOfficialInfluencer(draft, identity);
      setDraft(next);
      const saved = await persist(next);
      if (saved) setMessage('Identidade oficial salva neste projeto.');
    } catch (err) { setMessage(errorText(err)); }
    finally { identityAction.current = false; setBusy(false); }
  };

  const handleNewBrandCampaign = async () => {
    if (!brandContext || !officialIdentity || identityAction.current || busy) return;
    if (step < 3 && !window.confirm('Iniciar outro rascunho? O rascunho anterior não será apagado, mas as alterações ainda não salvas serão descartadas.')) return;
    identityAction.current = true;
    try {
      if (!await flushAutosave()) { setMessage('Não foi possível salvar a campanha atual. Tente novamente.'); return; }
      let next = newBrandInfluencerCampaign(brandContext, officialIdentity);
      setBusy(true);
      try { next = prefillNewCampaignProduct(next, await loadBrandMedia({ data: { projectId: brandContext.projectId } })); }
      catch { /* allow a new draft without a photo if the shared asset is unavailable */ }
      resetSaveScope(null);
      const saved = await persist(next);
      if (saved) { setErrors([]); setPrefillBrief(null); setMessage('Nova campanha · identidade oficial preservada.'); }
    } finally { identityAction.current = false; setBusy(false); }
  };

  const handleNext = async () => {
    if (step === 1) {
      const problems = validateProductStep(draft.product, Boolean(draft.productImagePath));
      setErrors(problems);
      if (problems.length > 0) { focusMissingField(); return; }
      const saved = await persist({ ...draft, currentStep: 2 });
      if (saved) setErrors([]);
      return;
    }

    const problems = validateInfluencerStep(draft.influencer, !!draft.referenceImagePath);
    if (brandContext && !identityMatches) problems.push('Salve ou restaure a identidade oficial da marca antes de preparar o roteiro.');
    setErrors(problems);
    if (problems.length > 0) { focusMissingField(); return; }
    const saved = await persist({ ...draft, currentStep: 3 });
    if (saved) setErrors([]);
  };

  const navigateExpress = (next: 1 | 2) => {
    setExpressStep(next);
    setErrors([]);
    requestAnimationFrame(() => {
      const heading = bodyRef.current?.querySelector<HTMLElement>(next === 1 ? '#ugc-product-heading' : '#ugc-presenter-heading');
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: 'nearest' });
    });
  };

  const goToPresenter = () => {
    const problems: string[] = [];
    if (!draft.productImagePath) problems.push('Envie uma foto real do produto.');
    else if (productPreviewStatus !== 'ready') problems.push('Aguarde a prévia da foto ou tente enviá-la novamente.');
    if (!draft.product.name.trim()) problems.push('Informe o nome do produto.');
    setErrors(problems);
    if (problems.length) { focusMissingField(); return; }
    navigateExpress(2);
  };

  const handleExpressLaunch = async () => {
    if (busy || expressAction.current) return;
    const problems: string[] = [];
    if (!draft.productImagePath) problems.push('Envie uma foto real do produto.');
    else if (productPreviewStatus !== 'ready') problems.push('Aguarde a prévia da foto ou tente enviá-la novamente.');
    if (!draft.product.name.trim()) problems.push('Informe o nome do produto.');
    if (useOwnFace && (!draft.referenceImagePath || facePreviewStatus !== 'ready')) problems.push('Envie uma foto nítida do rosto e aguarde a prévia.');
    const influencer = {
      ...draft.influencer,
      ...(useOwnFace ? {} : avatarProfile(selectedAvatarId)),
      aiNoticeAccepted: draft.influencer.aiNoticeAccepted,
      realPersonAuthorized: useOwnFace ? draft.influencer.realPersonAuthorized : false,
    };
    problems.push(...validateInfluencerStep(influencer, useOwnFace && !!draft.referenceImagePath));
    setErrors(problems);
    if (problems.length) { focusMissingField(); return; }

    const stylePreset = COMMERCIAL_STYLES.find(s => s.id === selectedStyleId) ?? COMMERCIAL_STYLES[0];
    const productName = draft.product.name.trim();
    const productDesc = draft.product.description.trim() || productName;
    const brief: CampaignBrief = {
      description: videoDirection.trim()
        ? `Apresente ${productName}. ${videoDirection.trim()}`.slice(0, 1000)
        : stylePreset.template(productName, draft.product.description.trim()).slice(0, 1000),
      format: 'vertical',
      durationSeconds: VIDEO_DURATIONS[0],
      style: stylePreset.style,
    };
    expressAction.current = true;
    setPrefillBrief(draft.product.reviewBrief ?? brief);
    try {
      const saved = await persist({
        ...draft, currentStep: 3,
        product: { ...draft.product, name: productName, description: productDesc, confirmed: true, expressBrief: brief },
        influencer,
        referenceImagePath: useOwnFace ? draft.referenceImagePath : null,
      });
      if (saved) setErrors([]);
      else setPrefillBrief(null);
    } finally { expressAction.current = false; }
  };

  const handleBack = () => {
    setErrors([]);
    setMessage('');
    setPrefillBrief(null);
    if (mode === 'express') setExpressStep(1);
    setDraft((d) => ({ ...d, currentStep: step === 3 ? (mode === 'express' ? 1 : 2) : 1 }));
  };

  const handleDelete = async () => {
    setBusy(true);
    setMessage('');
    try {
      clearAutosave();
      const queue = saveQueue.current;
      await queue.drain();
      await deleteDraft({...draft,id:queue.id ?? draft.id});
      resetSaveScope(null);
      setDraft(emptyDraft(brandContext));
      setExpressStep(1);
      setPrefillBrief(null); setVideoDirection(''); setAvatarEdits({}); setUseOwnFace(false);
      setSelectedAvatarId(AVATAR_PRESETS[0].id); setSelectedStyleId(COMMERCIAL_STYLES[0].id);
      setErrors([]);
      setConfirmDelete(false);
      setMessage('Rascunho apagado.');
      setPhase('editing');
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const renderStepper = () => (
    <ol className="infl-stepper" aria-label="Etapas do assistente">
      {STEP_LABELS.map((label, index) => {
        const number = index + 1;
        const state = number < step ? 'done' : number === step ? 'current' : '';
        return (
          <li key={label} className={`infl-stepper-item ${state}`} aria-current={number === step ? 'step' : undefined}>
            <span className="infl-stepper-dot">{number < step ? <CheckCircle2 size={14} /> : number}</span>
            <span className="infl-stepper-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );

  const renderErrors = () => errors.length > 0 && (
    <div className="time-exec-error" role="alert">
      {errors.map((problem) => <p key={problem}>{problem}</p>)}
    </div>
  );

  const startNewVideo = async () => {
            if (!window.confirm('Criar outro vídeo? O projeto salvo anterior será preservado.')) return;
            if (!await flushAutosave()) { setMessage('Não foi possível salvar a campanha atual. Tente novamente.'); return; }
            resetSaveScope(null);
            setDraft(emptyDraft()); setMode('express'); setExpressStep(1); setSelectedAvatarId(AVATAR_PRESETS[0].id);
            setUseOwnFace(false); setAvatarEdits({}); setEditingAvatar(false); setSelectedStyleId(COMMERCIAL_STYLES[0].id);
            setVideoDirection(''); setPrefillBrief(null); setErrors([]); setMessage('');
            };

  const renderBody = () => {
    if (phase === 'loading') {
      return (
        <div className="infl-state">
          <LoaderCircle size={22} className="auth-spinner" style={{ color: team.accent }} />
          <p>Carregando seu rascunho...</p>
        </div>
      );
    }

    if (phase === 'error') {
      return (
        <div className="infl-state">
          <p>{message || 'Não foi possível carregar seu rascunho.'}</p>
          <button className="btn-primary" onClick={() => void loadEditor()}>Tentar novamente</button>
        </div>
      );
    }

    return (
      <div ref={bodyRef} aria-busy={busy} inert={busy || undefined} className={step === 3 ? "infl-stage-review" : "infl-stage-setup"}>
        {brandContext && (
          <div className="infl-saved-box">
            <div className="infl-saved-head">
              <div>
                <strong>{officialIdentity ? `Influencer oficial: ${officialIdentity.profile.name}` : 'Influencer exclusiva da marca'}</strong>
                <p style={{fontSize:11,opacity:.8}}>{officialIdentity ? 'Reutilize a referência visual e o perfil nas próximas campanhas.' : 'Defina a identidade no passo Influencer antes de preparar o roteiro.'}</p>
              </div>
              {officialIdentity && draft.id && <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={busy} onClick={() => void handleNewBrandCampaign()}>Nova campanha</button>}
            </div>
            {brandDrafts.length > 1 && (
              <label className="time-exec-label">
                <span>Campanhas da marca</span>
                <select value={draft.id ?? ''} disabled={busy} onChange={async event => {
                  const selected = brandDrafts.find(item=>item.id===event.target.value);
                  if (!selected || selected.id===draft.id) return;
                  if (step < 3 && !window.confirm('Abrir outro rascunho? Alterações ainda não salvas serão descartadas.')) return;
                  if (!await flushAutosave()) { setMessage('Não foi possível salvar a campanha atual. Tente novamente.'); return; }
                  resetSaveScope(selected.id);
                  setDraft(selected); setPrefillBrief(null); setErrors([]); setMessage('');
                }}>
                  {!draft.id && <option value="">Rascunho novo</option>}
                  {brandDrafts.map(item=><option key={item.id} value={item.id ?? ''}>{item.product.name || 'Campanha sem produto'} · {item.currentStep === 3 ? 'Roteiro e vídeo' : 'Rascunho'}</option>)}
                </select>
              </label>
            )}
            {historyError && <p role="status" style={{fontSize:11}}>Histórico temporariamente indisponível. <button type="button" className="btn-ghost" onClick={async()=>{
              try { setBrandDrafts(await listBrandInfluencerDrafts(brandContext.projectId)); setHistoryError(false); } catch { setHistoryError(true); }
            }}>Tentar novamente</button></p>}
          </div>
        )}
        {!isWorkspace && !brandContext && step === 3 && activity.video?.state !== 'generating' && <button type="button" className="btn-ghost infl-new-video" disabled={busy} onClick={startNewVideo}>Novo vídeo</button>}
        {!brandContext && step < 3 && (
          <div className="infl-mode-switch" role="tablist" aria-label="Modo de criação">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'express'}
              className={`infl-mode-tab${mode === 'express' ? ' is-active' : ''}`}
              onClick={() => { setMode('express'); setExpressStep(1); setErrors([]); }}
            >
              <Zap size={13} /> Criação rápida
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'custom'}
              className={`infl-mode-tab${mode === 'custom' ? ' is-active' : ''}`}
              onClick={() => { setMode('custom'); setErrors([]); }}
            >
              <Sliders size={13} /> Personalizar
            </button>
          </div>
        )}

        {mode === 'custom' && step < 3 && renderStepper()}
        {renderErrors()}
        <div className="infl-autosave" role="status">
          {saveStatus==='saving'?'Salvando rascunho…':saveStatus==='saved'?'Rascunho salvo':saveStatus==='error'?<>Não foi possível salvar. <button type="button" className="infl-link-btn" onClick={()=>void flushAutosave()}>Tentar novamente</button></>:'Salvamento automático'}
        </div>
        {brandContext && step === 1 && <div className="flex flex-wrap items-center gap-2">
          {draft.productImagePath && isSharedBrandProductPath(draft.productImagePath) && <span className="flex items-center gap-1.5 text-xs text-white/75"><CheckCircle2 size={15} className="text-emerald-400" /> Foto da marca vinculada</span>}
          <button type="button" className="btn-ghost" disabled={loadingProduct || busy} onClick={() => void useBrandProduct()}>{loadingProduct ? 'Buscando foto…' : draft.productImagePath && isSharedBrandProductPath(draft.productImagePath) ? 'Atualizar foto da marca' : 'Usar foto do produto da minha marca'}</button>
        </div>}

        {isWorkspace && step === 3 && <ol className="video-studio-steps infl-review-steps" aria-label="Etapas da criação UGC">
          <li className="is-done"><span><Check size={13}/></span>Produto</li>
          <li className="is-done"><span><Check size={13}/></span>Apresentador e estilo</li>
          <li className="is-current" aria-current="step"><span>3</span>Roteiro e vídeo</li>
        </ol>}
        {step === 3 ? (
          <InfluencerPlanStep
            key={draft.id ?? 'new'}
            draftId={draft.id ?? ''}
            productName={draft.product.name}
            accent={team.accent}
            onBack={handleBack}
            onFinish={onClose}
            hasProductImage={Boolean(draft.productImagePath)}
            chatMode={isWorkspace}
            onActivityChange={handleActivityChange}
            onCreditsChange={onCreditsChange}
            prefillBrief={prefillBrief}
            savedBrief={draft.product.reviewBrief ?? draft.product.expressBrief ?? null}
            pendingReview={Boolean(draft.product.reviewBrief)}
            onBriefChange={brief=>setDraft(current=>({...current,product:{...current.product,reviewBrief:brief}}))}
            onSaveReview={flushAutosave}
            productRepairOnly={Boolean(brandContext)}
            onReplaceReference={async (kind, path) => {
              if (kind === 'reference' && (brandContext || !draft.influencer.realPersonAuthorized)) return false;
              const saved = await persist({...draft, currentStep:3, ...(kind === 'product' ? {productImagePath:path} : {referenceImagePath:path})});
              return Boolean(saved);
            }}
            onRepairSetup={(brief) => { setPrefillBrief(brief); setDraft(current => ({...current,currentStep:1})); setErrors([]); }}
          />
        ) : mode === 'express' ? (
          <div className="infl-express infl-express-v2 infl-guided-studio">
            <ol className="video-studio-steps" aria-label="Etapas da criação UGC">
              {STEP_LABELS.map((label, i) => <li key={label} aria-current={i + 1 === expressStep ? 'step' : undefined} className={i + 1 === expressStep ? 'is-current' : i + 1 < expressStep ? 'is-done' : ''}>
                <span>{i + 1 < expressStep ? <Check size={13} /> : i + 1}</span>{label}
              </li>)}
            </ol>
            <div className="infl-setup-grid">
            <div className="infl-express-section infl-setup-product" hidden={expressStep !== 1}>
              <div className="video-studio-heading"><h3 id="ugc-product-heading" tabIndex={-1}>O que vamos apresentar?</h3><p>Adicione sua foto e o nome do produto.</p></div>
              <div className="infl-product-grid">
              <InfluencerImageField
                kind="product"
                label="Foto real do produto"
                hint="JPG, PNG ou WebP · até 10 MB"
                path={draft.productImagePath}
                onStatusChange={setProductPreviewStatus}
                onChange={(path) => setDraft((d) => ({ ...d, productImagePath: path }))}
                required
              />
              <div className="infl-express-inputs">
                <label className="time-exec-label">
                  <span>Nome do produto</span>
                  <input
                    type="text"
                    value={draft.product.name}
                    onChange={(e) => updateProduct({ ...draft.product, name: e.target.value })}
                    placeholder="Ex.: Perfume 100 ml"
                    maxLength={120}
                  />
                </label>
                <label className="time-exec-label">
                  <span>Diferencial ou oferta <small style={{ opacity: 0.6 }}>(opcional)</small></span>
                  <input
                    type="text"
                    value={draft.product.description}
                    onChange={(e) => updateProduct({ ...draft.product, description: e.target.value })}
                    placeholder="Ex.: Fragrância floral"
                    maxLength={300}
                  />
                </label>
              </div>
              </div>
            </div>

            <div className="infl-express-section infl-setup-presenter" hidden={expressStep !== 2}>
              <div className="infl-express-head">
                <div>
                  <h3 id="ugc-presenter-heading" tabIndex={-1}>Quem apresenta seu produto?</h3><p className="infl-presenter-help">Escolha um estilo de criador ou use seu próprio rosto autorizado.</p>
                </div>
                <button
                  type="button"
                  className={`infl-ownface-toggle${useOwnFace ? ' is-active' : ''}`}
                  onClick={() => setUseOwnFace((v) => !v)}
                >
                  <Camera size={13} /> {useOwnFace ? 'Usando meu rosto' : 'Usar meu rosto'}
                </button>
              </div>

              {!useOwnFace ? (
                <div className="infl-avatar-grid" role="radiogroup" aria-label="Avatares prontos">
                  {AVATAR_PRESETS.map((avatar) => {
                    const active = selectedAvatarId === avatar.id;
                    const p = avatarProfile(avatar.id);
                    const edited = Boolean(avatarEdits[avatar.id]);
                    return (
                      <button
                        key={avatar.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        tabIndex={active ? 0 : -1}
                        onKeyDown={event => {
                          const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
                          if (!keys.includes(event.key)) return;
                          event.preventDefault();
                          const index = AVATAR_PRESETS.findIndex(item => item.id === avatar.id);
                          const next = (index + (keys.indexOf(event.key) < 2 ? 1 : -1) + AVATAR_PRESETS.length) % AVATAR_PRESETS.length;
                          setSelectedAvatarId(AVATAR_PRESETS[next].id);
                          (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
                        }}
                        className={`infl-avatar-card${active ? ' is-active' : ''}`}
                        onClick={() => setSelectedAvatarId(avatar.id)}
                      >
                        <div className="infl-avatar-portrait" data-avatar={avatar.id} aria-hidden="true">
                          <img src="/images/influencer/avatar-directions.webp" alt="" draggable={false} decoding="async" className="infl-avatar-image"/>
                          {active && <span className="infl-avatar-check"><Check size={14} /></span>}
                        </div>
                        <div className="infl-avatar-caption">
                          <strong>{p.name || avatar.name}</strong>
                          <span>{edited ? 'Personalizada' : avatar.tag}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {!useOwnFace && <p className="infl-portrait-note">Prévia de estilo, não uma identidade fixa.</p>}
              {!useOwnFace ? (
                <div className={`infl-avatar-editor${editingAvatar ? ' is-open' : ''}`}>
                  <div className="infl-avatar-editor-bar">
                    <span><strong>{avatarProfile(selectedAvatarId).name}</strong> selecionado(a)</span>
                    <div className="infl-avatar-editor-actions">
                      {avatarEdits[selectedAvatarId] && (
                        <button type="button" className="infl-link-btn" onClick={() => setAvatarEdits((prev) => { const n = { ...prev }; delete n[selectedAvatarId]; return n; })}>
                          Restaurar original
                        </button>
                      )}
                      <button type="button" className="infl-ownface-toggle" aria-expanded={editingAvatar} onClick={() => setEditingAvatar((v) => !v)}>
                        <Sliders size={13} /> {editingAvatar ? 'Fechar edição' : 'Editar avatar'}
                      </button>
                    </div>
                  </div>
                  {editingAvatar && (() => {
                    const p = avatarProfile(selectedAvatarId);
                    return (
                      <div className="infl-avatar-form">
                        <label>Nome<input value={p.name ?? ''} maxLength={40} onChange={(e) => editAvatar({ name: e.target.value })} /></label>
                        <label>Idade<input inputMode="numeric" value={p.age ?? ''} maxLength={3} onChange={(e) => editAvatar({ age: e.target.value.replace(/\D/g, '') })} /></label>
                        <label>Gênero
                          <select value={p.gender ?? 'auto'} onChange={(e) => editAvatar({ gender: e.target.value as InfluencerAnswers['gender'] })}>
                            <option value="woman">Mulher</option>
                            <option value="man">Homem</option>
                            <option value="auto">Deixar a IA escolher</option>
                          </select>
                        </label>
                        <label className="is-wide">Aparência<textarea rows={2} value={p.appearance ?? ''} onChange={(e) => editAvatar({ appearance: e.target.value })} /></label>
                        <label className="is-wide">Roupa<input value={p.clothing ?? ''} onChange={(e) => editAvatar({ clothing: e.target.value })} /></label>
                        <label className="is-wide">Personalidade<input value={p.personality ?? ''} onChange={(e) => editAvatar({ personality: e.target.value })} /></label>
                        <label className="is-wide">Jeito de falar<input value={p.speechStyle ?? ''} onChange={(e) => editAvatar({ speechStyle: e.target.value })} /></label>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="infl-ownface-box">
                  <InfluencerImageField
                    kind="reference"
                    label="Foto do seu rosto"
                    hint="Envie uma foto nítida de frente · PNG, JPG ou WebP"
                    path={draft.referenceImagePath}
                    onStatusChange={setFacePreviewStatus}
                    required
                    onChange={(path) => setDraft(d => ({
                      ...d, referenceImagePath: path,
                      influencer: { ...d.influencer, realPersonAuthorized: false },
                    }))}
                  />
                  {draft.referenceImagePath && (
                    <label className="infl-check">
                      <input
                        type="checkbox"
                        checked={draft.influencer.realPersonAuthorized}
                        onChange={(e) => updateInfluencer({ ...draft.influencer, realPersonAuthorized: e.target.checked })}
                      />
                      <span>Confirmo que tenho autorização para usar este rosto no comercial gerado por IA.</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            </div>

            <div className="infl-express-section infl-guided-direction" hidden={expressStep !== 2}>
              <div className="video-studio-heading"><h4>Como será a apresentação?</h4><p>Escolha o ritmo e a intenção do vídeo.</p></div>
              <div className="infl-style-pills" role="radiogroup" aria-label="Estilo do comercial">
                {COMMERCIAL_STYLES.map((style, index) => (
                  <button
                    key={style.id}
                    type="button"
                    role="radio"
                    aria-checked={selectedStyleId === style.id}
                    tabIndex={selectedStyleId===style.id?0:-1}
                    onKeyDown={event=>{
                      const keys=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'];const key=keys.indexOf(event.key);if(key<0)return;
                      event.preventDefault();
                      const next=(index+(key<2?1:-1)+COMMERCIAL_STYLES.length)%COMMERCIAL_STYLES.length;
                      setSelectedStyleId(COMMERCIAL_STYLES[next].id);
                      (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
                    }}
                    className={`infl-style-pill${selectedStyleId === style.id ? ' is-active' : ''}`}
                    onClick={() => setSelectedStyleId(style.id)}
                  >
                    <Clapperboard size={17} />
                    <span><strong>{style.label}</strong><small>{style.hint}</small></span>{selectedStyleId === style.id && <Check size={15} className="infl-style-check" />}
                  </button>
                ))}
              </div>
              <details className="infl-advanced"><summary>Direção personalizada <span>opcional</span></summary>
                <div className="infl-advanced-body"><label className="time-exec-label">
                  <span>Como deve ser o vídeo?</span>
                  <textarea rows={2} value={videoDirection} maxLength={750} onChange={(e) => setVideoDirection(e.target.value)}
                    placeholder="Ex.: Mostre o perfume em casa, com luz natural e uma fala descontraída." />
                </label></div>
              </details>
            </div>

            <div className="infl-express-footer ugc-sticky-actions" hidden={expressStep !== 1}>
              <div className="video-studio-action-row">
                <button type="button" className="btn-primary infl-express-cta" onClick={goToPresenter} disabled={busy}>Continuar <ArrowRight size={16}/></button>
              </div>
            </div>
            <div className="infl-express-footer" hidden={expressStep !== 2}>
              <label className="infl-check infl-express-consent">
                <input type="checkbox" checked={draft.influencer.aiNoticeAccepted} onChange={(e) => updateInfluencer({ ...draft.influencer, aiNoticeAccepted: e.target.checked })} />
                <span>Confirmo as informações do produto e entendo que o conteúdo será gerado por IA.</span>
              </label>
            </div>
            <div className="infl-express-footer ugc-sticky-actions" hidden={expressStep !== 2}>
              <div className="video-studio-action-row">
              <button type="button" className="btn-ghost video-studio-back" onClick={() => navigateExpress(1)} disabled={busy}><ArrowLeft size={15}/> Produto</button>
              <button
                type="button"
                className={`btn-primary infl-express-cta${productPreviewStatus === 'ready' && draft.product.name.trim() && draft.influencer.aiNoticeAccepted ? ' is-ready-led' : ''}`}
                onClick={handleExpressLaunch}
                disabled={busy}
              >
                {busy ? (
                  <>
                    <LoaderCircle size={16} className="ms-spinner" /> Salvando rascunho…
                  </>
                ) : (
                  <>
                    <Zap size={16} /> Revisar roteiro e custo <ArrowRight size={15} />
                  </>
                )}
              </button>
              </div>
              <p className="infl-express-note">O vídeo só será gerado depois da sua aprovação.</p>
            </div>
          </div>
        ) : step === 1 ? (
          <InfluencerProductStep
            value={draft.product}
            imagePath={draft.productImagePath}
            onChange={updateProduct}
            onImageChange={(path) => {
              setDraft((d) => ({ ...d, productImagePath: path }));
              if (path) {
                requestAnimationFrame(() => {
                  const target = bodyRef.current?.querySelector<HTMLElement>('.infl-actions, input[type="text"], textarea');
                  target?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                });
              }
            }}
            emphasizeUpload={embedded}
          />
        ) : (
          <InfluencerProfileStep
            value={draft.influencer}
            referencePath={draft.referenceImagePath}
            onChange={updateInfluencer}
            onReferenceChange={(path) => setDraft((d) => ({ ...d, referenceImagePath: path }))}
            brandIdentity={brandContext ? {
              name: officialIdentity?.profile.name,
              matches: identityMatches,
              busy,
              onSave: () => void handleSaveOfficial(),
              onRestore: () => {
                if (officialIdentity) { setDraft(d => applyOfficialInfluencer(d,officialIdentity)); setErrors([]); }
              },
            } : undefined}
          />
        )}

        {message && <p className="infl-message" role="status">{message}</p>}

        {step < 3 && mode === 'custom' && (
          <div className="infl-actions">
            {step > 1 ? (
              <button className="btn-ghost" onClick={handleBack} disabled={busy}>
                <ArrowLeft size={15} /> Voltar
              </button>
            ) : <span />}
            <div className="infl-actions-right">
              <button className="btn-ghost" onClick={handleSaveDraft} disabled={busy}>
                <Save size={15} /> Salvar rascunho
              </button>
              <button
                className={`btn-primary ${step === 1 && draft.productImagePath && draft.product.name.trim() && draft.product.description.trim() && draft.product.confirmed ? 'is-ready-led' : ''}`}
                onClick={handleNext}
                disabled={busy}
              >
                {busy ? (
                  <>
                    <LoaderCircle size={15} className="ms-spinner" /> Salvando…
                  </>
                ) : (
                  <>
                    {step === 1 ? 'Continuar' : 'Revisar roteiro'} <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {draft.id && !brandContext && activity.video?.state !== 'generating' && (
          <div className={`infl-danger${confirmDelete ? ' is-confirming' : ' is-quiet'}`}>
            {confirmDelete ? (
              <>
                <span>Apagar este rascunho e as imagens enviadas?</span>
                <button className="infl-danger-btn" onClick={handleDelete} disabled={busy}>Apagar</button>
                <button className="btn-ghost" onClick={() => setConfirmDelete(false)} disabled={busy}>Cancelar</button>
              </>
            ) : (
              <button className="infl-danger-link" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={14} /> Apagar rascunho
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  if (isWorkspace) {
    const roster = team.agents.map((agent, index) => ({
      id: `${team.id}-${index}`,
      name: agent.name,
      role: agent.role,
      activity: team.executionSteps[index] ?? agent.role,
      color: team.accent,
    }));
    const chat = (
      <section className={`infl-chat-shell${embedded ? ' is-embedded' : ''}`} style={{ ['--time-accent' as string]: team.accent }}>
        {!(embedded && !brandContext && mode === 'express' && step < 3 && phase === 'editing') && <header className="infl-chat-header">
          {(!embedded || brandContext) && <button type="button" className="btn-ghost" onClick={onClose}><ArrowLeft size={15} /> Voltar</button>}
          <div>
            <strong>{step === 3 ? (draft.product.name || 'Seu vídeo') : 'Crie seu vídeo UGC'}</strong>
            <p>{brandContext ? brandContext.brandName : step === 3 ? 'Roteiro e vídeo · 8 segundos' : 'Produto, apresentador e roteiro. Tudo no mesmo projeto.'}</p>
          </div>
          {!brandContext && step === 3 && activity.video?.state !== 'generating' && <button type="button" className="infl-secondary-action infl-header-new" disabled={busy} onClick={startNewVideo}>Novo vídeo</button>}
        </header>}
        {onUseSavedBrand && !brandContext && phase === 'editing' && step === 1 && !busy && !draft.id && !draft.productImagePath && !draft.referenceImagePath && !Object.values(draft.product).some(value => typeof value === 'string' && value.trim()) && (
          <div className="ugc-brand-switch">
            <div className="ugc-brand-switch-copy"><span className="text-sm font-semibold">Já cadastrou sua empresa?</span><small>Reutilize a foto e a identidade da sua marca.</small></div>
            <button type="button" className="min-h-11 rounded-xl border border-white/20 px-3 text-sm font-semibold hover:bg-white/10" onClick={onUseSavedBrand}>Usar marca existente</button>
          </div>
        )}
        <div className="infl-studio-canvas" aria-live="polite">
          {phase === 'gate' ? (
            <div className="infl-state"><p>Entre na sua conta para criar seu avatar e comercial.</p></div>
          ) : renderBody()}
        </div>
        {phase === 'gate' && <TimeAuthModal onClose={onClose} onAuthenticated={() => void loadEditor()} />}
      </section>
    );

    if (embedded) return chat;

    return (
      <AgentWorkspaceLayout
        state={activity.state}
        activeStep={activity.activeStep}
        request={activity.request}
        roster={roster}
        className="infl-workspace-layout"
        liveContent={activity.video ? (
          <div className="infl-workspace-live">
            <VideoProgressPanel
              state={activity.video.state}
              startedAt={activity.video.startedAt}
              endedAt={activity.video.endedAt}
              accent={team.accent}
            />
            <p>O status vem da geração real. O player aparece na conversa assim que o arquivo estiver pronto.</p>
          </div>
        ) : undefined}
      >
        {chat}
      </AgentWorkspaceLayout>
    );
  }

  return (
    <div className="time-modal-overlay" onClick={onClose}>
      <div className="time-modal-panel time-exec-panel infl-panel" onClick={(e) => e.stopPropagation()} style={{ ['--time-accent' as string]: team.accent }}>
        <button className="time-modal-close" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        <div className="time-modal-header">
          <span className="time-modal-icon" style={{ color: team.accent }}><Icon size={24} /></span>
          <div>
            <h2>{team.name}</h2>
            <p>Conteúdo gerado por IA. Influencer e vídeos são criados com inteligência artificial.</p>
          </div>
        </div>
        {phase === 'gate' ? (
          <div className="infl-state"><p>Entre na sua conta para criar a influencer e salvar seu rascunho.</p></div>
        ) : renderBody()}
        {phase === 'gate' && <TimeAuthModal onClose={onClose} onAuthenticated={() => void loadEditor()} />}
      </div>
    </div>
  );
}

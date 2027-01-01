
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, Aperture } from 'lucide-react';
import { TextAreaField, TextField } from './influencer-fields';
import { InfluencerPlanResult } from './influencer-plan-result';
import { InfluencerReferenceRepair } from './influencer-reference-repair';
import { InfluencerVideoStep } from './influencer-video-step';
import type { InfluencerWorkspaceActivity } from '@/lib/influencer-activity';
import {
  CREDIT_COSTS,
  STYLE_SUGGESTIONS,
  VIDEO_DURATIONS,
  VIDEO_FORMATS,
  getCreditPricing,
  getUserCredits,
  loadLatestCampaign,
  loadVideoGenerations,
  requestCampaignPlan,
  validateInfluencerVideoReference,
  type ReferenceProblem,
  type Campaign,
  type CampaignBrief,
  type VideoFormat,
} from '@/lib/influencer-campaign';

interface Props {
  draftId: string;
  productName: string;
  accent: string;
  onBack: () => void;
  onFinish: () => void;
  hasProductImage: boolean;
  chatMode?: boolean;
  onActivityChange?: (activity: InfluencerWorkspaceActivity) => void;
  onCreditsChange?: (credits: number) => void;
  prefillBrief?: CampaignBrief | null;
  savedBrief?: CampaignBrief | null;
  pendingReview?: boolean;
  onBriefChange?: (brief: CampaignBrief) => void;
  onSaveReview?: () => Promise<boolean>;
  productRepairOnly?: boolean;
  onReplaceReference?: (kind: 'product' | 'reference', path: string) => Promise<boolean>;
  onRepairSetup?: (brief: CampaignBrief) => void;
}

type View = 'loading' | 'form' | 'working' | 'result' | 'generate' | 'error';

const EMPTY_BRIEF: CampaignBrief = { description: '', format: 'vertical', durationSeconds: VIDEO_DURATIONS[0], style: '' };

function validateBrief(brief: CampaignBrief): string[] {
  const problems: string[] = [];
  if (brief.description.trim().length < 10) problems.push('Descreva o vídeo com pelo menos 10 caracteres.');
  if (brief.description.length > 1000) problems.push('A descrição do vídeo pode ter no máximo 1000 caracteres.');
  return problems;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Algo deu errado. Tente novamente.';
}

export function InfluencerPlanStep({
  draftId,
  productName,
  accent,
  onBack,
  onFinish,
  hasProductImage,
  chatMode = false,
  onActivityChange,
  onCreditsChange,
  prefillBrief = null,
  savedBrief = null,
  pendingReview = false, onBriefChange, onSaveReview,
  onReplaceReference, onRepairSetup, productRepairOnly = false,
}: Props) {
  const [view, setView] = useState<View>('loading');
  const [brief, setBrief] = useState<CampaignBrief>(EMPTY_BRIEF);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [demoMode, setDemoMode] = useState(false);
  const [demoMessage, setDemoMessage] = useState('');
  const [creditsAvailable, setCreditsAvailable] = useState<number | null>(null);
  const [videoPricing, setVideoPricing] = useState<Record<number, number>>(CREDIT_COSTS);
  const [creditLoading, setCreditLoading] = useState(false);
  const [creditLoadError, setCreditLoadError] = useState('');
  const [autoStartVideo, setAutoStartVideo] = useState(false);
  const [reference, setReference] = useState<{state:'checking'|'ready'|'failed'; problem?: ReferenceProblem; message?:string}>({state:'checking'});
  const [referenceRetrying, setReferenceRetrying] = useState(false);
  const [referenceRetryFailed, setReferenceRetryFailed] = useState(false);
  const referenceRequest = useRef(0);
  const videoDuration = campaign?.brief?.durationSeconds ?? brief.durationSeconds;
  const verifyReference = useCallback(async (retrySaved = false) => {
    if (!campaign?.id || demoMode) return;
    const request = ++referenceRequest.current;
    setReferenceRetryFailed(false);
    if (retrySaved) setReferenceRetrying(true);
    else setReference({state:'checking'});
    try {
      const result = await validateInfluencerVideoReference(campaign.id, videoDuration);
      if (request !== referenceRequest.current) return;
      if (result.ready || result.problem || !retrySaved) setReference(result.ready ? {state:'ready'} : {state:'failed',problem:result.problem,message:result.message});
      if (retrySaved && !result.ready) setReferenceRetryFailed(true);
    } catch { if (request === referenceRequest.current) {
      if (retrySaved) setReferenceRetryFailed(true);
      else setReference({state:'failed',message:'Não foi possível verificar as fotos. Tente novamente.'});
    } } finally { if (request === referenceRequest.current) setReferenceRetrying(false); }
  }, [campaign?.id, videoDuration, demoMode]);
  useEffect(() => {
    if (view !== 'result') return;
    void verifyReference();
    return () => { referenceRequest.current++; };
  }, [view, verifyReference]);

  const stepRef = useRef<HTMLDivElement | null>(null);
  const planAction = useRef(false);

  useEffect(() => {
    if (!onActivityChange || view === 'generate') return;
    onActivityChange({
      state: view === 'working' ? 'working' : view === 'result' ? 'done' : 'idle',
      activeStep: view === 'working' ? 0 : 4,
      request: brief.description || `Criar um vídeo para ${productName}`,
    });
  }, [view, brief.description, productName, onActivityChange]);

  const showForm = (prefill: CampaignBrief | null) => {
    if (prefill) {
      setBrief(prefill);
    } else {
      setBrief({
        ...EMPTY_BRIEF,
        description: `Criar um vídeo apresentando ${productName || 'o produto'} e seus principais diferenciais.`,
      });
    }
    setReference({state:'checking'});
    setView('form');
  };

  useEffect(() => {
    let active = true;
    if (prefillBrief && draftId) {
      showForm(prefillBrief);
      return;
    }

    loadLatestCampaign(draftId)
      .then(async (latest) => {
        if (!active) return;
        if (latest?.status === 'completed' && latest.plan) {
          setCampaign(latest);
          const generations = await loadVideoGenerations(latest.id);
          const hasVideoToWatch = generations.some((generation) => generation.status === 'completed' || generation.status === 'processing' || generation.status === 'queued');
          if (!active) return;
          if (!hasVideoToWatch && pendingReview && savedBrief && JSON.stringify(latest.brief)!==JSON.stringify(savedBrief)) {
            showForm(savedBrief);
          } else setView(hasVideoToWatch ? 'generate' : 'result');
        } else {
          setMessage(latest?.status === 'failed' ? latest.errorMessage ?? '' : '');
          showForm((pendingReview ? savedBrief : null) ?? latest?.brief ?? savedBrief);
        }
      })
      .catch((err) => {
        if (!active) return;
        setMessage(errorText(err));
        setView('error');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);

  useEffect(() => {
    if (view !== 'form' && view !== 'result') return;
    let active = true;
    setCreditLoading(true);
    setCreditsAvailable(null);
    setVideoPricing(CREDIT_COSTS);
    setCreditLoadError('');
    Promise.all([getUserCredits(), getCreditPricing(true)])
      .then(([available, prices]) => {
        if (!active) return;
        setCreditsAvailable(available);
        setVideoPricing(prices);
      })
      .catch((err) => {
        if (active) setCreditLoadError(errorText(err));
      })
      .finally(() => {
        if (active) setCreditLoading(false);
      });
    return () => { active = false; };
  }, [view, campaign?.id]);

  const changeBrief = (next: CampaignBrief) => {
    setBrief(next);
    onBriefChange?.(next);
  };
  const update = <K extends keyof CampaignBrief>(key: K, value: CampaignBrief[K]) =>
    changeBrief({ ...brief, [key]: value });

  const handleSubmit = async () => {
    if (planAction.current) return;
    const problems = validateBrief(brief);
    setErrors(problems);
    if (problems.length > 0) return;

    planAction.current = true;
    if (onSaveReview && !await onSaveReview()) {
      setMessage('Não foi possível salvar a revisão. Tente novamente antes de gerar o roteiro.');
      planAction.current = false;
      return;
    }
    setView('working');
    setMessage('');
    try {
      const result = await requestCampaignPlan(draftId, { ...brief, description: brief.description.trim() });
      setCampaign(result.campaign);
      setDemoMode(result.demoMode);
      setDemoMessage(result.demoMessage ?? '');
      setView('result');
    } catch (err) {
      setMessage(errorText(err));
      setView('form');
    } finally { planAction.current = false; }
  };

  const videoCost = videoPricing[videoDuration] ?? null;
  const handleApproveAndGenerate = () => {
    const reviewerApproved = campaign?.plan?.revisora?.aprovado === true;
    if (
      !campaign || demoMode || !reviewerApproved || creditLoading || reference.state !== 'ready' ||
      creditsAvailable === null || videoCost === null || creditsAvailable < videoCost
    ) return;
    setAutoStartVideo(true);
    setView('generate');
  };

  if (view === 'loading') {
    return (
      <div className="infl-state">
        <LoaderCircle size={22} className="auth-spinner" style={{ color: accent }} />
        <p>Carregando seu projeto...</p>
      </div>
    );
  }

  if (view === 'error') {
    return (
      <div className="infl-state">
        <p>{message || 'Não foi possível carregar seu projeto.'}</p>
        <button className="btn-primary" onClick={onBack}>Voltar</button>
      </div>
    );
  }

  if (view === 'working') {
    return (
      <div className="infl-state">
        <LoaderCircle size={22} className="auth-spinner" style={{ color: accent }} />
        <strong>A IA está preparando seu roteiro</strong>
        <p>Estamos preparando uma fala curta, com a foto real do produto e a direção que você escolheu.</p>
      </div>
    );
  }

  if (view === 'result' && campaign?.plan) {
    return (
        <div className="infl-review-workspace">
        {!demoMode && reference.state === 'failed' && (reference.problem ? <InfluencerReferenceRepair key={reference.problem.code}
          problem={reference.problem} retrying={referenceRetrying} retryFailed={referenceRetryFailed} onRetry={() => void verifyReference(true)} onBack={() => onRepairSetup ? onRepairSetup(campaign.brief ?? brief) : onBack()}
          onSave={onReplaceReference && (!productRepairOnly || reference.problem.code === 'PRODUCT_IMAGE') ? async (kind, path) => {
            const saved = await onReplaceReference(kind, path);
            if (!saved) return false;
            // Check the saved replacement before dismissing its preview. If
            // storage is temporarily unavailable, the same upload can be retried.
            const request = ++referenceRequest.current;
            setReferenceRetrying(false);
            setReferenceRetryFailed(false);
            const result = await validateInfluencerVideoReference(campaign.id, videoDuration, productRepairOnly && kind === 'product');
            if (request !== referenceRequest.current) return false;
            if (result.ready) { setReference({state:'ready'}); return true; }
            if (result.problem && result.problem.code !== reference.problem?.code) {
              setReference({state:'failed',problem:result.problem,message:result.message});
              return true;
            }
            return false;
          } : undefined} /> : <div className="infl-repair-card" role="alert"><p>{reference.message}</p><button className="infl-primary-action" onClick={() => void verifyReference()}>Verificar novamente</button></div>)}
        <InfluencerPlanResult
          plan={campaign.plan}
          brief={campaign.brief ?? brief}
        accent={accent}
          demoMode={demoMode}
          demoMessage={demoMessage}
          onAdjust={() => showForm(campaign.brief)}
          onBack={onBack}
          onGenerate={handleApproveAndGenerate}
          creditsAvailable={creditsAvailable}
          creditCost={videoCost}
          creditLoading={creditLoading}
          creditError={creditLoadError}
          hasProductImage={hasProductImage}
          referenceReady={reference.state === 'ready'}
          recoveringReference={reference.state === 'failed' && !demoMode}
          referenceChecking={reference.state === 'checking' && !demoMode}
        />
      </div>
    );
  }

  if (view === 'generate' && campaign) {
    return (
        <InfluencerVideoStep
          campaignId={campaign.id}
          accent={accent}
          initialDuration={campaign.brief?.durationSeconds ?? brief.durationSeconds}
          autoStart={autoStartVideo}
          expectedRatio={(campaign.brief ?? brief).format === 'horizontal' ? 16 / 9 : 9 / 16}
          onBack={() => { setAutoStartVideo(false); setView('result'); }}
          onRepairReference={() => { setAutoStartVideo(false); setView('result'); }}
        onDone={onFinish}
        chatMode={chatMode}
        onActivityChange={onActivityChange}
        onCreditsChange={onCreditsChange}
      />
    );
  }

  return (
    <div className="infl-step" ref={stepRef}>
      <p className="infl-step-intro">
        Revise a direção do vídeo. Gere o roteiro primeiro e aprove o resultado antes de criar o vídeo.
      </p>

      {errors.length > 0 && (
        <div className="time-exec-error" role="alert">
          {errors.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      )}

      <div className="infl-preset-row" aria-label="Atalhos de direção criativa">
        {[
          { label: 'Vídeo natural', style: 'UGC natural e próximo', text: `Influencer segurando ${productName || 'o produto'} em ambiente cotidiano, mostrando o produto e explicando seus diferenciais comprováveis.` },
          { label: 'Comercial premium', style: 'Estúdio sofisticado', text: `Apresentação elegante de ${productName || 'o produto'} com iluminação suave, close nos detalhes e chamada final sofisticada.` },
          { label: 'Apresentação do produto', style: 'Ritmo ágil e energético', text: `Abertura rápida revelando ${productName || 'o produto'}, destacando os 3 principais diferenciais nos primeiros segundos.` },
          { label: 'Oferta direta', style: 'Comercial focado em conversão', text: `Gancho forte logo no início apresentando ${productName || 'o produto'} como solução imediata e convite claro para ação.` },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="infl-preset-chip"
            onClick={() => changeBrief({ ...brief, description: preset.text, style: preset.style })}
          >
            <Aperture size={11} /> {preset.label}
          </button>
        ))}
      </div>

      <TextAreaField
        label="Direção do vídeo"
        value={brief.description}
        onChange={(value) => update('description', value)}
        placeholder="Ex.: Minha influenciadora segurando o produto e apresentando os diferenciais em tom animado."
        maxLength={1000}
        rows={4}
      />

      <div className="infl-field">
        <span className="infl-field-label">Formato</span>
        <div className="infl-choice-group" role="radiogroup" aria-label="Formato do vídeo">
          {VIDEO_FORMATS.map((format) => (
            <button
              key={format.value}
              type="button"
              role="radio"
              aria-checked={brief.format === format.value}
              className={`infl-choice ${brief.format === format.value ? 'is-selected' : ''}`}
              onClick={() => update('format', format.value as VideoFormat)}
            >
              <strong>{format.label}</strong>
              <span>{format.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="infl-field">
        <span className="infl-field-label">Duração do roteiro</span>
        <small className="infl-hint">Usamos 8 segundos para dar tempo à apresentação do produto, à fala e aos movimentos naturais.</small>
        <div className="infl-choice-group" role="radiogroup" aria-label="Duração do roteiro">
          {VIDEO_DURATIONS.map((seconds) => (
            <button
              key={seconds}
              type="button"
              role="radio"
              aria-checked={brief.durationSeconds === seconds}
              className={`infl-choice ${brief.durationSeconds === seconds ? 'is-selected' : ''}`}
              onClick={() => update('durationSeconds', seconds)}
            >
              <strong>{seconds}s</strong>
            </button>
          ))}
        </div>
      </div>

      <TextField
        label="Estilo da campanha"
        value={brief.style}
        onChange={(value) => update('style', value)}
        placeholder="Ex.: Clean e minimalista"
        optional
        maxLength={200}
      />
      <div className="infl-chips">
        {STYLE_SUGGESTIONS.map((suggestion) => (
          <button key={suggestion} type="button" className="infl-chip" onClick={() => update('style', suggestion)}>
            {suggestion}
          </button>
        ))}
      </div>

      {message && <p className="infl-message" role="status">{message}</p>}

      <div className="infl-plan-price" role="status">
        <strong>Custo do vídeo ({brief.durationSeconds}s)</strong>
        <span>{creditLoading || (creditsAvailable === null && !creditLoadError) ? 'Consultando…' : creditLoadError || videoPricing[brief.durationSeconds] == null ? 'Indisponível — verifique antes de gerar.' : `${videoPricing[brief.durationSeconds]} créditos · saldo: ${creditsAvailable}`}</span>
        <small>O vídeo só será iniciado após aprovação do roteiro e confirmação do custo.</small>
      </div>

      <div className="infl-actions is-sticky">
        <button className="btn-ghost" onClick={onBack}>Voltar</button>
        <button
          className="btn-primary infl-btn-cta"
          onClick={() => {
            const problems = validateBrief(brief);
            if (problems.length > 0) {
              requestAnimationFrame(() => {
                const ta = stepRef.current?.querySelector('textarea');
                if (ta) {
                  ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  ta.focus();
                  ta.classList.add('infl-field-highlight');
                  setTimeout(() => ta.classList.remove('infl-field-highlight'), 2200);
                }
              });
            }
            void handleSubmit();
          }}
          style={{ background: accent }}
        >
          <Aperture size={15} /> Gerar roteiro com IA
        </button>
      </div>
    </div>
  );
}

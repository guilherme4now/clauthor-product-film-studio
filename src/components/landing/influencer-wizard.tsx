import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle, Save, Trash2, X } from 'lucide-react';
import type { TeamTemplate } from '@/lib/product-squads-data';
import { supabase } from '@/lib/supabase';
import {
  deleteDraft,
  emptyDraft,
  loadLatestDraft,
  saveDraft,
  validateInfluencerStep,
  validateProductStep,
  type InfluencerAnswers,
  type InfluencerDraft,
  type ProductAnswers,
} from '@/lib/influencer-draft';
import type { InfluencerWorkspaceActivity } from '@/lib/influencer-activity';
import { AgentWorkspaceLayout } from '@/components/shared/agent-workspace-layout';
import { TimeAuthModal } from './time-auth-modal';
import { InfluencerProductStep } from './influencer-product-step';
import { InfluencerProfileStep } from './influencer-profile-step';
import { InfluencerPlanStep } from './influencer-plan-step';
import { VideoProgressPanel } from './influencer-video-progress';

interface Props {
  team: TeamTemplate;
  onClose: () => void;
  variant?: 'modal' | 'workspace';
  embedded?: boolean;
  onCreditsChange?: (credits: number) => void;
  onWorkspaceActivityChange?: (activity: InfluencerWorkspaceActivity) => void;
  onStepChange?: (step: number) => void;
}

type Phase = 'loading' | 'gate' | 'editing' | 'saved' | 'error';

const STEP_LABELS = ['Produto', 'Influencer', 'Roteiro e vídeo'];

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Algo deu errado. Tente novamente.';
}

export function InfluencerWizard({ team, onClose, variant = 'modal', embedded = false, onCreditsChange, onWorkspaceActivityChange, onStepChange }: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [draft, setDraft] = useState<InfluencerDraft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [activity, setActivity] = useState<InfluencerWorkspaceActivity>({ state: 'idle', activeStep: 0, request: '' });
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const focusMissingField = () => {
    requestAnimationFrame(() => {
      const root = bodyRef.current;
      if (!root) return;
      const emptyField = Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type="file"]):not([type="hidden"]), textarea')).find(
        (el) => !el.value.trim(),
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
      const latestDraft = (await loadLatestDraft()) ?? emptyDraft();
      setDraft(embedded ? { ...latestDraft, currentStep: 1 } : latestDraft);
      setPhase('editing');
    } catch (err) {
      setMessage(errorText(err));
      setPhase('error');
    }
  };

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) void loadEditor();
      else setPhase('gate');
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase === 'editing') onStepChange?.(step);
  }, [phase, step, onStepChange]);

  useEffect(() => {
    if (!isWorkspace) return;
    setActivity({
      state: 'idle',
      activeStep: Math.max(0, step - 1),
      request: draft.product.name ? `Criar um vídeo para ${draft.product.name}` : 'Criar um vídeo com influenciadora virtual',
    });
  }, [isWorkspace, step, draft.product.name]);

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
      const saved = await saveDraft(next);
      setDraft(saved);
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
    setErrors(problems);
    if (problems.length > 0) { focusMissingField(); return; }
    const saved = await persist({ ...draft, currentStep: 3 });
    if (saved) setErrors([]);
  };

  const handleBack = () => {
    setErrors([]);
    setMessage('');
    setDraft((d) => ({ ...d, currentStep: step === 3 ? 2 : 1 }));
  };

  const handleDelete = async () => {
    setBusy(true);
    setMessage('');
    try {
      await deleteDraft(draft);
      setDraft(emptyDraft());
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
      <div ref={bodyRef}>
        {renderStepper()}
        {renderErrors()}
        {step === 1 ? (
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
        ) : step === 2 ? (
          <InfluencerProfileStep
            value={draft.influencer}
            referencePath={draft.referenceImagePath}
            onChange={updateInfluencer}
            onReferenceChange={(path) => setDraft((d) => ({ ...d, referenceImagePath: path }))}
          />
        ) : (
          <InfluencerPlanStep
            draftId={draft.id ?? ''}
            productName={draft.product.name}
            accent={team.accent}
            onBack={handleBack}
            onFinish={onClose}
            hasProductImage={Boolean(draft.productImagePath)}
            chatMode={isWorkspace}
            onActivityChange={handleActivityChange}
            onCreditsChange={onCreditsChange}
          />
        )}

        {message && <p className="infl-message" role="status">{message}</p>}

        {step < 3 && (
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
                    {step === 1 ? 'Continuar' : 'Revisar com o time'} <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {draft.id && (
          <div className="infl-danger">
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
        <header className="infl-chat-header">
          <button type="button" className="btn-ghost" onClick={onClose}><ArrowLeft size={15} /> Voltar ao início</button>
          <div><span>CONVERSA DE CRIAÇÃO</span><strong>{team.name}</strong></div>
        </header>
        <div className="infl-chat-thread" aria-live="polite">
          <div className="infl-chat-message is-agent">
            <span>Coordenador do time</span>
            <p>Vamos criar tudo nesta conversa. Comece enviando a foto real do produto que a influencer vai apresentar.</p>
            <small>Acompanhe cada etapa aqui · sem legendas artificiais · 8s para preservar a referência e criar movimento natural</small>
          </div>
          {draft.product.name && (
            <div className="infl-chat-message is-user">
              <span>Você</span>
              <p>Quero criar um vídeo para <strong>{draft.product.name}</strong>.</p>
            </div>
          )}
          <div className="infl-chat-message is-agent infl-chat-workcard">
            <span>{step === 1 ? 'Analista de Produto' : step === 2 ? 'Criadora da Influencer' : 'Time de criação'}</span>
            {phase === 'gate' ? (
              <div className="infl-state"><p>Entre na sua conta para criar a influencer e salvar seu rascunho.</p></div>
            ) : renderBody()}
          </div>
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

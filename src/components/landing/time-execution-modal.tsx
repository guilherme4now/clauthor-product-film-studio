
import { invokeFunction } from '@/lib/backend/invoke';
import { useEffect, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { ArrowRight, CheckCircle2, FileText, Image as ImageIcon, Lock, LoaderCircle, Paperclip, Play, Sparkles, Trash2, X } from 'lucide-react';
import type { TeamTemplate } from '@/lib/product-squads-data';
import { TimeAuthModal } from './time-auth-modal';
import { AgentChat } from './agent-chat';
import { supabase } from '@/lib/supabase';

interface Props {
  team: TeamTemplate;
  onClose: () => void;
}

type RunPhase = 'briefing' | 'running' | 'done';

interface TimeStepOutput {
  agentName: string;
  output: string;
  status: string;
}

interface TimeRunResult {
  squadRunId: string;
  status: string;
  plan?: string;
  script?: string;
  scenes?: string[];
  review?: string;
  finalOutput: string;
  steps?: TimeStepOutput[];
  totalTokensUsed?: number;
  message?: string;
}

interface AttachedFile {
  name: string;
  url: string;
  type: string;
}

async function readRunError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    const message = (body as { error?: unknown } | null)?.error;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return 'Não foi possível executar o time agora. Tente novamente em instantes.';
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

function buildDemoResult(team: TeamTemplate, briefing: string): TimeRunResult {
  const isLegal = team.id === 'squad-juridico';
  const isVideo = team.id === 'squad-videos' || team.id === 'squad-videos-virais';
  const isContent = team.id === 'squad-conteudo';
  const isMarketing = team.id === 'squad-marketing';

  const steps: TimeStepOutput[] = team.agents.map((agent, i) => {
    const isLast = i === team.agents.length - 1;
    if (isLast) {
      return {
        agentName: agent.name,
        output: 'Revisão concluída. Todos os agentes contribuíram e o resultado foi integrado e aprovado.',
        status: 'completed',
      };
    }
    if (isLegal) {
      return {
        agentName: agent.name,
        output: `Como ${agent.name}, analisei o documento e identifiquei: ${agent.role}. Cláusulas-chave foram extraídas e os pontos de atenção estão mapeados.`,
        status: 'completed',
      };
    }
    if (isVideo) {
      return {
        agentName: agent.name,
        output: `Como ${agent.name}, trabalhei em: ${agent.role}. A estrutura do vídeo está definida com cenas detalhadas e roteiro completo.`,
        status: 'completed',
      };
    }
    if (isContent) {
      return {
        agentName: agent.name,
        output: `Como ${agent.name}, produzi: ${agent.role}. O conteúdo está estruturado, otimizado para SEO e pronto para publicação.`,
        status: 'completed',
      };
    }
    if (isMarketing) {
      return {
        agentName: agent.name,
        output: `Como ${agent.name}, desenvolvi: ${agent.role}. A campanha está estruturada com oferta, público e copy de venda prontos.`,
        status: 'completed',
      };
    }
    return {
      agentName: agent.name,
      output: `Como ${agent.name}, analisei o briefing e produzi minha contribuição: ${agent.role}. O trabalho está alinhado com o objetivo.`,
      status: 'completed',
    };
  });

  return {
    squadRunId: 'demo',
    status: 'demo',
    plan: steps[0]?.output ?? '',
    script: steps[1]?.output ?? '',
    scenes: steps.length > 2 ? steps.slice(2, -1).map((s) => s.output) : [],
    review: steps[steps.length - 1]?.output ?? '',
    finalOutput: steps[steps.length - 1]?.output ?? '',
    steps,
    message: 'Esta é uma demonstração de como o time trabalha. Faça login para executar com inteligência artificial real.',
  };
}

export function TimeExecutionModal({ team, onClose }: Props) {
  const [phase, setPhase] = useState<RunPhase>('briefing');
  const [briefing, setBriefing] = useState('');
  const [format, setFormat] = useState('');
  const [tone, setTone] = useState('');
  const [currentStep, setCurrentStep] = useState(-1);
  const [stepStatuses, setStepStatuses] = useState<Record<number, 'pending' | 'running' | 'done'>>({});
  const [result, setResult] = useState<TimeRunResult | null>(null);
  const [error, setError] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [attachment, setAttachment] = useState<AttachedFile | null>(null);
  const [uploading, setUploading] = useState(false);

  const Icon = team.icon;
  const showTone = team.id === 'squad-conteudo' || team.id === 'squad-marketing' || team.id === 'squad-reputacao' || team.id === 'squad-social-seller';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');

    if (file.size > MAX_FILE_SIZE) {
      setError('Arquivo muito grande. O tamanho máximo é 10MB.');
      return;
    }

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Tipo de arquivo não suportado. Use imagens (PNG, JPG, WebP, GIF), PDF, DOC ou TXT.');
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setAuthOpen(true);
      return;
    }

    setUploading(true);
    try {
      const userId = sessionData.session.user.id;
      const ext = file.name.split('.').pop() || 'bin';
      const fileName = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('squad-attachments')
        .upload(fileName, file, { contentType: file.type, upsert: false });

      if (uploadError) throw new Error(uploadError.message);

      const { data: urlData, error: urlError } = await supabase.storage
        .from('squad-attachments')
        .createSignedUrl(fileName, 60 * 60);
      if (urlError || !urlData?.signedUrl) throw new Error('Não foi possível preparar o arquivo.');

      setAttachment({ name: file.name, url: urlData.signedUrl, type: file.type });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar arquivo.');
    } finally {
      setUploading(false);
    }
  };

  const removeAttachment = () => {
    setAttachment(null);
    const input = document.getElementById('time-file-input') as HTMLInputElement | null;
    if (input) input.value = '';
  };

  const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  const animateSteps = async (isFinished: () => boolean) => {
    const last = team.executionSteps.length - 1;
    for (let i = 0; i <= last; i++) {
      setStepStatuses((prev) => ({ ...prev, [i]: 'running' }));
      setCurrentStep(i);
      await pause(450);
      if (i < last) setStepStatuses((prev) => ({ ...prev, [i]: 'done' }));
    }
    while (!isFinished()) await pause(300);
  };

  const markAllStepsDone = () => {
    setStepStatuses(Object.fromEntries(team.executionSteps.map((_, i) => [i, 'done' as const])));
  };

  const runTeam = async (overrideBriefing?: string) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const isLoggedIn = !!sessionData.session;
    const effectiveBriefing = overrideBriefing ?? briefing;

    setPhase('running');
    setError('');
    setIsRunning(true);
    setIsDemo(!isLoggedIn);

    try {
      if (isLoggedIn) {
        let invocationDone = false;
        const invocation = Promise.resolve(invokeFunction('run-squad', {
          body: {
            squadId: team.id,
            squadName: team.name,
            message: effectiveBriefing,
            agents: team.agents.map((a) => ({ name: a.name, role: a.role })),
            format: format || undefined,
            tone: tone || undefined,
            attachmentUrl: attachment?.url,
            attachmentName: attachment?.name,
          },
        })).finally(() => { invocationDone = true; });

        await animateSteps(() => invocationDone);

        const { data, error: invokeError } = await invocation;

        if (invokeError) throw new Error(await readRunError(invokeError));
        if (data?.error) throw new Error(data.error);

        markAllStepsDone();
        setResult(data as TimeRunResult);
        setPhase('done');
      } else {
        await animateSteps(() => true);
        markAllStepsDone();
        const demoResult = buildDemoResult(team, effectiveBriefing);
        setResult(demoResult);
        setPhase('done');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível executar o time agora. Tente novamente.';
      setError(msg);
      setPhase('briefing');
    } finally {
      setIsRunning(false);
    }
  };

  const runTeamWithBriefing = (combinedBriefing: string) => { void runTeam(combinedBriefing); };

  const goToPanel = () => {
    window.location.href = '/space';
  };

  const reset = () => {
    setPhase('briefing');
    setBriefing('');
    setFormat('');
    setTone('');
    setCurrentStep(-1);
    setStepStatuses({});
    setResult(null);
    setError('');
    setIsDemo(false);
    removeAttachment();
  };

  const isImage = (type: string) => type.startsWith('image/');

  const renderStructuredResult = (res: TimeRunResult) => {
    if (isDemo) {
      return <pre>{formatResultText(res)}</pre>;
    }

    const isLegal = team.id === 'squad-juridico';
    const isVideo = team.id === 'squad-videos' || team.id === 'squad-videos-virais';
    const isContent = team.id === 'squad-conteudo';
    const isMarketing = team.id === 'squad-marketing';

    if (isVideo) {
      return (
        <div className="time-result-structured">
          {res.message && <p className="time-result-intro">{res.message}</p>}
          {res.plan && (
            <div className="time-result-section">
              <h4>Estrutura do Vídeo</h4>
              <p>{res.plan}</p>
            </div>
          )}
          {res.script && (
            <div className="time-result-section">
              <h4>Roteiro</h4>
              <p>{res.script}</p>
            </div>
          )}
          {res.scenes && res.scenes.length > 0 && (
            <div className="time-result-section">
              <h4>Cenas</h4>
              {res.scenes.map((scene, i) => (
                <div key={i} className="time-result-scene">
                  <span className="time-result-scene-num">Cena {i + 1}</span>
                  <p>{scene}</p>
                </div>
              ))}
            </div>
          )}
          {res.review && (
            <div className="time-result-section time-result-review">
              <h4>Revisão Final</h4>
              <p>{res.review}</p>
            </div>
          )}
          {res.totalTokensUsed !== undefined && (
            <p className="time-result-tokens">Palavras processadas: {res.totalTokensUsed}</p>
          )}
        </div>
      );
    }

    if (isContent) {
      return (
        <div className="time-result-structured">
          {res.message && <p className="time-result-intro">{res.message}</p>}
          {res.plan && (
            <div className="time-result-section">
              <h4>Pesquisa e Estrutura</h4>
              <p>{res.plan}</p>
            </div>
          )}
          {res.script && (
            <div className="time-result-section">
              <h4>Conteúdo Produzido</h4>
              <p>{res.script}</p>
            </div>
          )}
          {res.scenes && res.scenes.length > 0 && (
            <div className="time-result-section">
              <h4>Seções</h4>
              {res.scenes.map((scene, i) => (
                <div key={i} className="time-result-scene">
                  <span className="time-result-scene-num">Parte {i + 1}</span>
                  <p>{scene}</p>
                </div>
              ))}
            </div>
          )}
          {res.review && (
            <div className="time-result-section time-result-review">
              <h4>Revisão Final</h4>
              <p>{res.review}</p>
            </div>
          )}
          {res.totalTokensUsed !== undefined && (
            <p className="time-result-tokens">Palavras processadas: {res.totalTokensUsed}</p>
          )}
        </div>
      );
    }

    if (isMarketing) {
      return (
        <div className="time-result-structured">
          {res.message && <p className="time-result-intro">{res.message}</p>}
          {res.plan && (
            <div className="time-result-section">
              <h4>Estratégia</h4>
              <p>{res.plan}</p>
            </div>
          )}
          {res.script && (
            <div className="time-result-section">
              <h4>Oferta e Copy</h4>
              <p>{res.script}</p>
            </div>
          )}
          {res.scenes && res.scenes.length > 0 && (
            <div className="time-result-section">
              <h4>Materiais da Campanha</h4>
              {res.scenes.map((scene, i) => (
                <div key={i} className="time-result-scene">
                  <span className="time-result-scene-num">Peça {i + 1}</span>
                  <p>{scene}</p>
                </div>
              ))}
            </div>
          )}
          {res.review && (
            <div className="time-result-section time-result-review">
              <h4>Revisão Final</h4>
              <p>{res.review}</p>
            </div>
          )}
          {res.totalTokensUsed !== undefined && (
            <p className="time-result-tokens">Palavras processadas: {res.totalTokensUsed}</p>
          )}
        </div>
      );
    }

    if (isLegal) {
      return (
        <div className="time-result-structured">
          {res.message && <p className="time-result-intro">{res.message}</p>}
          {res.plan && (
            <div className="time-result-section time-result-legal-coord">
              <h4>Coordenação da Análise</h4>
              <p>{res.plan}</p>
            </div>
          )}
          {res.script && (
            <div className="time-result-section time-result-legal-extract">
              <h4>Cláusulas Extraídas</h4>
              <p>{res.script}</p>
            </div>
          )}
          {res.scenes && res.scenes.length > 0 && (
            <div className="time-result-section time-result-legal-risks">
              <h4>Análise de Riscos e Compliance</h4>
              {res.scenes.map((scene, i) => (
                <div key={i} className="time-result-scene">
                  <span className="time-result-scene-num">Ponto {i + 1}</span>
                  <p>{scene}</p>
                </div>
              ))}
            </div>
          )}
          {res.review && (
            <div className="time-result-section time-result-review time-result-legal-review">
              <h4>Recomendações e Revisão Profissional</h4>
              <p>{res.review}</p>
            </div>
          )}
          {res.totalTokensUsed !== undefined && (
            <p className="time-result-tokens">Palavras processadas: {res.totalTokensUsed}</p>
          )}
        </div>
      );
    }

    return <pre>{formatResultText(res)}</pre>;
  };

  const formatResultText = (res: TimeRunResult): string => {
    const parts: string[] = [];
    if (res.message) { parts.push(res.message); parts.push(''); }
    if (res.plan) { parts.push('PLANO:'); parts.push(res.plan); parts.push(''); }
    if (res.script) { parts.push('ROTEIRO:'); parts.push(res.script); parts.push(''); }
    if (res.scenes && res.scenes.length > 0) { parts.push('CENAS:'); res.scenes.forEach((scene, i) => parts.push(`Cena ${i + 1}: ${scene}`)); parts.push(''); }
    if (res.review) { parts.push('REVISÃO:'); parts.push(res.review); parts.push(''); }
    if (res.finalOutput && !res.plan) { parts.push(res.finalOutput); }
    if (res.totalTokensUsed !== undefined) { parts.push(`---\nPalavras processadas: ${res.totalTokensUsed}`); }
    return parts.join('\n');
  };

  return (
    <div className="time-modal-overlay" onClick={onClose}>
      <div className="time-modal-panel time-exec-panel" onClick={(e) => e.stopPropagation()} style={{ ['--time-accent' as string]: team.accent }}>
        <button className="time-modal-close" onClick={onClose} aria-label="Fechar">
          <X size={18} />
        </button>

        <div className="time-modal-header">
          <span className="time-modal-icon" style={{ color: team.accent }}>
            <Icon size={24} />
          </span>
          <div>
            <h2>{team.name}</h2>
            <p>{team.description}</p>
          </div>
        </div>

        {phase === 'briefing' && (
          <div className="time-exec-form time-exec-chat-form">
            {error && <div className="time-exec-error">{error}</div>}

            <div className="time-exec-chat-wrap">
              <AgentChat
                team={team}
                accent={team.accent}
                isRunning={isRunning}
                onComplete={() => {}}
                onRun={(combinedBriefing) => {
                  setBriefing(combinedBriefing);
                  runTeamWithBriefing(combinedBriefing);
                }}
              />
            </div>

            <div className="time-exec-attach-area">
              <input
                id="time-file-input"
                type="file"
                accept={ACCEPTED_TYPES.join(',')}
                onChange={handleFileSelect}
                style={{ display: 'none' }}
              />
              {!attachment ? (
                <label className="time-exec-attach" htmlFor="time-file-input">
                  <Paperclip size={15} />
                  <span>{team.attachmentLabel || 'Anexar imagem, vídeo ou arquivo'} <em>opcional</em></span>
                  {uploading ? <LoaderCircle size={14} className="auth-spinner" /> : null}
                </label>
              ) : (
                <div className="time-exec-file-preview">
                  {isImage(attachment.type) ? (
                    <ImageIcon size={16} style={{ color: team.accent }} />
                  ) : (
                    <FileText size={16} style={{ color: team.accent }} />
                  )}
                  <span className="time-exec-file-name" title={attachment.name}>{attachment.name}</span>
                  <button className="time-exec-file-remove" onClick={removeAttachment} aria-label="Remover arquivo">
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>

            <div className="time-exec-agents-list">
              <span className="time-modal-label">AGENTES QUE VÃO TRABALHAR</span>
              <div className="time-exec-agents">
                {team.agents.map((agent, i) => (
                  <span key={i} className="time-agent-chip">{agent.name}</span>
                ))}
              </div>
            </div>
          </div>
        )}

        {phase === 'running' && (
          <div className="time-exec-progress">
            <div className="time-exec-progress-header">
              <LoaderCircle size={20} className="auth-spinner" style={{ color: team.accent }} />
              <strong>{isDemo ? 'Simulando' : 'Executando'} {team.name}...</strong>
            </div>
            <div className="time-exec-steps">
              {team.executionSteps.map((step, i) => {
                const status = stepStatuses[i] ?? 'pending';
                return (
                  <div key={i} className={`time-exec-step ${status === 'running' ? 'is-running' : ''} ${status === 'done' ? 'is-done' : ''}`}>
                    <span className="time-exec-step-marker">
                      {status === 'done' ? <CheckCircle2 size={18} /> : status === 'running' ? <LoaderCircle size={18} className="auth-spinner" /> : <span className="time-exec-step-num">{i + 1}</span>}
                    </span>
                    <span>{step}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {phase === 'done' && result && (
          <div className="time-exec-result">
            <div className="time-exec-result-header">
              <CheckCircle2 size={24} style={{ color: team.accent }} />
              <strong>Resultado pronto</strong>
            </div>
            {isDemo && (
              <div className="time-exec-demo-banner">
                <Lock size={14} />
                <span>Você está vendo uma demonstração. Faça login para executar com IA real e salvar no seu painel.</span>
              </div>
            )}
            <div className="time-exec-result-box">
              {renderStructuredResult(result)}
            </div>
            <div className="time-modal-footer">
              <button className="btn-ghost" onClick={reset}>Executar novamente</button>
              {isDemo ? (
                <button className="btn-primary" onClick={() => setAuthOpen(true)}>
                  <ArrowRight size={15} /> Entrar no painel
                </button>
              ) : (
                <button className="btn-primary" onClick={onClose}>
                  <Sparkles size={15} /> Concluir
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {authOpen && (
        <TimeAuthModal
          onClose={() => setAuthOpen(false)}
          onAuthenticated={() => {
            setAuthOpen(false);
            goToPanel();
          }}
        />
      )}
    </div>
  );
}

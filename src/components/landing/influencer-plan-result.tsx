import { ArrowLeft, CheckCircle2, Clapperboard, ChevronDown, Film, LoaderCircle, Pencil } from 'lucide-react';
import { VIDEO_FORMATS, type CampaignBrief, type CampaignPlan } from '@/lib/influencer-campaign';

interface Props {
  plan: CampaignPlan; brief: CampaignBrief; accent: string; demoMode: boolean; demoMessage?: string;
  onAdjust: () => void; onBack: () => void; onGenerate: () => void;
  creditsAvailable: number | null; creditCost: number | null; creditLoading: boolean; creditError: string;
  hasProductImage: boolean; referenceReady?: boolean; referenceChecking?: boolean; recoveringReference?: boolean;
}

function Row({ label, value }: { label: string; value?: string }) {
  return value ? <p className="infl-scene-detail"><span>{label}</span>{value}</p> : null;
}

export function InfluencerPlanResult({ plan, brief, demoMode, demoMessage, onAdjust, onBack, onGenerate, creditsAvailable, creditCost, creditLoading, creditError, hasProductImage, referenceReady = false, referenceChecking = false, recoveringReference = false }: Props) {
  const formatLabel = VIDEO_FORMATS.find(format => format.value === brief.format)?.label ?? brief.format;
  const scenes = plan.roteiro?.cenas ?? [];
  const approved = plan.revisora?.aprovado === true;
  const enough = creditsAvailable !== null && creditCost !== null && creditsAvailable >= creditCost;
  const canGenerate = !demoMode && approved && hasProductImage && referenceReady && brief.durationSeconds === 8 && !creditLoading && !creditError && enough;
  const status = demoMode ? 'Modo demonstração' : referenceChecking ? 'Verificando fotos…' : !referenceReady ? 'Foto precisa de revisão' : !approved ? 'Roteiro precisa de ajustes' : 'Fotos verificadas';
  const blocking = demoMode ? demoMessage || 'Geração real indisponível nesta demonstração.' : !approved ? 'Revise os ajustes do roteiro antes de gerar.' : brief.durationSeconds !== 8 ? 'Ajuste o roteiro para 8 segundos.' : creditError ? 'Não foi possível confirmar o saldo. Nenhuma geração será iniciada.' : !creditLoading && !enough ? 'Saldo insuficiente para esta geração.' : !hasProductImage ? 'Envie a foto do produto.' : '';
  return <section className="infl-script-review" aria-label="Revisão do roteiro">
    <div className="infl-script-heading">
      <div><p className="infl-script-kicker"><Clapperboard size={14}/> {formatLabel} · {brief.durationSeconds}s</p>
        <h3>{recoveringReference ? "Roteiro salvo" : "Seu roteiro"}</h3><p>{plan.criadora?.nome ? `${plan.criadora.nome} · ` : ''}{brief.style || 'Comercial com influencer'}</p></div>
      <button type="button" className="infl-secondary-action" onClick={onAdjust}><Pencil size={15}/> Editar roteiro</button>
    </div>
    {!recoveringReference && <div className="infl-script-delivery">
      <div className="infl-script-delivery-info">
        <span className={`infl-reference-status ${referenceReady ? 'is-ready' : ''}`}>{referenceChecking ? <LoaderCircle size={14} className="ms-spinner"/> : referenceReady ? <CheckCircle2 size={14}/> : null}{status}</span>
        <strong>{creditLoading ? 'Consultando saldo…' : creditCost !== null ? `${creditCost} créditos · ${brief.durationSeconds}s` : 'Custo indisponível'}</strong>
        {creditsAvailable !== null && <small>Saldo: {creditsAvailable} créditos</small>}
        {blocking && <p className="infl-repair-note" role="status">{blocking}</p>}
      </div>
      <div className="infl-script-delivery-actions">
        <button type="button" className="infl-secondary-action" onClick={onBack}><ArrowLeft size={15}/> Configuração</button>
        <button type="button" className="infl-primary-action" onClick={onGenerate} disabled={!canGenerate}><Film size={16}/> Gerar vídeo</button>
      </div>
    </div>}
    <details className="infl-script-body" open={recoveringReference ? undefined : true}><summary>{recoveringReference ? 'Ver roteiro salvo' : 'Ver cenas e falas'}</summary>
    {plan.roteiro?.gancho && <div className="infl-script-hook"><small>Abertura</small><p>“{plan.roteiro.gancho}”</p></div>}
    <ol className="infl-script-scenes">
      {scenes.map((scene,index) => <li key={index} className="infl-script-scene">
        <div className="infl-scene-index"><span>{String(index+1).padStart(2,'0')}</span>{scene.duracaoSegundos ? <small>{scene.duracaoSegundos}s</small> : null}</div>
        <div><Row label="Cena" value={scene.acao}/>{scene.fala && <p className="infl-scene-voice">“{scene.fala}”</p>}<Row label="Expressão" value={scene.expressao}/></div>
      </li>)}
    </ol>
    {plan.roteiro?.chamadaFinal && <Row label="Encerramento" value={plan.roteiro.chamadaFinal}/>}
    <details className="infl-script-details">
      <summary>Estratégia e detalhes da produção <ChevronDown size={15}/></summary>
      <div className="infl-script-detail-body">
        <Row label="Produto" value={plan.analistaProduto?.produtoResumo}/><Row label="Observações" value={plan.analistaProduto?.observacoes}/>
        <Row label="Dados faltantes" value={plan.analistaProduto?.dadosFaltantes?.join(' · ')}/>
        <Row label="Público" value={plan.estrategista?.publicoAlvo}/><Row label="Posicionamento" value={plan.estrategista?.posicionamento}/><Row label="Tom" value={plan.estrategista?.tom}/>
        <Row label="Apresentador" value={plan.criadora?.nome}/><Row label="Aparência" value={plan.criadora?.aparencia}/><Row label="Personalidade" value={plan.criadora?.personalidade}/><Row label="Comunicação" value={plan.criadora?.estiloComunicacao}/>
        <Row label="Revisão do roteiro" value={approved ? 'Aprovado pela revisora de roteiro' : 'Ajustes necessários'}/><Row label="Ajustes" value={plan.revisora?.ajustes?.join(' · ')}/><Row label="Limitações" value={plan.revisora?.limitacoes?.join(' · ')}/>
      </div>
    </details>
    </details>
  </section>;
}

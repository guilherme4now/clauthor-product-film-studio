
import { ArrowLeft, CheckCircle2, Clapperboard, RefreshCw, Film, LoaderCircle } from 'lucide-react';
import { VIDEO_FORMATS, type CampaignBrief, type CampaignPlan } from '@/lib/influencer-campaign';

interface Props {
  plan: CampaignPlan;
  brief: CampaignBrief;
  accent: string;
  demoMode: boolean;
  demoMessage?: string;
  onAdjust: () => void;
  onBack: () => void;
  onGenerate: () => void;
  creditsAvailable: number | null;
  creditCost: number | null;
  creditLoading: boolean;
  creditError: string;
  hasProductImage: boolean;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="infl-plan-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <p className="infl-plan-row">
      <span>{label}</span>
      {value}
    </p>
  );
}

function ListItems({ items }: { items?: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <ul className="infl-plan-list">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export function InfluencerPlanResult({ plan, brief, accent, demoMode, demoMessage, onAdjust, onBack, onGenerate, creditsAvailable, creditCost, creditLoading, creditError, hasProductImage }: Props) {
  const formatLabel = VIDEO_FORMATS.find((format) => format.value === brief.format)?.label ?? brief.format;
  const scenes = plan.roteiro?.cenas ?? [];
  const reviewerApproved = plan.revisora?.aprovado === true;
  const enoughCredits = creditsAvailable !== null && creditCost !== null && creditsAvailable >= creditCost;
  const canGenerate = !demoMode && reviewerApproved && hasProductImage && brief.durationSeconds === 8 && !creditLoading && !creditError && enoughCredits;

  return (
    <div className="infl-step">
      <div className="infl-plan-banner" style={{ color: accent }}>
        <CheckCircle2 size={18} />
        <span>Seu roteiro está pronto. Revise cada detalhe e aprove para gerar o vídeo.</span>
      </div>

      <div className="infl-plan-top-cta">
        <div>
          <strong>Pronto para renderizar em vídeo real</strong>
          <span>
            {creditLoading
              ? 'Verificando créditos…'
              : creditCost !== null && creditsAvailable !== null
                ? `Custo: ${creditCost} crédito(s) · Você tem ${creditsAvailable}`
                : 'Revise o roteiro abaixo antes de renderizar.'}
          </span>
        </div>
        <div className="infl-plan-top-cta-btns">
          <button type="button" className="btn-ghost" onClick={onAdjust}>
            <RefreshCw size={14} /> Ajustar
          </button>
          <button type="button" className="btn-primary" onClick={onGenerate} disabled={!canGenerate}>
            {creditLoading ? <LoaderCircle size={14} className="ms-spinner" /> : <Film size={14} />}
            Gerar vídeo agora
          </button>
        </div>
      </div>

      {demoMode && (
        <div className="infl-demo-notice">
          <strong>Modo demonstração</strong>
          <p>{demoMessage ?? 'Nenhuma API foi chamada e nenhum crédito foi consumido.'}</p>
        </div>
      )}

      <div className="infl-plan-summary">
        <span>{formatLabel}</span>
        <span>{brief.durationSeconds} segundos</span>
        {brief.style && <span>{brief.style}</span>}
      </div>

      <Section title="1. Analista de Produto">
        <Row label="Resumo do produto" value={plan.analistaProduto?.produtoResumo} />
        <Row label="Observações" value={plan.analistaProduto?.observacoes} />
        {plan.analistaProduto?.dadosFaltantes?.length > 0 && (
          <div className="infl-plan-notice">Dados faltantes: {plan.analistaProduto.dadosFaltantes.join(', ')}</div>
        )}
      </Section>

      <Section title="2. Estrategista de Marca">
        <Row label="Público-alvo" value={plan.estrategista?.publicoAlvo} />
        <Row label="Posicionamento" value={plan.estrategista?.posicionamento} />
        <Row label="Tom" value={plan.estrategista?.tom} />
      </Section>

      <Section title="3. Criadora da Influencer">
        <Row label="Nome" value={plan.criadora?.nome} />
        <Row label="Aparência" value={plan.criadora?.aparencia} />
        <Row label="Personalidade" value={plan.criadora?.personalidade} />
        <Row label="Estilo de comunicação" value={plan.criadora?.estiloComunicacao} />
      </Section>

      <Section title="4. Roteirista de Vendas">
        {plan.roteiro?.gancho && <p className="infl-plan-hook">“{plan.roteiro.gancho}”</p>}
        <ol className="infl-plan-scenes">
          {scenes.map((scene, index) => (
            <li key={scene.ordem ?? index}>
              <div className="infl-plan-scene-head">
                <Clapperboard size={14} />
                <strong>Cena {scene.ordem ?? index + 1}</strong>
                {scene.duracaoSegundos ? <span>{scene.duracaoSegundos}s</span> : null}
              </div>
              <Row label="Ação" value={scene.acao} />
              <Row label="Fala" value={scene.fala} />
              <Row label="Expressão" value={scene.expressao} />
            </li>
          ))}
        </ol>
        <Row label="Chamada final" value={plan.roteiro?.chamadaFinal} />
      </Section>

      <Section title="5. Revisora">
        {plan.revisora?.aprovado ? (
          <p className="infl-plan-row"><span>Status</span><strong style={{ color: 'var(--success)' }}>Roteiro aprovado pela revisora</strong></p>
        ) : (
          <p className="infl-plan-row"><span>Status</span><strong style={{ color: 'var(--warning)' }}>Ajustes necessários</strong></p>
        )}
        <ListItems items={plan.revisora?.ajustes} />
      </Section>

      {plan.revisora?.limitacoes?.length > 0 && (
        <Section title="Limites desta versão">
          <ListItems items={plan.revisora.limitacoes} />
        </Section>
      )}

      {reviewerApproved ? (
        <div className="infl-plan-banner" style={{ color: 'var(--success)' }}>
          <CheckCircle2 size={18} />
          <span>Roteiro revisado pela IA. Confira a duração e os créditos; ao confirmar, o vídeo começa a ser gerado.</span>
        </div>
      ) : (
        <div className="infl-plan-notice">
          A revisora apontou ajustes. Volte e refine o briefing antes de gerar o vídeo.
        </div>
      )}

      <div className="infl-credit-summary">
        <div className="infl-credit-row">
          <span>Duração escolhida no briefing</span>
          <strong>{brief.durationSeconds}s</strong>
        </div>
        <div className="infl-credit-row">
          <span>Custo desta geração</span>
          <strong>{creditLoading ? 'Consultando…' : creditCost === null ? 'Indisponível' : `${creditCost} crédito(s)`}</strong>
        </div>
        <div className="infl-credit-row">
          <span>Seu saldo</span>
          <strong>{creditLoading ? 'Consultando…' : creditsAvailable === null ? 'Indisponível' : `${creditsAvailable} crédito(s)`}</strong>
        </div>
      </div>

      {!hasProductImage && <div className="infl-plan-notice">Para não trocar sua embalagem, volte ao produto e envie uma foto real e nítida antes de gerar.</div>}
      {brief.durationSeconds !== 8 && <div className="infl-plan-notice">Este roteiro antigo precisa ser ajustado para 8 segundos para dar espaço à apresentação, à fala e aos movimentos naturais.</div>}
      {demoMode && <div className="infl-plan-notice">Esta campanha está em modo de demonstração; não é possível iniciar uma geração real.</div>}
      {creditError && <div className="infl-plan-notice">Não foi possível confirmar seu saldo: {creditError} A geração foi bloqueada por segurança.</div>}
      {!demoMode && !creditLoading && !creditError && reviewerApproved && !enoughCredits && (
        <div className="infl-plan-notice">Seu saldo é insuficiente para esta duração. Reduza a duração no briefing ou adicione créditos quando a compra estiver disponível.</div>
      )}

      <div className="infl-actions">
        <button className="btn-ghost" onClick={onBack}>
          <ArrowLeft size={15} /> Voltar
        </button>
        <button className="btn-ghost" onClick={onAdjust}>
          <RefreshCw size={15} /> Ajustar pedido
        </button>
        <button className="btn-primary" onClick={onGenerate} disabled={!canGenerate} style={{ background: accent, opacity: canGenerate ? 1 : 0.55 }}>
          {creditLoading ? <LoaderCircle size={15} className="auth-spinner" /> : reviewerApproved ? <Film size={15} /> : <CheckCircle2 size={15} />}
          {demoMode ? 'Demonstração — geração indisponível' : !hasProductImage ? 'Envie a foto do produto para gerar' : brief.durationSeconds !== 8 ? 'Ajuste o roteiro para 8 segundos' : !reviewerApproved ? 'Ajuste o roteiro para continuar' : creditLoading ? 'Verificando saldo…' : creditError ? 'Saldo indisponível' : !enoughCredits ? 'Créditos insuficientes' : `Aprovar roteiro e gerar · ${creditCost} crédito(s)`}
        </button>
      </div>
    </div>
  );
}


import type { ReactNode } from 'react';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { ChatWorkspace } from '@/components/space/chat-workspace';
import type { NeedConfig } from '@/lib/need-config';
import type { TeamTemplate } from '@/lib/product-squads-data';

type Props = {
  need: NeedConfig;
  request: string;
  source: string;
  starting: boolean;
  onStart: () => void;
  onBack: () => void;
  extra?: ReactNode;
  team?: TeamTemplate;
};

export function PreviewWorkspace({ need, request, source, starting, onStart, onBack, extra, team }: Props) {
  return (
    <ChatWorkspace
      title="Revisar antes de começar"
      description={need.title}
      onBack={onBack}
      team={team}
      footer={
        <>
          <p>Um clique inicia o orquestrador: ele planeja e executa os especialistas em sequência. Se uma ação exigir sua aprovação, o fluxo pausa e pede confirmação.</p>
          <div className="bw-actions">
            <button type="button" className="bw-ghost" onClick={onBack}>Ajustar</button>
            <button type="button" className="bw-send" onClick={onStart} disabled={starting}>
              {starting ? <><LoaderCircle size={15} className="ms-spinner" /> Iniciando…</> : <>Iniciar execução <ArrowRight size={14} /></>}
            </button>
          </div>
        </>
      }
    >
      <div className="bw-msg">
        <span className="bw-author">Você pediu</span>
        <p>{request}</p>
      </div>
      <div className="bw-msg">
        <span className="bw-author">Vamos preparar</span>
        <p>{need.deliveryPreview}</p>
      </div>
      <div className="bw-msg">
        <span className="bw-author">Tempo estimado</span>
        <p>Depende do volume e da complexidade do pedido.</p>
      </div>
      <div className="bw-msg">
        <span className="bw-author">Fonte utilizada</span>
        <p>{source}</p>
      </div>
      {need.limitationNotice && <div className="bw-notice">{need.limitationNotice}</div>}
      {need.legalDisclaimer && <div className="bw-notice bw-notice-legal">{need.legalDisclaimer}</div>}
      {extra}
    </ChatWorkspace>
  );
}

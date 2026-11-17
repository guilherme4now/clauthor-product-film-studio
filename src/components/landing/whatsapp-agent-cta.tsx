import Link from '@/lib/next-compat/link';
import { ArrowRight, Bot, CheckCircle2, MessageCircle, ShieldCheck } from 'lucide-react';

type WhatsAppAgentCtaProps = {
  compact?: boolean;
  onConnect?: () => void;
};

export function WhatsAppAgentCta({ compact = false, onConnect }: WhatsAppAgentCtaProps) {
  const content = (
    <>
      <div className="whatsapp-agent-cta-icon" aria-hidden="true"><MessageCircle size={22} /></div>
      <div className="whatsapp-agent-cta-copy">
        <span className="whatsapp-agent-cta-eyebrow"><Bot size={13} /> AGENTES NO WHATSAPP</span>
        <h2>{compact ? 'Conecte o WhatsApp ao seu time de agentes' : 'Leve seus agentes para o WhatsApp'}</h2>
        <p>{compact ? 'Configure o canal para receber briefings e acompanhar respostas pelo WhatsApp.' : 'Conecte seu canal empresarial e deixe os agentes prepararem respostas, campanhas e próximos passos dentro do fluxo de conversa.'}</p>
        <div className="whatsapp-agent-cta-points">
          <span><CheckCircle2 size={14} /> Briefings por mensagem</span>
          <span><CheckCircle2 size={14} /> Revisão antes do envio</span>
          <span><ShieldCheck size={14} /> Credenciais protegidas no servidor</span>
        </div>
      </div>
      {onConnect ? (
        <button type="button" className="whatsapp-agent-cta-button" onClick={onConnect}>Conectar WhatsApp <ArrowRight size={16} /></button>
      ) : (
        <Link className="whatsapp-agent-cta-button" href="/login">Conectar WhatsApp <ArrowRight size={16} /></Link>
      )}
    </>
  );

  return <section className={`whatsapp-agent-cta${compact ? ' is-compact' : ''}`}>{content}</section>;
}

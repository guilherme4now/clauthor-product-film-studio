import { Bot, CheckCircle2, MessageCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

type WhatsAppAgentCtaProps = {
  compact?: boolean;
  onConnect?: () => void;
};

export function WhatsAppAgentCta({ compact = false }: WhatsAppAgentCtaProps) {
  const content = (
    <>
      <div className="whatsapp-agent-cta-icon" aria-hidden="true"><MessageCircle size={22} /></div>
      <div className="whatsapp-agent-cta-copy">
        <span className="whatsapp-agent-cta-eyebrow"><Bot size={13} /> AGENTES NO WHATSAPP</span>
        <h2>{compact ? 'WhatsApp do seu time' : 'Seus agentes no WhatsApp'}</h2>
        <p>Em breve, seu time de agentes também estará no WhatsApp.</p>
        <div className="whatsapp-agent-cta-points">
          <span><CheckCircle2 size={14} /> Briefings por mensagem</span>
          <span><CheckCircle2 size={14} /> Revisão antes do envio</span>
          <span><ShieldCheck size={14} /> Credenciais protegidas no servidor</span>
        </div>
      </div>
      <Button variant="outline" disabled className="whatsapp-agent-cta-button">Em breve</Button>
    </>
  );

  return <section className={`whatsapp-agent-cta${compact ? ' is-compact' : ''}`}>{content}</section>;
}

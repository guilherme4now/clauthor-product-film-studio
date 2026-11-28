import { Bot, CheckCircle2, MessageCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/provider';
import type { Locale } from '@/lib/i18n/config';

type WhatsAppAgentCtaProps = {
  compact?: boolean;
  onConnect?: () => void;
};

const WA_CTA_COPY: Record<
  Locale,
  {
    eyebrow: string;
    titleCompact: string;
    titleFull: string;
    sub: string;
    points: [string, string, string];
    soon: string;
  }
> = {
  'pt-BR': {
    eyebrow: 'AGENTES NO WHATSAPP',
    titleCompact: 'WhatsApp do seu time',
    titleFull: 'Seus agentes no WhatsApp',
    sub: 'Em breve, seu time de agentes também estará no WhatsApp.',
    points: ['Briefings por mensagem', 'Revisão antes do envio', 'Credenciais protegidas no servidor'],
    soon: 'Em breve',
  },
  en: {
    eyebrow: 'AGENTS ON WHATSAPP',
    titleCompact: 'Your team on WhatsApp',
    titleFull: 'Your AI agents on WhatsApp',
    sub: 'Soon, your entire AI executive team will also work directly on WhatsApp.',
    points: ['Briefings via message', 'Human approval before sending', 'Server-side protected credentials'],
    soon: 'Coming soon',
  },
  es: {
    eyebrow: 'AGENTES EN WHATSAPP',
    titleCompact: 'WhatsApp de tu equipo',
    titleFull: 'Tus agentes en WhatsApp',
    sub: 'Pronto, tu equipo de agentes también estará disponible en WhatsApp.',
    points: ['Briefings por mensaje', 'Revisión antes de enviar', 'Credenciales protegidas en el servidor'],
    soon: 'Próximamente',
  },
};

export function WhatsAppAgentCta({ compact = false }: WhatsAppAgentCtaProps) {
  const { locale } = useI18n();
  const c = WA_CTA_COPY[locale] ?? WA_CTA_COPY['pt-BR'];

  return (
    <section className={`whatsapp-agent-cta${compact ? ' is-compact' : ''}`}>
      <div className="whatsapp-agent-cta-icon" aria-hidden="true">
        <MessageCircle size={22} />
      </div>
      <div className="whatsapp-agent-cta-copy">
        <span className="whatsapp-agent-cta-eyebrow">
          <Bot size={13} /> {c.eyebrow}
        </span>
        <h2>{compact ? c.titleCompact : c.titleFull}</h2>
        <p>{c.sub}</p>
        <div className="whatsapp-agent-cta-points">
          <span>
            <CheckCircle2 size={14} /> {c.points[0]}
          </span>
          <span>
            <CheckCircle2 size={14} /> {c.points[1]}
          </span>
          <span>
            <ShieldCheck size={14} /> {c.points[2]}
          </span>
        </div>
      </div>
      <Button variant="outline" disabled className="whatsapp-agent-cta-button">
        {c.soon}
      </Button>
    </section>
  );
}

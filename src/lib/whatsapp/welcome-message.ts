export const WHATSAPP_WELCOME_OPENING = 'Olá, tudo bem? Sou o agente da Clautor';

export type WelcomeSubscription = {
  squad_name: string;
  status: string;
};

const PLAN_LABELS: Record<string, string> = {
  essential: 'Essencial',
  scale: 'Escala',
  enterprise: 'Enterprise',
};

export function subscribedServiceNames(subscriptions: WelcomeSubscription[]): string[] {
  const names = new Set<string>();
  for (const subscription of subscriptions) {
    if (subscription.status !== 'active' && subscription.status !== 'trialing') continue;
    const name = subscription.squad_name.trim();
    if (name) names.add(name);
  }
  return [...names];
}

export function buildWhatsAppWelcome(input: {
  plan: string;
  subscriptions: WelcomeSubscription[];
}): string {
  const services = subscribedServiceNames(input.subscriptions);
  let serviceText: string;

  if (services.length === 1) {
    serviceText = `O serviço que você contratou é *${services[0]}*.`;
  } else if (services.length > 1) {
    serviceText = `Os serviços que você contratou são:\n${services.map((name) => `• *${name}*`).join('\n')}`;
  } else {
    const plan = PLAN_LABELS[input.plan] ?? input.plan;
    serviceText = `Seu plano atual é *${plan}*, e você ainda não ativou um time de agentes.`;
  }

  return `${WHATSAPP_WELCOME_OPENING} e vim aqui para te ajudar.\n\n${serviceText}\n\nO que você precisa hoje? Me conte por aqui e eu aciono os agentes para trabalhar com você.`;
}

/** Stable per instance and phone: status checks cannot send the same welcome twice. */
export function whatsappWelcomeMessageId(phoneNumber: string): string {
  return `welcome-v1-${phoneNumber.replace(/\D/g, '')}`;
}

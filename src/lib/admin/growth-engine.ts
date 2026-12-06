export type BehaviorSegmentKey =
  | "all"
  | "active"
  | "inactive_7d"
  | "inactive_30d"
  | "never_accessed"
  | "single_access"
  | "declining_usage"
  | "high_churn_risk"
  | "payment_pending"
  | "payment_failed"
  | "canceled"
  | "recovered"
  | "essential"
  | "scale"
  | "enterprise"
  | "engaged_promoters";

export type ChurnRiskLevel = "low" | "medium" | "high" | "critical";

export type RecommendedActionType =
  | "send_welcome"
  | "send_reactivation"
  | "send_payment_recovery"
  | "apply_winback_offer"
  | "create_support_task"
  | "grant_bonus_tokens"
  | "invite_referral"
  | "monitor";

export type BehaviorBucket =
  | "never_accessed"
  | "single_access"
  | "inactive_7d"
  | "inactive_30d"
  | "declining_usage"
  | "payment_issue"
  | "canceled"
  | "at_risk"
  | "healthy";

export type RawGrowthUserInput = {
  id: string;
  email: string;
  fullName: string | null;
  companyName: string | null;
  plan: string;
  role: string;
  subscriptionStatus: string;
  tokensUsed: number;
  tokensLimit: number;
  videoCredits: number;
  createdAt: string;
  lastSignInAt: string | null;
  signInCountEstimate: number;
  runsLast7d: number;
  runsPrev7d: number;
  totalRuns: number;
  lastActivityAt: string | null;
  openTickets: number;
  onboardingCompleted: boolean;
  monthlyValueBrl: number;
};

export type UserRetentionProfile = RawGrowthUserInput & {
  displayName: string;
  behaviorBucket: BehaviorBucket;
  churnScore: number;
  riskLevel: ChurnRiskLevel;
  riskFactors: string[];
  recommendedAction: RecommendedActionType;
  recommendedActionLabel: string;
  daysSinceSignup: number;
  daysSinceLastAccess: number | null;
  referralCode: string;
  optedOut: boolean;
  lastContactedAt: string | null;
  isRecovered: boolean;
};

export type JourneyKey =
  | "welcome"
  | "first_access"
  | "second_access"
  | "never_used"
  | "single_access"
  | "inactive"
  | "declining_engagement"
  | "churn_risk"
  | "payment_pending"
  | "payment_failed"
  | "subscription_canceled"
  | "customer_recovery"
  | "product_news"
  | "promotions"
  | "plan_upgrade"
  | "referrals";

export type RetentionJourney = {
  id: JourneyKey;
  name: string;
  description: string;
  enabled: boolean;
  channel: "email" | "whatsapp";
  targetSegment: BehaviorSegmentKey;
  triggerLabel: string;
  waitHours: number;
  cooldownHours: number;
  subject: string;
  body: string;
  stats: {
    triggered: number;
    sent: number;
    conversions: number;
    lastRunAt: string | null;
  };
};

export type GrowthCampaign = {
  id: string;
  name: string;
  mode: "manual" | "automatic" | "scheduled" | "recurring";
  channel: "email" | "whatsapp";
  segment: BehaviorSegmentKey;
  status: "draft" | "scheduled" | "active" | "completed" | "paused";
  subject: string;
  body: string;
  abTestEnabled: boolean;
  variantBSubject?: string;
  variantBBody?: string;
  controlGroupPct: number;
  scheduleCron?: string;
  scheduledFor?: string;
  createdAt: string;
  lastSentAt: string | null;
  stats: {
    targeted: number;
    sent: number;
    delivered: number;
    controlHeldOut: number;
    skippedOptOut: number;
    skippedFrequencyCap: number;
    clicks: number;
    conversions: number;
    attributedRevenueBrl: number;
    variantASent: number;
    variantBSent: number;
  };
};

export type SmartOffer = {
  id: string;
  name: string;
  code: string;
  purpose:
    | "inactive_recovery"
    | "canceled_winback"
    | "return_offer"
    | "new_user_promo"
    | "plan_upgrade"
    | "special_campaign"
    | "engaged_loyalty";
  segment: BehaviorSegmentKey;
  discountPct: number;
  bonusTokens: number;
  bonusDays: number;
  eligiblePlans: string[];
  maxRedemptions: number;
  redemptions: number;
  validUntil: string;
  avoidUnnecessaryDiscount: boolean;
  active: boolean;
  createdAt: string;
};

export type ReferralProgramConfig = {
  enabled: boolean;
  rewardType: "tokens" | "video_credits" | "discount_pct" | "bonus_days";
  referrerRewardAmount: number;
  refereeBonusAmount: number;
  requirePaidConversion: boolean;
  blockSelfReferral: boolean;
  maxRewardsPerUser: number;
  shareMessageTemplate: string;
};

export type ReferralRecord = {
  id: string;
  referrerUserId: string;
  referrerName: string;
  referrerCode: string;
  referredEmail: string;
  status: "invited" | "signed_up" | "paid" | "rewarded" | "blocked_fraud";
  fraudReason?: string;
  rewardGrantedLabel?: string;
  createdAt: string;
  convertedAt?: string;
};

export type AutomationTriggerType =
  | "signup"
  | "never_accessed_48h"
  | "single_access_5d"
  | "inactive_7d"
  | "inactive_14d"
  | "usage_drop_50pct"
  | "churn_high"
  | "payment_past_due"
  | "subscription_canceled"
  | "ticket_opened"
  | "referral_paid";

export type AutomationActionType =
  | "send_email"
  | "apply_offer"
  | "add_segment"
  | "remove_campaign"
  | "log_event"
  | "create_support_task"
  | "grant_reward"
  | "send_notification"
  | "update_customer_status";

export type AutomationRule = {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTriggerType;
  condition: {
    segment: BehaviorSegmentKey;
    minChurnScore: number;
    plans: string[];
    minDaysInactive: number;
  };
  waitHours: number;
  action: AutomationActionType;
  actionPayload: {
    subject?: string;
    body?: string;
    offerId?: string;
    rewardTokens?: number;
    taskTitle?: string;
    segmentTag?: string;
    statusLabel?: string;
  };
  resultGoal: string;
  stats: {
    executions: number;
    skipped: number;
    conversions: number;
    lastRunAt: string | null;
  };
};

export type AutomationExecutionLog = {
  id: string;
  timestamp: string;
  sourceType: "automation" | "journey" | "campaign" | "manual_action";
  sourceId: string;
  sourceName: string;
  userId: string;
  userEmail: string;
  action: string;
  outcome: "executed" | "skipped" | "failed" | "dry_run";
  reason: string;
  variant?: "A" | "B" | "control";
};

export type GrowthHubStore = {
  version: number;
  globalPaused: boolean;
  frequencyCapHours: number;
  journeys: RetentionJourney[];
  campaigns: GrowthCampaign[];
  offers: SmartOffer[];
  referralConfig: ReferralProgramConfig;
  referrals: ReferralRecord[];
  automations: AutomationRule[];
  executionLogs: AutomationExecutionLog[];
  optOutUserIds: string[];
  lastContactByUser: Record<string, string>;
  recoveredUserIds: string[];
  recoveredRevenueBrl: number;
};

export const SEGMENT_LABELS: Record<BehaviorSegmentKey, string> = {
  all: "Todos os usuários",
  active: "Usuários ativos (últimos 7d)",
  inactive_7d: "Inativos há +7 dias",
  inactive_30d: "Inativos há +30 dias",
  never_accessed: "Nunca acessaram",
  single_access: "Acessaram apenas 1 vez",
  declining_usage: "Redução de uso",
  high_churn_risk: "Alto risco de churn",
  payment_pending: "Pagamento pendente",
  payment_failed: "Pagamento recusado / em atraso",
  canceled: "Assinaturas canceladas",
  recovered: "Clientes recuperados",
  essential: "Plano Essencial",
  scale: "Plano Escala",
  enterprise: "Plano Enterprise",
  engaged_promoters: "Engajados (potenciais indicadores)",
};

export const TRIGGER_LABELS: Record<AutomationTriggerType, string> = {
  signup: "Novo cadastro",
  never_accessed_48h: "Cadastrou e não acessou em 48h",
  single_access_5d: "Acessou 1x e sumiu há 5 dias",
  inactive_7d: "Inativo há 7+ dias",
  inactive_14d: "Inativo há 14+ dias",
  usage_drop_50pct: "Queda de uso ≥ 50%",
  churn_high: "Risco de churn alto/crítico",
  payment_past_due: "Pagamento pendente ou recusado",
  subscription_canceled: "Assinatura cancelada",
  ticket_opened: "Chamado de suporte aberto",
  referral_paid: "Indicação convertida em pagante",
};

export const ACTION_LABELS: Record<AutomationActionType, string> = {
  send_email: "Enviar e-mail personalizado",
  apply_offer: "Aplicar oferta inteligente",
  add_segment: "Adicionar a segmento",
  remove_campaign: "Remover de campanha",
  log_event: "Registrar evento de retenção",
  create_support_task: "Criar tarefa de atendimento",
  grant_reward: "Conceder recompensa (tokens)",
  send_notification: "Enviar notificação interna",
  update_customer_status: "Atualizar status do cliente",
};

export const RECOMMENDED_ACTION_LABELS: Record<RecommendedActionType, string> = {
  send_welcome: "Enviar boas-vindas guiadas",
  send_reactivation: "Disparar e-mail de reativação",
  send_payment_recovery: "Recuperar pagamento agora",
  apply_winback_offer: "Aplicar oferta de retorno",
  create_support_task: "Abrir tarefa de CS / suporte",
  grant_bonus_tokens: "Conceder tokens bônus",
  invite_referral: "Convidar para programa de indicação",
  monitor: "Manter monitoramento",
};

export const DEFAULT_JOURNEYS: RetentionJourney[] = [
  {
    id: "welcome",
    name: "Boas-vindas",
    description: "Recepciona novos cadastros com passo a passo para gerar o primeiro criativo.",
    enabled: true,
    channel: "email",
    targetSegment: "all",
    triggerLabel: "Imediatamente após cadastro",
    waitHours: 0,
    cooldownHours: 72,
    subject: "Bem-vindo(a), {{nome}}! Sua equipe de criação já está pronta",
    body: "Olá {{nome}},\n\nSua conta no plano {{plano}} já está ativa. Envie sua primeira foto no Estúdio para criar sua campanha em segundos.\n\nSeu link de indicação exclusivo: {{link_indicacao}}",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "first_access",
    name: "Primeiro acesso",
    description: "Guia o cliente após o primeiro login para concluir a primeira entrega.",
    enabled: true,
    channel: "email",
    targetSegment: "active",
    triggerLabel: "2h após o primeiro login",
    waitHours: 2,
    cooldownHours: 72,
    subject: "{{nome}}, veja o atalho mais rápido para sua 1ª produção",
    body: "Olá {{nome}},\n\nVimos seu primeiro acesso! Escolha um álbum pronto no Estúdio e teste sua primeira imagem profissional em menos de 1 minuto.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "second_access",
    name: "Segundo acesso",
    description: "Reforça hábito e apresenta times de agentes e Reels automáticos.",
    enabled: true,
    channel: "email",
    targetSegment: "active",
    triggerLabel: "24h após o 2º acesso",
    waitHours: 24,
    cooldownHours: 96,
    subject: "{{nome}}, desbloqueie o próximo nível da sua produção",
    body: "Olá {{nome}},\n\nAgora que você já conhece o Estúdio, experimente combinar Carrosséis e Reels 9:16 com os times de agentes.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "never_used",
    name: "Nunca utilizaram o produto",
    description: "Ativa usuários cadastrados que nunca fizeram login ou não rodaram nenhuma produção.",
    enabled: true,
    channel: "email",
    targetSegment: "never_accessed",
    triggerLabel: "48h após cadastro sem acesso",
    waitHours: 48,
    cooldownHours: 120,
    subject: "{{nome}}, sua conta está pronta — faltou só o 1º clique",
    body: "Olá {{nome}},\n\nNotamos que você criou sua conta, mas ainda não gerou sua primeira arte. Clique para subir uma foto e testar agora.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "single_access",
    name: "Acesso único",
    description: "Resgata quem entrou apenas uma vez e não voltou.",
    enabled: true,
    channel: "email",
    targetSegment: "single_access",
    triggerLabel: "5 dias após único acesso",
    waitHours: 120,
    cooldownHours: 144,
    subject: "Sentimos sua falta, {{nome}} — preparamos novidades no Estúdio",
    body: "Olá {{nome}},\n\nVocê entrou uma vez e ainda tem recursos prontos na sua conta {{plano}}. Volte e crie um álbum completo em poucos cliques.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "inactive",
    name: "Usuários inativos",
    description: "Reengaja contas sem acesso há mais de 7 dias.",
    enabled: true,
    channel: "email",
    targetSegment: "inactive_7d",
    triggerLabel: "7+ dias sem acesso",
    waitHours: 168,
    cooldownHours: 168,
    subject: "{{nome}}, novos cenários prontos esperando sua marca",
    body: "Olá {{nome}},\n\nFaz alguns dias desde seu último acesso. Atualizamos os álbuns e carrosséis do Estúdio para acelerar suas vendas.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "declining_engagement",
    name: "Redução de engajamento",
    description: "Intervém quando a frequência de uso cai mais de 50% em relação à semana anterior.",
    enabled: true,
    channel: "email",
    targetSegment: "declining_usage",
    triggerLabel: "Queda ≥ 50% nas execuções",
    waitHours: 24,
    cooldownHours: 168,
    subject: "{{nome}}, podemos ajudar sua equipe a produzir mais rápido?",
    body: "Olá {{nome}},\n\nPercebemos que o ritmo de criações da {{empresa}} diminuiu nos últimos dias. Se precisar de ajuda ou de um modelo específico, responda este e-mail.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "churn_risk",
    name: "Risco de cancelamento",
    description: "Aciona retenção consultiva para contas com score de churn alto ou crítico.",
    enabled: true,
    channel: "email",
    targetSegment: "high_churn_risk",
    triggerLabel: "Score de churn ≥ 65",
    waitHours: 12,
    cooldownHours: 168,
    subject: "{{nome}}, queremos garantir o melhor resultado para a {{empresa}}",
    body: "Olá {{nome}},\n\nNosso time quer ajudar você a extrair o máximo do seu plano {{plano}}. Podemos agendar um ajuste rápido ou liberar tokens extras para seu próximo projeto.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "payment_pending",
    name: "Pagamentos pendentes",
    description: "Lembra de cobranças pendentes antes da suspensão do acesso.",
    enabled: true,
    channel: "email",
    targetSegment: "payment_pending",
    triggerLabel: "Cobrança pendente detectada",
    waitHours: 6,
    cooldownHours: 48,
    subject: "Ação rápida: finalize o pagamento da sua assinatura {{plano}}",
    body: "Olá {{nome}},\n\nIdentificamos uma cobrança pendente na sua conta. Regularize para manter seus agentes e produções ativos sem interrupção.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "payment_failed",
    name: "Pagamentos recusados",
    description: "Recupera faturas recusadas ou em atraso (past_due) com link de atualização.",
    enabled: true,
    channel: "email",
    targetSegment: "payment_failed",
    triggerLabel: "Pagamento recusado / past_due",
    waitHours: 2,
    cooldownHours: 48,
    subject: "Não conseguimos processar o pagamento do plano {{plano}}",
    body: "Olá {{nome}},\n\nHouve uma recusa na última tentativa de cobrança da sua assinatura. Atualize seu cartão para evitar pausa nas automações.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "subscription_canceled",
    name: "Assinaturas canceladas",
    description: "Coleta motivo do cancelamento e apresenta alternativa de retorno.",
    enabled: true,
    channel: "email",
    targetSegment: "canceled",
    triggerLabel: "24h após cancelamento",
    waitHours: 24,
    cooldownHours: 240,
    subject: "{{nome}}, sua opinião importa — e sua porta continua aberta",
    body: "Olá {{nome}},\n\nVimos que sua assinatura foi cancelada. Se quiser contar o que faltou ou reativar com condição especial, estamos à disposição.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "customer_recovery",
    name: "Recuperação de clientes",
    description: "Campanha win-back para ex-assinantes ou inativos há mais de 30 dias.",
    enabled: false,
    channel: "email",
    targetSegment: "inactive_30d",
    triggerLabel: "30 dias sem uso ou cancelado",
    waitHours: 72,
    cooldownHours: 336,
    subject: "{{nome}}, volte hoje com uma condição especial de retorno",
    body: "Olá {{nome}},\n\nEvoluímos muito a plataforma desde a sua última visita. Preparamos um benefício exclusivo para a {{empresa}} retomar as criações.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "product_news",
    name: "Novidades e funcionalidades",
    description: "Comunica lançamentos de álbuns, agentes e recursos para a base ativa.",
    enabled: false,
    channel: "email",
    targetSegment: "active",
    triggerLabel: "Disparo editorial sob demanda",
    waitHours: 0,
    cooldownHours: 168,
    subject: "Novidade na plataforma: novos álbuns e geração acelerada",
    body: "Olá {{nome}},\n\nAcabamos de liberar novos recursos no Estúdio para você produzir ainda mais rápido.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "promotions",
    name: "Promoções",
    description: "Ofertas sazonais com proteção contra desconto desnecessário.",
    enabled: false,
    channel: "email",
    targetSegment: "inactive_7d",
    triggerLabel: "Campanha promocional ativa",
    waitHours: 0,
    cooldownHours: 168,
    subject: "Condição especial por tempo limitado para {{empresa}}",
    body: "Olá {{nome}},\n\nLiberamos uma oferta direcionada para você escalar sua produção nesta semana.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "plan_upgrade",
    name: "Upgrade de planos",
    description: "Sugere upgrade para contas no Essencial com alto consumo de tokens.",
    enabled: true,
    channel: "email",
    targetSegment: "essential",
    triggerLabel: "Uso > 70% do limite no Essencial",
    waitHours: 12,
    cooldownHours: 240,
    subject: "{{nome}}, sua produção cresceu — hora de destravar o plano Escala",
    body: "Olá {{nome}},\n\nA {{empresa}} está aproveitando muito bem a plataforma! No plano Escala você ganha mais tokens, times dedicados e prioridade.",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "referrals",
    name: "Indicações",
    description: "Convida clientes engajados a indicarem amigos e ganharem recompensas.",
    enabled: true,
    channel: "email",
    targetSegment: "engaged_promoters",
    triggerLabel: "Cliente ativo e saudável",
    waitHours: 48,
    cooldownHours: 336,
    subject: "{{nome}}, indique um amigo e ganhe recompensas exclusivas",
    body: "Olá {{nome}},\n\nCompartilhe seu código {{codigo_indicacao}} ({{link_indicacao}}) e ganhe tokens bônus a cada nova assinatura confirmada!",
    stats: { triggered: 0, sent: 0, conversions: 0, lastRunAt: null },
  },
];

export const DEFAULT_SMART_OFFERS: SmartOffer[] = [
  {
    id: "offer-winback-25",
    name: "Retorno Assinante Cancelado (25% OFF)",
    code: "VOLTE25",
    purpose: "canceled_winback",
    segment: "canceled",
    discountPct: 25,
    bonusTokens: 50000,
    bonusDays: 7,
    eligiblePlans: ["essential", "scale", "enterprise"],
    maxRedemptions: 100,
    redemptions: 0,
    validUntil: "2027-12-31",
    avoidUnnecessaryDiscount: true,
    active: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: "offer-reactivate-tokens",
    name: "Bônus de Reativação (Sem Desconto)",
    code: "REATIVE50K",
    purpose: "inactive_recovery",
    segment: "inactive_7d",
    discountPct: 0,
    bonusTokens: 50000,
    bonusDays: 0,
    eligiblePlans: ["essential", "scale", "enterprise"],
    maxRedemptions: 500,
    redemptions: 0,
    validUntil: "2027-12-31",
    avoidUnnecessaryDiscount: true,
    active: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: "offer-upgrade-scale",
    name: "Upgrade Essencial → Escala (15% 1º mês)",
    code: "ESCALA15",
    purpose: "plan_upgrade",
    segment: "essential",
    discountPct: 15,
    bonusTokens: 100000,
    bonusDays: 0,
    eligiblePlans: ["scale"],
    maxRedemptions: 200,
    redemptions: 0,
    validUntil: "2027-12-31",
    avoidUnnecessaryDiscount: true,
    active: true,
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_REFERRAL_CONFIG: ReferralProgramConfig = {
  enabled: true,
  rewardType: "tokens",
  referrerRewardAmount: 100000,
  refereeBonusAmount: 50000,
  requirePaidConversion: true,
  blockSelfReferral: true,
  maxRewardsPerUser: 20,
  shareMessageTemplate:
    "Estou criando fotos e campanhas profissionais em segundos com IA. Use meu link {{link_indicacao}} (código {{codigo_indicacao}}) para ganhar bônus!",
};

export const DEFAULT_AUTOMATION_RULES: AutomationRule[] = [
  {
    id: "auto-payment-recovery",
    name: "Recuperação imediata de pagamento recusado",
    enabled: true,
    trigger: "payment_past_due",
    condition: {
      segment: "payment_failed",
      minChurnScore: 40,
      plans: ["essential", "scale", "enterprise"],
      minDaysInactive: 0,
    },
    waitHours: 2,
    action: "send_email",
    actionPayload: {
      subject: "Regularize seu pagamento para manter sua equipe ativa",
      body: "Olá {{nome}}, identificamos uma pendência no pagamento do seu plano {{plano}}. Regularize em poucos cliques para continuar criando sem pausa.",
    },
    resultGoal: "Recuperar assinatura em atraso em até 72h",
    stats: { executions: 0, skipped: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "auto-never-accessed",
    name: "Ativação de cadastros que nunca acessaram",
    enabled: true,
    trigger: "never_accessed_48h",
    condition: {
      segment: "never_accessed",
      minChurnScore: 30,
      plans: ["essential", "scale", "enterprise"],
      minDaysInactive: 0,
    },
    waitHours: 48,
    action: "send_email",
    actionPayload: {
      subject: "{{nome}}, faça seu 1º teste no Estúdio hoje",
      body: "Olá {{nome}}, sua conta está pronta! Suba uma foto e veja o resultado profissional em segundos.",
    },
    resultGoal: "Primeiro login e primeira geração concluída",
    stats: { executions: 0, skipped: 0, conversions: 0, lastRunAt: null },
  },
  {
    id: "auto-critical-churn-cs",
    name: "Alerta de atendimento para churn crítico",
    enabled: true,
    trigger: "churn_high",
    condition: {
      segment: "high_churn_risk",
      minChurnScore: 75,
      plans: ["scale", "enterprise"],
      minDaysInactive: 7,
    },
    waitHours: 0,
    action: "create_support_task",
    actionPayload: {
      taskTitle: "Contato proativo de retenção (risco crítico)",
    },
    resultGoal: "Contato humano do time de CS em até 24h",
    stats: { executions: 0, skipped: 0, conversions: 0, lastRunAt: null },
  },
];

export function createDefaultGrowthHubStore(): GrowthHubStore {
  return {
    version: 1,
    globalPaused: false,
    frequencyCapHours: 48,
    journeys: DEFAULT_JOURNEYS.map((j) => ({ ...j, stats: { ...j.stats } })),
    campaigns: [],
    offers: DEFAULT_SMART_OFFERS.map((o) => ({ ...o, eligiblePlans: [...o.eligiblePlans] })),
    referralConfig: { ...DEFAULT_REFERRAL_CONFIG },
    referrals: [],
    automations: DEFAULT_AUTOMATION_RULES.map((a) => ({
      ...a,
      condition: { ...a.condition, plans: [...a.condition.plans] },
      actionPayload: { ...a.actionPayload },
      stats: { ...a.stats },
    })),
    executionLogs: [],
    optOutUserIds: [],
    lastContactByUser: {},
    recoveredUserIds: [],
    recoveredRevenueBrl: 0,
  };
}

/** Deterministic unique referral code per user (e.g., ANA-7F2A9B). */
export function generateReferralCode(userId: string, nameOrEmail: string): string {
  const prefix = (nameOrEmail || "CL")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(2, "X");
  const suffix = userId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6);
  return `${prefix}-${suffix || "000001"}`;
}

export function daysBetween(isoDate: string | null | undefined, now: Date): number | null {
  if (!isoDate) return null;
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return null;
  return Math.max(0, Math.floor((now.getTime() - ts) / (1000 * 60 * 60 * 24)));
}

/**
 * Pure behavioral & churn-risk engine.
 * Classifies every user with explainable risk factors and next best action.
 */
export function evaluateUserBehaviorAndChurnRisk(
  user: RawGrowthUserInput,
  now: Date = new Date(),
  store?: Pick<GrowthHubStore, "optOutUserIds" | "lastContactByUser" | "recoveredUserIds">,
): UserRetentionProfile {
  const displayName = user.fullName?.trim() || user.companyName?.trim() || user.email.split("@")[0] || "Cliente";
  const daysSinceSignup = daysBetween(user.createdAt, now) ?? 0;

  const latestTouchIso =
    user.lastActivityAt && user.lastSignInAt
      ? Date.parse(user.lastActivityAt) > Date.parse(user.lastSignInAt)
        ? user.lastActivityAt
        : user.lastSignInAt
      : user.lastActivityAt || user.lastSignInAt;

  const daysSinceLastAccess = daysBetween(latestTouchIso, now);
  const neverAccessed = !user.lastSignInAt && user.totalRuns === 0 && user.tokensUsed === 0;
  const singleAccess =
    !neverAccessed &&
    user.signInCountEstimate <= 1 &&
    user.totalRuns <= 1 &&
    daysSinceSignup >= 2 &&
    (daysSinceLastAccess ?? 0) >= 2;

  const decliningUsage =
    user.runsPrev7d >= 2 && user.runsLast7d <= Math.floor(user.runsPrev7d * 0.5);

  const isPaymentFailed =
    user.subscriptionStatus === "past_due" ||
    user.subscriptionStatus === "unpaid" ||
    user.subscriptionStatus === "incomplete_expired";
  const isPaymentPending =
    user.subscriptionStatus === "incomplete" || user.subscriptionStatus === "pending";
  const isCanceled = user.subscriptionStatus === "canceled";

  let churnScore = 10;
  const riskFactors: string[] = [];

  if (isCanceled) {
    churnScore += 75;
    riskFactors.push("Assinatura cancelada");
  }
  if (isPaymentFailed) {
    churnScore += 55;
    riskFactors.push("Pagamento recusado ou em atraso (past_due)");
  } else if (isPaymentPending) {
    churnScore += 35;
    riskFactors.push("Pagamento pendente de confirmação");
  }

  if (neverAccessed && daysSinceSignup >= 2) {
    churnScore += 45;
    riskFactors.push(`Cadastrou há ${daysSinceSignup}d e nunca acessou`);
  } else if (neverAccessed) {
    churnScore += 20;
    riskFactors.push("Recém-cadastrado sem primeiro acesso");
  }

  if (singleAccess) {
    churnScore += 35;
    riskFactors.push("Acessou apenas 1 vez e não retornou");
  }

  if (daysSinceLastAccess !== null && daysSinceLastAccess >= 30) {
    churnScore += 45;
    riskFactors.push(`Sem atividade há ${daysSinceLastAccess} dias`);
  } else if (daysSinceLastAccess !== null && daysSinceLastAccess >= 14) {
    churnScore += 30;
    riskFactors.push(`Inativo há ${daysSinceLastAccess} dias`);
  } else if (daysSinceLastAccess !== null && daysSinceLastAccess >= 7) {
    churnScore += 18;
    riskFactors.push(`Sem acesso há ${daysSinceLastAccess} dias`);
  }

  if (decliningUsage) {
    churnScore += 22;
    riskFactors.push(
      `Queda de uso: ${user.runsLast7d} execuções nos últimos 7d vs ${user.runsPrev7d} na semana anterior`,
    );
  }

  if (user.openTickets > 0) {
    churnScore += 15;
    riskFactors.push(`${user.openTickets} chamado(s) de suporte em aberto`);
  }

  if (!user.onboardingCompleted && daysSinceSignup >= 3) {
    churnScore += 10;
    riskFactors.push("Onboarding incompleto");
  }

  if (user.runsLast7d >= 3 && !isPaymentFailed && !isCanceled) {
    churnScore = Math.max(5, churnScore - 15);
  }

  churnScore = Math.min(100, Math.max(0, Math.round(churnScore)));

  const riskLevel: ChurnRiskLevel =
    churnScore >= 75 ? "critical" : churnScore >= 55 ? "high" : churnScore >= 30 ? "medium" : "low";

  let behaviorBucket: BehaviorBucket = "healthy";
  if (isCanceled) behaviorBucket = "canceled";
  else if (isPaymentFailed || isPaymentPending) behaviorBucket = "payment_issue";
  else if (neverAccessed) behaviorBucket = "never_accessed";
  else if (singleAccess) behaviorBucket = "single_access";
  else if (daysSinceLastAccess !== null && daysSinceLastAccess >= 30) behaviorBucket = "inactive_30d";
  else if (daysSinceLastAccess !== null && daysSinceLastAccess >= 7) behaviorBucket = "inactive_7d";
  else if (decliningUsage) behaviorBucket = "declining_usage";
  else if (churnScore >= 55) behaviorBucket = "at_risk";

  let recommendedAction: RecommendedActionType = "monitor";
  if (isPaymentFailed || isPaymentPending) {
    recommendedAction = "send_payment_recovery";
  } else if (isCanceled) {
    recommendedAction = "apply_winback_offer";
  } else if (user.openTickets > 0) {
    recommendedAction = "create_support_task";
  } else if (neverAccessed) {
    recommendedAction = "send_welcome";
  } else if (
    singleAccess ||
    behaviorBucket === "inactive_7d" ||
    behaviorBucket === "inactive_30d" ||
    decliningUsage
  ) {
    recommendedAction = churnScore >= 65 ? "grant_bonus_tokens" : "send_reactivation";
  } else if (churnScore < 25 && user.totalRuns >= 2) {
    recommendedAction = "invite_referral";
  }

  if (riskFactors.length === 0) {
    riskFactors.push("Uso saudável e sem sinais de risco");
  }

  return {
    ...user,
    displayName,
    behaviorBucket,
    churnScore,
    riskLevel,
    riskFactors,
    recommendedAction,
    recommendedActionLabel: RECOMMENDED_ACTION_LABELS[recommendedAction],
    daysSinceSignup,
    daysSinceLastAccess,
    referralCode: generateReferralCode(user.id, displayName),
    optedOut: store ? store.optOutUserIds.includes(user.id) : false,
    lastContactedAt: store?.lastContactByUser?.[user.id] ?? null,
    isRecovered: store ? store.recoveredUserIds.includes(user.id) : false,
  };
}

export function filterUsersBySegment(
  profiles: readonly UserRetentionProfile[],
  segment: BehaviorSegmentKey,
): UserRetentionProfile[] {
  return profiles.filter((u) => {
    if (u.role === "admin") return false;
    switch (segment) {
      case "all":
        return true;
      case "active":
        return (
          u.behaviorBucket === "healthy" ||
          (u.daysSinceLastAccess !== null && u.daysSinceLastAccess < 7)
        );
      case "inactive_7d":
        return u.daysSinceLastAccess !== null && u.daysSinceLastAccess >= 7;
      case "inactive_30d":
        return u.daysSinceLastAccess !== null && u.daysSinceLastAccess >= 30;
      case "never_accessed":
        return u.behaviorBucket === "never_accessed";
      case "single_access":
        return u.behaviorBucket === "single_access";
      case "declining_usage":
        return u.behaviorBucket === "declining_usage";
      case "high_churn_risk":
        return u.riskLevel === "high" || u.riskLevel === "critical";
      case "payment_pending":
        return u.subscriptionStatus === "incomplete" || u.subscriptionStatus === "pending";
      case "payment_failed":
        return u.subscriptionStatus === "past_due" || u.subscriptionStatus === "unpaid";
      case "canceled":
        return u.subscriptionStatus === "canceled";
      case "recovered":
        return u.isRecovered;
      case "essential":
        return u.plan === "essential";
      case "scale":
        return u.plan === "scale";
      case "enterprise":
        return u.plan === "enterprise";
      case "engaged_promoters":
        return u.riskLevel === "low" && (u.totalRuns >= 2 || u.tokensUsed > 0);
      default:
        return true;
    }
  });
}

export function personalizeTemplate(
  template: string,
  profile: Pick<UserRetentionProfile, "displayName" | "companyName" | "plan" | "referralCode">,
  baseUrl = "https://clauthor.com",
): string {
  const planName =
    profile.plan === "enterprise"
      ? "Enterprise"
      : profile.plan === "scale"
        ? "Escala"
        : "Essencial";
  const referralLink = `${baseUrl.replace(/\/$/, "")}/login?ref=${encodeURIComponent(profile.referralCode)}`;

  return template
    .replaceAll("{{nome}}", profile.displayName)
    .replaceAll("{{empresa}}", profile.companyName?.trim() || profile.displayName)
    .replaceAll("{{plano}}", planName)
    .replaceAll("{{codigo_indicacao}}", profile.referralCode)
    .replaceAll("{{link_indicacao}}", referralLink);
}

export function canContactUser(
  userId: string,
  now: Date,
  store: Pick<GrowthHubStore, "globalPaused" | "optOutUserIds" | "lastContactByUser" | "frequencyCapHours">,
  overrideCooldownHours?: number,
): { allowed: boolean; reason: string } {
  if (store.globalPaused) {
    return { allowed: false, reason: "Automação global pausada pelo administrador" };
  }
  if (store.optOutUserIds.includes(userId)) {
    return { allowed: false, reason: "Usuário optou por não receber comunicações (LGPD)" };
  }
  const lastIso = store.lastContactByUser[userId];
  if (lastIso) {
    const hoursSince = (now.getTime() - Date.parse(lastIso)) / (1000 * 60 * 60);
    const cap = overrideCooldownHours ?? store.frequencyCapHours;
    if (!Number.isNaN(hoursSince) && hoursSince < cap) {
      return {
        allowed: false,
        reason: `Limite de frequência ativo (${Math.ceil(cap - hoursSince)}h restantes)`,
      };
    }
  }
  return { allowed: true, reason: "Elegível para contato" };
}

/** Deterministic A/B + holdout control-group assignment for reproducible experiments. */
export function assignAbBucket(
  userId: string,
  campaignId: string,
  abEnabled: boolean,
  controlGroupPct: number,
): "A" | "B" | "control" {
  const input = `${campaignId}:${userId}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bucket = Math.abs(hash) % 100;
  const clampedControl = Math.min(50, Math.max(0, Math.round(controlGroupPct)));
  if (clampedControl > 0 && bucket < clampedControl) return "control";
  if (!abEnabled) return "A";
  const activeSpan = 100 - clampedControl;
  const rel = bucket - clampedControl;
  return rel < activeSpan / 2 ? "A" : "B";
}

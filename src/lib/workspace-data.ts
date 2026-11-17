export type IntegrationStatus = 'connected' | 'disconnected' | 'error';

export interface Integration {
  id: string;
  name: string;
  category: string;
  icon: string;
  status: IntegrationStatus;
  description: string;
  lastSync?: string;
  meta?: string;
}

export const integrations: Integration[] = [
  { id: 'whatsapp', name: 'WhatsApp via Evolution', category: 'Mensageria', icon: 'whatsapp', status: 'disconnected', description: 'Conecte seu número por QR Code para trabalhar com os agentes', meta: 'Conectar seu número' },
  { id: 'gmail', name: 'Gmail', category: 'E-mail', icon: 'gmail', status: 'connected', description: 'Caixa de entrada e etiquetas', lastSync: 'há 12 min', meta: '382 e-mails não lidos' },
  { id: 'pipedrive', name: 'Pipedrive CRM', category: 'Vendas', icon: 'crm', status: 'disconnected', description: 'Funil de vendas, leads e negociações', meta: 'Conectar para ativar' },
  { id: 'facebook', name: 'Facebook / Meta', category: 'Social', icon: 'instagram', status: 'disconnected', description: 'Páginas, anúncios e Messenger', meta: 'Conectar para ativar' },
  { id: 'notion', name: 'Notion', category: 'Documentos', icon: 'notion', status: 'connected', description: 'Bases e documentos conectados', lastSync: 'há 30 min', meta: '12 páginas' },
  { id: 'sheets', name: 'Google Sheets', category: 'Planilhas', icon: 'sheets', status: 'connected', description: 'Planilhas e dados importados', lastSync: 'há 8 min', meta: '7 planilhas' },
  { id: 'instagram', name: 'Instagram', category: 'Social', icon: 'instagram', status: 'disconnected', description: 'Comentários e mensagens diretas', meta: 'Conectar para ativar' },
  { id: 'outlook', name: 'Outlook 365', category: 'E-mail', icon: 'outlook', status: 'disconnected', description: 'Caixa de entrada corporativa', meta: 'Conectar para ativar' },
  { id: 'slack', name: 'Slack', category: 'Comunicação', icon: 'slack', status: 'disconnected', description: 'Canais e mensagens da equipe', meta: 'Conectar para ativar' },
];

export const paymentIntegrations: Integration[] = [
  { id: 'asaas', name: 'Asaas', category: 'Pagamentos', icon: 'asaas', status: 'disconnected', description: 'Cobrança, boletos e PIX', meta: 'Gateways de pagamento' },
  { id: 'mercado_pago', name: 'Mercado Pago', category: 'Pagamentos', icon: 'asaas', status: 'disconnected', description: 'Checkout, PIX e cartões', meta: 'Gateways de pagamento' },
  { id: 'stripe', name: 'Stripe', category: 'Pagamentos', icon: 'asaas', status: 'disconnected', description: 'Assinaturas internacionais e cartões', meta: 'Gateways de pagamento' },
];

export type ContactStatus = 'active' | 'cold' | 'dormant' | 'won';

export interface Contact {
  id: string;
  name: string;
  channel: string;
  lastContact: string;
  daysSince: number;
  status: ContactStatus;
  stage: string;
  value?: string;
  avatar: string;
  tags: string[];
}

export const contacts: Contact[] = [
  { id: 'c1', name: 'Ana Martins', channel: 'WhatsApp', lastContact: 'há 47 dias', daysSince: 47, status: 'dormant', stage: 'Proposta enviada', value: 'R$ 12.000', avatar: 'AM', tags: ['Lead quente', 'Proposta'] },
  { id: 'c2', name: 'Carlos Oliveira', channel: 'WhatsApp', lastContact: 'há 23 dias', daysSince: 23, status: 'cold', stage: 'Negociação', value: 'R$ 8.500', avatar: 'CO', tags: ['Em negociação'] },
  { id: 'c3', name: 'Mariana Souza', channel: 'Instagram', lastContact: 'há 3 dias', daysSince: 3, status: 'active', stage: 'Qualificação', value: 'R$ 4.200', avatar: 'MS', tags: ['Novo lead', 'Interesse'] },
  { id: 'c4', name: 'Roberto Lima', channel: 'E-mail', lastContact: 'há 61 dias', daysSince: 61, status: 'dormant', stage: 'Reunião agendada', value: 'R$ 25.000', avatar: 'RL', tags: ['Alto valor', 'Esquecido'] },
  { id: 'c5', name: 'Juliana Ferreira', channel: 'WhatsApp', lastContact: 'há 12 dias', daysSince: 12, status: 'cold', stage: 'Orçamento', value: 'R$ 6.800', avatar: 'JF', tags: ['Orçamento'] },
  { id: 'c6', name: 'Pedro Alves', channel: 'CRM', lastContact: 'há 1 dia', daysSince: 1, status: 'active', stage: 'Fechamento', value: 'R$ 18.000', avatar: 'PA', tags: ['Fechando', 'Alto valor'] },
  { id: 'c7', name: 'Fernanda Costa', channel: 'WhatsApp', lastContact: 'há 89 dias', daysSince: 89, status: 'dormant', stage: 'Demo agendada', value: 'R$ 9.500', avatar: 'FC', tags: ['Demo', 'Esquecido'] },
  { id: 'c8', name: 'Lucas Rodrigues', channel: 'E-mail', lastContact: 'há 5 dias', daysSince: 5, status: 'active', stage: 'Qualificação', value: 'R$ 3.500', avatar: 'LR', tags: ['Novo lead'] },
];

export type ActivityType = 'squad' | 'integration' | 'contact' | 'system';

export interface ActivityItem {
  id: string;
  type: ActivityType;
  title: string;
  description: string;
  time: string;
  squadId?: string;
  status: 'completed' | 'running' | 'pending';
}

export const recentActivity: ActivityItem[] = [
  { id: 'a1', type: 'squad', title: 'Time de Produção de Vídeos executou', description: 'Reels de 30s sobre produto — roteiro e cenas gerados', time: 'há 15 min', squadId: 'squad-videos', status: 'completed' },
  { id: 'a2', type: 'squad', title: 'Time Jurídico analisou contrato', description: 'Contrato de prestação — 3 riscos identificados', time: 'há 42 min', squadId: 'squad-juridico', status: 'completed' },
  { id: 'a3', type: 'integration', title: 'WhatsApp sincronizado', description: '1.247 conversas atualizadas', time: 'há 5 min', status: 'completed' },
  { id: 'a4', type: 'contact', title: 'Lead reativada', description: 'Ana Martins respondeu após 47 dias', time: 'há 1 hora', status: 'completed' },
  { id: 'a5', type: 'squad', title: 'Time de Criadores de Conteúdo em execução', description: 'Carrossel sobre 5 erros comuns', time: 'agora', squadId: 'squad-conteudo', status: 'running' },
];

export interface InboxMessage {
  id: string;
  contact: string;
  channel: string;
  preview: string;
  time: string;
  unread: boolean;
  avatar: string;
}

export const inboxMessages: InboxMessage[] = [
  { id: 'm1', contact: 'Ana Martins', channel: 'WhatsApp', preview: 'Oi! Vi sua proposta, podemos conversar?', time: 'agora', unread: true, avatar: 'AM' },
  { id: 'm2', contact: 'Mariana Souza', channel: 'Instagram', preview: 'Tenho interesse, como funciona?', time: 'há 2h', unread: true, avatar: 'MS' },
  { id: 'm3', contact: 'Pedro Alves', channel: 'WhatsApp', preview: 'Fechado! Manda o contrato', time: 'há 3h', unread: false, avatar: 'PA' },
  { id: 'm4', contact: 'Lucas Rodrigues', channel: 'E-mail', preview: 'Re: Proposta de parceria — dúvidas', time: 'há 5h', unread: false, avatar: 'LR' },
  { id: 'm5', contact: 'Carlos Oliveira', channel: 'WhatsApp', preview: 'Vou analisar e te respondo amanhã', time: 'há 1 dia', unread: false, avatar: 'CO' },
];

export interface PipelineStage {
  name: string;
  count: number;
  value: string;
  contacts: string[];
}

export const pipelineStages: PipelineStage[] = [
  { name: 'Novos', count: 28, value: 'R$ 94K', contacts: ['Mariana S.', 'Lucas R.'] },
  { name: 'Qualificação', count: 19, value: 'R$ 67K', contacts: ['Juliana F.'] },
  { name: 'Proposta', count: 12, value: 'R$ 143K', contacts: ['Ana M.', 'Carlos O.'] },
  { name: 'Negociação', count: 7, value: 'R$ 89K', contacts: ['Fernanda C.'] },
  { name: 'Fechamento', count: 4, value: 'R$ 52K', contacts: ['Pedro A.'] },
];

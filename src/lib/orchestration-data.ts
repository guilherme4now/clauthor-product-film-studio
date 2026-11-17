export type AgentStatus = 'idle' | 'queued' | 'working' | 'waiting' | 'completed' | 'failed';

export type AgentId = 'nina' | 'caio' | 'lia' | 'rafa';

export interface Agent {
  id: AgentId;
  name: string;
  role: string;
  responsibility: string;
  color: string;
  icon: 'network' | 'search' | 'document' | 'shield';
  activities: string[];
}

export interface TimelineMessage {
  id: string;
  agentId: AgentId;
  activity: string;
  text: string;
  timestamp: string;
  handoffTo?: AgentId;
  contextRef?: string;
  status: 'working' | 'completed' | 'waiting';
}

export interface ExecutionStep {
  id: number;
  agentId: AgentId;
  label: string;
  status: AgentStatus;
  duration?: string;
}

export interface ContextArtifact {
  id: string;
  label: string;
  type: 'request' | 'history' | 'policy' | 'draft' | 'review';
  verified: boolean;
  content: string;
}

export interface ExecutionInsight {
  label: string;
  value: string;
  type: 'elapsed' | 'steps' | 'errors' | 'event' | 'status';
}

export const agents: Record<AgentId, Agent> = {
  nina: {
    id: 'nina',
    name: 'Nina',
    role: 'Planejamento',
    responsibility: 'Interpretação, planejamento e coordenação',
    color: '#e53e3e',
    icon: 'network',
    activities: ['Entendendo', 'Planejando', 'Coordenando'],
  },
  caio: {
    id: 'caio',
    name: 'Caio',
    role: 'Contexto',
    responsibility: 'Pesquisa, contexto histórico e evidências',
    color: '#dc2626',
    icon: 'search',
    activities: ['Pesquisando', 'Analisando', 'Contexto pronto'],
  },
  lia: {
    id: 'lia',
    name: 'Lia',
    role: 'Resposta',
    responsibility: 'Síntese, escrita e geração de resposta',
    color: '#ef4444',
    icon: 'document',
    activities: ['Rascunhando', 'Sintetizando', 'Escrevendo'],
  },
  rafa: {
    id: 'rafa',
    name: 'Rafa',
    role: 'Revisão',
    responsibility: 'Validação, consistência e aprovação final',
    color: '#c81e1e',
    icon: 'shield',
    activities: ['Revisando', 'Validando', 'Aprovado'],
  },
};

export const agentList: Agent[] = [agents.nina, agents.caio, agents.lia, agents.rafa];

export const workflowFlow: AgentId[] = ['nina', 'caio', 'lia', 'rafa'];

export const timelineMessages: TimelineMessage[] = [
  {
    id: 'm1',
    agentId: 'nina',
    activity: 'Entendendo',
    text: 'Identifiquei o problema principal e organizei as informações necessárias para preparar uma resposta confiável.',
    timestamp: '12:44:01',
    handoffTo: 'caio',
    status: 'completed',
  },
  {
    id: 'm2',
    agentId: 'caio',
    activity: 'Analisando',
    text: 'Verifiquei o histórico disponível do cliente. Os pedidos anteriores foram concluídos com sucesso, então esta situação parece ser uma exceção.',
    timestamp: '12:44:14',
    contextRef: 'customer_history',
    handoffTo: 'nina',
    status: 'completed',
  },
  {
    id: 'm3',
    agentId: 'nina',
    activity: 'Coordenando',
    text: 'As descobertas do Caio confirmam a análise do histórico. Lia, use este contexto ao preparar a resposta.',
    timestamp: '12:44:28',
    handoffTo: 'lia',
    status: 'completed',
  },
  {
    id: 'm4',
    agentId: 'lia',
    activity: 'Escrevendo',
    text: 'Estou preparando uma resposta personalizada que reconhece o problema, explica os próximos passos e propõe uma resolução adequada.',
    timestamp: '12:44:42',
    handoffTo: 'rafa',
    status: 'completed',
  },
  {
    id: 'm5',
    agentId: 'rafa',
    activity: 'Revisando',
    text: 'O rascunho está consistente com o contexto disponível. Estou verificando tom, clareza e conformidade com a política antes da aprovação.',
    timestamp: '12:44:56',
    handoffTo: 'lia',
    status: 'completed',
  },
  {
    id: 'm6',
    agentId: 'lia',
    activity: 'Sintetizando',
    text: 'Incorporei o feedback do Rafa e melhorei a clareza da resolução proposta.',
    timestamp: '12:45:09',
    handoffTo: 'rafa',
    status: 'completed',
  },
  {
    id: 'm7',
    agentId: 'rafa',
    activity: 'Aprovado',
    text: 'A resposta final passou pela revisão. Está pronta para entrega.',
    timestamp: '12:45:22',
    status: 'completed',
  },
];

export const executionSteps: ExecutionStep[] = [
  { id: 1, agentId: 'nina', label: 'Análise do pedido', status: 'completed', duration: '1.2s' },
  { id: 2, agentId: 'caio', label: 'Busca de contexto', status: 'completed', duration: '2.4s' },
  { id: 3, agentId: 'nina', label: 'Encaminhamento', status: 'completed', duration: '0.3s' },
  { id: 4, agentId: 'lia', label: 'Rascunho da resposta', status: 'completed', duration: '3.1s' },
  { id: 5, agentId: 'rafa', label: 'Revisão de qualidade', status: 'completed', duration: '1.8s' },
  { id: 6, agentId: 'lia', label: 'Rodada de ajustes', status: 'completed', duration: '1.5s' },
  { id: 7, agentId: 'rafa', label: 'Aprovação final', status: 'completed', duration: '0.9s' },
];

export const contextArtifacts: ContextArtifact[] = [
  {
    id: 'c1',
    label: 'Customer request',
    type: 'request',
    verified: true,
    content: 'Reclamação sobre atraso na entrega — pedido fictício para demonstração.',
  },
  {
    id: 'c2',
    label: 'Customer history',
    type: 'history',
    verified: false,
    content: 'Histórico de pedidos anteriores consultado em modo demonstração. Nenhum dado real foi acessado.',
  },
  {
    id: 'c3',
    label: 'Response policy',
    type: 'policy',
    verified: true,
    content: 'Diretrizes de tom, reconhecimento de falhas e encaminhamento para canal privado.',
  },
  {
    id: 'c4',
    label: 'Draft response',
    type: 'draft',
    verified: false,
    content: 'Rascunho preparado pela Lia, revisado pelo Rafa. Aguardando entrega.',
  },
];

export const executionInsights: ExecutionInsight[] = [
  { label: 'Tempo decorrido', value: '00:01:21', type: 'elapsed' },
  { label: 'Etapas concluídas', value: '7 / 7', type: 'steps' },
  { label: 'Erros', value: '0', type: 'errors' },
  { label: 'Status final', value: 'Aprovado', type: 'status' },
];

export const executionId = 'EXEC-2078-04A-7F2D';

export const statusConfig: Record<AgentStatus, { label: string; color: string; bg: string }> = {
  idle: { label: 'Idle', color: '#606773', bg: 'rgba(96,103,115,0.08)' },
  queued: { label: 'Queued', color: '#858B98', bg: 'rgba(133,139,152,0.08)' },
  working: { label: 'Working', color: '#e53e3e', bg: 'rgba(229,62,62,0.1)' },
  waiting: { label: 'Waiting', color: '#f43f5e', bg: 'rgba(244,63,94,0.08)' },
  completed: { label: 'Completed', color: '#6bd68a', bg: 'rgba(107,214,138,0.06)' },
  failed: { label: 'Failed', color: '#e53e3e', bg: 'rgba(229,62,62,0.12)' },
};

export const navItems: { label: string; icon: 'live' | 'agents' | 'projects' | 'knowledge' | 'history' | 'settings'; active?: boolean }[] = [
  { label: 'Live Simulation', icon: 'live', active: true },
  { label: 'Agents', icon: 'agents' },
  { label: 'Projects', icon: 'projects' },
  { label: 'Knowledge Base', icon: 'knowledge' },
  { label: 'History', icon: 'history' },
  { label: 'Settings', icon: 'settings' },
];

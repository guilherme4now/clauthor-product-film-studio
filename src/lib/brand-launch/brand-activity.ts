import type { BrandRun, BrandStep, StepKey } from './domain';

export type BrandAgentStatus = 'ready' | 'queued' | 'working' | 'done' | 'failed' | 'skipped';
export const BRAND_AGENTS = [
  { id: 'brand-strategy', name: 'Nina', role: 'Estratégia de marca', activity: 'Entender briefing e definir posicionamento', color: '#f59e0b', steps: ['understand','positioning'] },
  { id: 'brand-naming', name: 'Lia', role: 'Naming e diferenciação', activity: 'Criar e avaliar nomes', color: '#a78bfa', steps: ['names','differentiation'] },
  { id: 'brand-research', name: 'Caio', role: 'Pesquisa INPI e domínios', activity: 'Consultar riscos e disponibilidade', color: '#60a5fa', steps: ['trademark','domains'] },
  { id: 'brand-dna', name: 'Eva', role: 'DNA e narrativa de marca', activity: 'Definir personalidade e narrativa', color: '#f472b6', steps: ['dna'] },
  { id: 'brand-identity', name: 'Davi', role: 'Design e identidade visual', activity: 'Criar logos, paleta e tipografia', color: '#fb7185', steps: ['identity'] },
  { id: 'brand-materials', name: 'Bia', role: 'Direção de arte e mockups', activity: 'Criar aplicações visuais', color: '#34d399', steps: ['mockups'] },
  { id: 'brand-web', name: 'Rafa', role: 'Tecnologia e site', activity: 'Montar site e preparar publicação', color: '#38bdf8', steps: ['website','launch'] },
] as const;
export type BrandAgentId = typeof BRAND_AGENTS[number]['id'];
export type BrandTask = BrandAgentId | 'pipeline';
export type BrandProgressRun = Pick<BrandRun, 'id' | 'status' | 'steps'>;
export type BrandActivity = {
  state: 'idle' | 'working' | 'done';
  activeStep: number;
  request: string;
  summary: string;
  statuses: Record<string, BrandAgentStatus>;
  completed: number;
  total: number;
};
function statusFor(steps: BrandStep[]): BrandAgentStatus {
  if (!steps.length) return 'ready';
  if (steps.some(s => s.status === 'processing')) return 'working';
  if (steps.some(s => s.status === 'failed')) return 'failed';
  if (steps.every(s => s.status === 'skipped')) return 'skipped';
  if (steps.every(s => s.status === 'completed' || s.status === 'skipped')) return 'done';
  return 'queued';
}

export function deriveBrandActivity(run: BrandProgressRun | null, task?: BrandTask | null, label = '', request = ''): BrandActivity {
  const steps = run?.steps ?? [];
  const statuses: Record<string, BrandAgentStatus> = Object.fromEntries(BRAND_AGENTS.map(agent => [
    agent.id, statusFor(steps.filter(step => (agent.steps as readonly StepKey[]).includes(step.key))),
  ]));
  // A running request may be waiting for a persisted status; do not mark unrelated
  // specialists complete or simulate stages on a timer.
  if (task && task !== 'pipeline') statuses[task] = 'working';
  const workingIndex = BRAND_AGENTS.findIndex(agent => statuses[agent.id] === 'working');
  const failedIndex = BRAND_AGENTS.findIndex(agent => statuses[agent.id] === 'failed');
  const completed = steps.filter(step => step.status === 'completed').length;
  const total = steps.filter(step => step.status !== 'skipped').length;
  const state = task || workingIndex >= 0 ? 'working' : total > 0 && completed === total ? 'done' : 'idle';
  const activeStep = workingIndex >= 0 ? workingIndex : failedIndex >= 0 ? failedIndex : 0;
  const active = workingIndex >= 0 ? BRAND_AGENTS[workingIndex] : null;
  const summary = task === 'pipeline'
    ? active ? active.activity : 'Preparando ou confirmando a próxima etapa…'
    : task ? label || active?.activity || 'Processando solicitação…'
    : active ? active.activity
    : failedIndex >= 0 ? 'Uma etapa precisa de atenção'
    : run?.status === 'awaiting_approval' ? 'Aguardando sua escolha de nome'
    : state === 'done' ? 'Etapas concluídas' : run ? 'Projeto disponível para continuar' : 'Seu time está pronto';
  return { state, activeStep, request, summary, statuses, completed, total };
}

export const INITIAL_BRAND_ACTIVITY = deriveBrandActivity(null);

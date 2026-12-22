export const MODULES = [
  { id: 'influencer', label: 'Influencer IA' },
  { id: 'propostas', label: 'Propostas & Contratos' },
  { id: 'brand-launch', label: 'Criar Marca / Branding' },
  { id: 'reels', label: 'Reels Studio' },
  { id: 'ad-video', label: 'Vídeo Publicitário' },
  { id: 'creatives', label: 'Carrossel & Artes IA' },
  { id: 'crm-erp', label: 'CRM & Financeiro' },
  { id: 'studio', label: 'Estúdio de Álbuns' },
] as const;
export type ModuleId = (typeof MODULES)[number]['id'];
export type ModuleVisibility = Record<ModuleId, boolean>;

export function defaultModuleVisibility(visible: boolean): ModuleVisibility {
  return Object.fromEntries(MODULES.map(({ id }) => [id, visible])) as ModuleVisibility;
}
export function moduleVisible(flags: ModuleVisibility, target: string): boolean {
  const id = target === 'studio-pets' || target === 'studio-natal' ? 'studio' : target;
  return !MODULES.some((module) => module.id === id) || flags[id as ModuleId] === true;
}
const SQUAD_MODULES: Record<string, ModuleId> = {
  'squad-influencer-ia': 'influencer', 'squad-seasonal-studio': 'studio',
  'squad-reels-ia': 'reels', 'squad-carrossel-viral': 'creatives',
  'squad-product-film': 'ad-video', 'time-publicitario': 'ad-video',
};
export function teamModuleVisible(flags: ModuleVisibility, team: { id: string; squadId?: string; mode?: string }): boolean {
  const mode = team.mode === 'ad-team' ? 'ad-video' : team.mode;
  return moduleVisible(flags, mode ?? '') && moduleVisible(flags, SQUAD_MODULES[team.squadId ?? team.id] ?? team.id);
}

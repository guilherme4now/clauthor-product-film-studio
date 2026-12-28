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
  const id = target === 'site-studio' ? 'brand-launch' : target === 'studio-pets' || target === 'studio-natal' ? 'studio' : target;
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

/** Chat opens Brand and Influencer; albums are paused; the public site and administrative flags are unchanged. */
export function chatModuleVisibility(configured: ModuleVisibility): ModuleVisibility {
  return { ...configured, studio: false, propostas: false, reels: false, 'ad-video': false, creatives: false, 'crm-erp': false };
}

/** Opening an existing workspace must not trigger naming or spend generation credits. */
export function isOpenBrandChatIntent(text: string): boolean {
  const normalized = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[.!?]+$/, '');
  return /^(?:(?:quero (?:abrir|acessar|usar)|abrir|acessar|usar|ir para|voltar para)\s+(?:(?:o|a)\s+)?)?(?:brand(?: studio| launch)?|branding|estudio de marca|criar marca|minhas marcas)$/.test(normalized);
}

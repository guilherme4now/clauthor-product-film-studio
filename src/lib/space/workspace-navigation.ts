import { moduleVisible, type ModuleVisibility } from './module-visibility';

export const OPEN_CREATE_MENU_EVENT = 'clauthor:open-create-menu';
export const WORKSPACE_CREATION_ITEMS = [
  { view: 'studio', label: 'Álbum de fotos' },
  { view: 'brand-launch', label: 'Criar marca' },
  { view: 'influencer', label: 'Influencer IA' },
  { view: 'creatives', label: 'Artes e carrosséis' },
  { view: 'ad-video', label: 'Vídeo publicitário' },
  { view: 'reels', label: 'Reels' },
  { view: 'propostas', label: 'Propostas e contratos' },
  { view: 'crm-erp', label: 'CRM e financeiro' },
] as const;
export function visibleCreationItems(flags: ModuleVisibility) {
  return WORKSPACE_CREATION_ITEMS.filter(({ view }) => moduleVisible(flags, view));
}
export function workspaceNavActive(href: string, search: Pick<URLSearchParams, 'get'>): boolean {
  const target = new URLSearchParams(href.split('?')[1]);
  const view = target.get('view') ?? 'home';
  if ((search.get('view') ?? 'home') !== view) return false;
  if (target.has('tab')) return search.get('tab') === target.get('tab');
  if (view === 'history') return search.get('tab') !== 'creatives';
  return true;
}

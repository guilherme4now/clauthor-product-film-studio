import { brandEntryHref } from '../brand-launch/entry-intent';
import { moduleVisible, type ModuleVisibility } from './module-visibility';

export const SITE_WORKSPACE_HREF = '/space?view=site-studio';
export const OPEN_CREATE_MENU_EVENT = 'clauthor:open-create-menu';
export const WORKSPACE_CREATION_ITEMS = [
  { view: 'studio', label: 'Álbum de fotos', href: '/space?view=studio' },
  { view: 'brand-launch', label: 'Marca completa', href: brandEntryHref('complete') },
  { view: 'brand-launch', label: '15 postagens', href: brandEntryHref('posts') },
  { view: 'site-studio', label: 'Site profissional', href: SITE_WORKSPACE_HREF },
  { view: 'brand-launch', label: 'Logo', href: brandEntryHref('logo') },
  { view: 'brand-launch', label: 'Mockups', href: brandEntryHref('mockups') },
  { view: 'influencer', label: 'Influencer IA', href: '/space?view=influencer' },
  { view: 'creatives', label: 'Artes e carrosséis', href: '/space?view=creatives' },
  { view: 'ad-video', label: 'Vídeo publicitário', href: '/space?view=ad-video&tool=commercial' },
  { view: 'reels', label: 'Reels', href: '/space?view=reels' },
  { view: 'propostas', label: 'Propostas e contratos', href: '/space?view=propostas' },
  { view: 'crm-erp', label: 'CRM e financeiro', href: '/space?view=crm-erp' },
] as const;
export function visibleCreationItems(flags: ModuleVisibility) {
  return WORKSPACE_CREATION_ITEMS.filter(({ view }) => moduleVisible(flags, view));
}
export function workspaceNavActive(href: string, search: Pick<URLSearchParams, 'get'>): boolean {
  const target = new URLSearchParams(href.split('?')[1]);
  const view = target.get('view') ?? 'home';
  if (view === 'home' && search.get('view') === 'site-studio') return true;
  if (view === 'solutions' && ['agents', 'explore'].includes(search.get('view') ?? '')) return true;
  if ((search.get('view') ?? 'home') !== view) return false;
  if (target.has('tab')) return search.get('tab') === target.get('tab');
  if (view === 'history') return search.get('tab') !== 'creatives';
  return true;
}

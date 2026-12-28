/** Stable first-party routes. No user-supplied URL is ever accepted as a workspace destination. */
export const WORKSPACE_ORIGIN = 'https://clauthor.com';
export const DRAFT_EVENT = 'clauthor:native-draft:v1';
export const MAX_DRAFT_LENGTH = 2000;

export const WORKSPACES = {
  chat: { title: 'Chat', path: '/space?view=home' },
  brand: { title: 'Criar marca', path: '/space?view=brand-launch&tool=complete' },
  posts: { title: '15 postagens', path: '/space?view=brand-launch&tool=posts' },
  influencer: { title: 'Influencer IA', path: '/space?view=brand-launch&tool=influencer' },
  site: { title: 'Criar site', path: '/space?view=brand-launch&tool=website' },
  photos: { title: 'Estúdio de fotos', path: '/space?view=studio' },
  videos: { title: 'Criar vídeos', path: '/space?view=ad-video' },
  projects: { title: 'Meus projetos', path: '/space?view=history&tab=creatives' },
  account: { title: 'Minha conta', path: '/space?view=account' },
} as const;

export type WorkspaceKey = keyof typeof WORKSPACES;
export type NativeDraft = { id: string; text: string };
export type WorkspaceMessage =
  | { type: 'clauthor:ready'; version: 1 }
  | { type: 'clauthor:draft-result'; version: 1; id: string; status: 'accepted' | 'occupied' | 'unavailable' };

export function workspaceUrl(key: WorkspaceKey): string {
  if (!Object.hasOwn(WORKSPACES, key)) throw new Error('Unknown workspace');
  return WORKSPACE_ORIGIN + WORKSPACES[key].path;
}

export function isTrustedWorkspaceUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.origin === WORKSPACE_ORIGIN && !url.username && !url.password;
  } catch { return false; }
}

export function workspaceKeyForUrl(raw: string): WorkspaceKey | null {
  if (!isTrustedWorkspaceUrl(raw)) return null;
  const url = new URL(raw);
  if (url.pathname !== '/space') return null;
  switch (url.searchParams.get('view') ?? 'home') {
    case 'home': return 'chat';
    case 'brand-launch': {
      switch (url.searchParams.get('tool')) {
        case 'posts': return 'posts';
        case 'influencer': return 'influencer';
        case 'website': return 'site';
        default: return 'brand';
      }
    }
    case 'studio': return 'photos';
    case 'ad-video': return 'videos';
    case 'history': return 'projects';
    case 'account': return 'account';
    default: return null;
  }
}

export function isWorkspaceMessageUrl(raw: string): boolean {
  if (!isTrustedWorkspaceUrl(raw)) return false;
  try { const url = new URL(raw); return url.pathname === '/space' && (url.searchParams.get('view') ?? 'home') === 'home'; } catch { return false; }
}

export function validDraft(value: unknown): value is NativeDraft {
  if (!value || typeof value !== 'object') return false;
  const d = value as Partial<NativeDraft>;
  return typeof d.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(d.id)
    && typeof d.text === 'string' && d.text.trim().length >= 2 && d.text.length <= MAX_DRAFT_LENGTH;
}

export function parseWorkspaceMessage(data: string, url: string): WorkspaceMessage | null {
  if (!isWorkspaceMessageUrl(url) || typeof data !== 'string' || data.length > 500) return null;
  try {
    const m = JSON.parse(data);
    if (m?.version !== 1) return null;
    if (m.type === 'clauthor:ready') return { type: m.type, version: 1 };
    if (m.type === 'clauthor:draft-result' && typeof m.id === 'string' &&
        /^[a-zA-Z0-9_-]{1,80}$/.test(m.id) && ['accepted','occupied','unavailable'].includes(m.status)) {
      return { type: m.type, version: 1, id: m.id, status: m.status };
    }
  } catch { /* Untrusted page data must never trigger native actions. */ }
  return null;
}

export function createDraftInjection(draft: NativeDraft): string {
  if (!validDraft(draft)) throw new Error('Invalid draft');
  // The text stays inside the app/page memory, never the URL, logs or a network request.
  const details = JSON.stringify({ id: draft.id, text: draft.text }).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `if (window.location.origin === ${JSON.stringify(WORKSPACE_ORIGIN)} && window.location.pathname === "/space" && (new URL(window.location.href).searchParams.get("view") || "home") === "home") { window.dispatchEvent(new CustomEvent(${JSON.stringify(DRAFT_EVENT)}, {detail:${details}})); } true;`;
}

export function navigateWorkspaceInjection(key: WorkspaceKey): string {
  // This helper only accepts known keys, never an arbitrary link from the website.
  return `if(window.location.origin === ${JSON.stringify(WORKSPACE_ORIGIN)}) { window.location.assign(${JSON.stringify(workspaceUrl(key))}); } true;`;
}

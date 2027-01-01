export const BRAND_ENTRY_TOOLS = ['complete', 'logo', 'mockups', 'posts', 'website', 'influencer', 'commercial'] as const;
export type BrandEntryTool = typeof BRAND_ENTRY_TOOLS[number];
export const BRAND_ENTRY_LABELS: Record<BrandEntryTool, string> = {
  complete: 'Marca completa', mockups: 'Mockups', posts: '15 postagens', influencer: 'UGC', website: 'Site', logo: 'Logo', commercial: 'Vídeo publicitário',
};
export function parseBrandEntryTool(value: string | null | undefined): BrandEntryTool {
  return BRAND_ENTRY_TOOLS.find(tool => tool === value) ?? 'complete';
}
export function brandEntryCategory(tool: BrandEntryTool): 'marca' | 'artes' | 'influencer' | 'website' | 'mockups' | 'commercial' {
  return tool === 'commercial' ? 'commercial' : tool === 'mockups' ? 'mockups' : tool === 'posts' ? 'artes' : tool === 'influencer' ? 'influencer' : tool === 'website' ? 'website' : 'marca';
}
/** Explicit new creation clears only this account/tab's resume pointers.
 * A reload never calls this; previously saved projects remain in history.
 */
export function clearBrandEntryResume(ownerId?: string, tool?: BrandEntryTool): void {
  if (typeof window === 'undefined') return;
  // A new brand in one studio must not erase an unrelated unfinished video/logo.
  const clearIfMatching = (storage: Storage, key: string, actualField: 'purpose' | 'entryTool') => {
    if (!tool) { storage.removeItem(key); return; }
    const raw = storage.getItem(key);
    if (!raw) return;
    try {
      const value = JSON.parse(raw);
      if ((value?.[actualField] ?? value?.routeTool) === tool) storage.removeItem(key);
    } catch { /* malformed legacy data cannot be matched safely */ }
  };
  try {
    if (ownerId) {
      clearIfMatching(localStorage, 'clauthor:brand:last:' + ownerId, 'purpose');
      const key = 'clauthor:brand:start:v1:' + ownerId;
      clearIfMatching(localStorage, key, 'entryTool');
      for (const candidate of tool ? [tool] : BRAND_ENTRY_TOOLS) localStorage.removeItem(key + ':' + candidate);
    }
  } catch { /* storage may be unavailable */ }
  try {
    const key = 'clauthor:brand:start:v1:visitor';
    clearIfMatching(sessionStorage, key, 'entryTool');
    for (const candidate of tool ? [tool] : BRAND_ENTRY_TOOLS) sessionStorage.removeItem(key + ':' + candidate);
  } catch { /* storage may be unavailable */ }
}
export function brandEntryNeedsNaming(tool: BrandEntryTool): boolean {
  return tool === 'complete';
}

/** Links from the chat must carry both the workspace and the selected tool. */
export function brandEntryHref(tool: BrandEntryTool): string {
  return '/space?view=brand-launch&tool=' + tool;
}

/** A brand explicitly selected in this chat can be reused without a second picker.
 * New complete-brand creation and standalone tools retain their existing paths.
 * The recipient must resolve this run against the authenticated owner's saved projects.
 */
export function brandReuseHref(tool: string, runId: string | undefined): string | null {
  if (!runId || !BRAND_ENTRY_TOOLS.some(candidate => candidate === tool) || tool === 'complete') return null;
  return brandEntryHref(tool as BrandEntryTool) + '&pick=brand&brandRun=' + encodeURIComponent(runId);
}

/** Only guides the composer; choosing a tool never submits or starts a generation. */
export type BrandComposerTool = BrandEntryTool | 'identity' | 'materials' | 'commercial';
export type BrandComposerContext = { label: string; placeholder: string };
const BRAND_COMPOSER_CONTEXTS: Record<BrandComposerTool, BrandComposerContext> = {
  complete: { label: 'Marca completa', placeholder: 'Como é o seu negócio?' },
  logo: { label: 'Logo', placeholder: 'Estilo e cores do logo…' },
  mockups: { label: 'Mockups', placeholder: 'Onde aplicar sua marca?' },
  website: { label: 'Site', placeholder: 'Como será seu site?' },
  posts: { label: '15 postagens', placeholder: 'Ex.: Tenho um restaurante japonês. Crie 15 postagens de sushi.' },
  influencer: { label: 'UGC', placeholder: 'Seu produto e ideia para o vídeo UGC…' },
  identity: { label: 'Identidade visual', placeholder: 'Direção visual da marca…' },
  commercial: { label: 'Vídeo publicitário', placeholder: 'Ajuste opcional para seu comercial…' },
  materials: { label: 'Materiais gráficos', placeholder: 'Quais peças deseja criar?' },
};
export function brandComposerContext(tool: BrandComposerTool): BrandComposerContext {
  return BRAND_COMPOSER_CONTEXTS[tool];
}

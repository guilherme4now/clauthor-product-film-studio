export const BRAND_ENTRY_TOOLS = ['complete', 'posts', 'influencer', 'website', 'logo'] as const;
export type BrandEntryTool = typeof BRAND_ENTRY_TOOLS[number];
export const BRAND_ENTRY_LABELS: Record<BrandEntryTool, string> = {
  complete: 'Marca completa', posts: '15 postagens', influencer: 'Influencer IA', website: 'Site', logo: 'Logo',
};
export function parseBrandEntryTool(value: string | null | undefined): BrandEntryTool {
  return BRAND_ENTRY_TOOLS.find(tool => tool === value) ?? 'complete';
}
export function brandEntryCategory(tool: BrandEntryTool): 'marca' | 'artes' | 'influencer' | 'website' {
  return tool === 'posts' ? 'artes' : tool === 'influencer' ? 'influencer' : tool === 'website' ? 'website' : 'marca';
}
export function brandEntryNeedsNaming(tool: BrandEntryTool): boolean {
  return tool === 'complete';
}

/** Links from the chat must carry both the workspace and the selected tool. */
export function brandEntryHref(tool: BrandEntryTool): string {
  return '/space?view=brand-launch&tool=' + tool;
}

/** Only guides the composer; choosing a tool never submits or starts a generation. */
export type BrandComposerTool = BrandEntryTool | 'mockups' | 'identity' | 'materials';
export type BrandComposerContext = { label: string; placeholder: string };
const BRAND_COMPOSER_CONTEXTS: Record<BrandComposerTool, BrandComposerContext> = {
  complete: { label: 'Marca completa', placeholder: 'Descreva seu negócio e a marca que deseja criar…' },
  logo: { label: 'Logo', placeholder: 'Descreva o estilo, cores ou ajustes do seu logo…' },
  mockups: { label: 'Mockups', placeholder: 'Em quais materiais deseja aplicar sua marca?' },
  website: { label: 'Site', placeholder: 'Descreva o site ou o ajuste que deseja fazer…' },
  posts: { label: '15 postagens', placeholder: 'Qual campanha ou tema você deseja criar?' },
  influencer: { label: 'Influencer IA', placeholder: 'Descreva o apresentador virtual e seu produto…' },
  identity: { label: 'Identidade visual', placeholder: 'Descreva a direção visual ou os ajustes da marca…' },
  materials: { label: 'Materiais gráficos', placeholder: 'Quais peças da marca você deseja criar?' },
};
export function brandComposerContext(tool: BrandComposerTool): BrandComposerContext {
  return BRAND_COMPOSER_CONTEXTS[tool];
}

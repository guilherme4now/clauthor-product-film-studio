export const BRAND_ENTRY_TOOLS = ['complete', 'logo', 'mockups', 'posts', 'website', 'influencer'] as const;
export type BrandEntryTool = typeof BRAND_ENTRY_TOOLS[number];
export const BRAND_ENTRY_LABELS: Record<BrandEntryTool, string> = {
  complete: 'Marca completa', mockups: 'Mockups', posts: '15 postagens', influencer: 'Influencer IA', website: 'Site', logo: 'Logo',
};
export function parseBrandEntryTool(value: string | null | undefined): BrandEntryTool {
  return BRAND_ENTRY_TOOLS.find(tool => tool === value) ?? 'complete';
}
export function brandEntryCategory(tool: BrandEntryTool): 'marca' | 'artes' | 'influencer' | 'website' | 'mockups' {
  return tool === 'mockups' ? 'mockups' : tool === 'posts' ? 'artes' : tool === 'influencer' ? 'influencer' : tool === 'website' ? 'website' : 'marca';
}
export function brandEntryNeedsNaming(tool: BrandEntryTool): boolean {
  return tool === 'complete';
}

/** Links from the chat must carry both the workspace and the selected tool. */
export function brandEntryHref(tool: BrandEntryTool): string {
  return '/space?view=brand-launch&tool=' + tool;
}

/** Only guides the composer; choosing a tool never submits or starts a generation. */
export type BrandComposerTool = BrandEntryTool | 'identity' | 'materials';
export type BrandComposerContext = { label: string; placeholder: string };
const BRAND_COMPOSER_CONTEXTS: Record<BrandComposerTool, BrandComposerContext> = {
  complete: { label: 'Marca completa', placeholder: 'Como é o seu negócio?' },
  logo: { label: 'Logo', placeholder: 'Estilo e cores do logo…' },
  mockups: { label: 'Mockups', placeholder: 'Onde aplicar sua marca?' },
  website: { label: 'Site', placeholder: 'Como será seu site?' },
  posts: { label: '15 postagens', placeholder: 'Ex.: Tenho um restaurante japonês. Crie 15 postagens de sushi.' },
  influencer: { label: 'Influencer IA', placeholder: 'Seu produto e influencer…' },
  identity: { label: 'Identidade visual', placeholder: 'Direção visual da marca…' },
  materials: { label: 'Materiais gráficos', placeholder: 'Quais peças deseja criar?' },
};
export function brandComposerContext(tool: BrandComposerTool): BrandComposerContext {
  return BRAND_COMPOSER_CONTEXTS[tool];
}

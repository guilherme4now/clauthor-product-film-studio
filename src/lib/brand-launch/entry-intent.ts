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

import type { AdminBrandingCollection } from './admin-branding-catalog';

export type BrandToolReference = { id: string; title: string; src: string; custom: boolean; identityBoard: boolean };

/** Only the published branding catalog is eligible; never use customer-private assets. */
export function selectBrandToolReferences(collections: AdminBrandingCollection[], tool: 'logo' | 'mockups'): BrandToolReference[] {
  const results: BrandToolReference[] = [];
  for (const collection of collections) {
    if (!collection.isPublished || !collection.showInBranding) continue;
    for (const item of collection.items) {
      if (!item.isPublished || !item.src || (item.mimeType && !item.mimeType.startsWith('image/'))) continue;
      if (!['logo', 'reference', 'visual_art'].includes(item.kind)) continue;
      const identityBoard = collection.id.startsWith('builtin-brand-board-');
      const label = [collection.title, item.title, item.campaign, item.theme].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const matches = tool === 'logo'
        ? item.kind === 'logo' || item.format === 'logo' || collection.category === 'logos'
        : identityBoard || (item.kind !== 'logo' && /\b(mockups?|brand boards?|pranchas?|identidade visual|materiais graficos)\b/i.test(label));
      if (matches || (tool === 'logo' && identityBoard)) {
        results.push({ id: item.id, title: item.title, src: item.src, custom: !collection.isBuiltIn || !!item.storagePath, identityBoard });
      }
    }
  }
  const seen = new Set<string>();
  return results.sort((a, b) => Number(b.custom) - Number(a.custom) || Number(b.identityBoard) - Number(a.identityBoard))
    .filter(item => { if (seen.has(item.src)) return false; seen.add(item.src); return true; });
}

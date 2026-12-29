export const BRAND_PROJECT_MEDIA_SLOTS = ['logo', 'product', 'location'] as const;
export type BrandProjectMediaSlot = typeof BRAND_PROJECT_MEDIA_SLOTS[number];
export const BRAND_PROJECT_MEDIA_LABELS: Record<BrandProjectMediaSlot, string> = {
  logo: 'Logo oficial', product: 'Foto do produto', location: 'Foto do estabelecimento',
};
export const BRAND_PROJECT_MEDIA_MAX_BYTES = 2_000_000;
export type BrandProjectMediaAsset = { id: string; title: string; storagePath: string; createdAt: string; previewUrl: string | null };
export type BrandProjectMedia = Partial<Record<BrandProjectMediaSlot, BrandProjectMediaAsset>>;
/** A shared product photo can be linked to drafts without becoming draft-owned. */
export function isSharedBrandProductPath(path: string): boolean {
  return /^[^/]+\/brand-media\/[a-zA-Z0-9_-]+\/product\/[a-f0-9-]+\.(jpg|png)$/i.test(path);
}
export function isProjectMediaPath(user: string, project: string, slot: BrandProjectMediaSlot, path: string): boolean {
  if (!/^[a-zA-Z0-9_-]+$/.test(user) || !/^[a-zA-Z0-9_-]+$/.test(project)) return false;
  const prefix=`${user}/brand-media/${project}/${slot}/`;
  return path.startsWith(prefix) && /^[a-f0-9-]+\.(jpg|png)$/i.test(path.slice(prefix.length));
}

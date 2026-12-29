import { z } from 'zod';
import { GRAPHIC_MATERIALS_3D_SHOWCASE } from '@/lib/brand-launch/graphic-materials-showcase';
export const BRAND_ARTWORK_FORMATS = ['instagram_post', 'stories', 'ad_banner', 'custom'] as const;
export type BrandArtworkFormat = typeof BRAND_ARTWORK_FORMATS[number];

export const brandArtworkProjectIdSchema = z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/);
export const brandArtworkMaterialIdSchema = z.string().refine(id => GRAPHIC_MATERIALS_3D_SHOWCASE.some(item => item.id === id));
export const brandArtworkMetadataSchema = z.object({
  id: z.string().uuid(), format: z.enum(BRAND_ARTWORK_FORMATS),
  instruction: z.string().min(3).max(600), engine: z.string().min(1).max(200),
  createdAt: z.string().datetime(), materialId: brandArtworkMaterialIdSchema.optional(),
  sourceId: z.string().uuid().optional(), model: z.string().max(200).optional(),
  provider: z.string().max(200).optional(),
});

export type BrandArtworkMetadata = {
  id: string;
  format: BrandArtworkFormat;
  instruction: string;
  engine: string;
  createdAt: string;
  materialId?: string;
  sourceId?: string;
  model?: string;
  provider?: string;
};

export type BrandArtwork = BrandArtworkMetadata & {
  /** Fresh private signed URL, or an in-memory raster when storage is unavailable. */
  url: string | null;
  saved: boolean;
};

export type BrandArtworkPage = { items: BrandArtwork[]; nextOffset: number | null };
export const BRAND_ARTWORK_MAX_BYTES = 15_000_000;
export const BRAND_ARTWORK_MAX_DATA_URL = Math.ceil(BRAND_ARTWORK_MAX_BYTES / 3) * 4 + 100;

/** Keep independent versions, replace expired links, and never drop an unsaved result on refresh. */
export function mergeBrandArtworks(previous: BrandArtwork[], incoming: BrandArtwork[]): BrandArtwork[] {
  const entries = new Map(previous.map(art => [art.id, art]));
  for (const art of incoming) {
    const existing = entries.get(art.id);
    if (existing?.saved && !art.saved) continue;
    entries.set(art.id, art);
  }
  return [...entries.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

export function latestBrandMaterialUrls(items: BrandArtwork[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const art of items) {
    if (art.materialId && art.url && !result[art.materialId]) result[art.materialId] = art.url;
  }
  return result;
}

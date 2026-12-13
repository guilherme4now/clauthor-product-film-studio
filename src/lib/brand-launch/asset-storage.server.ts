/**
 * Supabase Storage CDN helper for Nano Banana generated brand images.
 * Uploads `data:image/...;base64,...` binaries to the public `brand-assets` bucket
 * (auto-creating the bucket once if missing) and returns a lightweight CDN public URL
 * instead of storing multi-megabyte base64 strings inside JSON or HTML.
 *
 * Non-blocking fallback: returns the original `dataUrl` if Storage is unavailable (e.g. unit tests).
 */
import crypto from 'node:crypto';
import { createServiceClient, env } from '@/lib/backend/clients.server';

const BUCKET = 'brand-assets';
let bucketReady = false;

function hasSupabaseConfig(): boolean {
  return Boolean(
    (env('SUPABASE_URL') || env('VITE_SUPABASE_URL')) &&
      env('SUPABASE_SERVICE_ROLE_KEY'),
  );
}

function decodeImageDataUrl(dataUrl: string): { buffer: Buffer; mimeType: string; ext: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  const ext =
    mimeType.includes('jpeg') || mimeType.includes('jpg')
      ? 'jpg'
      : mimeType.includes('webp')
        ? 'webp'
        : 'png';
  return { buffer: Buffer.from(match[2], 'base64'), mimeType, ext };
}

function slug(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'brand'
  );
}

/**
 * Uploads a Nano Banana data URL to Supabase Storage (`brand-assets`) and returns its public CDN URL.
 * Falls back cleanly to the original URL if Storage is not configured or upload fails.
 */
export async function persistBrandAssetImage(
  imageDataUrl: string,
  meta: { brandName: string; kind: string },
): Promise<string> {
  if (!imageDataUrl.startsWith('data:image/') || !hasSupabaseConfig() || process.env.VITEST) {
    return imageDataUrl;
  }

  const decoded = decodeImageDataUrl(imageDataUrl);
  if (!decoded) return imageDataUrl;

  try {
    const admin = createServiceClient();
    if (!bucketReady) {
      await admin.storage.createBucket(BUCKET, { public: true }).catch(() => {
        // Bucket already exists — ignore
      });
      bucketReady = true;
    }

    const path = `${slug(meta.brandName)}/${slug(meta.kind)}-${crypto.randomUUID().slice(0, 8)}.${decoded.ext}`;
    const { error } = await admin.storage.from(BUCKET).upload(path, decoded.buffer, {
      contentType: decoded.mimeType,
      cacheControl: '31536000',
      upsert: false,
    });
    if (error) {
      console.warn('[brand-launch:storage] Upload failed, keeping data URL:', error.message);
      return imageDataUrl;
    }

    const { data } = admin.storage.from(BUCKET).getPublicUrl(path);
    return data?.publicUrl || imageDataUrl;
  } catch (err) {
    console.warn('[brand-launch:storage] Exception, keeping data URL:', err instanceof Error ? err.message : err);
    return imageDataUrl;
  }
}

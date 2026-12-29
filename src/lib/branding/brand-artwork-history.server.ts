import { z } from 'zod';
import { createServiceClient } from '@/lib/backend/clients.server';
import { storageProvider } from '@/lib/ai/providers.server';
import { detectBrandRasterMime } from './admin-branding-upload-rules';
import { BRAND_ARTWORK_MAX_BYTES, BRAND_ARTWORK_MAX_DATA_URL, brandArtworkMetadataSchema, brandArtworkProjectIdSchema, type BrandArtwork, type BrandArtworkMetadata, type BrandArtworkPage } from './brand-artwork-history';

const BUCKET = 'squad-attachments';
const PAGE_SIZE = 18;
const mimeSchema = z.enum(['image/png', 'image/jpeg', 'image/webp']);
type RasterMime = z.infer<typeof mimeSchema>;
const recordSchema = brandArtworkMetadataSchema.extend({ mime: mimeSchema });
type ArtworkRecord = z.infer<typeof recordSchema>;

function prefix(owner: string, project: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(owner) || !brandArtworkProjectIdSchema.safeParse(project).success) {
    throw new Error('Projeto de marca inválido.');
  }
  return `${owner}/brand-artworks/${project}`;
}
const recordPath = (owner: string, project: string, id: string) =>
  `${prefix(owner, project)}/records/${z.string().uuid().parse(id)}.json`;
const imagePath = (owner: string, project: string, record: ArtworkRecord) =>
  `${prefix(owner, project)}/images/${record.id}.${record.mime === 'image/jpeg' ? 'jpg' : record.mime === 'image/webp' ? 'webp' : 'png'}`;

function raster(dataUrl: string) {
  if (dataUrl.length > BRAND_ARTWORK_MAX_DATA_URL) throw new Error('A arte excede o limite de armazenamento.');
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) throw new Error('Imagem da arte inválida.');
  const mime = mimeSchema.parse(match[1]);
  const bytes = Buffer.from(match[2]!, 'base64');
  if (bytes.length > BRAND_ARTWORK_MAX_BYTES || detectBrandRasterMime(bytes) !== mime) throw new Error('Imagem da arte inválida.');
  return { mime, bytes };
}

/** Do not confuse storage outages with an empty gallery. Derive all paths from the authenticated scope. */
async function readRecord(owner: string, project: string, id: string): Promise<ArtworkRecord | null> {
  const { data, error } = await createServiceClient().storage.from(BUCKET).download(recordPath(owner, project, id));
  if (error) {
    const status = String((error as { statusCode?: unknown }).statusCode ?? '');
    if (status === '404' || /object not found/i.test(error.message)) return null;
    throw new Error('Não foi possível consultar as artes salvas.');
  }
  if (!data) throw new Error('Arquivo da arte indisponível.');
  const record = recordSchema.parse(JSON.parse(await data.text()));
  if (record.id !== id) throw new Error('Registro da arte inválido.');
  return record;
}

async function present(owner: string, project: string, record: ArtworkRecord, fallback?: string): Promise<BrandArtwork> {
  const { mime: _mime, ...metadata } = record;
  // The record and binary are already durable, even if a temporary signed URL cannot be produced.
  const url = await storageProvider.createSignedUrl(imagePath(owner, project, record), 3600).catch(() => null);
  return { ...metadata, saved: true, url: url ?? fallback ?? null };
}

/** Independent immutable records: two simultaneous creations cannot overwrite a shared JSON index. */
export async function saveBrandArtworkServer(owner: string, project: string, metadata: BrandArtworkMetadata, dataUrl: string): Promise<BrandArtwork> {
  prefix(owner, project);
  const validated = brandArtworkMetadataSchema.parse(metadata);
  const previous = await readRecord(owner, project, validated.id);
  if (previous) return present(owner, project, previous);
  const { mime, bytes } = raster(dataUrl);
  const record = recordSchema.parse({ ...validated, mime });
  await storageProvider.uploadBinary(imagePath(owner, project, record), bytes, mime);
  await storageProvider.writeJson(recordPath(owner, project, record.id), record);
  return present(owner, project, record, dataUrl);
}

export async function loadBrandArtworkServer(owner: string, project: string, id: string): Promise<BrandArtwork> {
  const record = await readRecord(owner, project, id);
  if (!record) throw new Error('Arte não encontrada neste projeto.');
  return present(owner, project, record);
}

export async function listBrandArtworksServer(owner: string, project: string, offset = 0): Promise<BrandArtworkPage> {
  const folder = `${prefix(owner, project)}/records`;
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Página inválida.');
  const { data, error } = await createServiceClient().storage.from(BUCKET).list(folder, {
    limit: PAGE_SIZE + 1, offset, sortBy: { column: 'created_at', order: 'desc' },
  });
  if (error || !data) throw new Error('Não foi possível consultar as artes salvas.');
  const items = await Promise.all(data.slice(0, PAGE_SIZE).map(async item => {
    const match = /^([a-f0-9-]{36})\.json$/i.exec(item.name);
    if (!match || !z.string().uuid().safeParse(match[1]).success) return null;
    const record = await readRecord(owner, project, match[1]!);
    return record ? present(owner, project, record) : null;
  }));
  return { items: items.filter((item): item is BrandArtwork => item !== null), nextOffset: data.length > PAGE_SIZE ? offset + PAGE_SIZE : null };
}

/** Canvas edits create a new version; the original result stays untouched. */
export async function editBrandArtworkServer(owner: string, project: string, sourceId: string, dataUrl: string): Promise<BrandArtwork> {
  const source = await readRecord(owner, project, sourceId);
  if (!source) throw new Error('A arte original não pertence a este projeto.');
  const { mime: _mime, ...metadata } = source;
  return saveBrandArtworkServer(owner, project, {
    ...metadata, id: crypto.randomUUID(), sourceId, createdAt: new Date().toISOString(), engine: 'Canvas · Edição salva',
  }, dataUrl);
}

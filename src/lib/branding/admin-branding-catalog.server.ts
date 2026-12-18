/**
 * Admin Branding Studio Catalog Server Service.
 *
 * Mirrors `src/lib/studio/albums-catalog.server.ts`:
 *  - Verifies admin strictly via `user_roles` (`role = 'admin'`).
 *  - Persists catalog metadata in Storage `system/branding-studio/catalog.json`.
 *  - Uploads images, videos (MP4/WebM), logos, and HTML templates cleanly to Storage.
 */
import { createServiceClient } from '@/lib/backend/clients.server';
import { storageProvider } from '@/lib/ai/providers.server';
import {
  BUILTIN_BRANDING_COLLECTIONS,
  EMPTY_ADMIN_BRANDING_STORE,
  buildDefaultBrandingPrompt,
  mergeAdminBrandingCatalog,
  slugifyBrandingTitle,
  type AdminBrandingAsset,
  type AdminBrandingAssetKind,
  type AdminBrandingCatalogStore,
  type AdminBrandingCategory,
  type AdminBrandingCollection,
  type AdminBrandingFormat,
} from './admin-branding-catalog';
import type { BrandingSegmentId } from './segment-intelligence';
import { detectBrandRasterMime, isAssetInCollectionScope, MAX_BRAND_REFERENCE_BYTES, uploadScopeError } from './admin-branding-upload-rules';

const CATALOG_PATH = 'system/branding-studio/catalog.json';
const MEDIA_PREFIX = 'system/branding-studio/media/';
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24;

export interface AdminBrandingStorageAdapter {
  isAdmin(userId: string): Promise<boolean>;
  readStore(): Promise<AdminBrandingCatalogStore>;
  writeStore(store: AdminBrandingCatalogStore): Promise<void>;
  uploadBinary(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  createSignedUrl(path: string): Promise<string | null>;
}

const defaultAdapter: AdminBrandingStorageAdapter = {
  async isAdmin(userId) {
    try {
      const admin = createServiceClient();
      const { data, error } = await admin
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .eq('role', 'admin')
        .maybeSingle();
      return !error && Boolean(data);
    } catch {
      return false;
    }
  },
  async readStore() {
    // Unlike the generic storage fallback, never treat a failed/corrupt read as an empty catalog.
    const { data, error } = await createServiceClient().storage.from('squad-attachments').download(CATALOG_PATH);
    if (error || !data) {
      const status = String((error as { statusCode?: string; status?: number } | null)?.statusCode ?? (error as { status?: number } | null)?.status ?? '');
      if ((status === '404' || /object not found/i.test(error?.message || '')) && /not found|does not exist/i.test(error?.message || '')) return structuredClone(EMPTY_ADMIN_BRANDING_STORE);
      throw new Error('Não foi possível ler o acervo de Branding. Nenhum arquivo foi alterado.');
    }
    const raw = JSON.parse(await data.text()) as AdminBrandingCatalogStore;
    if (!raw || !Array.isArray(raw.collections) || !Array.isArray(raw.deletedCollectionIds) || !Array.isArray(raw.deletedAssetIds)) throw new Error('Acervo de Branding inválido. Nenhum arquivo foi alterado.');
    return { ...raw, version: 1 };
  },
  async writeStore(store) {
    await storageProvider.writeJson(CATALOG_PATH, store);
  },
  async uploadBinary(path, bytes, contentType) {
    await storageProvider.uploadBinary(path, bytes, contentType);
  },
  async createSignedUrl(path) {
    try {
      return await storageProvider.createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    } catch {
      return null;
    }
  },
};

let activeAdapter: AdminBrandingStorageAdapter = defaultAdapter;

export function setAdminBrandingAdapterForTests(adapter: AdminBrandingStorageAdapter | null): void {
  activeAdapter = adapter ?? defaultAdapter;
}

export function createMemoryAdminBrandingAdapter(adminUserIds: string[] = ['admin-1']): AdminBrandingStorageAdapter {
  let store: AdminBrandingCatalogStore = structuredClone(EMPTY_ADMIN_BRANDING_STORE);
  const files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const admins = new Set(adminUserIds);
  return {
    async isAdmin(userId) {
      return admins.has(userId);
    },
    async readStore() {
      return structuredClone(store);
    },
    async writeStore(next) {
      store = structuredClone(next);
    },
    async uploadBinary(path, bytes, contentType) {
      files.set(path, { bytes, contentType });
    },
    async createSignedUrl(path) {
      return files.has(path) ? `https://storage.local/${path}` : null;
    },
  };
}

function extensionForMime(mime: string, kind: AdminBrandingAssetKind): string {
  const clean = mime.split(';')[0]?.trim().toLowerCase();
  if (clean === 'image/png') return 'png';
  if (clean === 'image/webp') return 'webp';
  if (clean === 'image/svg+xml') return 'svg';
  if (clean === 'video/mp4') return 'mp4';
  if (clean === 'video/webm') return 'webm';
  if (clean === 'video/quicktime') return 'mov';
  if (clean === 'text/html') return 'html';
  if (kind === 'video') return 'mp4';
  if (kind === 'site_template' || kind === 'html_snippet') return 'html';
  return 'jpg';
}

function decodeBase64ToBytes(rawBase64: string): Uint8Array {
  const stripped = rawBase64.includes(',') ? rawBase64.split(',')[1] ?? '' : rawBase64;
  const bin = atob(stripped);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function hydrateCollections(
  collections: AdminBrandingCollection[],
): Promise<AdminBrandingCollection[]> {
  const paths = new Set<string>();
  for (const col of collections) {
    for (const item of col.items) {
      if (item.storagePath) paths.add(item.storagePath);
    }
  }
  const signedMap = new Map<string, string>();
  await Promise.all(
    Array.from(paths).map(async (p) => {
      const url = await activeAdapter.createSignedUrl(p);
      if (url) signedMap.set(p, url);
    }),
  );

  return collections.map((col) => {
    const items = col.items.map((item) => {
      if (!item.storagePath) return item;
      const signed = signedMap.get(item.storagePath);
      return signed ? { ...item, src: signed } : item;
    });
    const firstVisual = items.find((i) => i.src && i.kind !== 'video')?.src || items[0]?.src || '';
    return {
      ...col,
      coverSrc:
        col.coverSrc && !col.coverSrc.startsWith('storage:')
          ? col.coverSrc
          : firstVisual,
      items,
    };
  });
}

function stripSignedUrlsForStorage(col: AdminBrandingCollection): AdminBrandingCollection {
  return {
    ...col,
    items: col.items.map((it) => (it.storagePath ? { ...it, src: `storage:${it.storagePath}` } : it)),
  };
}

export async function listAdminBrandingCatalogServer(
  callerUserId: string,
): Promise<{ ok: true; collections: AdminBrandingCollection[] } | { ok: false; error: string }> {
  if (!(await activeAdapter.isAdmin(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }
  const store = await activeAdapter.readStore();
  const merged = mergeAdminBrandingCatalog(store, BUILTIN_BRANDING_COLLECTIONS);
  const hydrated = await hydrateCollections(merged);
  return { ok: true, collections: hydrated };
}

export async function listPublishedBrandingCatalogServer(filters?: {
  segment?: BrandingSegmentId;
  kind?: AdminBrandingAssetKind;
  surface?: 'branding' | 'social' | 'website';
}): Promise<AdminBrandingCollection[]> {
  const store = await activeAdapter.readStore();
  const merged = mergeAdminBrandingCatalog(store, BUILTIN_BRANDING_COLLECTIONS).filter((c) => {
    if (!c.isPublished) return false;
    if (filters?.surface === 'branding' && !c.showInBranding) return false;
    if (filters?.surface === 'social' && !c.showInSocial) return false;
    if (filters?.surface === 'website' && !c.showInWebsite) return false;
    return true;
  });
  const scoped = merged.map(c => {
    const items = c.items.filter(it => it.isPublished && isAssetInCollectionScope(c,it) &&
      (!filters?.segment || it.segment === filters.segment) && (!filters?.kind || it.kind === filters.kind));
    return { ...c, segment: filters?.segment ?? c.segment, items, coverSrc: items.find(it=>it.kind!=='video')?.src || items[0]?.src || '' };
  }).filter(c => c.items.length > 0);
  return hydrateCollections(scoped);
}

export type UpsertBrandingCollectionInput = {
  id?: string;
  title: string;
  subtitle?: string;
  segment: BrandingSegmentId;
  category: AdminBrandingCategory;
  badge?: string;
  showInBranding: boolean;
  showInSocial: boolean;
  showInWebsite: boolean;
  isPublished: boolean;
};

async function upsertBrandingCollectionServerUnlocked(
  callerUserId: string,
  input: UpsertBrandingCollectionInput,
): Promise<
  | { ok: true; collection: AdminBrandingCollection; collections: AdminBrandingCollection[] }
  | { ok: false; error: string }
> {
  if (!(await activeAdapter.isAdmin(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }

  const store = await activeAdapter.readStore();
  const merged = mergeAdminBrandingCatalog(store, BUILTIN_BRANDING_COLLECTIONS);
  const existing = input.id ? merged.find((c) => c.id === input.id) : undefined;
  if (existing?.items.length && (existing.segment !== input.segment || existing.category !== input.category)) return { ok: false, error: 'Crie outra coleção para mudar o segmento ou categoria de itens existentes.' };
  const id = existing?.id ?? `bcol-${slugifyBrandingTitle(input.title)}-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const updated: AdminBrandingCollection = {
    id,
    slug: existing?.slug ?? slugifyBrandingTitle(input.title),
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || `Acervo de ${input.title.trim()}`,
    segment: input.segment,
    category: input.category,
    badge: input.badge?.trim() || undefined,
    coverSrc: existing?.coverSrc ?? '',
    showInBranding: input.showInBranding,
    showInSocial: input.showInSocial,
    showInWebsite: input.showInWebsite,
    isPublished: input.isPublished,
    isBuiltIn: existing?.isBuiltIn ?? false,
    items: existing?.items ?? [],
    updatedAt: now,
  };

  const nextCollections = [
    ...store.collections.filter((c) => c.id !== id),
    stripSignedUrlsForStorage(updated),
  ];
  await activeAdapter.writeStore({
    ...store,
    collections: nextCollections,
    deletedCollectionIds: store.deletedCollectionIds.filter((d) => d !== id),
  });

  const hydrated = await hydrateCollections(
    mergeAdminBrandingCatalog({ ...store, collections: nextCollections }, BUILTIN_BRANDING_COLLECTIONS),
  );
  return {
    ok: true,
    collection: hydrated.find((c) => c.id === id) ?? updated,
    collections: hydrated,
  };
}

async function deleteBrandingCollectionServerUnlocked(
  callerUserId: string,
  collectionId: string,
): Promise<{ ok: true; collections: AdminBrandingCollection[] } | { ok: false; error: string }> {
  if (!(await activeAdapter.isAdmin(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }
  const store = await activeAdapter.readStore();
  const nextStore: AdminBrandingCatalogStore = {
    ...store,
    collections: store.collections.filter((c) => c.id !== collectionId),
    deletedCollectionIds: Array.from(new Set([...store.deletedCollectionIds, collectionId])),
  };
  await activeAdapter.writeStore(nextStore);
  const hydrated = await hydrateCollections(
    mergeAdminBrandingCatalog(nextStore, BUILTIN_BRANDING_COLLECTIONS),
  );
  return { ok: true, collections: hydrated };
}

export type UploadBrandingAssetInput = {
  collectionId: string;
  title: string;
  description?: string;
  kind: AdminBrandingAssetKind;
  segment: BrandingSegmentId;
  format: AdminBrandingFormat;
  style?: string;
  campaign?: string;
  theme?: string;
  prompt?: string;
  /** Data URL (image/png, image/jpeg, image/webp, image/svg+xml, video/mp4, video/webm) or empty for pure HTML. */
  fileDataUrl?: string;
  mimeType?: string;
  htmlCode?: string;
  license?: string;
  sourceName?: string;
  sourceUrl?: string;
  usageAuthorization?: string;
  observation?: string;
  isPublished?: boolean;
};

async function uploadBrandingAssetServerUnlocked(
  callerUserId: string,
  input: UploadBrandingAssetInput,
): Promise<
  | { ok: true; asset: AdminBrandingAsset; collections: AdminBrandingCollection[] }
  | { ok: false; error: string }
> {
  if (!(await activeAdapter.isAdmin(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }

  const store = await activeAdapter.readStore();
  const merged = mergeAdminBrandingCatalog(store, BUILTIN_BRANDING_COLLECTIONS);
  const target = merged.find((c) => c.id === input.collectionId);
  if (!target) {
    return { ok: false, error: 'Coleção de Branding não encontrada.' };
  }

  const scopeError = uploadScopeError(target, input.segment, input.kind);
  if (scopeError) return { ok: false, error: scopeError };
  if (!input.fileDataUrl?.startsWith('data:') && !input.htmlCode?.trim()) return { ok: false, error: 'Selecione um arquivo válido antes de enviar.' };
  const assetId = `basset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();
  let storagePath: string | undefined;
  let mimeType = input.mimeType || (input.htmlCode ? 'text/html' : 'image/png');
  let src = input.sourceUrl?.trim() || '';

  if (input.fileDataUrl && input.fileDataUrl.startsWith('data:')) {
    if (input.kind === 'site_template' || input.kind === 'html_snippet') return { ok:false,error:'Envie o código HTML diretamente.' };
    const match = /^data:([^;]+);base64,/.exec(input.fileDataUrl);
    if (match?.[1]) mimeType = match[1];
    let bytes: Uint8Array;
    try { bytes = decodeBase64ToBytes(input.fileDataUrl); } catch { return { ok: false, error: 'Arquivo inválido. Selecione novamente.' }; }
    if (input.kind === 'visual_art' || input.kind === 'reference' || input.kind === 'logo') {
      const realMime = detectBrandRasterMime(bytes);
      const svgLogo = input.kind === 'logo' && mimeType === 'image/svg+xml' && /<svg(?:\s|>)/i.test(new TextDecoder().decode(bytes.slice(0,2048)));
      if (!realMime && !svgLogo) return { ok: false, error: 'Use JPG, PNG ou WebP válido (SVG apenas para logos).' };
      if (bytes.length > MAX_BRAND_REFERENCE_BYTES) return { ok: false, error: 'A imagem deve ter até 4 MB para estar pronta para o gerador.' };
      if (realMime) mimeType = realMime;
    } else if (input.kind === 'video' && (!/^video\/(mp4|webm|quicktime)$/i.test(mimeType) || bytes.length > 18_000_000)) {
      return { ok: false, error: 'Use vídeo MP4, WebM ou MOV de até 18 MB.' };
    }
    const ext = extensionForMime(mimeType, input.kind);
    storagePath = `${MEDIA_PREFIX}${target.slug}/${assetId}.${ext}`;
    await activeAdapter.uploadBinary(storagePath, bytes, mimeType);
    src = `storage:${storagePath}`;
  } else if (input.htmlCode?.trim()) {
    if (input.kind !== 'site_template' && input.kind !== 'html_snippet') return { ok: false, error: 'HTML só pode ser enviado para coleções de sites.' };
    const encoder = new TextEncoder();
    storagePath = `${MEDIA_PREFIX}${target.slug}/${assetId}.html`;
    await activeAdapter.uploadBinary(storagePath, encoder.encode(input.htmlCode), 'text/html;charset=utf-8');
    src = `storage:${storagePath}`;
    mimeType = 'text/html';
  }

  const prompt =
    input.prompt?.trim() ||
    buildDefaultBrandingPrompt({
      title: input.title.trim(),
      kind: input.kind,
      segment: input.segment,
      format: input.format,
      style: input.style,
    });

  const newAsset: AdminBrandingAsset = {
    id: assetId,
    title: input.title.trim(),
    description: input.description?.trim() || `${input.title.trim()} · ${input.segment}`,
    kind: input.kind,
    segment: input.segment,
    format: input.format,
    style: input.style?.trim() || 'Editorial',
    campaign: input.campaign?.trim() || 'Acervo Branding',
    theme: input.theme?.trim() || input.title.trim(),
    prompt,
    src,
    storagePath,
    mimeType,
    htmlCode: input.htmlCode?.trim() || undefined,
    license: input.license?.trim() || 'Próprio / Uso comercial liberado',
    sourceName: input.sourceName?.trim() || 'Admin CLauthor Branding',
    sourceUrl: input.sourceUrl?.trim() || (storagePath ? `storage:${storagePath}` : ''),
    usageAuthorization: input.usageAuthorization?.trim() || 'Autorizado pelo administrador',
    observation: input.observation?.trim() || '',
    isPublished: input.isPublished ?? true,
    createdAt: now,
  };

  const updatedCol: AdminBrandingCollection = {
    ...target,
    coverSrc: target.coverSrc || (newAsset.kind !== 'video' ? newAsset.src : ''),
    items: [...target.items, newAsset],
    updatedAt: now,
  };

  const nextCollections = [
    ...store.collections.filter((c) => c.id !== target.id),
    stripSignedUrlsForStorage(updatedCol),
  ];
  await activeAdapter.writeStore({
    ...store,
    collections: nextCollections,
  });

  const hydrated = await hydrateCollections(
    mergeAdminBrandingCatalog({ ...store, collections: nextCollections }, BUILTIN_BRANDING_COLLECTIONS),
  );
  const hydratedAsset =
    hydrated.find((c) => c.id === target.id)?.items.find((i) => i.id === assetId) ?? newAsset;

  return { ok: true, asset: hydratedAsset, collections: hydrated };
}

async function updateBrandingAssetServerUnlocked(
  callerUserId: string,
  input: {
    collectionId: string;
    assetId: string;
    title?: string;
    description?: string;
    segment?: BrandingSegmentId;
    format?: AdminBrandingFormat;
    style?: string;
    campaign?: string;
    prompt?: string;
    htmlCode?: string;
    license?: string;
    observation?: string;
    isPublished?: boolean;
  },
): Promise<{ ok: true; collections: AdminBrandingCollection[] } | { ok: false; error: string }> {
  if (!(await activeAdapter.isAdmin(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }
  const store = await activeAdapter.readStore();
  const merged = mergeAdminBrandingCatalog(store, BUILTIN_BRANDING_COLLECTIONS);
  const target = merged.find((c) => c.id === input.collectionId);
  if (!target) return { ok: false, error: 'Coleção não encontrada.' };

  const existingAsset = target.items.find(it => it.id === input.assetId);
  if (!existingAsset) return { ok: false, error: 'Item não encontrado nesta coleção.' };
  if (input.segment && input.segment !== existingAsset.segment && input.segment !== target.segment) return { ok: false, error: 'O item precisa pertencer ao segmento da coleção.' };
  const updatedCol: AdminBrandingCollection = {
    ...target,
    items: target.items.map((it) =>
      it.id === input.assetId
        ? {
            ...it,
            title: input.title?.trim() || it.title,
            description: input.description !== undefined ? input.description.trim() : it.description,
            segment: input.segment ?? it.segment,
            format: input.format ?? it.format,
            style: input.style?.trim() || it.style,
            campaign: input.campaign?.trim() || it.campaign,
            prompt: input.prompt !== undefined ? input.prompt.trim() : it.prompt,
            htmlCode: input.htmlCode !== undefined ? input.htmlCode : it.htmlCode,
            license: input.license?.trim() || it.license,
            observation: input.observation !== undefined ? input.observation.trim() : it.observation,
            isPublished: input.isPublished ?? it.isPublished,
          }
        : it,
    ),
    updatedAt: new Date().toISOString(),
  };

  const nextCollections = [
    ...store.collections.filter((c) => c.id !== target.id),
    stripSignedUrlsForStorage(updatedCol),
  ];
  await activeAdapter.writeStore({ ...store, collections: nextCollections });
  const hydrated = await hydrateCollections(
    mergeAdminBrandingCatalog({ ...store, collections: nextCollections }, BUILTIN_BRANDING_COLLECTIONS),
  );
  return { ok: true, collections: hydrated };
}

async function deleteBrandingAssetServerUnlocked(
  callerUserId: string,
  collectionId: string,
  assetId: string,
): Promise<{ ok: true; collections: AdminBrandingCollection[] } | { ok: false; error: string }> {
  if (!(await activeAdapter.isAdmin(callerUserId))) {
    return { ok: false, error: 'Acesso restrito a administradores.' };
  }
  const store = await activeAdapter.readStore();
  const merged = mergeAdminBrandingCatalog(store, BUILTIN_BRANDING_COLLECTIONS);
  const target = merged.find((c) => c.id === collectionId);
  if (!target) return { ok: false, error: 'Coleção não encontrada.' };

  if (!target.items.some(it => it.id === assetId)) return { ok: false, error: 'Item não encontrado nesta coleção.' };
  const updatedCol: AdminBrandingCollection = {
    ...target,
    items: target.items.filter((i) => i.id !== assetId),
    updatedAt: new Date().toISOString(),
  };

  const nextStore: AdminBrandingCatalogStore = {
    ...store,
    collections: [...store.collections.filter((c) => c.id !== target.id), stripSignedUrlsForStorage(updatedCol)],
    deletedAssetIds: Array.from(new Set([...store.deletedAssetIds, assetId])),
  };
  await activeAdapter.writeStore(nextStore);
  const hydrated = await hydrateCollections(
    mergeAdminBrandingCatalog(nextStore, BUILTIN_BRANDING_COLLECTIONS),
  );
  return { ok: true, collections: hydrated };
}

// Serialize catalog writes in this server process so simultaneous uploads do not overwrite each other.
let catalogWriteTail: Promise<unknown> = Promise.resolve();
function serializedCatalogWrite<T>(work: () => Promise<T>): Promise<T> {
  const next = catalogWriteTail.then(work, work);
  catalogWriteTail = next.catch(() => undefined);
  return next;
}
export function upsertBrandingCollectionServer(...args: Parameters<typeof upsertBrandingCollectionServerUnlocked>): ReturnType<typeof upsertBrandingCollectionServerUnlocked> {
  return serializedCatalogWrite(() => upsertBrandingCollectionServerUnlocked(...args));
}
export function deleteBrandingCollectionServer(...args: Parameters<typeof deleteBrandingCollectionServerUnlocked>): ReturnType<typeof deleteBrandingCollectionServerUnlocked> {
  return serializedCatalogWrite(() => deleteBrandingCollectionServerUnlocked(...args));
}
export function uploadBrandingAssetServer(...args: Parameters<typeof uploadBrandingAssetServerUnlocked>): ReturnType<typeof uploadBrandingAssetServerUnlocked> {
  return serializedCatalogWrite(() => uploadBrandingAssetServerUnlocked(...args));
}
export function updateBrandingAssetServer(...args: Parameters<typeof updateBrandingAssetServerUnlocked>): ReturnType<typeof updateBrandingAssetServerUnlocked> {
  return serializedCatalogWrite(() => updateBrandingAssetServerUnlocked(...args));
}
export function deleteBrandingAssetServer(...args: Parameters<typeof deleteBrandingAssetServerUnlocked>): ReturnType<typeof deleteBrandingAssetServerUnlocked> {
  return serializedCatalogWrite(() => deleteBrandingAssetServerUnlocked(...args));
}
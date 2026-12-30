/**
 * Persistent Reference & Asset Library Server Service (Seções 4, 7, 8, 15).
 *
 * - Enforces admin role checks directly against `user_roles` (`role = 'admin'`).
 * - Enforces strict tenant isolation for `client_private` and `generated_result`.
 * - Persists durably in Supabase Storage (`squad-attachments` private bucket) with signed URLs,
 *   mirroring Clauthor's proven `albums-catalog.server.ts` architecture (so it works immediately
 *   without requiring manual edits to Lovable-managed migrations).
 * - Automatically enriches assets with semantic embeddings via `embeddingProvider` when configured.
 */
import { createServiceClient } from '@/lib/backend/clients.server';
import { embeddingProvider, storageProvider } from '@/lib/ai/providers.server';
import {
  PLATFORM_SEED_REFERENCES,
  canAccessReferenceAsset,
  classifyLicenseStatus,
  createAssetContentHash,
  extractSemanticTokens,
  filterAndRankReferences,
  type AssetApprovalStatus,
  type BrandReferenceAsset,
  type BrandReferenceCollection,
  type CropRect,
  type CropVisualAnalysis,
  type LicenseStatus,
  type RankedReferenceAsset,
  type ReferenceAssetType,
  type ReferenceRole,
  type ReferenceSearchFilters,
  type ReferenceViewerContext,
  type ReferenceVisibility,
} from './reference-library';
import {
  inferCropAspectRatio,
  synthesizeVisualDirectionDoc,
  validateCollectionReadyToPublish,
  type GridCropDraftItem,
} from './reference-grid-splitter';
import { analyzeReferenceCropServer } from './reference-analyzer.server';
import { listPublishedBrandingCatalogServer } from './admin-branding-catalog.server';
import { PREMIUM_SOCIAL_BOARDS, premiumCollectionId, premiumAssetUrl } from './premium-social-directions';
import { BRANDING_SEGMENT_PROFILES } from './segment-intelligence';

const STORE_PATH = 'system/branding-references/store.json';
const MEDIA_PREFIX = 'system/branding-references/media/';
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24;

export type ReferenceLibraryStoreData = {
  assets: BrandReferenceAsset[];
  collections: BrandReferenceCollection[];
  updatedAt: string;
};

const EMPTY_STORE: ReferenceLibraryStoreData = {
  assets: [],
  collections: [],
  updatedAt: new Date(0).toISOString(),
};

let testStoreOverride: ReferenceLibraryStoreData | null = null;
let adminCheckerOverride: ((userId: string) => Promise<boolean>) | null = null;

export function setReferenceLibraryStoreForTests(store: ReferenceLibraryStoreData | null): void {
  testStoreOverride = store;
}

export function setReferenceLibraryAdminCheckerForTests(
  checker: ((userId: string) => Promise<boolean>) | null,
): void {
  adminCheckerOverride = checker;
}

function hasStorageConfigured(): boolean {
  if (testStoreOverride !== null || process.env.VITEST) return false;
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

/** Verifies admin permission directly against `user_roles` (never trusting profile mirrors). */
export async function isReferenceAdmin(userId: string): Promise<boolean> {
  if (adminCheckerOverride) {
    return adminCheckerOverride(userId);
  }
  if (!process.env.SUPABASE_URL?.trim() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return false;
  }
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
}

let inMemoryFallbackStore: ReferenceLibraryStoreData = {
  assets: [],
  collections: [],
  updatedAt: new Date().toISOString(),
};

async function readStore(): Promise<ReferenceLibraryStoreData> {
  if (testStoreOverride !== null) {
    return testStoreOverride;
  }
  if (!hasStorageConfigured()) {
    return inMemoryFallbackStore;
  }
  try {
    const data = await storageProvider.readJson<ReferenceLibraryStoreData>(STORE_PATH, EMPTY_STORE);
    return {
      assets: Array.isArray(data?.assets) ? data.assets : [],
      collections: Array.isArray(data?.collections) ? data.collections : [],
      updatedAt: data?.updatedAt || new Date().toISOString(),
    };
  } catch {
    return inMemoryFallbackStore;
  }
}

async function writeStore(next: ReferenceLibraryStoreData): Promise<void> {
  next.updatedAt = new Date().toISOString();
  if (testStoreOverride !== null) {
    testStoreOverride = next;
    return;
  }
  inMemoryFallbackStore = next;
  if (!hasStorageConfigured()) return;
  await storageProvider.writeJson(STORE_PATH, next);
}

function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; mimeType: string; ext: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
  if (!match) return null;
  const mimeType = match[1]!.toLowerCase();
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  const buf = Buffer.from(match[2]!, 'base64');
  return { bytes: new Uint8Array(buf), mimeType, ext };
}

async function uploadMediaDataUrl(
  dataUrl: string | undefined | null,
  folderPath: string,
): Promise<{ storagePath: string | null; previewUrl: string | null }> {
  if (!dataUrl) return { storagePath: null, previewUrl: null };
  if (!dataUrl.startsWith('data:image/')) {
    return { storagePath: null, previewUrl: dataUrl };
  }
  if (!hasStorageConfigured()) {
    return { storagePath: null, previewUrl: dataUrl };
  }
  const decoded = decodeDataUrl(dataUrl);
  if (!decoded) return { storagePath: null, previewUrl: null };

  const storagePath = `${folderPath}/${crypto.randomUUID()}.${decoded.ext}`;
  await storageProvider.uploadBinary(storagePath, decoded.bytes, decoded.mimeType);
  const signedUrl = await storageProvider.createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
  return { storagePath, previewUrl: signedUrl ?? dataUrl };
}

async function hydrateSignedUrls(assets: BrandReferenceAsset[]): Promise<BrandReferenceAsset[]> {
  if (!hasStorageConfigured()) return assets;
  return Promise.all(
    assets.map(async (asset) => {
      if (!asset.storagePath) return asset;
      const signed = await storageProvider.createSignedUrl(asset.storagePath, SIGNED_URL_TTL_SECONDS);
      return signed ? { ...asset, previewUrl: signed } : asset;
    }),
  );
}

async function tryEmbedText(text: string): Promise<number[] | null> {
  if (process.env.VITEST || !process.env.LOVABLE_API_KEY?.trim() || !text.trim()) {
    return null;
  }
  try {
    const res = await embeddingProvider.embedTexts([text.slice(0, 1500)]);
    if (res.ok && res.vectors[0]?.length) {
      return res.vectors[0]!;
    }
  } catch {
    /* non-blocking */
  }
  return null;
}

/** Reference-library views share the published Admin catalog; deleting/unpublishing a piece
 * removes it from both surfaces and generation retrieval without duplicating persistence. */
async function readPublishedPremiumSocialLibrary(): Promise<{ assets: BrandReferenceAsset[]; collections: BrandReferenceCollection[] }> {
  try {
    const published = await listPublishedBrandingCatalogServer({ surface: 'social', kind: 'reference' });
    const assets: BrandReferenceAsset[] = [];
    const collections: BrandReferenceCollection[] = [];
    for (const board of PREMIUM_SOCIAL_BOARDS) {
      const catalog = published.find(c => c.id === premiumCollectionId(board) && c.segment === board.segment);
      if (!catalog) continue;
      const label = BRANDING_SEGMENT_PROFILES[board.segment].label;
      const palette = [board.background, board.accent, board.foreground];
      const matching = catalog.items.filter(item => item.segment === board.segment && item.license && item.usageAuthorization &&
        (item.storagePath || board.posts.slice(0,board.referenceCount).some((_,i)=>premiumAssetUrl(board,i)===item.src)));
      if (!matching.length) continue;
      for (const item of matching) {
        assets.push({
          id:item.id, projectId:null, clientUserId:null, collectionId:catalog.id,
          title:item.title, type:'social_post', category:'Redes Sociais', segment:label,
          referenceRoles:['composition','palette','typography','photography'],
          tags:[board.segment,board.title,'premium','3d','post',item.theme],
          style:board.direction, predominantColors:palette, format:'4:5', purpose:'campanha_social',
          origin:'clauthor_curated',author:'Clauthor Design Studio',license:item.license,licenseStatus:'inspiration_only',
          usageStatus:'active', promptUsed:item.prompt, provider:null, model:null,
          createdAt:item.createdAt, updatedAt:catalog.updatedAt, version:1,
          contentHash:createAssetContentHash(item.id + ':' + item.src),embedding:null,
          semanticKeywords:extractSemanticTokens(item.title+' '+item.theme+' '+label+' '+board.direction),
          approvalStatus:'approved', visibility:'platform_reference',managedBy:'admin',consentForPlatformLibrary:false,
          storagePath:item.storagePath??null,previewUrl:item.src,cropRect:null,
          analysis:{aspectRatio:'4:5',palette,structure:'Composição editorial independente; fotografia em destaque, elementos gráficos com profundidade.',
            textHierarchy:'Título curto, subtítulo legível',approximateTypography:board.font,
            logoPosition:'Área reservada para assinatura do cliente, nenhuma marca de terceiros',
            imageType:item.theme,lighting:'Luz publicitária com contraste e profundidade volumétrica',
            texture:'Material realista, acabamento 3D premium',density:'media',ctaStyle:'Texto curto sem preço ou promoção fictícia',
            photographicStyle:board.direction,recurringElements:[item.theme],summary:item.description},
        });
      }
      collections.push({
        id:catalog.id,title:catalog.title,segment:label,description:catalog.subtitle,originalStoragePath:null,originalUrl:null,
        rows:board.rows,cols:board.cols,status:'published',visualDirectionDoc:board.direction+
          '. Criar novas composições, aplicar exclusivamente a paleta e identidade do cliente; jamais reproduzir logo, texto, ofertas ou contato das referências.',
        visualAttributes:{dominantPalette:palette,recurringTypography:[board.font],recurringLighting:['luz publicitária volumétrica'],recurringElements:[board.direction],formats:['4:5']},
        assetIds:matching.map(item=>item.id),createdBy:'clauthor',confirmedByAdmin:true,publishedAt:catalog.updatedAt,
        createdAt:catalog.updatedAt,updatedAt:catalog.updatedAt,
      });
    }
    return {assets,collections};
  } catch { return {assets:[],collections:[]}; }
}

function mergeWithSeedReferences(storedAssets: readonly BrandReferenceAsset[], premiumAssets: readonly BrandReferenceAsset[] = []): BrandReferenceAsset[] {
  const byId = new Map<string, BrandReferenceAsset>();
  for (const seed of PLATFORM_SEED_REFERENCES) {
    byId.set(seed.id, seed);
  }
  for (const asset of premiumAssets) byId.set(asset.id, asset);
  for (const asset of storedAssets) {
    byId.set(asset.id, asset);
  }
  return [...byId.values()];
}

export async function searchReferencesServer(
  viewer: ReferenceViewerContext,
  filters: ReferenceSearchFilters = {},
): Promise<{
  items: RankedReferenceAsset[];
  totalAccessible: number;
}> {
  const store = await readStore();
  const premium = await readPublishedPremiumSocialLibrary();
  const merged = mergeWithSeedReferences(store.assets, premium.assets);
  const queryEmbedding =
    filters.query && !filters.queryEmbedding
      ? (await tryEmbedText(filters.query)) ?? undefined
      : filters.queryEmbedding;

  const ranked = filterAndRankReferences(merged, viewer, {
    ...filters,
    queryEmbedding,
  });

  const hydratedAssets = await hydrateSignedUrls(ranked.map((r) => r.asset));
  const items = ranked.map((r, i) => ({
    ...r,
    asset: hydratedAssets[i]!,
  }));

  const totalAccessible = merged.filter((a) => canAccessReferenceAsset(a, viewer)).length;
  return { items, totalAccessible };
}

/** Resolve explicit reference IDs using the same viewer permissions as search. */
export async function resolveReferenceAssetsServer(viewer: ReferenceViewerContext, ids: string[]): Promise<BrandReferenceAsset[]> {
  const store = await readStore();
  const premium = ids.some(id=>id.startsWith("premium-social-")) ? await readPublishedPremiumSocialLibrary() : {assets:[]};
  const assets = mergeWithSeedReferences(store.assets, premium.assets);
  return ids.flatMap((id) => {
    const asset = assets.find((item) => item.id === id);
    if (!asset || !canAccessReferenceAsset(asset, viewer) || asset.usageStatus !== 'active') return [];
    if (asset.clientUserId === viewer.userId && asset.projectId && asset.projectId !== viewer.projectId) return [];
    return [asset];
  });
}

export async function upsertPlatformReferenceServer(
  adminUserId: string,
  input: {
    id?: string;
    title: string;
    type: ReferenceAssetType;
    category: string;
    segment: string;
    style: string;
    predominantColors?: string[];
    format?: string;
    purpose?: string;
    tags?: string[];
    referenceRoles?: ReferenceRole[];
    origin?: string;
    author?: string;
    license?: string;
    licenseStatus?: LicenseStatus;
    approvalStatus?: AssetApprovalStatus;
    imageDataUrl?: string;
    analysis?: CropVisualAnalysis | null;
  },
): Promise<BrandReferenceAsset> {
  if (!(await isReferenceAdmin(adminUserId))) {
    throw new Error('Acesso negado: somente administradores do Clauthor podem gerenciar a biblioteca da plataforma.');
  }

  const store = await readStore();
  const now = new Date().toISOString();
  const existing = input.id ? store.assets.find((a) => a.id === input.id) : undefined;
  const media = input.imageDataUrl
    ? await uploadMediaDataUrl(input.imageDataUrl, `${MEDIA_PREFIX}platform`)
    : { storagePath: existing?.storagePath ?? null, previewUrl: existing?.previewUrl ?? null };

  const origin = input.origin?.trim() || 'clauthor_admin_upload';
  const license = input.license?.trim() || 'clauthor_authorized';
  const licenseStatus = classifyLicenseStatus({
    origin,
    license,
    visibility: 'platform_reference',
    explicitStatus: input.licenseStatus,
  });

  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 20);
  const semanticSource = `${input.title} ${input.segment} ${input.style} ${input.category} ${tags.join(' ')} ${input.analysis?.summary ?? ''}`;
  const embedding = await tryEmbedText(semanticSource);

  const record: BrandReferenceAsset = {
    id: existing?.id ?? crypto.randomUUID(),
    projectId: null,
    clientUserId: null,
    collectionId: existing?.collectionId ?? null,
    title: input.title.trim(),
    type: input.type,
    category: input.category.trim() || 'Referências',
    referenceRoles: input.referenceRoles?.length ? input.referenceRoles : ['composition'],
    tags,
    segment: input.segment.trim() || 'Geral',
    style: input.style.trim() || 'moderno',
    predominantColors: (input.predominantColors ?? input.analysis?.palette ?? []).slice(0, 6),
    format: input.format?.trim() || input.analysis?.aspectRatio || '4:5',
    purpose: input.purpose?.trim() || 'branding',
    origin,
    author: input.author?.trim() || 'Clauthor Admin',
    license,
    licenseStatus,
    usageStatus: 'active',
    promptUsed: null,
    provider: null,
    model: null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    version: (existing?.version ?? 0) + 1,
    contentHash: createAssetContentHash(`${input.title}:${input.segment}:${input.type}:${media.storagePath ?? input.imageDataUrl?.slice(0, 120) ?? ''}`),
    embedding: embedding ?? existing?.embedding ?? null,
    semanticKeywords: extractSemanticTokens(semanticSource),
    approvalStatus: input.approvalStatus ?? 'approved',
    visibility: 'platform_reference',
    managedBy: 'admin',
    consentForPlatformLibrary: true,
    storagePath: media.storagePath,
    previewUrl: media.previewUrl,
    cropRect: existing?.cropRect ?? null,
    analysis: input.analysis ?? existing?.analysis ?? null,
  };

  const nextAssets = [record, ...store.assets.filter((a) => a.id !== record.id)];
  await writeStore({ ...store, assets: nextAssets });
  return record;
}

export async function deletePlatformReferenceServer(
  adminUserId: string,
  assetId: string,
): Promise<{ deleted: boolean }> {
  if (!(await isReferenceAdmin(adminUserId))) {
    throw new Error('Acesso negado: somente administradores podem excluir referências da plataforma.');
  }
  const store = await readStore();
  const target = store.assets.find((a) => a.id === assetId);
  if (!target) return { deleted: false };
  if (target.storagePath && hasStorageConfigured()) {
    await storageProvider.removeFiles([target.storagePath]).catch(() => {});
  }
  const nextAssets = store.assets.filter((a) => a.id !== assetId);
  await writeStore({ ...store, assets: nextAssets });
  return { deleted: true };
}

/**
 * Publishes an admin-reviewed multi-post reference grid collection (Seção 8):
 *  1. Verifies admin role & explicit admin confirmation.
 *  2. Preserves the original composite sheet image.
 *  3. Saves each derived crop as an individual `platform_reference` asset.
 *  4. Analyzes each crop individually and generates the final Visual Direction Document.
 */
export async function publishReferenceCollectionServer(
  adminUserId: string,
  input: {
    title: string;
    segment: string;
    description?: string;
    rows: number;
    cols: number;
    sheetWidth: number;
    sheetHeight: number;
    originalImageDataUrl?: string;
    confirmedByAdmin: boolean;
    origin?: string;
    author?: string;
    license?: string;
    crops: Array<
      Pick<
        GridCropDraftItem,
        'id' | 'label' | 'rect' | 'type' | 'segment' | 'style' | 'tags' | 'referenceRoles' | 'previewDataUrl' | 'analysis'
      >
    >;
  },
): Promise<{
  collection: BrandReferenceCollection;
  assets: BrandReferenceAsset[];
}> {
  if (!(await isReferenceAdmin(adminUserId))) {
    throw new Error('Acesso negado: somente administradores podem publicar coleções de referências da plataforma.');
  }

  const draftCells: GridCropDraftItem[] = input.crops.map((c) => ({
    ...c,
    source: 'manual_grid',
    confirmed: input.confirmedByAdmin,
  }));

  const check = validateCollectionReadyToPublish({
    title: input.title,
    segment: input.segment,
    cells: draftCells,
    confirmedByAdmin: input.confirmedByAdmin,
  });
  if (!check.ok) {
    throw new Error(check.reason);
  }

  const store = await readStore();
  const collectionId = crypto.randomUUID();
  const now = new Date().toISOString();

  // Preserve original multi-post sheet
  const originalMedia = input.originalImageDataUrl
    ? await uploadMediaDataUrl(input.originalImageDataUrl, `${MEDIA_PREFIX}collections/${collectionId}/original`)
    : { storagePath: null, previewUrl: null };

  const createdAssets: BrandReferenceAsset[] = [];
  const analyses: CropVisualAnalysis[] = [];

  for (let i = 0; i < input.crops.length; i++) {
    const crop = input.crops[i]!;
    const aspectRatio = inferCropAspectRatio(crop.rect, input.sheetWidth, input.sheetHeight);
    const analysis =
      crop.analysis ??
      (
        await analyzeReferenceCropServer({
          imageDataUrl: crop.previewDataUrl,
          segment: crop.segment || input.segment,
          aspectRatio,
          style: crop.style,
          label: crop.label,
        })
      ).analysis;

    analyses.push(analysis);

    const cropMedia = crop.previewDataUrl
      ? await uploadMediaDataUrl(crop.previewDataUrl, `${MEDIA_PREFIX}collections/${collectionId}/crops`)
      : { storagePath: null, previewUrl: null };

    const origin = input.origin?.trim() || 'clauthor_admin_grid';
    const license = input.license?.trim() || 'clauthor_authorized';
    const licenseStatus = classifyLicenseStatus({
      origin,
      license,
      visibility: 'platform_reference',
    });

    const tags = [...new Set([...(crop.tags ?? []), input.segment, crop.style, aspectRatio])]
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20);

    const semanticSource = `${input.title} ${crop.label} ${crop.segment || input.segment} ${crop.style} ${tags.join(' ')} ${analysis.summary ?? ''} ${analysis.photographicStyle} ${analysis.approximateTypography}`;
    const embedding = await tryEmbedText(semanticSource);

    const asset: BrandReferenceAsset = {
      id: crypto.randomUUID(),
      projectId: null,
      clientUserId: null,
      collectionId,
      title: `${input.title} · ${crop.label}`,
      type: crop.type || 'social_post',
      category: 'Coleção de Referências',
      referenceRoles: crop.referenceRoles?.length ? crop.referenceRoles : ['composition', 'palette'],
      tags,
      segment: crop.segment || input.segment,
      style: crop.style || 'editorial',
      predominantColors: analysis.palette,
      format: analysis.aspectRatio || aspectRatio,
      purpose: 'referencia_campanha_social',
      origin,
      author: input.author?.trim() || 'Clauthor Admin',
      license,
      licenseStatus,
      usageStatus: 'active',
      promptUsed: null,
      provider: null,
      model: null,
      createdAt: now,
      updatedAt: now,
      version: 1,
      contentHash: createAssetContentHash(`${collectionId}:${i}:${crop.rect.x}:${crop.rect.y}:${crop.rect.w}:${crop.rect.h}`),
      embedding,
      semanticKeywords: extractSemanticTokens(semanticSource),
      approvalStatus: 'approved',
      visibility: 'platform_reference',
      managedBy: 'admin',
      consentForPlatformLibrary: true,
      storagePath: cropMedia.storagePath,
      previewUrl: cropMedia.previewUrl,
      cropRect: crop.rect,
      analysis,
      metadata: {
        originalCollectionId: collectionId,
        originalStoragePath: originalMedia.storagePath,
      },
    };
    createdAssets.push(asset);
  }

  const synthesis = synthesizeVisualDirectionDoc({
    title: input.title,
    segment: input.segment,
    analyses,
  });

  const collection: BrandReferenceCollection = {
    id: collectionId,
    title: input.title.trim(),
    segment: input.segment.trim(),
    description: input.description?.trim() || '',
    originalStoragePath: originalMedia.storagePath,
    originalUrl: originalMedia.previewUrl,
    rows: input.rows,
    cols: input.cols,
    status: 'published',
    visualDirectionDoc: synthesis.document,
    visualAttributes: synthesis.attributes,
    assetIds: createdAssets.map((a) => a.id),
    createdBy: adminUserId,
    confirmedByAdmin: true,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await writeStore({
    ...store,
    assets: [...createdAssets, ...store.assets],
    collections: [collection, ...store.collections],
  });

  return { collection, assets: createdAssets };
}

export async function listReferenceCollectionsServer(
  viewer: ReferenceViewerContext,
  opts: { segment?: string } = {},
): Promise<BrandReferenceCollection[]> {
  const store = await readStore();
  const segLow = opts.segment ? opts.segment.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() : '';
  const premium = await readPublishedPremiumSocialLibrary();
  return [...premium.collections, ...store.collections].filter((c) => {
    if (!viewer.isAdmin && c.status !== 'published') return false;
    if (segLow) {
      const cSeg = c.segment.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (!cSeg.includes(segLow)) return false;
    }
    return true;
  });
}

/** Uploads an optional client-owned private brand asset (strictly isolated to `userId`). */
export async function uploadClientPrivateAssetServer(
  userId: string,
  input: {
    projectId?: string | null;
    title: string;
    type: ReferenceAssetType;
    segment?: string;
    style?: string;
    tags?: string[];
    predominantColors?: string[];
    format?: string;
    imageDataUrl?: string;
    referenceRoles?: ReferenceRole[];
  },
): Promise<BrandReferenceAsset> {
  const store = await readStore();
  const now = new Date().toISOString();
  const media = input.imageDataUrl
    ? await uploadMediaDataUrl(input.imageDataUrl, `users/${userId}/branding-assets`)
    : { storagePath: null, previewUrl: null };

  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 16);
  const semanticSource = `${input.title} ${input.segment ?? ''} ${input.style ?? ''} ${tags.join(' ')}`;
  const embedding = await tryEmbedText(semanticSource);

  const asset: BrandReferenceAsset = {
    id: crypto.randomUUID(),
    projectId: input.projectId ?? null,
    clientUserId: userId,
    collectionId: null,
    title: input.title.trim(),
    type: input.type,
    category: 'Biblioteca Privada da Marca',
    referenceRoles: input.referenceRoles?.length ? input.referenceRoles : ['material'],
    tags,
    segment: input.segment?.trim() || 'Marca Própria',
    style: input.style?.trim() || 'próprio',
    predominantColors: (input.predominantColors ?? []).slice(0, 6),
    format: input.format?.trim() || '1:1',
    purpose: 'brand_asset_privado',
    origin: 'client_upload',
    author: 'Cliente',
    license: 'client_proprietary',
    licenseStatus: 'client_private',
    usageStatus: 'active',
    promptUsed: null,
    provider: null,
    model: null,
    createdAt: now,
    updatedAt: now,
    version: 1,
    contentHash: createAssetContentHash(`client:${userId}:${input.title}:${media.storagePath ?? now}`),
    embedding,
    semanticKeywords: extractSemanticTokens(semanticSource),
    approvalStatus: 'approved',
    visibility: 'client_private',
    managedBy: 'client',
    consentForPlatformLibrary: false, // NEVER shared by default
    storagePath: media.storagePath,
    previewUrl: media.previewUrl,
    cropRect: null,
    analysis: null,
  };

  await writeStore({ ...store, assets: [asset, ...store.assets] });
  return asset;
}

/** Saves a generated result into the 3rd area (`generated_result`), private by default (consent = false). */
export async function saveGeneratedResultAssetServer(
  userId: string,
  input: {
    projectId: string;
    title: string;
    type: ReferenceAssetType;
    segment: string;
    style: string;
    format: string;
    purpose?: string;
    predominantColors?: string[];
    tags?: string[];
    promptUsed: string;
    provider: string;
    model: string;
    imageDataUrl?: string;
    consentForPlatformLibrary?: boolean;
    approvalStatus?: AssetApprovalStatus;
    version?: number;
    skipEmbedding?: boolean;
  },
): Promise<BrandReferenceAsset> {
  const store = await readStore();
  const now = new Date().toISOString();
  const consent = Boolean(input.consentForPlatformLibrary === true);
  const visibility: ReferenceVisibility = consent ? 'shared_with_consent' : 'generated_result';

  const media = input.imageDataUrl
    ? await uploadMediaDataUrl(input.imageDataUrl, `users/${userId}/branding-results/${input.projectId}`)
    : { storagePath: null, previewUrl: null };

  const tags = (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 20);
  const semanticSource = `${input.title} ${input.segment} ${input.style} ${input.format} ${tags.join(' ')}`;
  const embedding = input.skipEmbedding ? null : await tryEmbedText(semanticSource);

  const asset: BrandReferenceAsset = {
    id: crypto.randomUUID(),
    projectId: input.projectId,
    clientUserId: userId,
    collectionId: null,
    title: input.title.trim(),
    type: input.type,
    category: 'Resultados Gerados',
    referenceRoles: ['composition'],
    tags,
    segment: input.segment,
    style: input.style,
    predominantColors: (input.predominantColors ?? []).slice(0, 6),
    format: input.format,
    purpose: input.purpose || 'resultado_criativo',
    origin: 'clauthor_ai_generation',
    author: 'Clauthor AI + Cliente',
    license: consent ? 'client_authorized_for_clauthor_library' : 'client_private_result',
    licenseStatus: consent ? 'authorized_platform' : 'client_private',
    usageStatus: 'active',
    promptUsed: input.promptUsed,
    provider: input.provider,
    model: input.model,
    createdAt: now,
    updatedAt: now,
    version: input.version ?? 1,
    contentHash: createAssetContentHash(`gen:${userId}:${input.projectId}:${input.promptUsed}:${input.format}`),
    embedding,
    semanticKeywords: extractSemanticTokens(semanticSource),
    approvalStatus: input.approvalStatus ?? 'pending',
    visibility,
    managedBy: 'system',
    consentForPlatformLibrary: consent,
    storagePath: media.storagePath,
    previewUrl: media.previewUrl,
    cropRect: null,
    analysis: null,
  };

  await writeStore({ ...store, assets: [asset, ...store.assets] });
  return asset;
}

/** Explicitly toggles opt-in consent for allowing a client's generated asset to become a general Clauthor reference. */
export async function updateAssetConsentServer(
  userId: string,
  assetId: string,
  consentForPlatformLibrary: boolean,
): Promise<BrandReferenceAsset> {
  const store = await readStore();
  const idx = store.assets.findIndex((a) => a.id === assetId && a.clientUserId === userId);
  if (idx < 0) {
    throw new Error('Asset não encontrado ou sem permissão para alterar consentimento.');
  }
  const current = store.assets[idx]!;
  if (current.visibility === 'client_private') {
    throw new Error('Arquivos privados originais do cliente não podem ser movidos automaticamente para a biblioteca geral.');
  }
  const updated: BrandReferenceAsset = {
    ...current,
    consentForPlatformLibrary,
    visibility: consentForPlatformLibrary ? 'shared_with_consent' : 'generated_result',
    license: consentForPlatformLibrary ? 'client_authorized_for_clauthor_library' : 'client_private_result',
    licenseStatus: consentForPlatformLibrary ? 'authorized_platform' : 'client_private',
    updatedAt: new Date().toISOString(),
  };
  const nextAssets = [...store.assets];
  nextAssets[idx] = updated;
  await writeStore({ ...store, assets: nextAssets });
  return updated;
}

export async function updateAssetApprovalServer(
  viewer: ReferenceViewerContext,
  assetId: string,
  approvalStatus: AssetApprovalStatus,
): Promise<BrandReferenceAsset> {
  const store = await readStore();
  const idx = store.assets.findIndex((a) => a.id === assetId);
  if (idx < 0) throw new Error('Asset não encontrado.');
  const current = store.assets[idx]!;
  const allowed =
    (current.visibility === 'platform_reference' && viewer.isAdmin) ||
    current.clientUserId === viewer.userId;
  if (!allowed) throw new Error('Sem permissão para alterar o status de aprovação deste asset.');

  const updated: BrandReferenceAsset = {
    ...current,
    approvalStatus,
    updatedAt: new Date().toISOString(),
  };
  const nextAssets = [...store.assets];
  nextAssets[idx] = updated;
  await writeStore({ ...store, assets: nextAssets });
  return updated;
}

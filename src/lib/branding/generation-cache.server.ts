/**
 * Retrieval-First Orchestrator & Deterministic Generation Cache Server Service (Seção 5).
 *
 * Flow:
 *   User request
 *   → normalize brief & build tenant-scoped deterministic cache key
 *   → retrieve similar platform + own private references from Reference Library
 *   → check exact cache match for this client
 *   → check reusable compatible prior generated assets (same client only, NEVER cross-client private)
 *   → invoke ImageProvider ONLY when needed (or when `forceNewGeneration: true`)
 *   → persist result privately (`consentForPlatformLibrary: false` by default) + update cache + history
 */
import { createHash } from 'node:crypto';
import { storageProvider } from '@/lib/ai/providers.server';
import { resolveActiveImageProvider } from '@/lib/ai/image-providers/registry.server';
import type { ImageAspectRatioOption, ImageProvider } from '@/lib/ai/image-providers/types';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import {
  buildBrandDnaFingerprint,
  buildGenerationCacheKey,
  estimateGenerationCostUsd,
  type CachedGenerationEntry,
  type GenerationCacheState,
  type GenerationOutputType,
} from './generation-cache';
import { recordGenerationServer } from './generation-history.server';
import type { GenerationRecord } from './generation-history';
import type { BrandReferenceAsset, ReferenceAssetType } from './reference-library';
import { saveGeneratedResultAssetServer, searchReferencesServer, resolveReferenceAssetsServer } from './reference-library.server';
import { loadAdminArtReferences, loadCuratedArtReferences } from './brand-art-references.server';
import { resolveStrictReferenceSegment } from './admin-branding-upload-rules';

const CACHE_STORE_PATH = 'system/branding-cache/store.json';

export type GenerationCacheStoreData = {
  entries: CachedGenerationEntry[];
  updatedAt: string;
};

let testCacheOverride: GenerationCacheStoreData | null = null;
let fallbackCacheStore: GenerationCacheStoreData = {
  entries: [],
  updatedAt: new Date().toISOString(),
};

export function setGenerationCacheStoreForTests(store: GenerationCacheStoreData | null): void {
  testCacheOverride = store;
}

function hasStorage(): boolean {
  if (testCacheOverride !== null || process.env.VITEST) return false;
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

async function readCacheStore(): Promise<GenerationCacheStoreData> {
  if (testCacheOverride !== null) return testCacheOverride;
  if (!hasStorage()) return fallbackCacheStore;
  try {
    const data = await storageProvider.readJson<GenerationCacheStoreData>(CACHE_STORE_PATH, {
      entries: [],
      updatedAt: new Date(0).toISOString(),
    });
    return {
      entries: Array.isArray(data?.entries) ? data.entries : [],
      updatedAt: data?.updatedAt || new Date().toISOString(),
    };
  } catch {
    return fallbackCacheStore;
  }
}

async function writeCacheStore(next: GenerationCacheStoreData): Promise<void> {
  next.updatedAt = new Date().toISOString();
  if (testCacheOverride !== null) {
    testCacheOverride = next;
    return;
  }
  fallbackCacheStore = next;
  if (!hasStorage()) return;
  await storageProvider.writeJson(CACHE_STORE_PATH, next);
}

export type RetrievalFirstImageRequest = {
  userId: string;
  projectId: string;
  title: string;
  brief: string;
  segment: string;
  style?: string;
  brandDna: BrandDNA | null;
  outputType: GenerationOutputType;
  assetType: ReferenceAssetType;
  format: ImageAspectRatioOption;
  referenceIds?: string[];
  referenceImageDataUrls?: string[];
  preferredProviderId?: string;
  modelOverride?: string;
  params?: Record<string, string | number | boolean | null>;
  /** When true, skips cache/reuse and invokes provider for a fresh variation. */
  forceNewGeneration?: boolean;
  /** When false, skips compatible asset reuse and checks only exact cache key. */
  allowAssetReuse?: boolean;
  /** Explicit opt-in consent (ALWAYS defaults to false). */
  consentForPlatformLibrary?: boolean;
  /** Optional provider override for deterministic unit testing. */
  providerOverride?: ImageProvider;
};

export type RetrievalFirstImageResponse = {
  ok: boolean;
  cacheState: GenerationCacheState;
  cacheKey: string;
  providerCalled: boolean;
  providerId: string;
  model: string;
  imageUrl: string | null;
  estimatedCostUsd: number;
  savedCostUsd: number;
  retrievedReferences: BrandReferenceAsset[];
  reusedFromAssetId: string | null;
  record: GenerationRecord;
  notice?: string;
  error?: string;
};

export async function executeRetrievalFirstImageGenerationServer(
  input: RetrievalFirstImageRequest,
): Promise<RetrievalFirstImageResponse> {
  const provider = input.providerOverride ?? resolveActiveImageProvider(input.preferredProviderId);
  const model = input.modelOverride || (provider.id === 'nano-banana' ? 'gemini-3-pro-image' : provider.id);
  const unitCost = estimateGenerationCostUsd({
    provider: provider.id,
    outputType: input.outputType,
    count: 1,
  });

  // 1. Retrieve relevant curated platform + own client assets first
  const retrieved = await searchReferencesServer(
    { userId: input.userId, isAdmin: false, projectId: input.projectId },
    {
      query: `${input.segment} ${input.style ?? ''} ${input.brief}`.trim(),
      segment: input.segment || undefined,
      limit: 6,
    },
  );
  const retrievedReferences = retrieved.items.map((i) => i.asset);
  const inputReferenceIds = retrievedReferences
    .filter((r) => r.visibility !== 'generated_result')
    .slice(0, 3)
    .map((r) => r.id);
  const effectiveReferenceIds =
    input.referenceIds && input.referenceIds.length > 0 ? input.referenceIds : inputReferenceIds;

  const isSocialArtwork = input.outputType === 'social_post';
  const explicitAssets = isSocialArtwork && input.referenceIds?.length
    ? await resolveReferenceAssetsServer({ userId: input.userId, isAdmin: false, projectId: input.projectId }, input.referenceIds)
    : retrievedReferences.filter((asset) => inputReferenceIds.includes(asset.id));
  const canonical = resolveStrictReferenceSegment(input.segment);
  const curatedImages = isSocialArtwork ? await loadCuratedArtReferences(explicitAssets.filter(asset =>
    (asset.visibility === 'platform_reference' && Boolean(canonical && resolveStrictReferenceSegment(asset.segment) === canonical)) ||
    (asset.clientUserId === input.userId && asset.projectId === input.projectId && asset.visibility === 'client_private'))) : [];
  const postIndex = typeof input.params?.postIndex === 'number' ? input.params.postIndex : undefined;
  const adminImages = isSocialArtwork && !curatedImages.length ? await loadAdminArtReferences(input.segment, 3, postIndex) : [];
  const styleImages = [...curatedImages, ...adminImages].slice(0, 4);
  const generationReferenceIds = isSocialArtwork ? styleImages.map((image) => image.id) : effectiveReferenceIds;
  const generationPrompt = isSocialArtwork && styleImages.length
    ? input.brief + '\nThe appended style references are for composition and lighting only. Never copy their brand, prices, text or colors; the customer Brand DNA and official logo take precedence.'
    : input.brief;

  // 2. Build strict tenant-scoped deterministic cache key
  const dnaFingerprint = buildBrandDnaFingerprint(input.brandDna);
  const { cacheKey, normalizedBriefHash, paramsHash } = buildGenerationCacheKey({
    ownerScope: `client:${input.userId}`,
    brief: generationPrompt,
    brandDnaFingerprint: dnaFingerprint,
    referenceIds: generationReferenceIds,
    provider: provider.id,
    model,
    params: isSocialArtwork ? { ...input.params, projectId: input.projectId, referencePipeline: 4, customerReferenceHashes: (input.referenceImageDataUrls ?? []).map(dataUrl => createHash('sha256').update(dataUrl).digest('hex')).join(':') } : input.params,
    format: input.format,
    outputType: input.outputType,
  });

  const dnaSnapshot = {
    brandName: input.brandDna?.brandName || input.brandDna?.name || 'Marca',
    segment: input.brandDna?.segment || input.brandDna?.category || input.segment,
    version: input.brandDna?.version ?? 1,
    primaryColor: input.brandDna?.colors?.primary ?? input.brandDna?.colorPalette?.[0]?.hex,
    headingFont: input.brandDna?.typography?.heading ?? input.brandDna?.typography?.headings,
  };

  const cacheStore = await readCacheStore();

  // 3. Exact cache lookup (scoped strictly to ownerUserId === input.userId)
  if (!input.forceNewGeneration) {
    const hitIdx = cacheStore.entries.findIndex(
      (e) => e.cacheKey === cacheKey && e.ownerUserId === input.userId && e.imageUrl,
    );
    if (hitIdx >= 0) {
      const hit = cacheStore.entries[hitIdx]!;
      const updatedEntry: CachedGenerationEntry = {
        ...hit,
        hitCount: hit.hitCount + 1,
        lastHitAt: new Date().toISOString(),
      };
      const nextEntries = [...cacheStore.entries];
      nextEntries[hitIdx] = updatedEntry;
      await writeCacheStore({ ...cacheStore, entries: nextEntries });

      const record = await recordGenerationServer({
        projectId: input.projectId,
        userId: input.userId,
        title: input.title,
        outputType: input.outputType,
        cacheState: 'cached',
        brandDnaVersion: dnaSnapshot.version,
        brandDnaSnapshot: dnaSnapshot,
        referenceIds: generationReferenceIds,
        finalPrompt: generationPrompt,
        model: hit.model,
        provider: hit.provider,
        params: input.params,
        estimatedCostUsd: 0,
        savedCostUsd: unitCost,
        files: hit.imageUrl
          ? [{ id: hit.resultAssetId ?? hit.id, label: input.title, url: hit.imageUrl, format: input.format }]
          : [],
        approvalStatus: 'pending',
        consentForPlatformLibrary: false,
        assetId: hit.resultAssetId,
      });

      return {
        ok: true,
        cacheState: 'cached',
        cacheKey,
        providerCalled: false,
        providerId: hit.provider,
        model: hit.model,
        imageUrl: hit.imageUrl,
        estimatedCostUsd: 0,
        savedCostUsd: unitCost,
        retrievedReferences,
        reusedFromAssetId: hit.resultAssetId,
        record,
        notice: 'Resultado retornado instantaneamente do cache do projeto (economia de 100% na chamada de IA).',
      };
    }

    // 4. Compatible reusable prior result from the SAME client & project (never cross-client private!)
    if (input.allowAssetReuse !== false && !isSocialArtwork) {
      const reusable = retrievedReferences.find(
        (asset) =>
          asset.clientUserId === input.userId &&
          asset.projectId === input.projectId &&
          asset.visibility === 'generated_result' &&
          asset.type === input.assetType &&
          asset.format === input.format &&
          asset.approvalStatus === 'approved' &&
          Boolean(asset.previewUrl),
      );
      if (reusable && reusable.previewUrl) {
        const record = await recordGenerationServer({
          projectId: input.projectId,
          userId: input.userId,
          title: input.title,
          outputType: input.outputType,
          cacheState: 'reused',
          brandDnaVersion: dnaSnapshot.version,
          brandDnaSnapshot: dnaSnapshot,
          referenceIds: generationReferenceIds,
          finalPrompt: input.brief,
          model: reusable.model ?? model,
          provider: reusable.provider ?? provider.id,
          params: input.params,
          estimatedCostUsd: 0,
          savedCostUsd: unitCost,
          files: [{ id: reusable.id, label: reusable.title, url: reusable.previewUrl, format: reusable.format }],
          approvalStatus: 'approved',
          consentForPlatformLibrary: reusable.consentForPlatformLibrary,
          assetId: reusable.id,
        });

        return {
          ok: true,
          cacheState: 'reused',
          cacheKey,
          providerCalled: false,
          providerId: reusable.provider ?? provider.id,
          model: reusable.model ?? model,
          imageUrl: reusable.previewUrl,
          estimatedCostUsd: 0,
          savedCostUsd: unitCost,
          retrievedReferences,
          reusedFromAssetId: reusable.id,
          record,
          notice: 'Asset aprovado anteriormente neste projeto foi reaproveitado sem nova cobrança de geração.',
        };
      }
    }
  }

  // 5. No cache/reusable hit -> invoke decoupled ImageProvider
  const genRes = await provider.generate({
    prompt: generationPrompt,
    aspectRatio: input.format,
    referenceImageDataUrls: [...(input.referenceImageDataUrls ?? []), ...styleImages.map((image) => image.dataUrl)],
    model: input.modelOverride,
    outputKind:
      input.outputType === 'logo_exploration' || input.outputType === 'logo_refinement'
        ? 'logo'
        : input.outputType === 'social_post'
          ? 'social_post'
          : input.outputType === 'mockup'
            ? 'mockup'
            : 'graphic_material',
  });

  if (!genRes.ok) {
    const failedRecord = await recordGenerationServer({
      projectId: input.projectId,
      userId: input.userId,
      title: input.title,
      outputType: input.outputType,
      cacheState: 'failed',
      brandDnaVersion: dnaSnapshot.version,
      brandDnaSnapshot: dnaSnapshot,
      referenceIds: generationReferenceIds,
      finalPrompt: input.brief,
      model,
      provider: provider.id,
      params: input.params,
      estimatedCostUsd: 0,
      savedCostUsd: 0,
      approvalStatus: 'rejected',
      consentForPlatformLibrary: false,
    });

    return {
      ok: false,
      cacheState: 'failed',
      cacheKey,
      providerCalled: true,
      providerId: genRes.providerId,
      model,
      imageUrl: null,
      estimatedCostUsd: 0,
      savedCostUsd: 0,
      retrievedReferences,
      reusedFromAssetId: null,
      record: failedRecord,
      error: genRes.error,
    };
  }

  // 6. Save generated asset privately (consent defaults to FALSE)
  const consent = Boolean(input.consentForPlatformLibrary === true);
  const savedAsset = await saveGeneratedResultAssetServer(input.userId, {
    projectId: input.projectId,
    title: input.title,
    type: input.assetType,
    segment: input.segment,
    style: input.style || 'editorial',
    format: input.format,
    promptUsed: generationPrompt,
    provider: genRes.providerId,
    model: genRes.model,
    imageDataUrl: genRes.imageDataUrl,
    predominantColors: input.brandDna?.colorPalette?.map((c) => c.hex) ?? [],
    consentForPlatformLibrary: consent,
    approvalStatus: 'pending',
  });

  const finalImageUrl = savedAsset.previewUrl ?? genRes.imageDataUrl;

  // 7. Store in deterministic cache
  const cacheEntry: CachedGenerationEntry = {
    id: crypto.randomUUID(),
    cacheKey,
    scope: 'client',
    ownerUserId: input.userId,
    projectId: input.projectId,
    outputType: input.outputType,
    format: input.format,
    provider: genRes.providerId,
    model: genRes.model,
    normalizedBriefHash,
    brandDnaVersion: dnaSnapshot.version,
    referenceIds: generationReferenceIds,
    paramsHash,
    resultAssetId: savedAsset.id,
    imageUrl: finalImageUrl,
    textOutput: null,
    estimatedCostUsd: genRes.estimatedCostUsd,
    hitCount: 0,
    lastHitAt: null,
    createdAt: new Date().toISOString(),
  };

  await writeCacheStore({
    ...cacheStore,
    entries: [cacheEntry, ...cacheStore.entries.filter((e) => e.cacheKey !== cacheKey)].slice(0, 1000),
  });

  // 8. Record in project execution history
  const record = await recordGenerationServer({
    projectId: input.projectId,
    userId: input.userId,
    title: input.title,
    outputType: input.outputType,
    cacheState: 'new_generation',
    brandDnaVersion: dnaSnapshot.version,
    brandDnaSnapshot: dnaSnapshot,
    referenceIds: generationReferenceIds,
    finalPrompt: input.brief,
    model: genRes.model,
    provider: genRes.providerId,
    params: input.params,
    estimatedCostUsd: genRes.estimatedCostUsd,
    savedCostUsd: 0,
    files: [{ id: savedAsset.id, label: input.title, url: finalImageUrl, format: input.format }],
    approvalStatus: 'pending',
    consentForPlatformLibrary: consent,
    assetId: savedAsset.id,
  });

  return {
    ok: true,
    cacheState: 'new_generation',
    cacheKey,
    providerCalled: true,
    providerId: genRes.providerId,
    model: genRes.model,
    imageUrl: finalImageUrl,
    estimatedCostUsd: genRes.estimatedCostUsd,
    savedCostUsd: 0,
    retrievedReferences,
    reusedFromAssetId: null,
    record,
    notice: genRes.notice,
  };
}


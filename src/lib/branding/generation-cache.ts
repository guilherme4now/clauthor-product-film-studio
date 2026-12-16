/**
 * Retrieval-First Generation Cache & Cost Control — Pure Domain Module (Seção 5).
 *
 * Guarantees:
 *  - Deterministic cache keys combining normalized brief, Brand DNA fingerprint,
 *    references used, provider, model, parameters, format, output type, and tenant scope.
 *  - Strict client isolation: private results from Client A are NEVER returned to Client B.
 *  - Transparent state tracking (`cached` | `reused` | `new_generation` | `failed` | `pending_approval`)
 *    and cost / cache-savings telemetry for both users and admins.
 */
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';

export const GENERATION_CACHE_STATES = [
  'cached',
  'reused',
  'new_generation',
  'failed',
  'pending_approval',
] as const;
export type GenerationCacheState = (typeof GENERATION_CACHE_STATES)[number];

export const GENERATION_CACHE_STATE_LABELS: Record<GenerationCacheState, string> = {
  cached: 'Do banco (Cache)',
  reused: 'Reaproveitado do banco',
  new_generation: 'Nova geração IA',
  failed: 'Falhou',
  pending_approval: 'Aguardando aprovação',
};

export const GENERATION_OUTPUT_TYPES = [
  'logo_exploration',
  'logo_refinement',
  'social_post',
  'social_caption',
  'brand_dna',
  'mockup',
  'graphic_material',
] as const;
export type GenerationOutputType = (typeof GENERATION_OUTPUT_TYPES)[number];

export type GenerationCacheKeyInput = {
  /** Strictly scoped tenant key (e.g. `client:<userId>` or `platform`) to forbid cross-client leakage. */
  ownerScope: string;
  brief: string;
  brandDnaFingerprint: string;
  referenceIds: readonly string[];
  provider: string;
  model: string;
  params?: Record<string, string | number | boolean | null>;
  format: string;
  outputType: GenerationOutputType;
};

export type CachedGenerationEntry = {
  id: string;
  cacheKey: string;
  scope: 'platform' | 'client';
  ownerUserId: string | null;
  projectId: string | null;
  outputType: GenerationOutputType;
  format: string;
  provider: string;
  model: string;
  normalizedBriefHash: string;
  brandDnaVersion: number;
  referenceIds: string[];
  paramsHash: string;
  resultAssetId: string | null;
  imageUrl: string | null;
  textOutput: string | null;
  estimatedCostUsd: number;
  hitCount: number;
  lastHitAt: string | null;
  createdAt: string;
};

export type CostTelemetryBreakdown = {
  key: string;
  label: string;
  generations: number;
  cacheHits: number;
  reusedCount: number;
  newGenerations: number;
  failedCount: number;
  spentUsd: number;
  savedUsd: number;
};

export type CostTelemetrySummary = {
  totalRequests: number;
  cachedCount: number;
  reusedCount: number;
  newGenerationCount: number;
  failedCount: number;
  pendingApprovalCount: number;
  totalEstimatedCostUsd: number;
  totalSavedCostUsd: number;
  cacheSavingsRatePercent: number;
  byProject: CostTelemetryBreakdown[];
  byProvider: CostTelemetryBreakdown[];
};

const UNIT_COST_TABLE_USD: Record<string, number> = {
  'nano-banana': 0.04,
  google_gemini_direct: 0.04,
  lovable: 0.04,
  'openai-images': 0.06,
  ideogram: 0.05,
  replicate: 0.04,
  'fal-ai': 0.035,
  'adobe-firefly': 0.07,
  text_llm: 0.005,
};

export function normalizeBriefForCache(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9#\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Deterministic FNV-1a 64-bit-like dual-lane hex digest (fast, sync, Cloudflare-Worker-safe). */
export function deterministicHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619);
    h2 ^= c + i;
    h2 = Math.imul(h2, 2246822519);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildBrandDnaFingerprint(dna: Pick<BrandDNA, 'name' | 'version' | 'segment' | 'category' | 'colorPalette' | 'typography'> | null | undefined): string {
  if (!dna) return 'no-dna';
  const palette = (dna.colorPalette ?? []).map((c) => c.hex.toUpperCase()).join(',');
  const raw = [
    dna.name,
    `v${dna.version}`,
    dna.segment || dna.category || '',
    palette,
    dna.typography?.headings || dna.typography?.heading || '',
    dna.typography?.body || '',
  ].join('|');
  return deterministicHashHex(normalizeBriefForCache(raw));
}

export function canonicalizeParams(
  params?: Record<string, string | number | boolean | null>,
): string {
  if (!params) return '{}';
  const sortedKeys = Object.keys(params).sort();
  const pairs = sortedKeys.map((k) => `${k}=${String(params[k] ?? '')}`);
  return pairs.join('&');
}

export function buildGenerationCacheKey(input: GenerationCacheKeyInput): {
  cacheKey: string;
  normalizedBriefHash: string;
  paramsHash: string;
} {
  const normBrief = normalizeBriefForCache(input.brief);
  const normalizedBriefHash = deterministicHashHex(normBrief);
  const sortedRefs = [...new Set(input.referenceIds.map((r) => r.trim()).filter(Boolean))].sort();
  const paramsHash = deterministicHashHex(canonicalizeParams(input.params));

  const composite = [
    `scope:${input.ownerScope}`,
    `type:${input.outputType}`,
    `fmt:${input.format.toLowerCase()}`,
    `prov:${input.provider.toLowerCase()}`,
    `model:${input.model.toLowerCase()}`,
    `dna:${input.brandDnaFingerprint}`,
    `brief:${normalizedBriefHash}`,
    `refs:${sortedRefs.join(',')}`,
    `params:${paramsHash}`,
  ].join('|');

  return {
    cacheKey: `gcache_${deterministicHashHex(composite)}`,
    normalizedBriefHash,
    paramsHash,
  };
}

export function estimateGenerationCostUsd(input: {
  provider: string;
  outputType: GenerationOutputType;
  count?: number;
}): number {
  const count = Math.max(1, input.count ?? 1);
  if (input.outputType === 'social_caption' || input.outputType === 'brand_dna') {
    return Number((UNIT_COST_TABLE_USD.text_llm! * count).toFixed(4));
  }
  const unit = UNIT_COST_TABLE_USD[input.provider.toLowerCase()] ?? 0.04;
  return Number((unit * count).toFixed(4));
}

export function computeCostTelemetry(
  records: ReadonlyArray<{
    projectId: string;
    provider: string;
    cacheState: GenerationCacheState;
    estimatedCostUsd: number;
    savedCostUsd: number;
  }>,
): CostTelemetrySummary {
  let cachedCount = 0;
  let reusedCount = 0;
  let newGenerationCount = 0;
  let failedCount = 0;
  let pendingApprovalCount = 0;
  let totalEstimatedCostUsd = 0;
  let totalSavedCostUsd = 0;

  const projectMap = new Map<string, CostTelemetryBreakdown>();
  const providerMap = new Map<string, CostTelemetryBreakdown>();

  const bump = (
    map: Map<string, CostTelemetryBreakdown>,
    key: string,
    label: string,
    rec: (typeof records)[number],
  ) => {
    const cur = map.get(key) ?? {
      key,
      label,
      generations: 0,
      cacheHits: 0,
      reusedCount: 0,
      newGenerations: 0,
      failedCount: 0,
      spentUsd: 0,
      savedUsd: 0,
    };
    cur.generations += 1;
    if (rec.cacheState === 'cached') cur.cacheHits += 1;
    if (rec.cacheState === 'reused') cur.reusedCount += 1;
    if (rec.cacheState === 'new_generation') cur.newGenerations += 1;
    if (rec.cacheState === 'failed') cur.failedCount += 1;
    cur.spentUsd = Number((cur.spentUsd + rec.estimatedCostUsd).toFixed(4));
    cur.savedUsd = Number((cur.savedUsd + rec.savedCostUsd).toFixed(4));
    map.set(key, cur);
  };

  for (const r of records) {
    if (r.cacheState === 'cached') cachedCount++;
    else if (r.cacheState === 'reused') reusedCount++;
    else if (r.cacheState === 'new_generation') newGenerationCount++;
    else if (r.cacheState === 'failed') failedCount++;
    else if (r.cacheState === 'pending_approval') pendingApprovalCount++;

    totalEstimatedCostUsd += r.estimatedCostUsd;
    totalSavedCostUsd += r.savedCostUsd;

    bump(projectMap, r.projectId, r.projectId, r);
    bump(providerMap, r.provider, r.provider, r);
  }

  const totalRequests = records.length;
  const avoided = cachedCount + reusedCount;
  const cacheSavingsRatePercent =
    totalRequests > 0 ? Math.round((avoided / totalRequests) * 100) : 0;

  return {
    totalRequests,
    cachedCount,
    reusedCount,
    newGenerationCount,
    failedCount,
    pendingApprovalCount,
    totalEstimatedCostUsd: Number(totalEstimatedCostUsd.toFixed(4)),
    totalSavedCostUsd: Number(totalSavedCostUsd.toFixed(4)),
    cacheSavingsRatePercent,
    byProject: [...projectMap.values()].sort((a, b) => b.spentUsd - a.spentUsd),
    byProvider: [...providerMap.values()].sort((a, b) => b.generations - a.generations),
  };
}

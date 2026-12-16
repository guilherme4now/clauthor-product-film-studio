/**
 * Persistent Generation History, Approval & Version Restore Server Service (Seção 16).
 */
import { storageProvider } from '@/lib/ai/providers.server';
import { computeCostTelemetry, type CostTelemetrySummary } from './generation-cache';
import {
  buildRestoredGenerationRecord,
  nextRecordVersion,
  type BrandDnaSnapshotSummary,
  type GenerationFileArtifact,
  type GenerationRecord,
} from './generation-history';
import type { AssetApprovalStatus } from './reference-library';
import type { GenerationCacheState, GenerationOutputType } from './generation-cache';
import { isReferenceAdmin, updateAssetConsentServer } from './reference-library.server';

const HISTORY_STORE_PATH = 'system/branding-history/store.json';

export type GenerationHistoryStoreData = {
  records: GenerationRecord[];
  updatedAt: string;
};

let testHistoryOverride: GenerationHistoryStoreData | null = null;
let fallbackHistoryStore: GenerationHistoryStoreData = {
  records: [],
  updatedAt: new Date().toISOString(),
};

export function setGenerationHistoryStoreForTests(store: GenerationHistoryStoreData | null): void {
  testHistoryOverride = store;
}

function hasStorage(): boolean {
  if (testHistoryOverride !== null || process.env.VITEST) return false;
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

async function readHistoryStore(): Promise<GenerationHistoryStoreData> {
  if (testHistoryOverride !== null) return testHistoryOverride;
  if (!hasStorage()) return fallbackHistoryStore;
  try {
    const data = await storageProvider.readJson<GenerationHistoryStoreData>(HISTORY_STORE_PATH, {
      records: [],
      updatedAt: new Date(0).toISOString(),
    });
    return {
      records: Array.isArray(data?.records) ? data.records : [],
      updatedAt: data?.updatedAt || new Date().toISOString(),
    };
  } catch {
    return fallbackHistoryStore;
  }
}

async function writeHistoryStore(next: GenerationHistoryStoreData): Promise<void> {
  next.updatedAt = new Date().toISOString();
  if (testHistoryOverride !== null) {
    testHistoryOverride = next;
    return;
  }
  fallbackHistoryStore = next;
  if (!hasStorage()) return;
  await storageProvider.writeJson(HISTORY_STORE_PATH, next);
}

export async function recordGenerationServer(input: {
  projectId: string;
  userId: string;
  title: string;
  outputType: GenerationOutputType;
  cacheState: GenerationCacheState;
  brandDnaVersion: number;
  brandDnaSnapshot: BrandDnaSnapshotSummary;
  referenceIds: string[];
  finalPrompt: string;
  model: string;
  provider: string;
  params?: Record<string, string | number | boolean | null>;
  estimatedCostUsd: number;
  savedCostUsd: number;
  files?: GenerationFileArtifact[];
  parentVersionId?: string | null;
  approvalStatus?: AssetApprovalStatus;
  consentForPlatformLibrary?: boolean;
  assetId?: string | null;
}): Promise<GenerationRecord> {
  const store = await readHistoryStore();
  const version = nextRecordVersion(store.records, input.projectId, input.outputType);
  const record: GenerationRecord = {
    id: crypto.randomUUID(),
    projectId: input.projectId,
    userId: input.userId,
    title: input.title,
    outputType: input.outputType,
    cacheState: input.cacheState,
    brandDnaVersion: input.brandDnaVersion,
    brandDnaSnapshot: input.brandDnaSnapshot,
    referenceIds: [...new Set(input.referenceIds)],
    finalPrompt: input.finalPrompt,
    model: input.model,
    provider: input.provider,
    params: input.params ?? {},
    timestamp: new Date().toISOString(),
    estimatedCostUsd: Number(input.estimatedCostUsd.toFixed(4)),
    savedCostUsd: Number(input.savedCostUsd.toFixed(4)),
    files: input.files ?? [],
    version,
    parentVersionId: input.parentVersionId ?? null,
    restoredFromRecordId: null,
    feedback: null,
    approvalStatus: input.approvalStatus ?? (input.cacheState === 'failed' ? 'rejected' : 'pending'),
    consentForPlatformLibrary: Boolean(input.consentForPlatformLibrary === true),
    assetId: input.assetId ?? null,
  };

  await writeHistoryStore({
    ...store,
    records: [record, ...store.records].slice(0, 2000),
  });
  return record;
}

export async function listProjectGenerationTimelineServer(
  userId: string,
  projectId: string,
): Promise<GenerationRecord[]> {
  const store = await readHistoryStore();
  return store.records.filter((r) => r.userId === userId && r.projectId === projectId);
}

export async function reviewGenerationRecordServer(
  userId: string,
  recordId: string,
  input: {
    approvalStatus: AssetApprovalStatus;
    feedback?: string | null;
  },
): Promise<GenerationRecord> {
  const store = await readHistoryStore();
  const idx = store.records.findIndex((r) => r.id === recordId && r.userId === userId);
  if (idx < 0) throw new Error('Registro de geração não encontrado.');
  const cur = store.records[idx]!;
  const updated: GenerationRecord = {
    ...cur,
    approvalStatus: input.approvalStatus,
    feedback: input.feedback !== undefined ? input.feedback : cur.feedback,
    cacheState:
      cur.cacheState === 'pending_approval' && input.approvalStatus === 'approved'
        ? 'new_generation'
        : cur.cacheState,
  };
  const next = [...store.records];
  next[idx] = updated;
  await writeHistoryStore({ ...store, records: next });
  return updated;
}

export async function restoreGenerationVersionServer(
  userId: string,
  recordId: string,
): Promise<GenerationRecord> {
  const store = await readHistoryStore();
  const target = store.records.find((r) => r.id === recordId && r.userId === userId);
  if (!target) throw new Error('Versão não encontrada ou sem permissão de acesso.');

  const version = nextRecordVersion(store.records, target.projectId, target.outputType);
  const restored = buildRestoredGenerationRecord(target, version, new Date().toISOString());
  await writeHistoryStore({
    ...store,
    records: [restored, ...store.records].slice(0, 2000),
  });
  return restored;
}

export async function toggleGenerationConsentServer(
  userId: string,
  recordId: string,
  consent: boolean,
): Promise<GenerationRecord> {
  const store = await readHistoryStore();
  const idx = store.records.findIndex((r) => r.id === recordId && r.userId === userId);
  if (idx < 0) throw new Error('Registro de geração não encontrado.');
  const cur = store.records[idx]!;
  if (cur.assetId) {
    await updateAssetConsentServer(userId, cur.assetId, consent).catch(() => {});
  }
  const updated: GenerationRecord = {
    ...cur,
    consentForPlatformLibrary: consent,
  };
  const next = [...store.records];
  next[idx] = updated;
  await writeHistoryStore({ ...store, records: next });
  return updated;
}

export async function getProjectCostSummaryServer(
  userId: string,
  projectId: string,
): Promise<CostTelemetrySummary> {
  const records = await listProjectGenerationTimelineServer(userId, projectId);
  return computeCostTelemetry(records);
}

export async function getAdminCostSummaryServer(
  adminUserId: string,
): Promise<CostTelemetrySummary> {
  if (!(await isReferenceAdmin(adminUserId))) {
    throw new Error('Acesso negado: somente administradores podem consultar custos globais.');
  }
  const store = await readHistoryStore();
  return computeCostTelemetry(store.records);
}

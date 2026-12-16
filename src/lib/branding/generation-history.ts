/**
 * Generation History, Approval & Version Restoration — Pure Types & Helpers (Seção 16).
 */
import type { AssetApprovalStatus } from './reference-library';
import type { GenerationCacheState, GenerationOutputType } from './generation-cache';

export type GenerationFileArtifact = {
  id: string;
  label: string;
  url: string;
  format: string;
  mimeType?: string;
};

export type BrandDnaSnapshotSummary = {
  brandName: string;
  segment: string;
  version: number;
  primaryColor?: string;
  headingFont?: string;
};

export type GenerationRecord = {
  id: string;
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
  params: Record<string, string | number | boolean | null>;
  timestamp: string;
  estimatedCostUsd: number;
  savedCostUsd: number;
  files: GenerationFileArtifact[];
  version: number;
  parentVersionId: string | null;
  restoredFromRecordId: string | null;
  feedback: string | null;
  approvalStatus: AssetApprovalStatus;
  consentForPlatformLibrary: boolean;
  assetId: string | null;
};

export function nextRecordVersion(
  existing: readonly Pick<GenerationRecord, 'projectId' | 'outputType' | 'version'>[],
  projectId: string,
  outputType: GenerationOutputType,
): number {
  const max = existing
    .filter((r) => r.projectId === projectId && r.outputType === outputType)
    .reduce((acc, r) => Math.max(acc, r.version), 0);
  return max + 1;
}

export function buildRestoredGenerationRecord(
  source: GenerationRecord,
  nextVersion: number,
  nowIso: string,
): GenerationRecord {
  return {
    ...structuredClone(source),
    id: crypto.randomUUID(),
    cacheState: 'reused',
    estimatedCostUsd: 0,
    savedCostUsd: source.estimatedCostUsd,
    version: nextVersion,
    parentVersionId: source.id,
    restoredFromRecordId: source.id,
    feedback: `Versão restaurada a partir da v${source.version}.`,
    approvalStatus: 'approved',
    timestamp: nowIso,
  };
}

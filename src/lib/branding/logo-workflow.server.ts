/**
 * Two-Phase Logo Generation Server Service (Seção 6).
 * Uses the Retrieval-First Cache + ImageProvider Adapter layer so repeated explorations
 * hit cache, log cost/savings telemetry, and preserve full version history.
 */
import type { ImageProvider } from '@/lib/ai/image-providers/types';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import { executeRetrievalFirstImageGenerationServer } from './generation-cache.server';
import type { GenerationCacheState } from './generation-cache';
import {
  LOGO_EXPLORATION_DIRECTIONS,
  LOGO_VECTORIZATION_DISCLAIMER,
  buildLogoBriefFromDna,
  buildLogoExplorationPrompt,
  buildLogoRefinementPrompt,
  buildLogoSystemDerivations,
  clampLogoConceptCount,
  type LogoDerivationAsset,
  type LogoExplorationBrief,
} from './logo-workflow';

export type LogoPhaseAConceptResult = {
  conceptNumber: number;
  code: string;
  title: string;
  focus: string;
  prompt: string;
  imageUrl: string | null;
  cacheState: GenerationCacheState;
  providerId: string;
  model: string;
  estimatedCostUsd: number;
  savedCostUsd: number;
  recordId: string;
  error?: string;
};

export async function runLogoPhaseAExplorationServer(input: {
  userId: string;
  projectId: string;
  dna: BrandDNA;
  briefOverrides?: Partial<LogoExplorationBrief>;
  count?: number;
  referenceDirectionSummary?: string;
  referenceIds?: string[];
  forceNewGeneration?: boolean;
  providerOverride?: ImageProvider;
}): Promise<{
  concepts: LogoPhaseAConceptResult[];
  totalEstimatedCostUsd: number;
  totalSavedCostUsd: number;
  vectorizationDisclaimer: string;
}> {
  const count = clampLogoConceptCount(input.count ?? input.briefOverrides?.count ?? 4);
  const brief = buildLogoBriefFromDna(input.dna, { ...input.briefOverrides, count });
  const directions = LOGO_EXPLORATION_DIRECTIONS.slice(0, count);

  const concepts: LogoPhaseAConceptResult[] = [];
  let totalEstimatedCostUsd = 0;
  let totalSavedCostUsd = 0;

  for (const dir of directions) {
    const prompt = buildLogoExplorationPrompt(brief, dir, input.referenceDirectionSummary);
    const res = await executeRetrievalFirstImageGenerationServer({
      userId: input.userId,
      projectId: input.projectId,
      title: `Logo Fase A · Conceito #${dir.index} (${dir.title})`,
      brief: prompt,
      segment: brief.segment,
      style: dir.code,
      brandDna: input.dna,
      outputType: 'logo_exploration',
      assetType: 'symbol',
      format: '1:1',
      referenceIds: input.referenceIds,
      params: { phase: 'A', conceptIndex: dir.index, direction: dir.code },
      forceNewGeneration: input.forceNewGeneration,
      allowAssetReuse: false,
      providerOverride: input.providerOverride,
    });

    totalEstimatedCostUsd += res.estimatedCostUsd;
    totalSavedCostUsd += res.savedCostUsd;

    concepts.push({
      conceptNumber: dir.index,
      code: dir.code,
      title: dir.title,
      focus: dir.focus,
      prompt,
      imageUrl: res.imageUrl,
      cacheState: res.cacheState,
      providerId: res.providerId,
      model: res.model,
      estimatedCostUsd: res.estimatedCostUsd,
      savedCostUsd: res.savedCostUsd,
      recordId: res.record.id,
      error: res.error,
    });
  }

  return {
    concepts,
    totalEstimatedCostUsd: Number(totalEstimatedCostUsd.toFixed(4)),
    totalSavedCostUsd: Number(totalSavedCostUsd.toFixed(4)),
    vectorizationDisclaimer: LOGO_VECTORIZATION_DISCLAIMER,
  };
}

export async function runLogoPhaseBRefinementServer(input: {
  userId: string;
  projectId: string;
  dna: BrandDNA;
  approvedConceptNumber: number;
  approvedConceptImageUrl?: string;
  extraInstruction?: string;
  forceNewGeneration?: boolean;
  providerOverride?: ImageProvider;
}): Promise<{
  refinedSymbolUrl: string | null;
  prompt: string;
  cacheState: GenerationCacheState;
  providerId: string;
  model: string;
  estimatedCostUsd: number;
  savedCostUsd: number;
  derivations: LogoDerivationAsset[];
  vectorizationDisclaimer: string;
  recordId: string;
  error?: string;
}> {
  const approvedPalette = input.dna.colorPalette.map((c) => `${c.name} (${c.hex})`);
  const prompt = buildLogoRefinementPrompt({
    approvedConceptNumber: input.approvedConceptNumber,
    brandName: input.dna.brandName || input.dna.name,
    approvedPalette,
    extraInstruction: input.extraInstruction,
  });

  const refImages =
    input.approvedConceptImageUrl && input.approvedConceptImageUrl.startsWith('data:image/')
      ? [input.approvedConceptImageUrl]
      : undefined;

  const res = await executeRetrievalFirstImageGenerationServer({
    userId: input.userId,
    projectId: input.projectId,
    title: `Logo Fase B · Refinamento Conceito #${input.approvedConceptNumber}`,
    brief: prompt,
    segment: input.dna.segment || input.dna.category,
    style: 'refined_flat_symbol',
    brandDna: input.dna,
    outputType: 'logo_refinement',
    assetType: 'logo',
    format: '1:1',
    referenceImageDataUrls: refImages,
    params: {
      phase: 'B',
      approvedConceptNumber: input.approvedConceptNumber,
      extra: input.extraInstruction?.trim() ?? '',
    },
    forceNewGeneration: input.forceNewGeneration,
    allowAssetReuse: false,
    providerOverride: input.providerOverride,
  });

  const refinedUrl = res.imageUrl ?? input.approvedConceptImageUrl ?? undefined;
  const derivations = buildLogoSystemDerivations({
    dna: input.dna,
    refinedSymbolUrl: refinedUrl,
  });

  return {
    refinedSymbolUrl: refinedUrl ?? null,
    prompt,
    cacheState: res.cacheState,
    providerId: res.providerId,
    model: res.model,
    estimatedCostUsd: res.estimatedCostUsd,
    savedCostUsd: res.savedCostUsd,
    derivations,
    vectorizationDisclaimer: LOGO_VECTORIZATION_DISCLAIMER,
    recordId: res.record.id,
    error: res.error,
  };
}

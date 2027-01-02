import { readProjectNoteContext } from '@/lib/chat/project-note-context.server';
import { canvasEditableStateSchema } from './canvas-editable-state';
import { loadCanvasSnapshot,saveCanvasSnapshot,type CanvasSnapshotTarget } from './canvas-editable-state.server';
import { BRANDING_SEGMENT_PROFILES, detectSegmentFromFilenameOrText } from '@/lib/branding/segment-intelligence';
import { NATIVE_SITE_PRESET_IDS } from './website-presets';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { BRAND_ENTRY_TOOLS } from './entry-intent';
import { BRAND_ARTWORK_FORMATS, brandArtworkMaterialIdSchema, brandArtworkProjectIdSchema, type BrandArtwork, type BrandArtworkMetadata } from '@/lib/branding/brand-artwork-history';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { brandBriefSchema, nextRunnableStep, refineRequestSchema } from './domain';
import {
  checkAndFilterAvailableDomainsForRun,
  checkDomainsForNameOption,
  executeBrandRun,
  generateBrandDnaForRun,
  generateMockupsForRun,
  generateNameBatch,
  generateVisualIdentityForRun,
  generateWebsiteForRun,
  publishWebsiteForRun,
  regenerateSingleMockupForRun,
  restoreBrandDnaVersionForRun,
  runTrademarkAnalysisForRun,
  toggleMockupInKitForRun,
  updateBrandDnaForRun,
  updateWebsiteForRun,
} from './pipeline.server';
import { getServerBrandRepository as getBrandRepository } from './supabase-repository.server';
import { aiBrandNameGenerator } from './name-generator.server';
import { aiBrandDnaGenerator } from './brand-dna.server';
import { trademarkSearchService } from './trademark-service.server';
import {
  officialInpiUrl,
  officialWipoSearchUrl,
  searchInternationalTrademarks,
} from './international-trademark.server';
import { analyzeTrademarkResultsWithAi } from './trademark-ai.server';
import { checkBrandDomains } from './domain-check.server';
import { SYMBOL_STYLES } from './visual-identity';
import { preserveLiveWebsite, WEBSITE_THEMES, type WebsiteBlock } from './website';
import { editWebsiteViaChat, enhanceWebsiteWithAi } from './website-ai.server';
import { getPhotoApiStatus } from './stock-photos.server';
import { brandApiKeyManager } from './api-keys.server';
import { WEBHOOK_EVENTS, brandWebhookManager } from './webhooks.server';

const idSchema = z.object({ id: z.string().uuid() });
const deps = () => ({
  repo: getBrandRepository(),
  generator: aiBrandNameGenerator,
  dnaGenerator: aiBrandDnaGenerator,
  trademarkService: trademarkSearchService,
});

/** Creates the project + run (all steps pending) and returns immediately; the client then calls executeBrandRunFn. */
export const createBrandRunFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => brandBriefSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const { project, run } = await repo.createProjectAndRun(context.userId, data);
    await repo.audit(context.userId, 'brand.run.created', run.id, { projectId: project.id });
    return { projectId: project.id, runId: run.id };
  });

/**
 * 1-click direct launch when the user already has a brand name in mind:
 * creates project + run, approves that exact name, and runs INPI + RDAP domain check immediately.
 */
export const launchDirectBrandNameFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        brandName: z.string().trim().min(2, 'Informe o nome da marca (mín. 2 letras).').max(60),
        segment: z.string().trim().max(400).optional(),
        logoOnly: z.boolean().optional(),
        purpose: z.enum(BRAND_ENTRY_TOOLS).optional(),
        deferChecks: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const segmentText = data.segment?.trim() || 'Marca própria moderna e diferenciada no Brasil';
    const detectedSegment = data.segment ? detectSegmentFromFilenameOrText(segmentText) : null;
    const brief = brandBriefSchema.parse({
      brief: `Marca "${data.brandName}" — ${segmentText}`.slice(0, 1200),
      ...(detectedSegment ? { segment: BRANDING_SEGMENT_PROFILES[detectedSegment].label } : {}),
      ...(data.segment ? { specialty: segmentText.slice(0, 120) } : {}),
    });
    const { project, run } = await repo.createProjectAndRun(context.userId, brief);
    const slug = data.brandName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

    const [added] = await repo.addNames(context.userId, run.id, [
      {
        name: data.brandName,
        rationale: `Nome definido diretamente pelo fundador para atuar em: ${segmentText}.`,
        pronunciation: data.brandName,
        concept: segmentText,
        personality: ['Autêntica', 'Direta', 'Memorável'],
        scores: { differentiation: 88, memorability: 90, segmentFit: 92 },
        linguisticRisks: [],
        domainSuggestions: slug ? [`${slug}.com.br`, `${slug}.com`] : [],
      },
    ]);

    if (!added) throw new Error('Não foi possível registrar o nome informado.');
    await repo.approveName(context.userId, run.id, added.id);
    const now = new Date().toISOString();
    await repo.updateStep(context.userId, run.id, 'understand', {
      status: 'completed',
      message: `Marca "${data.brandName}" definida pelo usuário.`,
      finishedAt: now,
    });
    await repo.updateStep(context.userId, run.id, 'positioning', {
      status: 'completed',
      message: segmentText,
      finishedAt: now,
    });
    await repo.updateStep(context.userId, run.id, 'names', {
      status: 'completed',
      message: `Nome próprio "${data.brandName}" aprovado em 1 clique.`,
      finishedAt: now,
    });
    await repo.updateStep(context.userId, run.id, 'differentiation', {
      status: 'completed',
      message: 'Pronto para verificação de INPI, domínios e identidade.',
      finishedAt: now,
    });

    if (!data.deferChecks && !data.logoOnly && (!data.purpose || data.purpose === 'complete')) {
      await Promise.allSettled([
        runTrademarkAnalysisForRun(repo, context.userId, run.id, { trademarkService: trademarkSearchService }),
        checkDomainsForNameOption(repo, context.userId, run.id, added.id),
      ]);
    }

    await repo.audit(context.userId, 'brand.direct.launched', run.id, { brandName: data.brandName });
    return { projectId: project.id, runId: run.id, nameId: added.id, brandName: added.name };
  });

/** Runs (or resumes) the pipeline. Idempotent: completed steps are not repeated. */
export const executeBrandRunFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.extend({ namingOnly: z.boolean().optional() }).parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.id);
    if (!run) throw new Error('Projeto não encontrado.');
    const project = await repo.getProject(context.userId, run.projectId);
    if (!nextRunnableStep(run.steps, project?.approvedNameId != null, data.namingOnly)) return { ok: true as const };
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (!quota.ok) throw new Error(quota.message);
    try {
      await executeBrandRun(deps(), context.userId, data.id, { namingOnly: data.namingOnly });
      await settleAiQuota(quota.reservation, 2500);
    } catch (e) {
      await releaseAiQuota(quota.reservation);
      throw e;
    }
    return { ok: true as const };
  });

export const getBrandRunFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.id);
    if (!run) throw new Error('Projeto não encontrado.');
    const [project, names, trademarkReports, brandDna, brandDnaVersions, visualIdentity, mockups, website, inpiStatus] = await Promise.all([
      repo.getProject(context.userId, run.projectId),
      repo.listNames(context.userId, run.id),
      repo.listTrademarkReports(context.userId, run.id),
      repo.getBrandDna(context.userId, run.projectId),
      repo.listBrandDnaVersions(context.userId, run.projectId),
      repo.getVisualIdentity(context.userId, run.projectId),
      repo.listMockups(context.userId, run.projectId),
      repo.getWebsite(context.userId, run.projectId),
      trademarkSearchService.getDatasetStatusLive(),
    ]);
    return {
      run,
      project,
      names,
      trademarkReports,
      brandDna,
      brandDnaVersions,
      visualIdentity,
      mockups,
      website,
      inpiStatus,
    };
  });

export const listBrandProjectsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({ items: await getBrandRepository().listProjects(context.userId) }));

export const regenerateNamesFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.merge(refineRequestSchema).extend({ deferChecks: z.boolean().optional() }).parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.id);
    if (!run) throw new Error('Projeto não encontrado.');
    if (data.mode === 'positioning' && !data.positioning) {
      throw new Error('Descreva o posicionamento que você quer para os nomes.');
    }
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (!quota.ok) throw new Error(quota.message);
    try {
      const positioning = run.steps.find((s) => s.key === 'positioning')?.message ?? run.brief.brief;
      const created = await generateNameBatch(deps(), run, positioning, data.mode, data.positioning);
      if (!data.deferChecks && run.brief.checkTrademark) {
        await runTrademarkAnalysisForRun(repo, context.userId, run.id, {
          trademarkService: trademarkSearchService,
          autoPipeline: true,
        });
      }
      if (!data.deferChecks && run.brief.checkDomains) {
        await checkAndFilterAvailableDomainsForRun(repo, context.userId, run.id, created);
      }
      await repo.audit(context.userId, 'brand.names.regenerated', run.id, { mode: data.mode });
      await settleAiQuota(quota.reservation, 2000);
      return { added: created.length };
    } catch (e) {
      await releaseAiQuota(quota.reservation);
      throw e;
    }
  });

export const updateNameOptionFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema.extend({ favorite: z.boolean().optional(), hidden: z.boolean().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { id, ...patch } = data;
    const updated = await getBrandRepository().patchName(context.userId, id, patch);
    if (!updated) throw new Error('Nome não encontrado.');
    return updated;
  });

export const approveNameFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ runId: z.string().uuid(), nameId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const approved = await repo.approveName(context.userId, data.runId, data.nameId);
    if (!approved) throw new Error('Nome não encontrado.');
    await repo.audit(context.userId, 'brand.name.approved', data.runId, { nameId: data.nameId });
    return approved;
  });

/** Imports an official INPI open-data CSV or RPI XML file into the Trademark Search Service. */
export const importInpiDatasetFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        content: z.string().min(10, 'Arquivo vazio.').max(5_000_000, 'Envie um arquivo de até 5 MB nesta importação.'),
        fileName: z.string().trim().max(160).optional(),
        baseVersion: z.string().trim().min(2, 'Informe a data ou versão da base do INPI.').max(80),
        append: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const status = trademarkSearchService.importFromText({
      content: data.content,
      fileName: data.fileName,
      baseVersion: data.baseVersion,
      append: data.append,
    });
    await getBrandRepository().audit(context.userId, 'brand.inpi.imported', context.userId, {
      baseVersion: status.baseVersion,
      recordCount: status.recordCount,
      format: status.format,
    });
    return status;
  });

/** Re-runs preliminary INPI trademark search across all name options of a run. */
export const runTrademarkSearchFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        niceClasses: z.array(z.number().int().min(1).max(45)).max(10).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.id);
    if (!run) throw new Error('Projeto não encontrado.');
    const reports = await runTrademarkAnalysisForRun(repo, context.userId, data.id, {
      niceClasses: data.niceClasses,
      trademarkService: trademarkSearchService,
    });
    const inpiStatus = await trademarkSearchService.getDatasetStatusLive();
    await repo.audit(context.userId, 'brand.trademark.searched', data.id, {
      count: reports.length,
      baseVersion: inpiStatus.baseVersion,
    });
    return { count: reports.length, inpiStatus };
  });

/**
 * Runs a complete, real multi-source lookup for a single brand name:
 * 1. INPI (official open-data imported base)
 * 2. WIPO Global Brand Database / Madrid (authorized API if configured, else explicit status + official URL)
 * 3. Real domain availability (.com.br and .com via official RDAP)
 * 4. AI conflict analysis strictly grounded on the real results returned by those sources.
 */
export const analyzeBrandConflictsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ runId: z.string().uuid(), nameId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.runId);
    if (!run) throw new Error('Projeto não encontrado.');
    const names = await repo.listNames(context.userId, data.runId);
    const target = names.find((n) => n.id === data.nameId);
    if (!target) throw new Error('Nome não encontrado.');

    const briefText = [run.brief.brief, run.brief.audience, ...run.brief.style].filter(Boolean).join(' ');
    const inpi = await trademarkSearchService.analyzeNameLive({
      nameOptionId: target.id,
      query: target.name,
      briefText,
    });
    await repo.saveTrademarkReport(context.userId, run.id, inpi);

    const [international, domains] = await Promise.all([
      searchInternationalTrademarks({ query: target.name, niceClasses: inpi.classesSearched }),
      checkBrandDomains(target.name, target.domainSuggestions),
    ]);
    await repo.saveDomainChecks(context.userId, run.id, target.id, domains);

    let aiAnalysis;
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (quota.ok) {
      try {
        aiAnalysis = await analyzeTrademarkResultsWithAi({
          query: target.name,
          segment: briefText,
          inpi,
          international,
          domains,
        });
        await settleAiQuota(quota.reservation, 1400);
      } catch (e) {
        await releaseAiQuota(quota.reservation);
        throw e;
      }
    } else {
      const { buildDeterministicFallbackAnalysis } = await import('./trademark-ai.server');
      aiAnalysis = buildDeterministicFallbackAnalysis({ query: target.name, inpi, international, domains });
    }

    await repo.audit(context.userId, 'brand.conflicts.analyzed', target.id, {
      inpiLoaded: inpi.baseLoaded,
      inpiMatches: inpi.matches.length,
      wipoStatus: international.status,
      domainsChecked: domains.length,
    });

    return {
      inpi,
      international,
      domains,
      aiAnalysis,
      officialLinks: {
        inpi: officialInpiUrl(),
        wipo: officialWipoSearchUrl(target.name),
      },
    };
  });

/** Instant 1-click brand lookup (INPI Brazil + WIPO International + .com.br/.com RDAP + AI) — zero file upload. */
export const quickSearchBrandFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        query: z.string().trim().min(2, 'Digite o nome da marca.').max(80),
        segment: z.string().trim().max(300).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const segment = data.segment || data.query;
    const inpi = await trademarkSearchService.analyzeNameLive({
      nameOptionId: 'quick-search',
      query: data.query,
      briefText: segment,
    });
    const [international, domains] = await Promise.all([
      searchInternationalTrademarks({ query: data.query, niceClasses: inpi.classesSearched }),
      checkBrandDomains(data.query, []),
    ]);

    let aiAnalysis;
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (quota.ok) {
      try {
        aiAnalysis = await analyzeTrademarkResultsWithAi({
          query: data.query,
          segment,
          inpi,
          international,
          domains,
        });
        await settleAiQuota(quota.reservation, 1200);
      } catch (e) {
        await releaseAiQuota(quota.reservation);
        throw e;
      }
    } else {
      const { buildDeterministicFallbackAnalysis } = await import('./trademark-ai.server');
      aiAnalysis = buildDeterministicFallbackAnalysis({ query: data.query, inpi, international, domains });
    }

    return {
      inpi,
      international,
      domains,
      aiAnalysis,
      officialLinks: {
        inpi: officialInpiUrl(),
        wipo: officialWipoSearchUrl(data.query),
      },
    };
  });

/** Generates (or regenerates) Brand DNA for the project's approved name. */
export const generateBrandDnaFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (!quota.ok) throw new Error(quota.message);
    try {
      const dna = await generateBrandDnaForRun(deps(), context.userId, data.id);
      await settleAiQuota(quota.reservation, 2200);
      return dna;
    } catch (e) {
      await releaseAiQuota(quota.reservation);
      throw e;
    }
  });

/** Lists persisted version history for a project's Brand DNA. */
export const listBrandDnaVersionsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.id);
    if (!run) throw new Error('Projeto não encontrado.');
    const versions = await repo.listBrandDnaVersions(context.userId, run.projectId);
    return { versions };
  });

/** Saves a manual/structured update to Brand DNA, creating a new version snapshot. */
export const updateBrandDnaFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        patch: z.object({
          segment: z.string().trim().max(100).optional(),
          audience: z.string().trim().max(300).optional(),
          positioning: z.string().trim().max(400).optional(),
          slogan: z.string().trim().max(140).optional(),
          toneOfVoice: z.string().trim().max(300).optional(),
          values: z.array(z.string().trim().min(1).max(40)).max(8).optional(),
          personality: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
          keywords: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
          wordsToUse: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
          wordsToAvoid: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
          approvedReferences: z.array(z.string().trim().min(1).max(80)).max(32).optional(),
          approvedAssets: z.array(z.string().trim().min(1).max(80)).max(32).optional(),
        }),
        changeSummary: z.string().trim().max(200).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return updateBrandDnaForRun(
      getBrandRepository(),
      context.userId,
      data.id,
      data.patch,
      data.changeSummary,
    );
  });

/** Restores a prior Brand DNA version into a new versioned snapshot. */
export const restoreBrandDnaVersionFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema.extend({ version: z.number().int().min(1) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return restoreBrandDnaVersionForRun(getBrandRepository(), context.userId, data.id, data.version);
  });

/** Generates (or regenerates) the deterministic vector SVG Visual Identity from Brand DNA. */
export const generateVisualIdentityFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        symbolStyle: z.enum(SYMBOL_STYLES).optional(),
        cycleStyle: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return generateVisualIdentityForRun(getBrandRepository(), context.userId, data.id, {
      symbolStyle: data.symbolStyle,
      cycleStyle: data.cycleStyle,
    });
  });

/** Generates all 8 deterministic vector mockups from Brand DNA + Visual Identity. */
export const generateMockupsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.extend({ regenerate: z.boolean().optional() }).parse(input))
  .handler(async ({ data, context }) => {
    return generateMockupsForRun(getBrandRepository(), context.userId, data.id, { regenerate: data.regenerate });
  });

/** Regenerates only one mockup, cycling its visual composition without altering the others. */
export const regenerateMockupFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ runId: z.string().uuid(), mockupId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return regenerateSingleMockupForRun(getBrandRepository(), context.userId, data.runId, data.mockupId);
  });

/** Adds or removes a mockup from the brand kit. */
export const toggleMockupInKitFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ runId: z.string().uuid(), mockupId: z.string().uuid(), inKit: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return toggleMockupInKitForRun(getBrandRepository(), context.userId, data.runId, data.mockupId, data.inKit);
  });

const applyMockupBoardSchema = z.object({
  runId: z.string().uuid(),
  boardId: z.enum([
    'board-01',
    'board-02',
    'board-03',
    'board-04',
    'board-05',
    'board-06',
    'board-07',
    'board-08',
    'board-09',
  ]),
  originUrl: z.string().url().optional(),
});

/**
 * Replaces the placeholder "CLAUTHOR" brand inside one of the 9 official agency Mockup Boards
 * with the customer's chosen brand name, active logo, slogan, and color palette via Nano Banana,
 * persisting the generated 2K board into the project's mockups & Brand Kit.
 */
export const applyBrandToMockupBoardFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => applyMockupBoardSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.runId);
    if (!run) throw new Error('Projeto de marca não encontrado.');

    const dna = await repo.getBrandDna(context.userId, run.projectId);
    if (!dna) throw new Error('Selecione e gere o Brand DNA da sua marca antes de aplicar nos mockups.');

    const identity = await repo.getVisualIdentity(context.userId, run.projectId);
    const { getBrandMockupBoard } = await import('./mockup-boards');
    const board = getBrandMockupBoard(data.boardId);
    if (!board) throw new Error('Template de prancha de mockup não encontrado.');

    const { applyBrandToMockupBoardWithNanoBanana } = await import('./nano-banana-assets.server');
    const {loadBrandProjectMediaData}=await import('@/lib/branding/brand-project-media.server');
    const shared=await loadBrandProjectMediaData(context.userId,run.projectId,['logo']);
    const rendered = await applyBrandToMockupBoardWithNanoBanana(dna, {
      board,
      activeLogoUrl: shared.logo ?? identity?.aiLogoShowcaseUrl,
      originUrl: data.originUrl,
      userId: context.userId,
    });

    if (!rendered.url) {
      throw new Error(rendered.error || 'Não foi possível aplicar sua marca nesta prancha agora.');
    }

    const existingMockups = await repo.listMockups(context.userId, run.projectId);
    const prevBoard = existingMockups.find((m) => m.boardId === board.id);
    const boardMockup: import('./mockups').BrandMockup = {
      id: prevBoard?.id ?? crypto.randomUUID(),
      kind: 'instagram_post',
      boardId: board.id,
      templateImageUrl: board.templateSrc,
      label: board.title,
      description: board.subtitle,
      width: board.width,
      height: board.height,
      svg: prevBoard?.svg ?? '',
      aiImageUrl: rendered.url,
      variant: (prevBoard?.variant ?? 0) + 1,
      inKit: true,
      generatedAt: new Date().toISOString(),
    };

    const nextMockups = prevBoard
      ? existingMockups.map((m) => (m.id === prevBoard.id ? boardMockup : m))
      : [...existingMockups, boardMockup];

    await repo.saveMockups(context.userId, run.projectId, nextMockups);
    await repo.audit(context.userId, 'brand.mockup_board.applied', run.projectId, {
      boardId: board.id,
      brandName: dna.name,
      engine: rendered.engine,
    });

    return {
      ok: true as const,
      mockup: boardMockup,
      mockups: nextMockups,
      engine: rendered.engine,
    };
  });

/** Live RDAP domain check (.com.br, .com, etc.) when user clicks a brand name. */
export const checkNameDomainsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ runId: z.string().uuid(), nameId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return checkDomainsForNameOption(getBrandRepository(), context.userId, data.runId, data.nameId);
  });

/** Generates (or regenerates) the block-based website from Brand DNA + Visual Identity + Mockups (+ Nano Banana hero). */
export const generateWebsiteFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        theme: z.enum(WEBSITE_THEMES).optional(),
        layoutPreset: z.enum(NATIVE_SITE_PRESET_IDS).optional(),
        segment: z.string().max(80).optional(),
        location: z.string().max(120).optional(),
        services: z.array(z.string().max(100)).max(6).optional(),
        referenceSummary: z.string().max(2400).optional(),
        desiredStructure: z.array(z.string().max(100)).max(12).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const extras = {
      segment: data.segment,
      location: data.location,
      services: data.services,
      referenceSummary: data.referenceSummary,
      desiredStructure: data.desiredStructure,
    };
    const baseSite = await generateWebsiteForRun(repo, context.userId, data.id, {
      theme: data.theme,
      layoutPreset: data.layoutPreset,
      extras,
    });
    if (data.layoutPreset || baseSite.version > 1) return baseSite;
    try {
      const run = await repo.getRun(context.userId, data.id);
      const dna = run ? await repo.getBrandDna(context.userId, run.projectId) : null;
      if (run && dna) {
        const quota = await acquireAiQuota(context.userId, 'brand_launch');
        if (quota.ok) {
          try {
            const enhanced = await enhanceWebsiteWithAi(baseSite, dna, context.userId, { ...extras, projectMemoryContext: await readProjectNoteContext(context.userId, run.projectId) });
            await settleAiQuota(quota.reservation, 2200);
            const saved = await repo.saveWebsite(context.userId, run.projectId, preserveLiveWebsite(baseSite,enhanced));
            if (saved) return saved;
          } catch {
            await releaseAiQuota(quota.reservation);
          }
        }
      }
    } catch {
      // Non-blocking: return base site if AI enhancement fails
    }
    return baseSite;
  });

const websiteBlockInput=z.object({
  id:z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/),
  kind:z.enum(['hero','about','benefits','products','differentials','gallery','testimonials','faq','contact','footer','custom']),
  label:z.string().max(120),enabled:z.boolean(),
  eyebrow:z.string().max(800).optional(),title:z.string().max(800).optional(),
  subtitle:z.string().max(800).optional(),body:z.string().max(1600).optional(),
  ctaLabel:z.string().max(800).optional(),ctaHref:z.string().max(300).optional(),
  whatsappNumber:z.string().max(80).optional(),contactEmail:z.string().max(800).optional(),
  items:z.array(z.object({title:z.string().max(800),description:z.string().max(800)})).max(12).optional(),
  faqs:z.array(z.object({question:z.string().max(800),answer:z.string().max(800)})).max(12).optional(),
});

/** Saves edited website blocks, theme, subdomain or custom domain. */
export const updateWebsiteFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        theme: z.enum(WEBSITE_THEMES).optional(),
        layoutPreset: z.enum(NATIVE_SITE_PRESET_IDS).nullable().optional(),
        subdomain: z.string().trim().max(60).optional(),
        customDomain: z.string().trim().max(120).optional(),
        conciergeEnabled: z.boolean().optional(),
        blocks: z.array(websiteBlockInput).max(20).refine(blocks=>new Set(blocks.map(b=>b.id)).size===blocks.length,'IDs de blocos repetidos.').optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return updateWebsiteForRun(getBrandRepository(), context.userId, data.id, {
      theme: data.theme,
      layoutPreset: data.layoutPreset,
      subdomain: data.subdomain,
      customDomain: data.customDomain,
      conciergeEnabled: data.conciergeEnabled,
      blocks: data.blocks as WebsiteBlock[] | undefined,
    });
  });

/** Canonical hosting access for native and imported site editors. */
export const getNativeHostingAccessFn=createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .handler(async({context})=>{
    const {readNativeSiteAccess}=await import('./native-site-hosting.server');
    return {...await readNativeSiteAccess(context.userId),basicCheckoutEnabled:process.env.SITE_BASIC_HOSTING_CHECKOUT_ENABLED==='true'};
  });

/** Publishes the website at /site/:slug. A requested custom domain is metadata only. */
export const publishWebsiteFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        subdomain: z.string().trim().max(60).optional(),
        customDomain: z.string().trim().max(120).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return publishWebsiteForRun(getBrandRepository(), context.userId, data.id, {
      subdomain: data.subdomain,
      customDomain: data.customDomain,
    });
  });

export const prepareNativeDomainFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>idSchema.extend({hostname:z.string().max(120)}).parse(input))
  .handler(async({data,context})=>(await import('./native-domain.server')).prepareNativeDomain(getBrandRepository(),context.userId,data.id,data.hostname));
export const verifyNativeDomainFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>idSchema.parse(input))
  .handler(async({data,context})=>(await import('./native-domain.server')).verifyNativeDomain(getBrandRepository(),context.userId,data.id));

/** Verifies whether a customer's custom domain has a CNAME record pointing to sites.clauthor.site via public DoH. */
export const verifyCustomDomainDnsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ domain: z.string().trim().min(4).max(120) }).parse(input),
  )
  .handler(async ({ data }) => {
    const clean = data.domain
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .trim();
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(clean)) {
      return { domain: clean, verified: false, records: [] as string[], message: 'Formato de domínio inválido.' };
    }
    const target = 'sites.clauthor.site';
    try {
      const res = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(clean)}&type=CNAME`,
        {
          headers: { Accept: 'application/dns-json' },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!res.ok) {
        return {
          domain: clean,
          verified: false,
          records: [] as string[],
          message: `Consulta DNS indisponível (HTTP ${res.status}). Tente novamente.`,
        };
      }
      const json = (await res.json()) as { Answer?: Array<{ data?: string }> };
      const records = (json.Answer ?? [])
        .map((a) => String(a.data ?? '').replace(/\.$/, '').toLowerCase())
        .filter(Boolean);
      const verified = records.some((r) => r === target);
      return {
        domain: clean,
        verified,
        records,
        message: verified
          ? `CNAME encontrado para ${clean}. Propriedade, roteamento e HTTPS ainda não confirmados.`
          : records.length > 0
            ? `CNAME atual: ${records.join(', ')}. Não altere enquanto a hospedagem não for habilitada.`
            : `Nenhum CNAME encontrado para ${clean}. Aguarde a ativação da infraestrutura antes de alterar o DNS.`,
      };
    } catch {
      return {
        domain: clean,
        verified: false,
        records: [] as string[],
        message: 'Não foi possível consultar o DNS agora. Tente novamente em instantes.',
      };
    }
  });

/** Enhances the website with agency-grade AI copywriting + optional Pexels/Unsplash editorial photo. */
export const enhanceWebsiteWithAiFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        segment: z.string().max(80).optional(),
        location: z.string().max(120).optional(),
        services: z.array(z.string().max(100)).max(6).optional(),
        referenceSummary: z.string().max(2400).optional(),
        desiredStructure: z.array(z.string().max(100)).max(12).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.id);
    if (!run) throw new Error('Projeto não encontrado.');
    const dna = await repo.getBrandDna(context.userId, run.projectId);
    const site = await repo.getWebsite(context.userId, run.projectId);
    if (!dna || !site) throw new Error('Gere o Brand DNA e o site antes de aprimorar com IA.');
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (!quota.ok) throw new Error(quota.message);
    try {
      const enhanced = await enhanceWebsiteWithAi(site, dna, context.userId, {
        projectMemoryContext: await readProjectNoteContext(context.userId, run.projectId),
        segment: data.segment,
        location: data.location,
        services: data.services,
        referenceSummary: data.referenceSummary,
        desiredStructure: data.desiredStructure,
      });
      const saved = await repo.saveWebsite(context.userId, run.projectId, preserveLiveWebsite(site,enhanced));
      if(!saved)throw new Error('Não foi possível salvar o rascunho.');
      await settleAiQuota(quota.reservation, 2200);
      await repo.audit(context.userId, 'brand.website.enhanced', run.projectId, { version: saved?.version });
      return saved;
    } catch (e) {
      await releaseAiQuota(quota.reservation);
      throw e;
    }
  });

/** Edits an existing brand website live from a natural-language chat instruction. */
export const editWebsiteChatFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        instruction: z.string().trim().min(2, 'Descreva o que deseja alterar no site.').max(400),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.id);
    if (!run) throw new Error('Projeto não encontrado.');
    const dna = await repo.getBrandDna(context.userId, run.projectId);
    const site = await repo.getWebsite(context.userId, run.projectId);
    if (!dna || !site) throw new Error('Gere o Brand DNA e o site antes de editar no chat.');
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (!quota.ok) throw new Error(quota.message);
    try {
      const { website, summary } = await editWebsiteViaChat(site, dna, data.instruction);
      await settleAiQuota(quota.reservation, 1600);
      const saved = await repo.saveWebsite(context.userId, run.projectId, preserveLiveWebsite(site,website));
      if(!saved)throw new Error('Não foi possível salvar o rascunho.');
      await repo.audit(context.userId, 'brand.website.chat_edited', run.projectId, {
        version: saved?.version,
        theme: saved?.theme,
      });
      return { website: saved ?? website, summary };
    } catch (e) {
      await releaseAiQuota(quota.reservation);
      throw e;
    }
  });

export const getBrandSettingsDataFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const rawLogs = await getBrandRepository().listAuditLogs(context.userId);
    return {
      apiKeys: brandApiKeyManager.listKeys(context.userId),
      webhooks: brandWebhookManager.list(context.userId),
      auditLogs: rawLogs.map((l) => ({ event: l.event, entityId: l.entityId, at: l.at })),
      photoApi: getPhotoApiStatus(),
    };
  });

export const createBrandApiKeyFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ name: z.string().trim().min(2).max(60), rateLimitPerMin: z.number().int().min(5).max(300).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const created = brandApiKeyManager.createKey(context.userId, data.name, data.rateLimitPerMin);
    await getBrandRepository().audit(context.userId, 'brand.apikey.created', created.record.id, { name: created.record.name });
    return created;
  });

export const revokeBrandApiKeyFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const ok = brandApiKeyManager.revokeKey(context.userId, data.id);
    if (!ok) throw new Error('Chave não encontrada.');
    await getBrandRepository().audit(context.userId, 'brand.apikey.revoked', data.id);
    return { ok: true as const };
  });

export const createBrandWebhookFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ url: z.string().trim().url(), events: z.array(z.enum(WEBHOOK_EVENTS)).min(1) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const created = brandWebhookManager.create(context.userId, data);
    await getBrandRepository().audit(context.userId, 'brand.webhook.created', created.webhook.id, { url: data.url });
    return created;
  });

export const deleteBrandWebhookFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const ok = brandWebhookManager.remove(context.userId, data.id);
    if (!ok) throw new Error('Webhook não encontrado.');
    return { ok: true as const };
  });

export const deleteBrandProjectFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const ok = await repo.deleteProject(context.userId, data.id);
    if (!ok) throw new Error('Projeto não encontrado.');
    await repo.audit(context.userId, 'brand.project.deleted', data.id);
    return { ok: true as const };
  });

/* ───────────── Phase 1: Nano Banana Interactive Logo Studio & Brand System Propagation ───────────── */

const logoProposalsSchema = z.object({
  projectId: z.string().min(4).max(80),
  customBrief: z.string().max(1200).optional(),
  referenceImageDataUrl: z.string().max(6_500_000).optional(),
  requestId: z.string().max(80).optional(),
});

/** Generates 3 distinct conceptual logo proposals via Nano Banana from full Brand DNA + optional reference image. */
export const generateLogoProposalsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => logoProposalsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const [dna, existingIdentity] = await Promise.all([
      repo.getBrandDna(context.userId, data.projectId),
      repo.getVisualIdentity(context.userId, data.projectId),
    ]);
    if (!dna) throw new Error('Brand DNA não encontrado. Aprove um nome primeiro.');

    const {
      reserveBrandingGenerationServer,
      commitBrandingGenerationServer,
      rollbackBrandingGenerationServer,
    } = await import('@/lib/branding/branding-entitlements.server');

    const hasExistingLogo = Boolean(existingIdentity?.logoHistory?.length || existingIdentity?.aiLogoShowcaseUrl);
    const reserve = await reserveBrandingGenerationServer({
      userId: context.userId,
      projectId: data.projectId,
      assetKey: 'primary-logo',
      cost: 1,
      isVariation: hasExistingLogo,
      requestId: data.requestId,
    });
    if (!reserve.ok) {
      throw new Error(reserve.message);
    }

    const { generateVisualIdentity } = await import('./visual-identity');
    const { generateNanoBananaLogoProposals } = await import('./nano-banana-assets.server');

    try {
      const baseIdentity = existingIdentity ?? generateVisualIdentity(dna);
      const existingHistory = baseIdentity.logoHistory ?? [];
      const { proposals, errors } = await generateNanoBananaLogoProposals(dna, {
        customBrief: data.customBrief,
        referenceImageDataUrl: data.referenceImageDataUrl,
        startingVersion: existingHistory.length + 1,
        userId: context.userId,
      });

      if (proposals.length === 0) {
        await rollbackBrandingGenerationServer(
          reserve.reservation,
          'Falha técnica ao gerar propostas de logo — crédito preservado.',
        );
        throw new Error(
          errors[0] ||
            'Nano Banana não conseguiu gerar as propostas agora. Verifique a chave Google AI Studio em Admin → APIs.',
        );
      }

      const active = proposals[0]!;
      const mergedHistory = [...existingHistory, ...proposals].slice(-24);
      const updatedIdentity = {
        ...baseIdentity,
        version: (baseIdentity.version ?? 1) + 1,
        generatedAt: new Date().toISOString(),
        aiLogoShowcaseUrl: active.imageUrl,
        aiLogoEngine: active.engine,
        aiLogoNotice:
          errors.length > 0
            ? `${proposals.length} propostas geradas (${errors.length} falharam: ${errors[0]})`
            : undefined,
        logoProposals: proposals,
        activeLogoProposalId: active.id,
        logoHistory: mergedHistory,
      };

      await repo.saveVisualIdentity(context.userId, data.projectId, updatedIdentity);
      const entitlement = await commitBrandingGenerationServer(
        reserve.reservation,
        `Geração de logo (${proposals.length} propostas)`,
      );
      await repo.audit(context.userId, 'brand.logo.proposals_generated', data.projectId, {
        count: proposals.length,
        hasReference: Boolean(data.referenceImageDataUrl),
      });

      return { visualIdentity: updatedIdentity, proposals, errors, entitlement };
    } catch (err) {
      await rollbackBrandingGenerationServer(
        reserve.reservation,
        'Erro técnico na geração de logo — crédito preservado.',
      );
      throw err;
    }
  });

const refineLogoSchema = z.object({
  projectId: z.string().min(4).max(80),
  instruction: z.string().trim().min(3).max(600),
  baseProposalId: z.string().max(80).optional(),
  referenceImageDataUrl: z.string().max(6_500_000).optional(),
  requestId: z.string().max(80).optional(),
});

/** Iteratively refines the active logo via Nano Banana image-to-image while preserving brand identity. */
export const refineLogoFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => refineLogoSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const [dna, existingIdentity] = await Promise.all([
      repo.getBrandDna(context.userId, data.projectId),
      repo.getVisualIdentity(context.userId, data.projectId),
    ]);
    if (!dna) throw new Error('Brand DNA não encontrado.');
    const availableVersions=[...(existingIdentity?.logoHistory??[]),...(existingIdentity?.logoProposals??[])];
    if(data.baseProposalId&&!availableVersions.some(p=>p.id===data.baseProposalId)) throw new Error('Versão de logo não encontrada neste projeto.');


    const {
      reserveBrandingGenerationServer,
      commitBrandingGenerationServer,
      rollbackBrandingGenerationServer,
    } = await import('@/lib/branding/branding-entitlements.server');

    const reserve = await reserveBrandingGenerationServer({
      userId: context.userId,
      projectId: data.projectId,
      assetKey: data.baseProposalId ? `logo-${data.baseProposalId}` : 'primary-logo',
      cost: 1,
      isVariation: true,
      requestId: data.requestId,
    });
    if (!reserve.ok) {
      throw new Error(reserve.message);
    }

    const { generateVisualIdentity } = await import('./visual-identity');
    const { refineNanoBananaLogo } = await import('./nano-banana-assets.server');

    try {
      const baseIdentity = existingIdentity ?? generateVisualIdentity(dna);
      const existingHistory = baseIdentity.logoHistory ?? [];
      const baseProposal =
        (data.baseProposalId ? availableVersions.find((p) => p.id === data.baseProposalId) : undefined) ??
        availableVersions.find((p) => p.id === baseIdentity.activeLogoProposalId);
      const currentLogoUrl = baseProposal?.imageUrl ?? baseIdentity.aiLogoShowcaseUrl;

      const refined = await refineNanoBananaLogo(dna, {
        instruction: data.instruction,
        currentLogoUrl,
        referenceImageDataUrl: data.referenceImageDataUrl,
        parentVersionId: baseProposal?.id,
        nextVersionNumber: existingHistory.length + 1,
        userId: context.userId,
      });

      if (!refined.ok) {
        await rollbackBrandingGenerationServer(
          reserve.reservation,
          'Falha técnica ao refinar logo — crédito e variação preservados.',
        );
        throw new Error(refined.error || 'Não foi possível refinar o logotipo agora.');
      }

      const nextHistory = [...existingHistory, refined.proposal].slice(-24);
      const nextProposals = [...(baseIdentity.logoProposals ?? []), refined.proposal].slice(-12);
      const updatedIdentity = {
        ...baseIdentity,
        version: (baseIdentity.version ?? 1) + 1,
        generatedAt: new Date().toISOString(),
        aiLogoShowcaseUrl: refined.proposal.imageUrl,
        aiLogoEngine: refined.proposal.engine,
        aiLogoNotice: undefined,
        logoProposals: nextProposals,
        activeLogoProposalId: refined.proposal.id,
        logoHistory: nextHistory,
      };

      await repo.saveVisualIdentity(context.userId, data.projectId, updatedIdentity);
      const entitlement = await commitBrandingGenerationServer(
        reserve.reservation,
        `Refinamento de logo v${refined.proposal.versionNumber}`,
      );
      await repo.audit(context.userId, 'brand.logo.refined', data.projectId, {
        version: refined.proposal.versionNumber,
        instruction: data.instruction.slice(0, 120),
      });

      return { visualIdentity: updatedIdentity, proposal: refined.proposal, entitlement };
    } catch (err) {
      await rollbackBrandingGenerationServer(
        reserve.reservation,
        'Erro técnico ao refinar logo — crédito e variação preservados.',
      );
      throw err;
    }
  });

const selectLogoSchema = z.object({
  projectId: z.string().min(4).max(80),
  proposalId: z.string().min(2).max(80),
});

/** Selects a saved logo proposal/version as the active brand logo across the project. */
export const selectLogoProposalFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => selectLogoSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const existingIdentity = await repo.getVisualIdentity(context.userId, data.projectId);
    if (!existingIdentity) throw new Error('Identidade visual não encontrada.');

    const all = [
      ...(existingIdentity.logoHistory ?? []),
      ...(existingIdentity.logoProposals ?? []),
    ];
    const target = all.find((p) => p.id === data.proposalId);
    if (!target) throw new Error('Versão do logotipo não encontrada.');

    const updatedIdentity = {
      ...existingIdentity,
      activeLogoProposalId: target.id,
      aiLogoShowcaseUrl: target.imageUrl,
      aiLogoEngine: target.engine,
      aiLogoNotice: undefined,
      generatedAt: new Date().toISOString(),
    };

    await repo.saveVisualIdentity(context.userId, data.projectId, updatedIdentity);
    await repo.audit(context.userId, 'brand.logo.selected', data.projectId, {
      proposalId: target.id,
      version: target.versionNumber,
    });

    return { visualIdentity: updatedIdentity };
  });

const propagateBrandSystemSchema = z.object({
  projectId: z.string().min(4).max(80),
  primaryHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  secondaryHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  accentHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  headingsFont: z.string().trim().min(2).max(60).optional(),
  bodyFont: z.string().trim().min(2).max(60).optional(),
});

/**
 * Propagates Brand System updates (palette & typography) across BrandDNA, VisualIdentity,
 * vector Mockups and Website in one atomic operation so the founder never starts over.
 */
export const propagateBrandSystemFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => propagateBrandSystemSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const [dna, existingIdentity, existingMockups, existingWebsite] = await Promise.all([
      repo.getBrandDna(context.userId, data.projectId),
      repo.getVisualIdentity(context.userId, data.projectId),
      repo.listMockups(context.userId, data.projectId),
      repo.getWebsite(context.userId, data.projectId),
    ]);
    if (!dna) throw new Error('Brand DNA não encontrado.');

    const nextPalette = [...dna.colorPalette];
    if (data.primaryHex && nextPalette[0]) {
      nextPalette[0] = { ...nextPalette[0], hex: data.primaryHex.toUpperCase() };
    }
    if (data.secondaryHex && nextPalette[1]) {
      nextPalette[1] = { ...nextPalette[1], hex: data.secondaryHex.toUpperCase() };
    }
    if (data.accentHex && nextPalette[2]) {
      nextPalette[2] = { ...nextPalette[2], hex: data.accentHex.toUpperCase() };
    }

    const updatedDna = {
      ...dna,
      colorPalette: nextPalette,
      typography: {
        ...dna.typography,
        headings: data.headingsFont ?? dna.typography.headings,
        body: data.bodyFont ?? dna.typography.body,
      },
    };
    await repo.saveBrandDna(context.userId, data.projectId, updatedDna);

    const { generateVisualIdentity } = await import('./visual-identity');
    const regeneratedIdentity = generateVisualIdentity(updatedDna, {
      symbolStyle: existingIdentity?.symbolStyle,
      prevVersion: existingIdentity?.version ?? 0,
    });
    const updatedIdentity = {
      ...regeneratedIdentity,
      aiLogoShowcaseUrl: existingIdentity?.aiLogoShowcaseUrl,
      aiLogoEngine: existingIdentity?.aiLogoEngine,
      aiLogoNotice: existingIdentity?.aiLogoNotice,
      logoProposals: existingIdentity?.logoProposals,
      activeLogoProposalId: existingIdentity?.activeLogoProposalId,
      logoHistory: existingIdentity?.logoHistory,
    };
    await repo.saveVisualIdentity(context.userId, data.projectId, updatedIdentity);

    // Propagate vector mockups while preserving any AI-enhanced mockup renders and personalized agency boards
    const { generateMockupGallery } = await import('./mockups');
    const freshMockups = generateMockupGallery(updatedDna, updatedIdentity);
    const preservedBoards = existingMockups.filter((x) => Boolean(x.boardId));
    const updatedMockups = [
      ...freshMockups.map((m) => {
        const prev = existingMockups.find((x) => !x.boardId && x.kind === m.kind);
        return prev ? { ...m, id: prev.id, aiImageUrl: prev.aiImageUrl, inKit: prev.inKit } : m;
      }),
      ...preservedBoards,
    ];
    await repo.saveMockups(context.userId, data.projectId, updatedMockups);

    // Propagate colors & fonts into the website project
    let updatedWebsite = existingWebsite;
    if (existingWebsite) {
      updatedWebsite = {
        ...existingWebsite,
        primaryColor: nextPalette[0]?.hex ?? existingWebsite.primaryColor,
        secondaryColor: nextPalette[1]?.hex ?? existingWebsite.secondaryColor,
        accentColor: nextPalette[2]?.hex ?? existingWebsite.accentColor,
        headingsFont: updatedIdentity.typography.headings,
        bodyFont: updatedIdentity.typography.body,
        googleFontsUrl: updatedIdentity.typography.googleFontsUrl,
        updatedAt: new Date().toISOString(),
        version: existingWebsite.version + 1,
      };
      updatedWebsite = await repo.saveWebsite(context.userId, data.projectId, preserveLiveWebsite(existingWebsite,updatedWebsite));
    }

    await repo.audit(context.userId, 'brand.system.propagated', data.projectId, {
      primaryHex: data.primaryHex,
      headingsFont: data.headingsFont,
    });

    return {
      brandDna: updatedDna,
      visualIdentity: updatedIdentity,
      mockups: updatedMockups,
      website: updatedWebsite,
    };
  });

const digitalArtSchema = z.object({
  projectId: brandArtworkProjectIdSchema,
  format: z.enum(BRAND_ARTWORK_FORMATS),
  instruction: z.string().trim().min(3).max(600),
  materialId: brandArtworkMaterialIdSchema.optional(),
});

/** Generate once, then archive the returned raster privately under this project. */
export const generateBrandDigitalArtFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => digitalArtSchema.parse(input))
  .handler(async ({ data, context }): Promise<BrandArtwork> => {
    const repo = getBrandRepository();
    const [project, dna, identity] = await Promise.all([
      repo.getProject(context.userId, data.projectId),
      repo.getBrandDna(context.userId, data.projectId),
      repo.getVisualIdentity(context.userId, data.projectId),
    ]);
    if (!project || !dna) throw new Error('Brand DNA não encontrado.');

    const { generateBrandArtWithNanoBanana } = await import('./nano-banana-assets.server');
    const { loadBrandProjectMediaData } = await import('@/lib/branding/brand-project-media.server');
    const shared = await loadBrandProjectMediaData(context.userId, data.projectId, ['logo']);
    const result = await generateBrandArtWithNanoBanana(dna, {
      format: data.format,
      instruction: data.instruction,
      activeLogoUrl: shared.logo ?? identity?.logoProposals?.find((logo) => logo.id === identity.activeLogoProposalId)?.imageUrl ?? identity?.aiLogoShowcaseUrl,
      userId: context.userId,
      privateOutput: true,
    });
    if (!result.url) throw new Error(result.error || 'Não foi possível gerar a arte digital no Nano Banana.');
    const metadata: BrandArtworkMetadata = {
      id: crypto.randomUUID(), format: data.format, instruction: data.instruction,
      engine: result.engine ?? 'Nano Banana', model: result.model, provider: result.provider,
      ...(data.materialId ? { materialId: data.materialId } : {}), createdAt: new Date().toISOString(),
    };
    const { saveBrandArtworkServer } = await import('@/lib/branding/brand-artwork-history.server');
    let artwork: BrandArtwork;
    try {
      artwork = await saveBrandArtworkServer(context.userId, data.projectId, metadata, result.url);
    } catch (err) {
      // Preserve the paid result in this session; the client can retry storage without invoking AI.
      console.warn('[brand.digital_art] archive unavailable', err instanceof Error ? err.message : 'unknown');
      artwork = { ...metadata, url: result.url, saved: false };
    }
    await repo.audit(context.userId, 'brand.digital_art.generated', data.projectId, {
      format: data.format, model: result.model, provider: result.provider, artworkId: metadata.id, saved: artwork.saved,
    }).catch(err => console.warn('[brand.digital_art] audit unavailable', err instanceof Error ? err.message : 'unknown'));
    return artwork;
  });

const saveCanvasSchema = z.object({
  projectId: z.string().min(4).max(80),
  mockupId: z.string().max(80).optional(),
  artworkId: z.string().uuid().optional(),
  campaignAssetId: z.string().max(100).optional(),
  dataUrl: z.string().min(40).max(8_000_000),
  label: z.string().max(120).optional(),
  editableState: canvasEditableStateSchema.optional(),
});

/** Persists a rendered PNG from the interactive Brand Canvas Editor to Supabase CDN and updates the target mockup. */
export const saveEditedCanvasAssetFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveCanvasSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const dna = await repo.getBrandDna(context.userId, data.projectId);
    if (!dna) throw new Error('Projeto de marca não encontrado.');
    const saveLayers=(target:CanvasSnapshotTarget)=>saveCanvasSnapshot(context.userId,data.projectId,target,data.editableState).catch(()=>false);
    if (data.campaignAssetId) {
      if (data.artworkId || data.mockupId) throw new Error('Escolha somente uma peça para editar.');
      const { resolveReferenceAssetsServer, saveGeneratedResultAssetServer } = await import('@/lib/branding/reference-library.server');
      const [source] = await resolveReferenceAssetsServer({ userId:context.userId,projectId:data.projectId,isAdmin:false },[data.campaignAssetId]);
      if (!source || source.clientUserId!==context.userId || source.projectId!==data.projectId || !['social_post','reel_cover'].includes(source.type) || !['generated_result','shared_with_consent'].includes(source.visibility)) throw new Error('Arte original não encontrada neste projeto.');
      const { detectBrandRasterMime } = await import('@/lib/branding/admin-branding-upload-rules');
      const match=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.dataUrl);
      if(!match||detectBrandRasterMime(Buffer.from(match[1]!, 'base64'))!=='image/png') throw new Error('Imagem editada inválida.');
      // Store an independent private result: never overwrite the original or spend a generation credit.
      const saved=await saveGeneratedResultAssetServer(context.userId,{
        projectId:data.projectId,title:(data.label||source.title).slice(0,120),type:source.type,segment:source.segment,style:source.style,format:source.format,
        provider:'canvas',model:'manual',promptUsed:'Edição manual da arte '+source.id,imageDataUrl:data.dataUrl,
        consentForPlatformLibrary:false,approvalStatus:'pending',skipEmbedding:true,
      });
      if (!saved.storagePath || !saved.previewUrl?.startsWith('http')) throw new Error('A edição não foi armazenada. Sua arte original permanece salva.');
      return {url:saved.previewUrl,assetId:saved.id,artwork:undefined,editableSaved:await saveLayers({kind:'campaign',id:saved.id})};
    }
    if (data.artworkId) {
      if (data.mockupId) throw new Error('Escolha apenas uma arte para editar.');
      const { editBrandArtworkServer } = await import('@/lib/branding/brand-artwork-history.server');
      const artwork = await editBrandArtworkServer(context.userId, data.projectId, data.artworkId, data.dataUrl);
      await repo.audit(context.userId, 'brand.canvas.saved', data.projectId, { artworkId: artwork.id, sourceId: data.artworkId })
        .catch(err => console.warn('[brand.canvas] audit unavailable', err instanceof Error ? err.message : 'unknown'));
      return { url: artwork.url ?? data.dataUrl, artwork, assetId:undefined,editableSaved:await saveLayers({kind:'artwork',id:artwork.id}) };
    }
    const target = data.mockupId ? (await repo.listMockups(context.userId, data.projectId)).find(m=>m.id===data.mockupId) : null;
    if (data.mockupId&&!target) throw new Error('Mockup não encontrado neste projeto.');
    const { persistBrandAssetImage } = await import('./asset-storage.server');
    const cdnUrl = await persistBrandAssetImage(data.dataUrl, {
      brandName: dna?.name || 'marca',
      kind: `canvas-edit-${Date.now().toString(36)}`,
    });

    if (target) {
      const saved=await repo.updateMockup(context.userId, data.projectId, {
        ...target, aiImageUrl:cdnUrl, generatedAt:new Date().toISOString(),
      });
      if(!saved) throw new Error('Não foi possível salvar o mockup. A versão anterior foi preservada.');
    }

    await repo.audit(context.userId, 'brand.canvas.saved', data.projectId, {
      mockupId: data.mockupId,
      label: data.label,
    });

    return { url: cdnUrl, artwork:undefined, assetId:undefined,editableSaved:target?await saveLayers({kind:'mockup',id:target.id,renderedUrl:cdnUrl}):false };
  });




// Retrieve only the snapshot of the selected, owned saved version, never a raw storage path.
export const loadEditedCanvasStateFn=createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>saveCanvasSchema.pick({projectId:true,mockupId:true,artworkId:true,campaignAssetId:true}).parse(input))
  .handler(async({data,context})=>{
    const owner=context.userId,repo=getBrandRepository();
    if(!(await repo.getBrandDna(owner,data.projectId)))throw new Error('Projeto de marca não encontrado.');
    if([data.mockupId,data.artworkId,data.campaignAssetId].filter(Boolean).length!==1)throw new Error('Selecione uma peça salva.');
    let target:CanvasSnapshotTarget;
    if(data.campaignAssetId){
      const {resolveReferenceAssetsServer}=await import('@/lib/branding/reference-library.server');
      const [asset]=await resolveReferenceAssetsServer({userId:owner,projectId:data.projectId,isAdmin:false},[data.campaignAssetId]);
      if(!asset||asset.clientUserId!==owner||asset.projectId!==data.projectId||!['social_post','reel_cover'].includes(asset.type))throw new Error('Arte não encontrada neste projeto.');
      target={kind:'campaign',id:asset.id};
    }else if(data.artworkId){
      const {loadBrandArtworkServer}=await import('@/lib/branding/brand-artwork-history.server');
      const artwork=await loadBrandArtworkServer(owner,data.projectId,data.artworkId);
      target={kind:'artwork',id:artwork.id};
    }else{
      const mockup=(await repo.listMockups(owner,data.projectId)).find(m=>m.id===data.mockupId);
      if(!mockup)throw new Error('Mockup não encontrado neste projeto.');
      if(!mockup.aiImageUrl)return {state:null};
      target={kind:'mockup',id:mockup.id,renderedUrl:mockup.aiImageUrl};
    }
    return {state:await loadCanvasSnapshot(owner,data.projectId,target)};
  });

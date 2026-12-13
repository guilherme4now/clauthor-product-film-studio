import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { brandBriefSchema, nextRunnableStep, refineRequestSchema } from './domain';
import {
  checkDomainsForNameOption,
  executeBrandRun,
  generateBrandDnaForRun,
  generateMockupsForRun,
  generateNameBatch,
  generateVisualIdentityForRun,
  generateWebsiteForRun,
  publishWebsiteForRun,
  regenerateSingleMockupForRun,
  runTrademarkAnalysisForRun,
  toggleMockupInKitForRun,
  updateWebsiteForRun,
} from './pipeline.server';
import { getBrandRepository } from './repository';
import { aiBrandNameGenerator } from './name-generator.server';
import { aiBrandDnaGenerator } from './brand-dna.server';
import { trademarkSearchService } from './trademark-service.server';
import { SYMBOL_STYLES } from './visual-identity';
import { WEBSITE_THEMES, type WebsiteBlock } from './website';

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

/** Runs (or resumes) the pipeline. Idempotent: completed steps are not repeated. */
export const executeBrandRunFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const repo = getBrandRepository();
    const run = await repo.getRun(context.userId, data.id);
    if (!run) throw new Error('Projeto não encontrado.');
    const project = await repo.getProject(context.userId, run.projectId);
    if (!nextRunnableStep(run.steps, project?.approvedNameId != null)) return { ok: true as const };
    const quota = await acquireAiQuota(context.userId, 'brand_launch');
    if (!quota.ok) throw new Error(quota.message);
    try {
      await executeBrandRun(deps(), context.userId, data.id);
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
    const project = await repo.getProject(context.userId, run.projectId);
    const names = await repo.listNames(context.userId, run.id);
    const trademarkReports = await repo.listTrademarkReports(context.userId, run.id);
    const brandDna = await repo.getBrandDna(context.userId, run.projectId);
    const visualIdentity = await repo.getVisualIdentity(context.userId, run.projectId);
    const mockups = await repo.listMockups(context.userId, run.projectId);
    const website = await repo.getWebsite(context.userId, run.projectId);
    const inpiStatus = trademarkSearchService.getDatasetStatus();
    return { run, project, names, trademarkReports, brandDna, visualIdentity, mockups, website, inpiStatus };
  });

export const listBrandProjectsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({ items: await getBrandRepository().listProjects(context.userId) }));

export const regenerateNamesFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => idSchema.merge(refineRequestSchema).parse(input))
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
      if (run.brief.checkTrademark) {
        await runTrademarkAnalysisForRun(repo, context.userId, run.id, { trademarkService: trademarkSearchService });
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
    await repo.audit(context.userId, 'brand.trademark.searched', data.id, {
      count: reports.length,
      baseVersion: trademarkSearchService.getDatasetStatus().baseVersion,
    });
    return { count: reports.length, inpiStatus: trademarkSearchService.getDatasetStatus() };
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
  .inputValidator((input: unknown) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    return generateMockupsForRun(getBrandRepository(), context.userId, data.id);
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

/** Live RDAP domain check (.com.br, .com, etc.) when user clicks a brand name. */
export const checkNameDomainsFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ runId: z.string().uuid(), nameId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return checkDomainsForNameOption(getBrandRepository(), context.userId, data.runId, data.nameId);
  });

/** Generates (or regenerates) the block-based website from Brand DNA + Visual Identity + Mockups. */
export const generateWebsiteFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema.extend({ theme: z.enum(WEBSITE_THEMES).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return generateWebsiteForRun(getBrandRepository(), context.userId, data.id, { theme: data.theme });
  });

/** Saves edited website blocks, theme, subdomain or custom domain. */
export const updateWebsiteFn = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    idSchema
      .extend({
        theme: z.enum(WEBSITE_THEMES).optional(),
        subdomain: z.string().trim().max(60).optional(),
        customDomain: z.string().trim().max(120).optional(),
        blocks: z.array(z.any()).max(20).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return updateWebsiteForRun(getBrandRepository(), context.userId, data.id, {
      theme: data.theme,
      subdomain: data.subdomain,
      customDomain: data.customDomain,
      blocks: data.blocks as WebsiteBlock[] | undefined,
    });
  });

/** Publishes the website on <subdomain>.clauthor.site (and prepares custom domain). */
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

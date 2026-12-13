import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { brandBriefSchema, nextRunnableStep, refineRequestSchema } from './domain';
import { executeBrandRun, generateNameBatch } from './pipeline.server';
import { getBrandRepository } from './repository';
import { aiBrandNameGenerator } from './name-generator.server';

const idSchema = z.object({ id: z.string().uuid() });
const deps = () => ({ repo: getBrandRepository(), generator: aiBrandNameGenerator });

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
    if (!nextRunnableStep(run.steps)) return { ok: true as const };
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
    return { run, project, names };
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

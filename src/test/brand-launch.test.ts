import { describe, expect, it } from 'vitest';
import {
  brandBriefSchema,
  deriveRunStatus,
  foldName,
  initialSteps,
  normalizeNameOptions,
  STEP_KEYS,
} from '@/lib/brand-launch/domain';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import { executeBrandRun, findNearDuplicates } from '@/lib/brand-launch/pipeline.server';
import type { BrandNameGenerator } from '@/lib/brand-launch/name-generator.server';

const brief = brandBriefSchema.parse({ brief: 'Marca de roupas fitness femininas premium' });

const fakeNames = (n: number, prefix = 'Nome') => ({
  names: Array.from({ length: n }, (_, i) => ({
    name: `${prefix}${String.fromCharCode(97 + i)}${i * 7}x`,
    rationale: 'ok',
    scores: { differentiation: 80, memorability: 150, segmentFit: -5 },
  })),
});

function generator(opts: { failPositioningOnce?: boolean } = {}): BrandNameGenerator & { calls: Record<string, number> } {
  let failed = false;
  const calls: Record<string, number> = { positioning: 0, names: 0 };
  return {
    calls,
    async positioning() {
      calls.positioning++;
      if (opts.failPositioningOnce && !failed) {
        failed = true;
        throw new Error('IA indisponível');
      }
      return { text: 'Premium e forte', model: 'fake' };
    },
    async names({ exclude }) {
      calls.names++;
      return { raw: fakeNames(10, exclude.length ? 'Outro' : 'Nome'), model: 'fake' };
    },
  };
}

const fakeDomainChecker = async (name: string) => [
  { domain: `${name.toLowerCase()}.com.br`, status: 'available' as const, source: 'mock-rdap', checkedAt: '2026-12-13T00:00:00Z' },
];

describe('brand-launch domain', () => {
  it('validates the brief and applies defaults', () => {
    expect(brief.locale).toBe('pt-BR');
    expect(brief.checkTrademark).toBe(true);
    expect(brandBriefSchema.safeParse({ brief: 'curto' }).success).toBe(false);
  });

  it('never fakes later phases: opted-out steps are skipped', () => {
    const steps = initialSteps({ ...brief, checkDomains: false, generateWebsite: false });
    expect(steps.map((s) => s.key)).toEqual([...STEP_KEYS]);
    expect(steps.find((s) => s.key === 'domains')?.status).toBe('skipped');
    expect(steps.find((s) => s.key === 'website')?.status).toBe('skipped');
    expect(steps.find((s) => s.key === 'mockups')?.status).toBe('pending');
    expect(steps.find((s) => s.key === 'identity')?.status).toBe('pending');
    expect(steps.find((s) => s.key === 'trademark')?.status).toBe('pending');
    expect(steps.find((s) => s.key === 'names')?.status).toBe('pending');
  });

  it('normalizes model output: clamps scores, strips markup, dedupes, caps', () => {
    const out = normalizeNameOptions(
      { names: [{ name: 'Aura', scores: { differentiation: 999, memorability: -3 } }, { name: 'aúra' }, { name: 'Zeta' }, { name: '' }] },
      { count: 10 },
    );
    expect(out).toHaveLength(2);
    expect(normalizeNameOptions({ names: [{ name: 'Zé<script>' }] })[0].name).not.toContain('<');
    expect(out[0].scores.differentiation).toBe(100);
    expect(out[0].scores.memorability).toBe(0);
    expect(normalizeNameOptions({ names: [{ name: 'Aura' }, { name: 'Zeta' }] }, { exclude: ['aura'] }).map((n) => n.name)).toEqual(['Zeta']);
  });

  it('folds accents, case and plural', () => {
    expect(foldName('Ánimas')).toBe(foldName('anima'));
  });

  it('derives run status', () => {
    const steps = initialSteps(brief).map((s) => (s.status === 'pending' ? { ...s, status: 'completed' as const } : s));
    expect(deriveRunStatus(steps, false)).toBe('awaiting_approval');
    expect(deriveRunStatus(steps, true)).toBe('completed');
  });
});

describe('brand-launch pipeline', () => {
  it('returns names without waiting for domain or INPI services, leaving checks pending', async () => {
    const repo = createMemoryBrandRepository();
    const { run } = await repo.createProjectAndRun('u1', brief);
    let domainCalls = 0;
    const deps = {repo, generator: generator(), domainChecker: async (name:string) => { domainCalls++; return fakeDomainChecker(name); }};
    const result = await executeBrandRun(deps, 'u1', run.id, { namingOnly: true });
    expect(await repo.listNames('u1', run.id)).toHaveLength(10);
    expect(result?.steps.find(step => step.key === 'trademark')?.status).toBe('pending');
    expect(result?.steps.find(step => step.key === 'domains')?.status).toBe('pending');
    expect(await repo.listTrademarkReports('u1', run.id)).toHaveLength(0);
    expect(domainCalls).toBe(0);
    await executeBrandRun(deps, 'u1', run.id, { namingOnly: true });
    expect(deps.generator.calls.names).toBe(1);
    expect(deps.generator.calls.positioning).toBe(0);
    expect(result?.steps.find(step => step.key === 'positioning')?.message).toContain(brief.brief);
  });

  it('runs pre-approval steps (including trademark + domains), persists 10 names and awaits approval', async () => {
    const repo = createMemoryBrandRepository();
    const { run } = await repo.createProjectAndRun('u1', brief);
    const done = await executeBrandRun({ repo, generator: generator(), domainChecker: fakeDomainChecker }, 'u1', run.id);
    expect(done?.status).toBe('awaiting_approval');
    const names = await repo.listNames('u1', run.id);
    expect(names).toHaveLength(10);
    expect(names[0].domainChecks?.[0].status).toBe('available');
    expect(await repo.listTrademarkReports('u1', run.id)).toHaveLength(10);
  });

  it('keeps progress on failure and resumes without repeating completed steps', async () => {
    const repo = createMemoryBrandRepository();
    const gen = generator({ failPositioningOnce: true });
    const { run } = await repo.createProjectAndRun('u1', brief);
    const failed = await executeBrandRun({ repo, generator: gen, domainChecker: fakeDomainChecker }, 'u1', run.id);
    expect(failed?.status).toBe('failed');
    expect(failed?.steps.find((s) => s.key === 'understand')?.status).toBe('completed');
    expect(failed?.steps.find((s) => s.key === 'positioning')?.error).toMatch(/indisponível/);

    const resumed = await executeBrandRun({ repo, generator: gen, domainChecker: fakeDomainChecker }, 'u1', run.id);
    expect(resumed?.status).toBe('awaiting_approval');
    expect(gen.calls.positioning).toBe(2);
    expect(gen.calls.names).toBe(1);
  });

  it('isolates data per user and approves exactly one name', async () => {
    const repo = createMemoryBrandRepository();
    const { run } = await repo.createProjectAndRun('u1', brief);
    await executeBrandRun({ repo, generator: generator(), domainChecker: fakeDomainChecker }, 'u1', run.id);
    expect(await repo.getRun('u2', run.id)).toBeNull();
    expect(await repo.listNames('u2', run.id)).toEqual([]);
    expect(await repo.listProjects('u2')).toEqual([]);

    const [a, b] = await repo.listNames('u1', run.id);
    expect(await repo.approveName('u2', run.id, a.id)).toBeNull();
    await repo.approveName('u1', run.id, a.id);
    await repo.approveName('u1', run.id, b.id);
    const names = await repo.listNames('u1', run.id);
    expect(names.filter((n) => n.approved).map((n) => n.id)).toEqual([b.id]);
    // dna step is still pending after approval until generated
    expect((await repo.getRun('u1', run.id))?.status).toBe('running');
  });

  it('deletes a project with its runs and names; other users cannot', async () => {
    const repo = createMemoryBrandRepository();
    const { project, run } = await repo.createProjectAndRun('u1', brief);
    await executeBrandRun({ repo, generator: generator(), domainChecker: fakeDomainChecker }, 'u1', run.id);
    expect(await repo.deleteProject('u2', project.id)).toBe(false);
    expect(await repo.deleteProject('u1', project.id)).toBe(true);
    expect(await repo.getRun('u1', run.id)).toBeNull();
  });

  it('detects near-duplicate names', () => {
    expect(findNearDuplicates([{ name: 'Aura' }, { name: 'Aurea' }, { name: 'Zeta' }])).toHaveLength(1);
  });

  it('hides names whose domains are all registered and keeps only available domains', async () => {
    const repo = createMemoryBrandRepository();
    const { run } = await repo.createProjectAndRun('u1', brief);
    let callIdx = 0;
    const mixedChecker = async (name: string) => {
      callIdx++;
      // Even-indexed names have 1 available + 1 registered; odd-indexed names have both registered
      if (callIdx % 2 === 0) {
        return [
          { domain: `${name.toLowerCase()}.com.br`, status: 'available' as const, source: 'mock', checkedAt: '2026-12-13T00:00:00Z' },
          { domain: `${name.toLowerCase()}.com`, status: 'registered' as const, source: 'mock', checkedAt: '2026-12-13T00:00:00Z' },
        ];
      }
      return [
        { domain: `${name.toLowerCase()}.com.br`, status: 'registered' as const, source: 'mock', checkedAt: '2026-12-13T00:00:00Z' },
        { domain: `${name.toLowerCase()}.com`, status: 'registered' as const, source: 'mock', checkedAt: '2026-12-13T00:00:00Z' },
      ];
    };
    await executeBrandRun({ repo, generator: generator(), domainChecker: mixedChecker }, 'u1', run.id);
    const names = await repo.listNames('u1', run.id);
    const visible = names.filter((n) => !n.hidden);
    const hidden = names.filter((n) => n.hidden);
    expect(visible.length).toBe(5);
    expect(hidden.length).toBe(5);
    for (const v of visible) {
      expect(v.domainChecks?.length).toBeGreaterThan(0);
      expect(v.domainChecks?.every((d) => d.status === 'available')).toBe(true);
    }
  });
});

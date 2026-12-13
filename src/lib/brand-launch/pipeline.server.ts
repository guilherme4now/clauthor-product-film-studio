import {
  NAME_OPTIONS_COUNT,
  STEP_LABELS,
  foldName,
  nextRunnableStep,
  normalizeNameOptions,
  type BrandNameOption,
  type BrandRun,
  type NameRefineMode,
  type StepKey,
} from './domain';
import type { BrandRepository } from './repository';
import type { BrandNameGenerator } from './name-generator.server';
import type { BrandDnaGenerator } from './brand-dna.server';
import { aiBrandDnaGenerator } from './brand-dna.server';
import { trademarkSearchService, type TrademarkSearchService } from './trademark-service.server';
import type { BrandDNA } from './brand-dna';
import type { NameTrademarkReport } from './trademark-search';
import {
  generateVisualIdentity,
  nextSymbolStyle,
  type SymbolStyle,
  type VisualIdentity,
} from './visual-identity';
import {
  buildMockup,
  generateMockupGallery,
  type BrandMockup,
} from './mockups';

const now = () => new Date().toISOString();

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

/** Pairs of options that are nearly identical to each other (same brand family risk). */
export function findNearDuplicates(names: Pick<BrandNameOption, 'name'>[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const a = foldName(names[i].name);
      const b = foldName(names[j].name);
      if (a && b && levenshtein(a, b) <= 1) out.push([names[i].name, names[j].name]);
    }
  }
  return out;
}

type Deps = {
  repo: BrandRepository;
  generator: BrandNameGenerator;
  dnaGenerator?: BrandDnaGenerator;
  trademarkService?: TrademarkSearchService;
};

export async function runTrademarkAnalysisForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  opts: { niceClasses?: number[]; trademarkService?: TrademarkSearchService } = {},
): Promise<NameTrademarkReport[]> {
  const run = await repo.getRun(userId, runId);
  if (!run) return [];
  const svc = opts.trademarkService ?? trademarkSearchService;
  const names = await repo.listNames(userId, runId);
  const reports: NameTrademarkReport[] = [];
  const briefText = [run.brief.brief, run.brief.audience, ...run.brief.style].filter(Boolean).join(' ');

  for (const n of names) {
    const report = svc.analyzeName({
      nameOptionId: n.id,
      query: n.name,
      briefText,
      niceClasses: opts.niceClasses,
    });
    const saved = await repo.saveTrademarkReport(userId, runId, report);
    if (saved) reports.push(saved);
  }

  const ds = svc.getDatasetStatus();
  const message = ds.loaded
    ? `${reports.length} nomes consultados na base ${ds.baseVersion} (${ds.recordCount} registros).`
    : 'Base de dados abertos do INPI ainda não importada — importe o arquivo oficial na aba Análise INPI.';
  await repo.updateStep(userId, runId, 'trademark', {
    status: 'completed',
    message,
    finishedAt: now(),
  });
  return reports;
}

export async function generateBrandDnaForRun(
  deps: Pick<Deps, 'repo' | 'dnaGenerator'>,
  userId: string,
  runId: string,
): Promise<BrandDNA> {
  const { repo } = deps;
  const dnaGen = deps.dnaGenerator ?? aiBrandDnaGenerator;
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const names = await repo.listNames(userId, runId);
  const approvedName = names.find((n) => n.approved);
  if (!approvedName) throw new Error('Aprove um nome antes de gerar o Brand DNA.');

  const prev = await repo.getBrandDna(userId, run.projectId);
  const positioning = run.steps.find((s) => s.key === 'positioning')?.message ?? run.brief.brief;
  await repo.updateStep(userId, runId, 'dna', { status: 'processing', startedAt: now(), error: undefined });
  try {
    const { dna, model } = await dnaGen.generate({
      brief: run.brief,
      approvedName,
      positioning,
      prevVersion: prev?.version ?? 0,
    });
    const saved = await repo.saveBrandDna(userId, run.projectId, dna);
    if (!saved) throw new Error('Não foi possível salvar o Brand DNA.');
    await repo.setRunError(userId, runId, undefined, model);
    await repo.updateStep(userId, runId, 'dna', {
      status: 'completed',
      message: `Brand DNA v${saved.version} criado para ${saved.name}.`,
      finishedAt: now(),
    });
    await repo.audit(userId, 'brand.dna.generated', run.projectId, { version: saved.version, name: saved.name });
    return saved;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro ao gerar Brand DNA.';
    await repo.updateStep(userId, runId, 'dna', { status: 'failed', error: message, finishedAt: now() });
    throw e;
  }
}

export async function generateVisualIdentityForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  opts: { symbolStyle?: SymbolStyle; cycleStyle?: boolean } = {},
): Promise<VisualIdentity> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const dna = await repo.getBrandDna(userId, run.projectId);
  if (!dna) throw new Error('Gere o Brand DNA antes de criar a identidade visual.');

  const prev = await repo.getVisualIdentity(userId, run.projectId);
  const symbolStyle =
    opts.symbolStyle ?? (opts.cycleStyle && prev ? nextSymbolStyle(prev.symbolStyle) : undefined);

  await repo.updateStep(userId, runId, 'identity', { status: 'processing', startedAt: now(), error: undefined });
  try {
    const identity = generateVisualIdentity(dna, { symbolStyle, prevVersion: prev?.version ?? 0 });
    const saved = await repo.saveVisualIdentity(userId, run.projectId, identity);
    if (!saved) throw new Error('Não foi possível salvar a identidade visual.');
    await repo.updateStep(userId, runId, 'identity', {
      status: 'completed',
      message: `Identidade visual v${saved.version} gerada (6 logos vetoriais SVG).`,
      finishedAt: now(),
    });
    await repo.audit(userId, 'brand.identity.generated', run.projectId, {
      version: saved.version,
      symbolStyle: saved.symbolStyle,
    });
    return saved;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro ao gerar identidade visual.';
    await repo.updateStep(userId, runId, 'identity', { status: 'failed', error: message, finishedAt: now() });
    throw e;
  }
}

export async function generateMockupsForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
): Promise<BrandMockup[]> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const dna = await repo.getBrandDna(userId, run.projectId);
  if (!dna) throw new Error('Gere o Brand DNA antes de criar os mockups.');
  const identity =
    (await repo.getVisualIdentity(userId, run.projectId)) ??
    (await generateVisualIdentityForRun(repo, userId, runId));

  await repo.updateStep(userId, runId, 'mockups', { status: 'processing', startedAt: now(), error: undefined });
  try {
    const gallery = generateMockupGallery(dna, identity);
    const saved = await repo.saveMockups(userId, run.projectId, gallery);
    await repo.updateStep(userId, runId, 'mockups', {
      status: 'completed',
      message: `${saved.length} mockups gerados com a identidade visual.`,
      finishedAt: now(),
    });
    await repo.audit(userId, 'brand.mockups.generated', run.projectId, { count: saved.length });
    return saved;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Erro ao gerar mockups.';
    await repo.updateStep(userId, runId, 'mockups', { status: 'failed', error: message, finishedAt: now() });
    throw e;
  }
}

export async function regenerateSingleMockupForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  mockupId: string,
): Promise<BrandMockup> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const dna = await repo.getBrandDna(userId, run.projectId);
  const identity = await repo.getVisualIdentity(userId, run.projectId);
  if (!dna || !identity) throw new Error('Brand DNA e identidade visual são necessários para regenerar o mockup.');
  const list = await repo.listMockups(userId, run.projectId);
  const target = list.find((m) => m.id === mockupId);
  if (!target) throw new Error('Mockup não encontrado.');

  const regenerated = buildMockup(dna, identity, target.kind, {
    id: target.id,
    variant: target.variant + 1,
    inKit: target.inKit,
  });
  const saved = await repo.updateMockup(userId, run.projectId, regenerated);
  if (!saved) throw new Error('Não foi possível atualizar o mockup.');
  await repo.audit(userId, 'brand.mockup.regenerated', run.projectId, {
    mockupId: saved.id,
    kind: saved.kind,
    variant: saved.variant,
  });
  return saved;
}

export async function toggleMockupInKitForRun(
  repo: BrandRepository,
  userId: string,
  runId: string,
  mockupId: string,
  inKit: boolean,
): Promise<BrandMockup> {
  const run = await repo.getRun(userId, runId);
  if (!run) throw new Error('Projeto não encontrado.');
  const list = await repo.listMockups(userId, run.projectId);
  const target = list.find((m) => m.id === mockupId);
  if (!target) throw new Error('Mockup não encontrado.');
  const saved = await repo.updateMockup(userId, run.projectId, { ...target, inKit });
  if (!saved) throw new Error('Não foi possível atualizar o kit da marca.');
  return saved;
}

async function runStep(deps: Deps, run: BrandRun, key: StepKey): Promise<void> {
  const { repo, generator } = deps;
  const u = run.userId;
  switch (key) {
    case 'understand': {
      await repo.updateStep(u, run.id, key, {
        status: 'completed',
        message: `Briefing entendido (${run.brief.locale}, mercado ${run.brief.market}).`,
        finishedAt: now(),
      });
      return;
    }
    case 'positioning': {
      const { text, model } = await generator.positioning(run.brief);
      await repo.setRunError(u, run.id, undefined, model);
      await repo.updateStep(u, run.id, key, { status: 'completed', message: text, finishedAt: now() });
      return;
    }
    case 'names': {
      const current = await repo.getRun(u, run.id);
      const positioning = current?.steps.find((s) => s.key === 'positioning')?.message ?? run.brief.brief;
      const created = await generateNameBatch(deps, run, positioning, 'more');
      await repo.updateStep(u, run.id, key, {
        status: 'completed',
        message: `${created.length} opções geradas.`,
        finishedAt: now(),
      });
      return;
    }
    case 'differentiation': {
      const names = await repo.listNames(u, run.id);
      const dups = findNearDuplicates(names);
      await repo.updateStep(u, run.id, key, {
        status: 'completed',
        message: dups.length
          ? `${names.length} nomes comparados; ${dups.length} par(es) muito parecidos entre si.`
          : `${names.length} nomes comparados; nenhum par muito parecido.`,
        finishedAt: now(),
      });
      return;
    }
    case 'trademark': {
      await runTrademarkAnalysisForRun(repo, u, run.id, { trademarkService: deps.trademarkService });
      return;
    }
    case 'dna': {
      await generateBrandDnaForRun(deps, u, run.id);
      return;
    }
    case 'identity': {
      await generateVisualIdentityForRun(repo, u, run.id);
      return;
    }
    case 'mockups': {
      await generateMockupsForRun(repo, u, run.id);
      return;
    }
    default:
      // Steps of later phases are created as `skipped`; reaching here would be a bug.
      throw new Error(`Etapa "${STEP_LABELS[key]}" ainda não está disponível.`);
  }
}

export async function generateNameBatch(
  deps: Deps,
  run: BrandRun,
  positioning: string,
  mode: NameRefineMode,
  focus?: string,
): Promise<BrandNameOption[]> {
  const { repo, generator } = deps;
  const existing = await repo.listNames(run.userId, run.id);
  const exclude = existing.map((n) => n.name);
  const { raw, model } = await generator.names({
    brief: run.brief,
    positioning,
    mode,
    focus,
    exclude,
    count: NAME_OPTIONS_COUNT,
  });
  const normalized = normalizeNameOptions(raw, { count: NAME_OPTIONS_COUNT, exclude });
  if (normalized.length === 0) {
    throw new Error('A IA não retornou nomes utilizáveis. Tente gerar novamente.');
  }
  await repo.setRunError(run.userId, run.id, undefined, model);
  return repo.addNames(run.userId, run.id, normalized);
}

/**
 * Runs every runnable step in order, persisting status after each one.
 * Safe to call again after a failure: completed steps are never repeated and the
 * failed step is retried — the progress already saved is never lost.
 */
export async function executeBrandRun(deps: Deps, userId: string, runId: string): Promise<BrandRun | null> {
  const { repo } = deps;
  let run = await repo.getRun(userId, runId);
  if (!run) return null;
  // Already executing — unless it looks abandoned (server restarted mid-step): then take over.
  const STALE_MS = 3 * 60 * 1000;
  const busyStep = run.steps.find((s) => s.status === 'processing');
  if (busyStep && Date.now() - Date.parse(busyStep.startedAt ?? '') < STALE_MS) return run;
  if (busyStep) await repo.updateStep(userId, runId, busyStep.key, { status: 'pending' });
  run = (await repo.getRun(userId, runId)) ?? run;

  for (let guard = 0; guard < 20; guard++) {
    const project = await repo.getProject(userId, run.projectId);
    const hasApprovedName = project?.approvedNameId != null;
    const step = nextRunnableStep(run.steps, hasApprovedName);
    if (!step) break;
    const started = await repo.updateStep(userId, runId, step.key, {
      status: 'processing',
      startedAt: now(),
      error: undefined,
    });
    if (!started) return null;
    try {
      await runStep(deps, started, step.key);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erro inesperado.';
      await repo.updateStep(userId, runId, step.key, { status: 'failed', error: message, finishedAt: now() });
      await repo.setRunError(userId, runId, message);
      await repo.audit(userId, 'brand.run.failed', runId, { step: step.key });
      return repo.getRun(userId, runId);
    }
    run = (await repo.getRun(userId, runId)) ?? run;
  }
  await repo.audit(userId, 'brand.run.completed', runId);
  return repo.getRun(userId, runId);
}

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

type Deps = { repo: BrandRepository; generator: BrandNameGenerator };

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
    const step = nextRunnableStep(run.steps);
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

import type {
  BrandBrief,
  BrandNameOption,
  BrandProject,
  BrandRun,
  BrandStep,
  RawNameOption,
  RunStatus,
  StepKey,
} from './domain';
import { deriveRunStatus, initialSteps, projectTitleFromBrief } from './domain';

/**
 * Persistence port for Brand Launch.
 *
 * STATUS: only the in-memory adapter exists (TEMPORARY MOCK — data is lost on server
 * restart and is not shared between instances). The Postgres tables are specified in
 * docs/brand-launch/schema.sql and must be applied by Lovable (AGENTS.md forbids
 * hand-written migrations). Once applied, add a Supabase adapter implementing this
 * interface and switch `getBrandRepository`. Every method is scoped by `userId`.
 */
export interface BrandRepository {
  createProjectAndRun(userId: string, brief: BrandBrief): Promise<{ project: BrandProject; run: BrandRun }>;
  listProjects(userId: string): Promise<Array<{ project: BrandProject; run: BrandRun | null; approvedName: string | null }>>;
  getRun(userId: string, runId: string): Promise<BrandRun | null>;
  getProject(userId: string, projectId: string): Promise<BrandProject | null>;
  updateStep(
    userId: string,
    runId: string,
    key: StepKey,
    patch: Partial<Omit<BrandStep, 'key'>>,
  ): Promise<BrandRun | null>;
  setRunError(userId: string, runId: string, error: string | undefined, model?: string): Promise<void>;
  listNames(userId: string, runId: string): Promise<BrandNameOption[]>;
  addNames(userId: string, runId: string, names: RawNameOption[]): Promise<BrandNameOption[]>;
  patchName(
    userId: string,
    nameId: string,
    patch: Partial<Pick<BrandNameOption, 'favorite' | 'hidden'>>,
  ): Promise<BrandNameOption | null>;
  approveName(userId: string, runId: string, nameId: string): Promise<BrandNameOption | null>;
  deleteProject(userId: string, projectId: string): Promise<boolean>;
  audit(userId: string, event: string, entityId: string, meta?: Record<string, unknown>): Promise<void>;
}

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export function createMemoryBrandRepository(): BrandRepository & { auditLog: Array<Record<string, unknown>> } {
  const projects = new Map<string, BrandProject>();
  const runs = new Map<string, BrandRun>();
  const names = new Map<string, BrandNameOption>();
  const auditLog: Array<Record<string, unknown>> = [];

  const ownedRun = (userId: string, runId: string) => {
    const r = runs.get(runId);
    return r && r.userId === userId ? r : null;
  };
  const refresh = (run: BrandRun) => {
    const approved = projects.get(run.projectId)?.approvedNameId != null;
    run.status = deriveRunStatus(run.steps, approved);
    run.currentStep =
      run.steps.find((s) => s.status === 'processing')?.key ??
      run.steps.find((s) => s.status === 'failed')?.key ??
      run.steps.find((s) => s.status === 'pending')?.key ??
      null;
    run.updatedAt = now();
  };

  return {
    auditLog,
    async createProjectAndRun(userId, brief) {
      const t = now();
      const project: BrandProject = {
        id: uid(),
        userId,
        title: projectTitleFromBrief(brief.brief),
        approvedNameId: null,
        createdAt: t,
        updatedAt: t,
      };
      const run: BrandRun = {
        id: uid(),
        projectId: project.id,
        userId,
        status: 'queued',
        steps: initialSteps(brief),
        currentStep: null,
        brief,
        createdAt: t,
        updatedAt: t,
      };
      projects.set(project.id, project);
      runs.set(run.id, run);
      refresh(run);
      return { project: structuredClone(project), run: structuredClone(run) };
    },
    async listProjects(userId) {
      return [...projects.values()]
        .filter((p) => p.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((project) => {
          const run =
            [...runs.values()]
              .filter((r) => r.projectId === project.id)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
          const approvedName = project.approvedNameId ? (names.get(project.approvedNameId)?.name ?? null) : null;
          return { project: structuredClone(project), run: run ? structuredClone(run) : null, approvedName };
        });
    },
    async getRun(userId, runId) {
      const r = ownedRun(userId, runId);
      return r ? structuredClone(r) : null;
    },
    async getProject(userId, projectId) {
      const p = projects.get(projectId);
      return p && p.userId === userId ? structuredClone(p) : null;
    },
    async updateStep(userId, runId, key, patch) {
      const run = ownedRun(userId, runId);
      if (!run) return null;
      run.steps = run.steps.map((s) => (s.key === key ? { ...s, ...patch } : s));
      refresh(run);
      return structuredClone(run);
    },
    async setRunError(userId, runId, error, model) {
      const run = ownedRun(userId, runId);
      if (!run) return;
      run.error = error;
      if (model) run.model = model;
      run.updatedAt = now();
    },
    async listNames(userId, runId) {
      if (!ownedRun(userId, runId)) return [];
      return [...names.values()]
        .filter((n) => n.runId === runId)
        .sort((a, b) => a.batch - b.batch || a.createdAt.localeCompare(b.createdAt))
        .map((n) => structuredClone(n));
    },
    async addNames(userId, runId, raw) {
      if (!ownedRun(userId, runId)) return [];
      const batch = Math.max(0, ...[...names.values()].filter((n) => n.runId === runId).map((n) => n.batch)) + 1;
      return raw.map((r) => {
        const option: BrandNameOption = {
          ...r,
          id: uid(),
          runId,
          trademark: null,
          favorite: false,
          hidden: false,
          approved: false,
          batch,
          createdAt: now(),
        };
        names.set(option.id, option);
        return structuredClone(option);
      });
    },
    async patchName(userId, nameId, patch) {
      const n = names.get(nameId);
      if (!n || !ownedRun(userId, n.runId)) return null;
      Object.assign(n, patch);
      return structuredClone(n);
    },
    async approveName(userId, runId, nameId) {
      const run = ownedRun(userId, runId);
      const n = names.get(nameId);
      if (!run || !n || n.runId !== runId) return null;
      for (const other of names.values()) if (other.runId === runId) other.approved = false;
      n.approved = true;
      n.hidden = false;
      const project = projects.get(run.projectId);
      if (project) {
        project.approvedNameId = n.id;
        project.updatedAt = now();
      }
      refresh(run);
      return structuredClone(n);
    },
    async deleteProject(userId, projectId) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return false;
      for (const r of [...runs.values()].filter((x) => x.projectId === projectId)) {
        for (const n of [...names.values()].filter((x) => x.runId === r.id)) names.delete(n.id);
        runs.delete(r.id);
      }
      projects.delete(projectId);
      return true;
    },
    async audit(userId, event, entityId, meta) {
      auditLog.push({ userId, event, entityId, meta, at: now() });
    },
  };
}

let singleton: BrandRepository | null = null;
export function getBrandRepository(): BrandRepository {
  if (!singleton) singleton = createMemoryBrandRepository();
  return singleton;
}
export function setBrandRepositoryForTests(repo: BrandRepository | null) {
  singleton = repo;
}
export type { RunStatus };

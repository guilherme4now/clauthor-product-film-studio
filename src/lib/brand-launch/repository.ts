import type { BrandDNA, BrandDnaVersionRecord } from './brand-dna';
import type { DomainCheckResult } from './domain-check';
import type { BrandMockup } from './mockups';
import type { NameTrademarkReport } from './trademark-search';
import type { VisualIdentity } from './visual-identity';
import { getLiveWebsite, type WebsiteProject } from './website';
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
 * docs/brand-launch/schema.proposal.sql and must be applied by Lovable (AGENTS.md forbids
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
  saveDomainChecks(userId: string, runId: string, nameId: string, checks: DomainCheckResult[]): Promise<BrandNameOption | null>;
  approveName(userId: string, runId: string, nameId: string): Promise<BrandNameOption | null>;
  saveTrademarkReport(userId: string, runId: string, report: NameTrademarkReport): Promise<NameTrademarkReport | null>;
  listTrademarkReports(userId: string, runId: string): Promise<NameTrademarkReport[]>;
  getBrandDna(userId: string, projectId: string): Promise<BrandDNA | null>;
  saveBrandDna(userId: string, projectId: string, dna: BrandDNA): Promise<BrandDNA | null>;
  listBrandDnaVersions(userId: string, projectId: string): Promise<BrandDnaVersionRecord[]>;
  restoreBrandDnaVersion(userId: string, projectId: string, version: number): Promise<BrandDNA | null>;
  getVisualIdentity(userId: string, projectId: string): Promise<VisualIdentity | null>;
  saveVisualIdentity(userId: string, projectId: string, identity: VisualIdentity): Promise<VisualIdentity | null>;
  listMockups(userId: string, projectId: string): Promise<BrandMockup[]>;
  saveMockups(userId: string, projectId: string, items: BrandMockup[]): Promise<BrandMockup[]>;
  updateMockup(userId: string, projectId: string, mockup: BrandMockup): Promise<BrandMockup | null>;
  getWebsite(userId: string, projectId: string): Promise<WebsiteProject | null>;
  saveWebsite(userId: string, projectId: string, website: WebsiteProject): Promise<WebsiteProject | null>;
  getPublishedWebsiteBySubdomain(
    subdomain: string,
  ): Promise<{
    website: WebsiteProject;
    identity: VisualIdentity | null;
    mockups?: BrandMockup[];
    ownerUserId?: string;
    projectId?: string;
  } | null>;
  deleteProject(userId: string, projectId: string): Promise<boolean>;
  audit(userId: string, event: string, entityId: string, meta?: Record<string, unknown>): Promise<void>;
  listAuditLogs(userId: string, limit?: number): Promise<Array<{ event: string; entityId: string; meta?: Record<string, unknown>; at: string }>>;
}

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export function createMemoryBrandRepository(): BrandRepository & { auditLog: Array<Record<string, unknown>> } {
  const projects = new Map<string, BrandProject>();
  const runs = new Map<string, BrandRun>();
  const names = new Map<string, BrandNameOption>();
  const trademarkReports = new Map<string, NameTrademarkReport>(); // keyed by nameOptionId
  const brandDnas = new Map<string, BrandDNA>(); // keyed by projectId
  const brandDnaVersions = new Map<string, BrandDnaVersionRecord[]>(); // keyed by projectId
  const identities = new Map<string, VisualIdentity>(); // keyed by projectId
  const mockupsMap = new Map<string, BrandMockup[]>(); // keyed by projectId
  const websitesMap = new Map<string, WebsiteProject>(); // keyed by projectId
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
    async saveDomainChecks(userId, runId, nameId, checks) {
      if (!ownedRun(userId, runId)) return null;
      const n = names.get(nameId);
      if (!n || n.runId !== runId) return null;
      n.domainChecks = structuredClone(checks);
      if (checks.length > 0) {
        n.availabilityStatus = 'verified_external';
      }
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
    async saveTrademarkReport(userId, runId, report) {
      if (!ownedRun(userId, runId)) return null;
      const n = names.get(report.nameOptionId);
      if (!n || n.runId !== runId) return null;
      trademarkReports.set(report.nameOptionId, structuredClone(report));
      n.trademark = {
        baseLoaded: report.baseLoaded,
        level: report.risk,
        matchCount: report.matches.length,
        searchedAt: report.searchedAt,
        source: report.source,
        baseVersion: report.baseVersion,
      };
      return structuredClone(report);
    },
    async listTrademarkReports(userId, runId) {
      if (!ownedRun(userId, runId)) return [];
      const runNameIds = new Set([...names.values()].filter((n) => n.runId === runId).map((n) => n.id));
      return [...trademarkReports.values()]
        .filter((r) => runNameIds.has(r.nameOptionId))
        .map((r) => structuredClone(r));
    },
    async getBrandDna(userId, projectId) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return null;
      const dna = brandDnas.get(projectId);
      return dna ? structuredClone(dna) : null;
    },
    async saveBrandDna(userId, projectId, dna) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return null;
      const cloned = structuredClone(dna);
      brandDnas.set(projectId, cloned);
      const history = brandDnaVersions.get(projectId) ?? [];
      const filtered = history.filter((v) => v.version !== cloned.version);
      filtered.push({
        version: cloned.version,
        dna: structuredClone(cloned),
        changeSummary: cloned.changeSummary,
        restoredFromVersion: cloned.restoredFromVersion,
        createdAt: cloned.generatedAt || now(),
      });
      filtered.sort((a, b) => b.version - a.version);
      brandDnaVersions.set(projectId, filtered.slice(0, 30));
      p.updatedAt = now();
      return structuredClone(cloned);
    },
    async listBrandDnaVersions(userId, projectId) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return [];
      const list = brandDnaVersions.get(projectId) ?? [];
      return structuredClone(list);
    },
    async restoreBrandDnaVersion(userId, projectId, version) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return null;
      const history = brandDnaVersions.get(projectId) ?? [];
      const target = history.find((v) => v.version === version);
      if (!target) return null;
      const currentVersion = brandDnas.get(projectId)?.version ?? history[0]?.version ?? version;
      const restored: BrandDNA = {
        ...structuredClone(target.dna),
        version: currentVersion + 1,
        generatedAt: now(),
        changeSummary: `Restaurado a partir da versão v${version}`,
        restoredFromVersion: version,
      };
      return this.saveBrandDna(userId, projectId, restored);
    },
    async getVisualIdentity(userId, projectId) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return null;
      const id = identities.get(projectId);
      return id ? structuredClone(id) : null;
    },
    async saveVisualIdentity(userId, projectId, identity) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return null;
      identities.set(projectId, structuredClone(identity));
      p.updatedAt = now();
      return structuredClone(identity);
    },
    async listMockups(userId, projectId) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return [];
      return structuredClone(mockupsMap.get(projectId) ?? []);
    },
    async saveMockups(userId, projectId, items) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return [];
      mockupsMap.set(projectId, structuredClone(items));
      p.updatedAt = now();
      return structuredClone(items);
    },
    async updateMockup(userId, projectId, mockup) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return null;
      const list = mockupsMap.get(projectId) ?? [];
      const idx = list.findIndex((m) => m.id === mockup.id);
      if (idx < 0) return null;
      list[idx] = structuredClone(mockup);
      mockupsMap.set(projectId, list);
      p.updatedAt = now();
      return structuredClone(mockup);
    },
    async getWebsite(userId, projectId) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return null;
      const site = websitesMap.get(projectId);
      return site ? structuredClone(site) : null;
    },
    async saveWebsite(userId, projectId, website) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return null;
      websitesMap.set(projectId, structuredClone(website));
      p.updatedAt = now();
      return structuredClone(website);
    },
    async getPublishedWebsiteBySubdomain(subdomain) {
      const target = subdomain.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (!target) return null;
      for (const [projectId, stored] of websitesMap.entries()) {
        const site=getLiveWebsite(stored);
        if (site?.subdomain.toLowerCase() === target) {
          return {
            website: structuredClone(site),
            identity: identities.get(projectId) ?? null,
            mockups: structuredClone(mockupsMap.get(projectId) ?? []),
            ownerUserId: projects.get(projectId)?.userId,
            projectId,
          };
        }
      }
      return null;
    },
    async deleteProject(userId, projectId) {
      const p = projects.get(projectId);
      if (!p || p.userId !== userId) return false;
      for (const r of [...runs.values()].filter((x) => x.projectId === projectId)) {
        for (const n of [...names.values()].filter((x) => x.runId === r.id)) {
          trademarkReports.delete(n.id);
          names.delete(n.id);
        }
        runs.delete(r.id);
      }
      brandDnas.delete(projectId);
      brandDnaVersions.delete(projectId);
      identities.delete(projectId);
      mockupsMap.delete(projectId);
      websitesMap.delete(projectId);
      projects.delete(projectId);
      return true;
    },
    async audit(userId, event, entityId, meta) {
      auditLog.push({ userId, event, entityId, meta, at: now() });
    },
    async listAuditLogs(userId, limit = 40) {
      return auditLog
        .filter((e) => e.userId === userId)
        .slice(-limit)
        .reverse()
        .map((e) => ({
          event: String(e.event),
          entityId: String(e.entityId),
          meta: (e.meta as Record<string, unknown> | undefined) ?? undefined,
          at: String(e.at),
        }));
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

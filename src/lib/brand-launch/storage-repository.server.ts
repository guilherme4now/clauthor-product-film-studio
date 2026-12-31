/**
 * Durable Supabase Storage-backed BrandRepository fallback.
 *
 * Why this exists:
 * - On serverless / Cloudflare Workers runtimes, an in-memory Map is wiped between
 *   isolates, causing "Nome não encontrado." / "Projeto não encontrado." right after
 *   generating brand names whenever Postgres tables (`public.brand_projects`) have not
 *   yet been created via Lovable migrations.
 * - Storing per-user JSON state in the existing private Supabase Storage bucket
 *   (`squad-attachments` via `storageProvider`) makes Brand Launch 100% durable across
 *   workers, reloads, and sessions immediately, with zero schema changes required.
 */
import { storageProvider, type StorageProvider } from '@/lib/ai/providers.server';
import type { BrandDNA, BrandDnaVersionRecord } from './brand-dna';
import type { DomainCheckResult } from './domain-check';
import {
  deriveRunStatus,
  initialSteps,
  projectTitleFromBrief,
  type BrandBrief,
  type BrandNameOption,
  type BrandProject,
  type BrandRun,
  type BrandStep,
  type StepKey,
} from './domain';
import type { BrandMockup } from './mockups';
import type { BrandRepository } from './repository';
import type { NameTrademarkReport } from './trademark-search';
import type { VisualIdentity } from './visual-identity';
import { getLiveWebsite, type WebsiteProject } from './website';

type AuditRecord = {
  event: string;
  entityId: string;
  meta?: Record<string, unknown>;
  at: string;
};

type UserBrandStore = {
  version: 1;
  updatedAt: string;
  projects: Record<string, BrandProject>;
  runs: Record<string, BrandRun>;
  names: Record<string, BrandNameOption>;
  trademarkReports: Record<string, NameTrademarkReport>;
  brandDnas: Record<string, BrandDNA>;
  brandDnaVersions: Record<string, BrandDnaVersionRecord[]>;
  identities: Record<string, VisualIdentity>;
  mockups: Record<string, BrandMockup[]>;
  websites: Record<string, WebsiteProject>;
  auditLogs: AuditRecord[];
};

type PublishedSiteEntry = {
  subdomain: string;
  userId: string;
  projectId: string;
  updatedAt: string;
};

const PUBLISHED_INDEX_PATH = 'system/brand-launch/published-sites.json';
// Unique per-site lookup for new HTML sites; independent writes cannot erase another site's address.
const importedPublishedPath = (slug:string) => 'system/brand-launch/published-html/'+slug+'.json';

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'user';
}

export function userBrandStorePath(userId: string): string {
  return `users/${sanitizeSegment(userId)}/brand-launch/state.json`;
}

const uid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

function emptyStore(): UserBrandStore {
  return {
    version: 1,
    updatedAt: nowIso(),
    projects: {},
    runs: {},
    names: {},
    trademarkReports: {},
    brandDnas: {},
    brandDnaVersions: {},
    identities: {},
    mockups: {},
    websites: {},
    auditLogs: [],
  };
}

function normalizeStore(raw: Partial<UserBrandStore> | null | undefined): UserBrandStore {
  return {
    version: 1,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : nowIso(),
    projects: raw?.projects && typeof raw.projects === 'object' ? raw.projects : {},
    runs: raw?.runs && typeof raw.runs === 'object' ? raw.runs : {},
    names: raw?.names && typeof raw.names === 'object' ? raw.names : {},
    trademarkReports:
      raw?.trademarkReports && typeof raw.trademarkReports === 'object' ? raw.trademarkReports : {},
    brandDnas: raw?.brandDnas && typeof raw.brandDnas === 'object' ? raw.brandDnas : {},
    brandDnaVersions:
      raw?.brandDnaVersions && typeof raw.brandDnaVersions === 'object' ? raw.brandDnaVersions : {},
    identities: raw?.identities && typeof raw.identities === 'object' ? raw.identities : {},
    mockups: raw?.mockups && typeof raw.mockups === 'object' ? raw.mockups : {},
    websites: raw?.websites && typeof raw.websites === 'object' ? raw.websites : {},
    auditLogs: Array.isArray(raw?.auditLogs) ? raw.auditLogs : [],
  };
}

const testAdapterLocks=new WeakMap<StorageProvider,Map<string,Promise<void>>>();
export function createStorageBrandRepository(storage: StorageProvider = storageProvider): BrandRepository {
  const locks=testAdapterLocks.get(storage)??new Map<string,Promise<void>>();
  testAdapterLocks.set(storage,locks);
  async function withLock<T>(key:string,fn:()=>Promise<T>):Promise<T>{
    if(storage.withExclusiveWrite)return storage.withExclusiveWrite(key,fn);
    const previous=locks.get(key)??Promise.resolve();
    let release!:()=>void;
    const current=new Promise<void>(resolve=>release=resolve);
    const next=previous.then(()=>current);
    locks.set(key,next);
    await previous;
    try{return await fn();}
    finally{release();if(locks.get(key)===next)locks.delete(key);}
  }
  const withUserLock=<T>(userId:string,fn:()=>Promise<T>)=>withLock(userBrandStorePath(userId),fn);
  async function readState<T>(path:string,fallback:T):Promise<T>{
    return storage.readJsonStrict?storage.readJsonStrict(path,fallback):storage.readJson(path,fallback);
  }
  async function readUserStore(userId: string): Promise<UserBrandStore> {
    const raw = await readState<Partial<UserBrandStore>>(userBrandStorePath(userId), emptyStore());
    return normalizeStore(raw);
  }

  async function writeUserStore(userId: string, store: UserBrandStore): Promise<void> {
    store.updatedAt = nowIso();
    await storage.writeJson(userBrandStorePath(userId), store);
  }

  async function syncPublishedIndex(userId:string,projectId:string,website:WebsiteProject|null,commit?:()=>Promise<void>){
    return withLock(PUBLISHED_INDEX_PATH,async()=>{
      const current=await readState<{entries?:PublishedSiteEntry[]}>(PUBLISHED_INDEX_PATH,{entries:[]});
      const existing=Array.isArray(current?.entries)?current.entries:[];
      const site=getLiveWebsite(website);
      if(site&&existing.some(e=>e.subdomain===site.subdomain&&(e.userId!==userId||e.projectId!==projectId))){
        throw new Error('Este endereço já está em uso. Escolha outro.');
      }
      const previous=existing.find(e=>e.userId===userId&&e.projectId===projectId&&e.subdomain===site?.subdomain);
      // Reserve the new address before committing state. Keep the old entry until
      // the commit succeeds, so a failed index write cannot take the old site down.
      let reserved=existing;
      if(site&&!previous){
        reserved=[{subdomain:site.subdomain,userId,projectId,updatedAt:nowIso()},...existing];
        await storage.writeJson(PUBLISHED_INDEX_PATH,{entries:reserved});
      }
      if(commit)await commit();
      const filtered=reserved.filter(e=>!(e.userId===userId&&e.projectId===projectId&&e.subdomain!==site?.subdomain));
      if(filtered.length!==reserved.length)await storage.writeJson(PUBLISHED_INDEX_PATH,{entries:filtered});
    });
  }

  const ownedRun = (store: UserBrandStore, userId: string, runId: string): BrandRun | null => {
    const r = store.runs[runId];
    return r && r.userId === userId ? r : null;
  };

  const refreshRun = (store: UserBrandStore, run: BrandRun): void => {
    const approved = store.projects[run.projectId]?.approvedNameId != null;
    run.status = deriveRunStatus(run.steps, approved);
    run.currentStep =
      run.steps.find((s) => s.status === 'processing')?.key ??
      run.steps.find((s) => s.status === 'failed')?.key ??
      run.steps.find((s) => s.status === 'pending')?.key ??
      null;
    run.updatedAt = nowIso();
  };

  return {
    async createProjectAndRun(userId, brief: BrandBrief) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const t = nowIso();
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
        store.projects[project.id] = project;
        store.runs[run.id] = run;
        refreshRun(store, run);
        await writeUserStore(userId, store);
        return { project: structuredClone(project), run: structuredClone(run) };
      });
    },

    async listProjects(userId) {
      const store = await readUserStore(userId);
      const runsArr = Object.values(store.runs);
      return Object.values(store.projects)
        .filter((p) => p.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((project) => {
          const run =
            runsArr
              .filter((r) => r.projectId === project.id)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
          const approvedName = project.approvedNameId ? (store.names[project.approvedNameId]?.name ?? null) : null;
          return { project: structuredClone(project), run: run ? structuredClone(run) : null, approvedName };
        });
    },

    async getRun(userId, runId) {
      const store = await readUserStore(userId);
      const r = ownedRun(store, userId, runId);
      return r ? structuredClone(r) : null;
    },

    async getProject(userId, projectId) {
      const store = await readUserStore(userId);
      const p = store.projects[projectId];
      return p && p.userId === userId ? structuredClone(p) : null;
    },

    async updateStep(userId, runId, key: StepKey, patch: Partial<Omit<BrandStep, 'key'>>) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const run = ownedRun(store, userId, runId);
        if (!run) return null;
        run.steps = run.steps.map((s) => (s.key === key ? { ...s, ...patch } : s));
        refreshRun(store, run);
        await writeUserStore(userId, store);
        return structuredClone(run);
      });
    },

    async setRunError(userId, runId, error, model) {
      await withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const run = ownedRun(store, userId, runId);
        if (!run) return;
        run.error = error;
        if (model) run.model = model;
        run.updatedAt = nowIso();
        await writeUserStore(userId, store);
      });
    },

    async listNames(userId, runId) {
      const store = await readUserStore(userId);
      if (!ownedRun(store, userId, runId)) return [];
      return Object.values(store.names)
        .filter((n) => n.runId === runId)
        .sort((a, b) => a.batch - b.batch || a.createdAt.localeCompare(b.createdAt))
        .map((n) => structuredClone(n));
    },

    async addNames(userId, runId, raw) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        if (!ownedRun(store, userId, runId)) return [];
        const existingBatches = Object.values(store.names)
          .filter((n) => n.runId === runId)
          .map((n) => n.batch);
        const batch = (existingBatches.length ? Math.max(...existingBatches) : 0) + 1;
        const created: BrandNameOption[] = raw.map((r) => {
          const option: BrandNameOption = {
            ...r,
            id: uid(),
            runId,
            trademark: null,
            favorite: false,
            hidden: false,
            approved: false,
            batch,
            createdAt: nowIso(),
          };
          store.names[option.id] = option;
          return structuredClone(option);
        });
        await writeUserStore(userId, store);
        return created;
      });
    },

    async patchName(userId, nameId, patch) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const n = store.names[nameId];
        if (!n || !ownedRun(store, userId, n.runId)) return null;
        Object.assign(n, patch);
        await writeUserStore(userId, store);
        return structuredClone(n);
      });
    },

    async saveDomainChecks(userId, runId, nameId, checks: DomainCheckResult[]) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        if (!ownedRun(store, userId, runId)) return null;
        const n = store.names[nameId];
        if (!n || n.runId !== runId) return null;
        n.domainChecks = structuredClone(checks);
        if (checks.length > 0) {
          n.availabilityStatus = 'verified_external';
        }
        await writeUserStore(userId, store);
        return structuredClone(n);
      });
    },

    async approveName(userId, runId, nameId) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const run = ownedRun(store, userId, runId);
        const n = store.names[nameId];
        if (!run || !n || n.runId !== runId) return null;
        for (const other of Object.values(store.names)) {
          if (other.runId === runId) other.approved = false;
        }
        n.approved = true;
        n.hidden = false;
        const project = store.projects[run.projectId];
        if (project) {
          project.approvedNameId = n.id;
          project.updatedAt = nowIso();
        }
        refreshRun(store, run);
        await writeUserStore(userId, store);
        return structuredClone(n);
      });
    },

    async saveTrademarkReport(userId, runId, report) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        if (!ownedRun(store, userId, runId)) return null;
        const n = store.names[report.nameOptionId];
        if (!n || n.runId !== runId) return null;
        store.trademarkReports[report.nameOptionId] = structuredClone(report);
        n.trademark = {
          baseLoaded: report.baseLoaded,
          level: report.risk,
          matchCount: report.matches.length,
          searchedAt: report.searchedAt,
          source: report.source,
          baseVersion: report.baseVersion,
        };
        await writeUserStore(userId, store);
        return structuredClone(report);
      });
    },

    async listTrademarkReports(userId, runId) {
      const store = await readUserStore(userId);
      if (!ownedRun(store, userId, runId)) return [];
      const runNameIds = new Set(
        Object.values(store.names)
          .filter((n) => n.runId === runId)
          .map((n) => n.id),
      );
      return Object.values(store.trademarkReports)
        .filter((r) => runNameIds.has(r.nameOptionId))
        .map((r) => structuredClone(r));
    },

    async getBrandDna(userId, projectId) {
      const store = await readUserStore(userId);
      const p = store.projects[projectId];
      if (!p || p.userId !== userId) return null;
      const dna = store.brandDnas[projectId];
      return dna ? structuredClone(dna) : null;
    },

    async saveBrandDna(userId, projectId, dna) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const p = store.projects[projectId];
        if (!p || p.userId !== userId) return null;
        const cloned = structuredClone(dna);
        store.brandDnas[projectId] = cloned;
        const history = store.brandDnaVersions[projectId] ?? [];
        const filtered = history.filter((v) => v.version !== cloned.version);
        filtered.push({
          version: cloned.version,
          dna: structuredClone(cloned),
          changeSummary: cloned.changeSummary,
          restoredFromVersion: cloned.restoredFromVersion,
          createdAt: cloned.generatedAt || nowIso(),
        });
        filtered.sort((a, b) => b.version - a.version);
        store.brandDnaVersions[projectId] = filtered.slice(0, 30);
        p.updatedAt = nowIso();
        await writeUserStore(userId, store);
        return structuredClone(cloned);
      });
    },

    async listBrandDnaVersions(userId, projectId) {
      const store = await readUserStore(userId);
      const p = store.projects[projectId];
      if (!p || p.userId !== userId) return [];
      return structuredClone(store.brandDnaVersions[projectId] ?? []);
    },

    async restoreBrandDnaVersion(userId, projectId, version) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const p = store.projects[projectId];
        if (!p || p.userId !== userId) return null;
        const history = store.brandDnaVersions[projectId] ?? [];
        const target = history.find((v) => v.version === version);
        if (!target) return null;
        const currentVersion = store.brandDnas[projectId]?.version ?? history[0]?.version ?? version;
        const restored: BrandDNA = {
          ...structuredClone(target.dna),
          version: currentVersion + 1,
          generatedAt: nowIso(),
          changeSummary: `Restaurado a partir da versão v${version}`,
          restoredFromVersion: version,
        };
        store.brandDnas[projectId] = restored;
        const nextHistory = [
          {
            version: restored.version,
            dna: structuredClone(restored),
            changeSummary: restored.changeSummary,
            restoredFromVersion: version,
            createdAt: restored.generatedAt,
          },
          ...history.filter((v) => v.version !== restored.version),
        ].slice(0, 30);
        store.brandDnaVersions[projectId] = nextHistory;
        p.updatedAt = nowIso();
        await writeUserStore(userId, store);
        return structuredClone(restored);
      });
    },

    async getVisualIdentity(userId, projectId) {
      const store = await readUserStore(userId);
      const p = store.projects[projectId];
      if (!p || p.userId !== userId) return null;
      const id = store.identities[projectId];
      return id ? structuredClone(id) : null;
    },

    async saveVisualIdentity(userId, projectId, identity) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const p = store.projects[projectId];
        if (!p || p.userId !== userId) return null;
        store.identities[projectId] = structuredClone(identity);
        p.updatedAt = nowIso();
        await writeUserStore(userId, store);
        return structuredClone(identity);
      });
    },

    async listMockups(userId, projectId) {
      const store = await readUserStore(userId);
      const p = store.projects[projectId];
      if (!p || p.userId !== userId) return [];
      return structuredClone(store.mockups[projectId] ?? []);
    },

    async saveMockups(userId, projectId, items) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const p = store.projects[projectId];
        if (!p || p.userId !== userId) return [];
        store.mockups[projectId] = structuredClone(items);
        p.updatedAt = nowIso();
        await writeUserStore(userId, store);
        return structuredClone(items);
      });
    },

    async updateMockup(userId, projectId, mockup) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const p = store.projects[projectId];
        if (!p || p.userId !== userId) return null;
        const list = store.mockups[projectId] ?? [];
        const idx = list.findIndex((m) => m.id === mockup.id);
        if (idx < 0) return null;
        list[idx] = structuredClone(mockup);
        store.mockups[projectId] = list;
        p.updatedAt = nowIso();
        await writeUserStore(userId, store);
        return structuredClone(mockup);
      });
    },

    async getWebsite(userId, projectId) {
      const store = await readUserStore(userId);
      const p = store.projects[projectId];
      if (!p || p.userId !== userId) return null;
      const site = store.websites[projectId];
      return site ? structuredClone(site) : null;
    },

    async saveWebsite(userId, projectId, website) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const p = store.projects[projectId];
        if (!p || p.userId !== userId) return null;
        if (website.importedSite && (!/^[a-z0-9-]{3,40}$/.test(website.subdomain) || !website.subdomain.endsWith('-'+projectId.replace(/-/g,'')))) throw new Error('Endereço do site inválido.');
        store.websites[projectId] = structuredClone(website);
        p.updatedAt = nowIso();
        if (website.importedSite) {
          await writeUserStore(userId, store);
          const slug = website.subdomain;
          if (website.published) await storage.writeJson(importedPublishedPath(slug), {subdomain:slug,userId,projectId,updatedAt:nowIso()} satisfies PublishedSiteEntry);
          else await storage.removeFiles([importedPublishedPath(slug)]).catch(()=>undefined);
        } else await syncPublishedIndex(userId, projectId, website,()=>writeUserStore(userId,store));
        return structuredClone(website);
      });
    },

    async getPublishedWebsiteBySubdomain(subdomain) {
      const target = subdomain.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (!target) return null;
      const direct = /-[0-9a-f]{32}$/.test(target) ? await readState<PublishedSiteEntry | null>(importedPublishedPath(target), null) : null;
      const index = direct ? {entries:[direct]} : await readState<{ entries?: PublishedSiteEntry[] }>(PUBLISHED_INDEX_PATH, { entries: [] });
      const entry = (index.entries ?? []).find((e) => e.subdomain === target);
      if (!entry) return null;
      const store = await readUserStore(entry.userId);
      const site = getLiveWebsite(store.websites[entry.projectId]);
      if (!site || site.subdomain!==target) return null;
      return {
        website: structuredClone(site),
        identity: store.identities[entry.projectId] ? structuredClone(store.identities[entry.projectId]) : null,
        mockups: structuredClone(store.mockups[entry.projectId] ?? []),
        ownerUserId: entry.userId,
        projectId: entry.projectId,
      };
    },

    async deleteProject(userId, projectId) {
      return withUserLock(userId, async () => {
        const store = await readUserStore(userId);
        const p = store.projects[projectId];
        if (!p || p.userId !== userId) return false;
        for (const r of Object.values(store.runs).filter((x) => x.projectId === projectId)) {
          for (const n of Object.values(store.names).filter((x) => x.runId === r.id)) {
            delete store.trademarkReports[n.id];
            delete store.names[n.id];
          }
          delete store.runs[r.id];
        }
        delete store.brandDnas[projectId];
        delete store.brandDnaVersions[projectId];
        delete store.identities[projectId];
        delete store.mockups[projectId];
        const deletedSite = store.websites[projectId];
        delete store.websites[projectId];
        delete store.projects[projectId];
        await writeUserStore(userId, store);
        if(deletedSite?.importedSite) await storage.removeFiles([importedPublishedPath(deletedSite.subdomain)]).catch(()=>undefined);
        else await syncPublishedIndex(userId, projectId, null);
        return true;
      });
    },

    async audit(userId, event, entityId, meta) {
      try {
        await withUserLock(userId, async () => {
          const store = await readUserStore(userId);
          store.auditLogs.unshift({ event, entityId, meta, at: nowIso() });
          store.auditLogs = store.auditLogs.slice(0, 120);
          await writeUserStore(userId, store);
        });
      } catch {
        // Non-blocking audit
      }
    },

    async listAuditLogs(userId, limit = 40) {
      const store = await readUserStore(userId);
      return structuredClone(store.auditLogs.slice(0, limit));
    },
  };
}

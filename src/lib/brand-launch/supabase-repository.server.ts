/**
 * Supabase Postgres adapter for Brand Launch + automatic hybrid fallback.
 *
 * - Matches `docs/brand-launch/schema.proposal.sql` 1-to-1.
 * - Every user-facing method is strictly scoped by `user_id`.
 * - `getPublishedWebsiteBySubdomain` ONLY returns websites with `published_at IS NOT NULL`.
 * - `createAutoBrandRepository()` probes `public.brand_projects` (cached 60s):
 *     - While the Lovable schema is not yet applied, it persists durably in Supabase Storage
 *       (`squad-attachments` private bucket) via `createStorageBrandRepository()` so serverless
 *       workers never lose runs or names across requests.
 *     - In local unit tests without Supabase env, it uses `createMemoryBrandRepository()`.
 *     - The moment Lovable applies `docs/brand-launch/schema.proposal.sql`, it automatically
 *       switches to permanent Postgres persistence with no code changes required.
 */
import { createServiceClient, env } from '@/lib/backend/clients.server';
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
import { createMemoryBrandRepository, type BrandRepository } from './repository';
import { createStorageBrandRepository } from './storage-repository.server';
import type { NameTrademarkReport } from './trademark-search';
import type { VisualIdentity } from './visual-identity';
import { getLiveWebsite, type WebsiteProject } from './website';

const nowIso = () => new Date().toISOString();

function mapProject(row: Record<string, unknown>): BrandProject {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title ?? 'Marca'),
    approvedNameId: row.approved_name_id ? String(row.approved_name_id) : null,
    createdAt: String(row.created_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
  };
}

function mapRun(row: Record<string, unknown>): BrandRun {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    userId: String(row.user_id),
    status: (row.status as BrandRun['status']) ?? 'queued',
    currentStep: (row.current_step as StepKey | null) ?? null,
    brief: row.brief as BrandBrief,
    steps: Array.isArray(row.steps) ? (row.steps as BrandStep[]) : [],
    error: row.error ? String(row.error) : undefined,
    model: row.model ? String(row.model) : undefined,
    createdAt: String(row.created_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
  };
}

function mapNameOption(row: Record<string, unknown>): BrandNameOption {
  const domainMeta = Array.isArray(row.domain_suggestions) ? (row.domain_suggestions as string[]) : [];
  return {
    id: String(row.id),
    runId: String(row.run_id),
    name: String(row.name ?? ''),
    rationale: String(row.rationale ?? ''),
    pronunciation: String(row.pronunciation ?? ''),
    concept: String(row.concept ?? ''),
    personality: Array.isArray(row.personality) ? (row.personality as string[]) : [],
    scores: {
      differentiation: Number(row.score_differentiation ?? 70),
      memorability: Number(row.score_memorability ?? 70),
      segmentFit: Number(row.score_segment_fit ?? 70),
    },
    linguisticRisks: Array.isArray(row.linguistic_risks) ? (row.linguistic_risks as string[]) : [],
    domainSuggestions: domainMeta,
    trademark: {
      baseLoaded: false,
      level: null,
      matchCount: 0,
      searchedAt: String(row.created_at ?? nowIso()),
      source: 'INPI Brasil',
      baseVersion: 'Aguardando consulta',
    },
    favorite: Boolean(row.favorite),
    hidden: Boolean(row.hidden),
    approved: Boolean(row.approved),
    batch: Number(row.batch ?? 1),
    createdAt: String(row.created_at ?? nowIso()),
  };
}

export function createSupabaseBrandRepository(): BrandRepository {
  const db = () => createServiceClient();
  // Domain checks are transient metadata cached per nameOptionId when column isn't separate in SQL
  const domainChecksCache = new Map<string, DomainCheckResult[]>();

  return {
    async createProjectAndRun(userId, brief) {
      const client = db();
      const title = projectTitleFromBrief(brief.brief);
      const { data: projRow, error: projErr } = await client
        .from('brand_projects')
        .insert({ user_id: userId, title })
        .select('*')
        .single();
      if (projErr || !projRow) throw new Error(projErr?.message ?? 'Erro ao criar projeto no Supabase.');

      const steps = initialSteps(brief);
      const { data: runRow, error: runErr } = await client
        .from('brand_runs')
        .insert({
          project_id: projRow.id,
          user_id: userId,
          status: 'queued',
          current_step: steps[0]?.key ?? null,
          brief,
          steps,
        })
        .select('*')
        .single();
      if (runErr || !runRow) throw new Error(runErr?.message ?? 'Erro ao criar execução no Supabase.');

      return {
        project: mapProject(projRow as Record<string, unknown>),
        run: mapRun(runRow as Record<string, unknown>),
      };
    },

    async listProjects(userId) {
      const client = db();
      const { data: projRows } = await client
        .from('brand_projects')
        .select('*')
        .eq('user_id', userId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false });

      if (!projRows?.length) return [];
      const projects = projRows.map((r) => mapProject(r as Record<string, unknown>));
      const projectIds = projects.map((p) => p.id);

      const { data: runRows } = await client
        .from('brand_runs')
        .select('*')
        .eq('user_id', userId)
        .in('project_id', projectIds)
        .order('created_at', { ascending: false });

      const latestRunByProject = new Map<string, BrandRun>();
      for (const r of runRows ?? []) {
        const mapped = mapRun(r as Record<string, unknown>);
        if (!latestRunByProject.has(mapped.projectId)) latestRunByProject.set(mapped.projectId, mapped);
      }

      const approvedIds = projects.map((p) => p.approvedNameId).filter((x): x is string => Boolean(x));
      const approvedNameById = new Map<string, string>();
      if (approvedIds.length > 0) {
        const { data: nameRows } = await client
          .from('brand_name_options')
          .select('id, name')
          .eq('user_id', userId)
          .in('id', approvedIds);
        for (const nr of nameRows ?? []) {
          approvedNameById.set(String(nr.id), String(nr.name));
        }
      }

      return projects.map((project) => ({
        project,
        run: latestRunByProject.get(project.id) ?? null,
        approvedName: project.approvedNameId ? (approvedNameById.get(project.approvedNameId) ?? null) : null,
      }));
    },

    async getRun(userId, runId) {
      const { data } = await db()
        .from('brand_runs')
        .select('*')
        .eq('id', runId)
        .eq('user_id', userId)
        .maybeSingle();
      return data ? mapRun(data as Record<string, unknown>) : null;
    },

    async getProject(userId, projectId) {
      const { data } = await db()
        .from('brand_projects')
        .select('*')
        .eq('id', projectId)
        .eq('user_id', userId)
        .is('deleted_at', null)
        .maybeSingle();
      return data ? mapProject(data as Record<string, unknown>) : null;
    },

    async updateStep(userId, runId, key, patch) {
      const run = await this.getRun(userId, runId);
      if (!run) return null;
      const proj = await this.getProject(userId, run.projectId);
      const steps = run.steps.map((s) => (s.key === key ? { ...s, ...patch } : s));
      const approved = Boolean(proj?.approvedNameId);
      const status = deriveRunStatus(steps, approved);
      const currentStep =
        steps.find((s) => s.status === 'processing')?.key ??
        steps.find((s) => s.status === 'failed')?.key ??
        steps.find((s) => s.status === 'pending')?.key ??
        null;

      const { data } = await db()
        .from('brand_runs')
        .update({ steps, status, current_step: currentStep, updated_at: nowIso() })
        .eq('id', runId)
        .eq('user_id', userId)
        .select('*')
        .single();
      return data ? mapRun(data as Record<string, unknown>) : null;
    },

    async setRunError(userId, runId, error, model) {
      const patch: Record<string, unknown> = { error: error ?? null, updated_at: nowIso() };
      if (model) patch.model = model;
      await db().from('brand_runs').update(patch).eq('id', runId).eq('user_id', userId);
    },

    async listNames(userId, runId) {
      const client = db();
      const { data } = await client
        .from('brand_name_options')
        .select('*')
        .eq('run_id', runId)
        .eq('user_id', userId)
        .order('batch', { ascending: true })
        .order('created_at', { ascending: true });
      const rows = data ?? [];
      if (rows.length === 0) return [];

      const ids = rows.map((r) => String(r.id));
      const reportByOptionId = new Map<string, NameTrademarkReport>();
      const { data: tmRows } = await client
        .from('trademark_searches')
        .select('name_option_id, report')
        .eq('user_id', userId)
        .in('name_option_id', ids);
      for (const tr of tmRows ?? []) {
        const rep = tr.report as NameTrademarkReport | null;
        if (rep && typeof rep === 'object') {
          reportByOptionId.set(String(tr.name_option_id), rep);
        }
      }

      return rows.map((r) => {
        const mapped = mapNameOption(r as Record<string, unknown>);
        const cached = domainChecksCache.get(mapped.id);
        const rep = reportByOptionId.get(mapped.id);
        const trademark = rep
          ? {
              baseLoaded: rep.baseLoaded,
              level: rep.risk,
              matchCount: Array.isArray(rep.matches) ? rep.matches.length : 0,
              searchedAt: rep.searchedAt,
              source: rep.source,
              baseVersion: rep.baseVersion,
            }
          : mapped.trademark;
        return {
          ...mapped,
          trademark,
          ...(cached ? { domainChecks: cached } : {}),
        };
      });
    },

    async addNames(userId, runId, items) {
      const existing = await this.listNames(userId, runId);
      const nextBatch = existing.reduce((m, n) => Math.max(m, n.batch), 0) + 1;
      const rows = items.map((n) => ({
        run_id: runId,
        user_id: userId,
        name: n.name,
        rationale: n.rationale,
        pronunciation: n.pronunciation,
        concept: n.concept,
        personality: n.personality,
        score_differentiation: Math.max(0, Math.min(100, Math.round(n.scores.differentiation))),
        score_memorability: Math.max(0, Math.min(100, Math.round(n.scores.memorability))),
        score_segment_fit: Math.max(0, Math.min(100, Math.round(n.scores.segmentFit))),
        linguistic_risks: n.linguisticRisks,
        domain_suggestions: n.domainSuggestions,
        batch: nextBatch,
      }));
      const { data, error } = await db().from('brand_name_options').insert(rows).select('*');
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => mapNameOption(r as Record<string, unknown>));
    },

    async patchName(userId, nameId, patch) {
      const { data } = await db()
        .from('brand_name_options')
        .update(patch)
        .eq('id', nameId)
        .eq('user_id', userId)
        .select('*')
        .maybeSingle();
      return data ? mapNameOption(data as Record<string, unknown>) : null;
    },

    async saveDomainChecks(userId, runId, nameId, checks) {
      const { data } = await db()
        .from('brand_name_options')
        .select('*')
        .eq('id', nameId)
        .eq('run_id', runId)
        .eq('user_id', userId)
        .maybeSingle();
      if (!data) return null;
      domainChecksCache.set(nameId, structuredClone(checks));
      return { ...mapNameOption(data as Record<string, unknown>), domainChecks: structuredClone(checks) };
    },

    async approveName(userId, runId, nameId) {
      const client = db();
      const run = await this.getRun(userId, runId);
      if (!run) return null;

      await client
        .from('brand_name_options')
        .update({ approved: false })
        .eq('run_id', runId)
        .eq('user_id', userId);

      const { data: chosen } = await client
        .from('brand_name_options')
        .update({ approved: true, hidden: false })
        .eq('id', nameId)
        .eq('run_id', runId)
        .eq('user_id', userId)
        .select('*')
        .maybeSingle();
      if (!chosen) return null;

      await client
        .from('brand_projects')
        .update({ approved_name_id: nameId, updated_at: nowIso() })
        .eq('id', run.projectId)
        .eq('user_id', userId);

      const status = deriveRunStatus(run.steps, true);
      await client
        .from('brand_runs')
        .update({ status, updated_at: nowIso() })
        .eq('id', runId)
        .eq('user_id', userId);

      return mapNameOption(chosen as Record<string, unknown>);
    },

    async saveTrademarkReport(userId, runId, report) {
      const client = db();
      const { data: opt } = await client
        .from('brand_name_options')
        .select('id')
        .eq('id', report.nameOptionId)
        .eq('run_id', runId)
        .eq('user_id', userId)
        .maybeSingle();
      if (!opt) return null;

      await client
        .from('trademark_searches')
        .delete()
        .eq('name_option_id', report.nameOptionId)
        .eq('user_id', userId);

      await client.from('trademark_searches').insert({
        name_option_id: report.nameOptionId,
        user_id: userId,
        risk: report.risk,
        source: report.source,
        base_version: report.baseVersion,
        searched_at: report.searchedAt,
        report,
      });
      return structuredClone(report);
    },

    async listTrademarkReports(userId, runId) {
      const names = await this.listNames(userId, runId);
      if (names.length === 0) return [];
      const ids = names.map((n) => n.id);
      const { data } = await db()
        .from('trademark_searches')
        .select('report')
        .eq('user_id', userId)
        .in('name_option_id', ids);
      return (data ?? [])
        .map((r) => r.report as NameTrademarkReport | null)
        .filter((x): x is NameTrademarkReport => Boolean(x && typeof x === 'object'));
    },

    async getBrandDna(userId, projectId) {
      const { data } = await db()
        .from('brand_dna')
        .select('dna')
        .eq('project_id', projectId)
        .eq('user_id', userId)
        .maybeSingle();
      return (data?.dna as BrandDNA | undefined) ?? null;
    },

    async saveBrandDna(userId, projectId, dna) {
      const client = db();
      const { error } = await client.from('brand_dna').upsert(
        {
          project_id: projectId,
          user_id: userId,
          dna,
          version: dna.version,
          updated_at: nowIso(),
        },
        { onConflict: 'project_id' },
      );
      if (error) return null;
      // Persist version history snapshot when `brand_dna_versions` exists (non-blocking)
      try {
        await client.from('brand_dna_versions').upsert(
          {
            project_id: projectId,
            user_id: userId,
            version: dna.version,
            dna,
            change_summary: dna.changeSummary ?? null,
            restored_from_version: dna.restoredFromVersion ?? null,
            created_at: dna.generatedAt || nowIso(),
          },
          { onConflict: 'project_id,version' },
        );
      } catch {
        /* table not yet applied in Postgres */
      }
      await client
        .from('brand_projects')
        .update({ updated_at: nowIso() })
        .eq('id', projectId)
        .eq('user_id', userId);
      return structuredClone(dna);
    },

    async listBrandDnaVersions(userId, projectId): Promise<BrandDnaVersionRecord[]> {
      try {
        const { data, error } = await db()
          .from('brand_dna_versions')
          .select('version, dna, change_summary, restored_from_version, created_at')
          .eq('project_id', projectId)
          .eq('user_id', userId)
          .order('version', { ascending: false })
          .limit(30);
        if (!error && Array.isArray(data) && data.length > 0) {
          return data.map((row) => ({
            version: Number(row.version ?? 1),
            dna: row.dna as BrandDNA,
            changeSummary: row.change_summary ? String(row.change_summary) : undefined,
            restoredFromVersion:
              typeof row.restored_from_version === 'number' ? row.restored_from_version : undefined,
            createdAt: String(row.created_at ?? nowIso()),
          }));
        }
      } catch {
        /* fallback below */
      }
      const current = await this.getBrandDna(userId, projectId);
      return current
        ? [
            {
              version: current.version,
              dna: current,
              changeSummary: current.changeSummary,
              restoredFromVersion: current.restoredFromVersion,
              createdAt: current.generatedAt || nowIso(),
            },
          ]
        : [];
    },

    async restoreBrandDnaVersion(userId, projectId, version) {
      const versions = await this.listBrandDnaVersions(userId, projectId);
      const target = versions.find((v) => v.version === version);
      if (!target) return null;
      const current = await this.getBrandDna(userId, projectId);
      const nextVersion = (current?.version ?? versions[0]?.version ?? version) + 1;
      const restored: BrandDNA = {
        ...structuredClone(target.dna),
        version: nextVersion,
        generatedAt: nowIso(),
        changeSummary: `Restaurado a partir da versão v${version}`,
        restoredFromVersion: version,
      };
      return this.saveBrandDna(userId, projectId, restored);
    },

    async getVisualIdentity(userId, projectId) {
      const { data } = await db()
        .from('brand_assets')
        .select('payload')
        .eq('project_id', projectId)
        .eq('user_id', userId)
        .eq('kind', 'logo')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      return (data?.payload as VisualIdentity | undefined) ?? null;
    },

    async saveVisualIdentity(userId, projectId, identity) {
      const client = db();
      await client
        .from('brand_assets')
        .delete()
        .eq('project_id', projectId)
        .eq('user_id', userId)
        .eq('kind', 'logo');
      const { error } = await client.from('brand_assets').insert({
        project_id: projectId,
        user_id: userId,
        kind: 'logo',
        payload: identity,
        in_kit: true,
      });
      if (error) return null;
      return structuredClone(identity);
    },

    async listMockups(userId, projectId) {
      const { data } = await db()
        .from('brand_assets')
        .select('payload')
        .eq('project_id', projectId)
        .eq('user_id', userId)
        .eq('kind', 'mockup')
        .order('created_at', { ascending: true });
      return (data ?? [])
        .map((r) => r.payload as BrandMockup | null)
        .filter((x): x is BrandMockup => Boolean(x && typeof x === 'object'));
    },

    async saveMockups(userId, projectId, items) {
      const client = db();
      await client
        .from('brand_assets')
        .delete()
        .eq('project_id', projectId)
        .eq('user_id', userId)
        .eq('kind', 'mockup');
      if (items.length > 0) {
        await client.from('brand_assets').insert(
          items.map((m) => ({
            project_id: projectId,
            user_id: userId,
            kind: 'mockup',
            payload: m,
            in_kit: m.inKit,
          })),
        );
      }
      return structuredClone(items);
    },

    async updateMockup(userId, projectId, mockup) {
      const list = await this.listMockups(userId, projectId);
      const idx = list.findIndex((m) => m.id === mockup.id);
      if (idx < 0) return null;
      list[idx] = structuredClone(mockup);
      await this.saveMockups(userId, projectId, list);
      return structuredClone(mockup);
    },

    async getWebsite(userId, projectId) {
      const { data } = await db()
        .from('website_projects')
        .select('blocks')
        .eq('project_id', projectId)
        .eq('user_id', userId)
        .maybeSingle();
      const raw = data?.blocks;
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        return raw as WebsiteProject;
      }
      return null;
    },

    async saveWebsite(userId, projectId, website) {
      const client = db();
      if(!await this.getProject(userId,projectId))return null;
      const live=getLiveWebsite(website);
      const { error } = await client.from('website_projects').upsert(
        {
          project_id: projectId,
          user_id: userId,
          subdomain: live?.subdomain ?? website.subdomain,
          custom_domain: (live?.customDomain ?? website.customDomain)?.trim() || null,
          published_at: live ? (live.publishedAt ?? nowIso()) : null,
          blocks: website,
          updated_at: nowIso(),
        },
        { onConflict: 'project_id' },
      );
      if (error) return null;
      return structuredClone(website);
    },

    async getPublishedWebsiteBySubdomain(subdomain) {
      const target = subdomain.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (!target) return null;
      const client = db();
      const { data } = await client
        .from('website_projects')
        .select('project_id, user_id, blocks, published_at')
        .eq('subdomain', target)
        .not('published_at', 'is', null)
        .maybeSingle();
      if (!data || !data.blocks || Array.isArray(data.blocks)) return null;
      const website = getLiveWebsite(data.blocks as WebsiteProject);
      if (!website || website.subdomain!==target) return null;

      const [{ data: idRow }, { data: mockupRows }] = await Promise.all([
        client
          .from('brand_assets')
          .select('payload')
          .eq('project_id', data.project_id)
          .eq('kind', 'logo')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        client
          .from('brand_assets')
          .select('payload')
          .eq('project_id', data.project_id)
          .eq('kind', 'mockup')
          .order('created_at', { ascending: true }),
      ]);

      const mockups = (mockupRows ?? [])
        .map((r) => r.payload as BrandMockup | null)
        .filter((x): x is BrandMockup => Boolean(x && typeof x === 'object'));

      return {
        website,
        projectId: data.project_id,
        ownerUserId: data.user_id,
        identity: (idRow?.payload as VisualIdentity | undefined) ?? null,
        mockups,
      };
    },

    async deleteProject(userId, projectId) {
      const { error } = await db()
        .from('brand_projects')
        .delete()
        .eq('id', projectId)
        .eq('user_id', userId);
      return !error;
    },

    async audit(userId, event, entityId, meta) {
      try {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        await db().from('brand_audit_logs').insert({
          user_id: userId,
          event,
          entity_id: uuidRegex.test(entityId) ? entityId : null,
          meta: meta ?? {},
        });
      } catch {
        // Non-blocking audit
      }
    },

    async listAuditLogs(userId, limit = 40) {
      const { data } = await db()
        .from('brand_audit_logs')
        .select('event, entity_id, meta, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit);
      return (data ?? []).map((r) => ({
        event: String(r.event ?? ''),
        entityId: String(r.entity_id ?? ''),
        meta: (r.meta as Record<string, unknown> | undefined) ?? undefined,
        at: String(r.created_at ?? nowIso()),
      }));
    },
  };
}

/**
 * Automatic hybrid repository:
 * - Uses Supabase Postgres automatically as soon as `public.brand_projects` exists.
 * - While Postgres tables are not yet created in Lovable, uses durable Supabase Storage
 *   (`squad-attachments`, per-user JSON) so serverless workers NEVER lose brand names or
 *   projects between requests ("Nome não encontrado.").
 * - Falls back to in-memory storage only in local/unit tests without Supabase env vars.
 */
export function createAutoBrandRepository(): BrandRepository {
  const memory = createMemoryBrandRepository();
  const storageRepo = createStorageBrandRepository();
  const supa = createSupabaseBrandRepository();
  let probe: { target: 'supa' | 'storage' | 'memory'; expiresAt: number } | null = null;

  async function pick(): Promise<BrandRepository> {
    if (probe && Date.now() < probe.expiresAt) {
      return probe.target === 'supa' ? supa : probe.target === 'storage' ? storageRepo : memory;
    }
    const hasSupabaseEnv = Boolean(env('SUPABASE_URL')?.trim() && env('SUPABASE_SERVICE_ROLE_KEY')?.trim());
    if (process.env.VITEST || (!hasSupabaseEnv && process.env.NODE_ENV !== 'production')) {
      probe = { target: 'memory', expiresAt: Date.now() + 60_000 };
      return memory;
    }
    if(!hasSupabaseEnv)throw new Error('Armazenamento de marcas indisponível.');
    const { error } = await createServiceClient().from('brand_projects').select('id').limit(1);
    if(error && error.code!=='42P01' && error.code!=='PGRST205')throw new Error('Armazenamento da marca temporariamente indisponível. Tente novamente.');
    const target=error?'storage':'supa';
    probe={target,expiresAt:Date.now()+60_000};
    return target==='supa'?supa:storageRepo;
  }

  return {
    createProjectAndRun: async (u, b) => (await pick()).createProjectAndRun(u, b),
    listProjects: async (u) => (await pick()).listProjects(u),
    getRun: async (u, id) => (await pick()).getRun(u, id),
    getProject: async (u, id) => (await pick()).getProject(u, id),
    updateStep: async (u, id, k, p) => (await pick()).updateStep(u, id, k, p),
    setRunError: async (u, id, e, m) => (await pick()).setRunError(u, id, e, m),
    listNames: async (u, id) => (await pick()).listNames(u, id),
    addNames: async (u, id, n) => (await pick()).addNames(u, id, n),
    patchName: async (u, id, p) => (await pick()).patchName(u, id, p),
    saveDomainChecks: async (u, r, n, c) => (await pick()).saveDomainChecks(u, r, n, c),
    approveName: async (u, r, n) => (await pick()).approveName(u, r, n),
    saveTrademarkReport: async (u, r, rep) => (await pick()).saveTrademarkReport(u, r, rep),
    listTrademarkReports: async (u, r) => (await pick()).listTrademarkReports(u, r),
    getBrandDna: async (u, p) => (await pick()).getBrandDna(u, p),
    saveBrandDna: async (u, p, d) => (await pick()).saveBrandDna(u, p, d),
    listBrandDnaVersions: async (u, p) => (await pick()).listBrandDnaVersions(u, p),
    restoreBrandDnaVersion: async (u, p, v) => (await pick()).restoreBrandDnaVersion(u, p, v),
    getVisualIdentity: async (u, p) => (await pick()).getVisualIdentity(u, p),
    saveVisualIdentity: async (u, p, i) => (await pick()).saveVisualIdentity(u, p, i),
    listMockups: async (u, p) => (await pick()).listMockups(u, p),
    saveMockups: async (u, p, i) => (await pick()).saveMockups(u, p, i),
    updateMockup: async (u, p, m) => (await pick()).updateMockup(u, p, m),
    getWebsite: async (u, p) => (await pick()).getWebsite(u, p),
    saveWebsite: async (u, p, w) => (await pick()).saveWebsite(u, p, w),
    getPublishedWebsiteBySubdomain: async (s) => (await pick()).getPublishedWebsiteBySubdomain(s),
    deleteProject: async (u, p) => (await pick()).deleteProject(u, p),
    audit: async (u, e, id, m) => (await pick()).audit(u, e, id, m),
    listAuditLogs: async (u, l) => (await pick()).listAuditLogs(u, l),
  };
}

let autoSingleton: BrandRepository | null = null;
export function getServerBrandRepository(): BrandRepository {
  if (!autoSingleton) autoSingleton = createAutoBrandRepository();
  return autoSingleton;
}


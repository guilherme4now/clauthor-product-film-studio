import { storageProvider } from '@/lib/ai/providers.server';
import { createServiceClient } from '@/lib/backend/clients.server';
import {
  buildInitialEvaluations,
  buildInitialSources,
  INITIAL_RECOMMENDED_REPOSITORIES,
} from './catalog-seed';
import type {
  BriefingRepositoryRecord,
  CompanySize,
  DeploymentReviewRecord,
  DeploymentType,
  ExplainableRankingResult,
  RepositoryCatalogFilters,
  RepositoryEvaluationRecord,
  RepositoryRecord,
  RepositorySourceRecord,
  SyncLogRecord,
} from './catalog-types';
import { computeExplainableRepositoryRanking } from './ranking';

interface RepositoryCatalogStore {
  version: number;
  repositories: RepositoryRecord[];
  sources: RepositorySourceRecord[];
  evaluations: RepositoryEvaluationRecord[];
  briefingItems: BriefingRepositoryRecord[];
  deploymentReviews: DeploymentReviewRecord[];
  syncLogs: SyncLogRecord[];
}

const STORE_PATH = 'system/repositories/catalog-store.json';
const CACHE_TTL_MS = 30_000;
const STALE_DAYS_THRESHOLD = 180;

let memoryCache: { store: RepositoryCatalogStore; expiresAt: number } | null = null;

function createSeedStore(): RepositoryCatalogStore {
  return {
    version: 1,
    repositories: INITIAL_RECOMMENDED_REPOSITORIES.map((r) => ({ ...r })),
    sources: buildInitialSources(),
    evaluations: buildInitialEvaluations(),
    briefingItems: [],
    deploymentReviews: [],
    syncLogs: [],
  };
}

export function invalidateRepositoryCatalogCache(): void {
  memoryCache = null;
}

/** Deduplicates repositories by normalized GitHub URL so duplicates can never enter the catalog. */
export function deduplicateRepositories(repos: RepositoryRecord[]): RepositoryRecord[] {
  const seen = new Set<string>();
  const out: RepositoryRecord[] = [];
  for (const r of repos) {
    const key = r.github_url.trim().toLowerCase().replace(/\/+$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

async function readStore(): Promise<RepositoryCatalogStore> {
  if (memoryCache && Date.now() < memoryCache.expiresAt) {
    return memoryCache.store;
  }
  const fallback = createSeedStore();
  try {
    const raw = await storageProvider.readJson<Partial<RepositoryCatalogStore>>(STORE_PATH, fallback);
    const repos =
      Array.isArray(raw?.repositories) && raw.repositories.length > 0
        ? deduplicateRepositories(raw.repositories)
        : fallback.repositories;
    const store: RepositoryCatalogStore = {
      version: raw?.version ?? 1,
      repositories: repos,
      sources: Array.isArray(raw?.sources) && raw.sources.length > 0 ? raw.sources : fallback.sources,
      evaluations:
        Array.isArray(raw?.evaluations) && raw.evaluations.length > 0
          ? raw.evaluations
          : fallback.evaluations,
      briefingItems: Array.isArray(raw?.briefingItems) ? raw.briefingItems : [],
      deploymentReviews: Array.isArray(raw?.deploymentReviews) ? raw.deploymentReviews : [],
      syncLogs: Array.isArray(raw?.syncLogs) ? raw.syncLogs : [],
    };
    memoryCache = { store, expiresAt: Date.now() + CACHE_TTL_MS };
    return store;
  } catch {
    return fallback;
  }
}

async function writeStore(store: RepositoryCatalogStore): Promise<RepositoryCatalogStore> {
  const clean: RepositoryCatalogStore = {
    ...store,
    repositories: deduplicateRepositories(store.repositories),
    syncLogs: store.syncLogs.slice(0, 100),
  };
  try {
    await storageProvider.writeJson(STORE_PATH, clean);
  } catch {
    // Allow read-only/test environments to continue using in-memory store cleanly
  }
  memoryCache = { store: clean, expiresAt: Date.now() + CACHE_TTL_MS };
  return clean;
}

/**
 * Pure filter + explainable ranking function for the catalog.
 * Exported so unit tests and API routes share the exact same filtering logic.
 */
export function filterAndRankRepositories(
  repositories: readonly RepositoryRecord[],
  filters: RepositoryCatalogFilters = {},
): Array<RepositoryRecord & { ranking: ExplainableRankingResult }> {
  const q = (filters.q ?? '').trim().toLowerCase();
  const category = (filters.category ?? '').trim().toLowerCase();
  const companySize = filters.company_size && filters.company_size !== 'any' ? filters.company_size : undefined;
  const deploymentType =
    filters.deployment_type && filters.deployment_type !== 'any' ? filters.deployment_type : undefined;
  const riskLevel = filters.risk_level && filters.risk_level !== 'any' ? filters.risk_level : undefined;
  const recommendationType =
    filters.recommendation_type && filters.recommendation_type !== 'any'
      ? filters.recommendation_type
      : undefined;

  return repositories
    .filter((repo) => {
      if (q) {
        const hay = `${repo.name} ${repo.description} ${repo.category} ${repo.recommended_for}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (category && category !== 'all') {
        if (!repo.category.toLowerCase().includes(category)) return false;
      }
      if (companySize) {
        if (repo.company_size !== 'all' && repo.company_size !== companySize) return false;
      }
      if (deploymentType) {
        if (deploymentType === 'cloud' && repo.deployment_type !== 'cloud' && repo.deployment_type !== 'both') {
          return false;
        }
        if (
          deploymentType === 'self_hosted' &&
          repo.deployment_type !== 'self_hosted' &&
          repo.deployment_type !== 'both'
        ) {
          return false;
        }
        if (deploymentType === 'both' && repo.deployment_type !== 'both') return false;
        if (deploymentType === 'reference' && repo.deployment_type !== 'reference') return false;
      }
      if (riskLevel && repo.risk_level !== riskLevel) return false;
      if (recommendationType && repo.recommendation_type !== recommendationType) return false;
      return true;
    })
    .map((repo) => ({
      ...repo,
      ranking: computeExplainableRepositoryRanking(repo, {
        targetCompanySize: companySize ?? 'any',
        useCaseQuery: q,
      }),
    }))
    .sort((a, b) => b.ranking.totalScore - a.ranking.totalScore);
}

export async function listCatalogRepositories(filters: RepositoryCatalogFilters = {}) {
  const store = await readStore();
  const items = filterAndRankRepositories(store.repositories, filters);
  const categories = Array.from(
    new Set(
      store.repositories
        .flatMap((r) => r.category.split(',').map((part) => part.trim()))
        .filter(Boolean),
    ),
  );
  return {
    items,
    total: items.length,
    categories,
    lastSyncLog: store.syncLogs[0] ?? null,
  };
}

export async function getCatalogRepositoryById(id: string) {
  const store = await readStore();
  const repo = store.repositories.find((r) => r.id === id);
  if (!repo) return null;
  const sources = store.sources.filter((s) => s.repository_id === id);
  const evaluations = store.evaluations.filter((e) => e.repository_id === id);
  const ranking = computeExplainableRepositoryRanking(repo);
  return {
    repository: repo,
    ranking,
    sources,
    evaluations,
  };
}

export async function addRepositoryToUserBriefing(input: {
  repositoryId: string;
  userId: string;
  justification: string;
}): Promise<{ ok: true; record: BriefingRepositoryRecord } | { ok: false; error: string }> {
  const store = await readStore();
  const repo = store.repositories.find((r) => r.id === input.repositoryId);
  if (!repo) return { ok: false, error: 'Repositório não encontrado no catálogo.' };

  const justification = input.justification.trim();
  if (justification.length < 5) {
    return { ok: false, error: 'Informe uma justificativa de pelo menos 5 caracteres.' };
  }

  const now = new Date().toISOString();
  const record: BriefingRepositoryRecord = {
    id: `br-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    repository_id: repo.id,
    user_id: input.userId,
    repository_name: repo.name,
    category: repo.category,
    github_url: repo.github_url,
    justification,
    created_at: now,
  };

  store.briefingItems = [record, ...store.briefingItems];
  await writeStore(store);

  // Best-effort sync to Supabase table if already migrated via Lovable
  try {
    const admin = createServiceClient();
    await admin.from('briefing_repositories').insert({
      repository_id: repo.id,
      user_id: input.userId,
      repository_name: repo.name,
      category: repo.category,
      github_url: repo.github_url,
      justification,
    });
  } catch {
    // Table not yet created via Lovable; primary store already persisted safely
  }

  return { ok: true, record };
}

export async function requestRepositoryDeploymentReview(input: {
  repositoryId: string;
  userId: string;
  companySize: CompanySize;
  businessCase: string;
  dataSensitivity: 'low' | 'medium' | 'high';
  deploymentPreference: DeploymentType;
}): Promise<{ ok: true; review: DeploymentReviewRecord } | { ok: false; error: string }> {
  const store = await readStore();
  const repo = store.repositories.find((r) => r.id === input.repositoryId);
  if (!repo) return { ok: false, error: 'Repositório não encontrado no catálogo.' };

  const businessCase = input.businessCase.trim();
  if (businessCase.length < 10) {
    return { ok: false, error: 'Descreva o caso de uso com pelo menos 10 caracteres.' };
  }

  const now = new Date().toISOString();
  const review: DeploymentReviewRecord = {
    id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    repository_id: repo.id,
    user_id: input.userId,
    company_size: input.companySize,
    business_case: businessCase,
    data_sensitivity: input.dataSensitivity,
    deployment_preference: input.deploymentPreference,
    status: 'pending_human_review',
    review_notes:
      'Tarefa de avaliação criada. Nenhuma instalação ou execução automática foi realizada — aguardando revisão humana.',
    created_at: now,
    updated_at: now,
  };

  store.deploymentReviews = [review, ...store.deploymentReviews];
  await writeStore(store);

  // Best-effort sync to Supabase table + Admin Notification
  try {
    const admin = createServiceClient();
    await admin.from('deployment_reviews').insert({
      repository_id: repo.id,
      user_id: input.userId,
      company_size: input.companySize,
      business_case: businessCase,
      data_sensitivity: input.dataSensitivity,
      deployment_preference: input.deploymentPreference,
      status: 'pending_human_review',
      review_notes: review.review_notes,
    });
  } catch {
    // Table not yet created via Lovable; primary store already persisted safely
  }

  try {
    const { pushAdminNotification } = await import('@/lib/admin/admin-notifications.server');
    void pushAdminNotification({
      category: 'support_request',
      severity: 'info',
      userId: input.userId,
      feature: `Avaliação de implantação · ${repo.name}`,
      message: `Solicitação de avaliação humana para ${repo.name} (${input.companySize}, preferência: ${input.deploymentPreference}).`,
    });
  } catch {
    // Optional notification
  }

  return { ok: true, review };
}

/**
 * Extracts authenticated Supabase user from Authorization: Bearer <jwt> header.
 * Never trusts client-provided user IDs.
 */
export async function resolveAuthenticatedUserFromRequest(
  request: Request,
): Promise<{ userId: string; isAdmin: boolean } | null> {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;

  try {
    const admin = createServiceClient();
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return null;
    const { data: roleRow } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', data.user.id)
      .eq('role', 'admin')
      .maybeSingle();
    return { userId: data.user.id, isAdmin: Boolean(roleRow) };
  } catch {
    return null;
  }
}

/**
 * Daily backend synchronization against the official GitHub REST API.
 * - Uses GITHUB_TOKEN exclusively on the server (never exposed to frontend).
 * - Never clones, installs, or executes any repository.
 * - Isolates per-repository errors without aborting the entire sync run.
 * - Detects license changes, archived repos, and stale commits (> 180 days), flagging human review.
 * - Records every run in `sync_logs`.
 */
export async function syncRecommendedRepositories(
  customFetch: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<{ log: SyncLogRecord; repositories: RepositoryRecord[] }> {
  const store = await readStore();
  const startedAt = now.toISOString();
  const githubToken =
    typeof process !== 'undefined' && process.env ? process.env.GITHUB_TOKEN?.trim() : '';

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Clauthor-Catalog-Sync/1.0',
  };
  if (githubToken) {
    headers.Authorization = `Bearer ${githubToken}`;
  }

  let syncedCount = 0;
  let flaggedForReview = 0;
  const errors: Array<{ repository_id: string; message: string }> = [];

  for (const repo of store.repositories) {
    const match = repo.github_url.match(/github\.com\/([^/]+)\/([^/?#]+)/i);
    if (!match) {
      errors.push({ repository_id: repo.id, message: 'URL do GitHub inválida.' });
      continue;
    }
    const [, owner, repoName] = match;

    try {
      const repoRes = await customFetch(`https://api.github.com/repos/${owner}/${repoName}`, {
        headers,
      });
      if (!repoRes.ok) {
        errors.push({
          repository_id: repo.id,
          message: `GitHub API HTTP ${repoRes.status}`,
        });
        continue;
      }

      // Respect GitHub rate limit header gracefully
      const remaining = Number(repoRes.headers.get('x-ratelimit-remaining') ?? '60');
      const gh = (await repoRes.json()) as {
        description?: string | null;
        stargazers_count?: number;
        forks_count?: number;
        archived?: boolean;
        pushed_at?: string;
        license?: { spdx_id?: string; name?: string } | null;
      };

      const nextLicense = gh.license?.spdx_id || gh.license?.name || repo.license;
      const licenseChanged =
        Boolean(nextLicense) &&
        nextLicense !== 'NOASSERTION' &&
        repo.license.toLowerCase() !== nextLicense.toLowerCase();

      const lastCommitAt = gh.pushed_at || repo.last_commit_at;
      const daysSinceCommit = Math.floor(
        (now.getTime() - new Date(lastCommitAt).getTime()) / 86_400_000,
      );
      const isStale = Number.isFinite(daysSinceCommit) && daysSinceCommit > STALE_DAYS_THRESHOLD;
      const isArchived = Boolean(gh.archived);

      let latestRelease = repo.latest_release;
      if (remaining > 2) {
        try {
          const relRes = await customFetch(
            `https://api.github.com/repos/${owner}/${repoName}/releases/latest`,
            { headers },
          );
          if (relRes.ok) {
            const rel = (await relRes.json()) as { tag_name?: string };
            if (rel.tag_name) latestRelease = rel.tag_name;
          }
        } catch {
          // Non-fatal: keep existing latest_release
        }
      }

      const needsHumanReview = licenseChanged || isArchived || isStale;
      if (needsHumanReview) flaggedForReview += 1;

      if (gh.description && gh.description.trim()) {
        repo.description = gh.description.trim();
      }
      if (typeof gh.stargazers_count === 'number') repo.stars = gh.stargazers_count;
      if (typeof gh.forks_count === 'number') repo.forks = gh.forks_count;
      if (!licenseChanged && nextLicense && nextLicense !== 'NOASSERTION') {
        repo.license = nextLicense;
      }
      repo.latest_release = latestRelease;
      repo.last_commit_at = lastCommitAt;
      repo.last_synced_at = now.toISOString();
      repo.updated_at = now.toISOString();
      repo.archived = isArchived;
      repo.stale_warning = isStale;
      repo.license_changed_warning = licenseChanged;
      repo.human_review_required = needsHumanReview;

      syncedCount += 1;

      if (remaining <= 1) {
        errors.push({
          repository_id: repo.id,
          message: 'Limite da API do GitHub atingido; sincronização restante adiada para o próximo ciclo.',
        });
        break;
      }
    } catch (err) {
      errors.push({
        repository_id: repo.id,
        message: err instanceof Error ? err.message : 'Erro desconhecido ao consultar GitHub API',
      });
    }
  }

  const finishedAt = new Date().toISOString();
  const log: SyncLogRecord = {
    id: `sync-${Date.now().toString(36)}`,
    started_at: startedAt,
    finished_at: finishedAt,
    status:
      errors.length === 0
        ? 'success'
        : syncedCount > 0
          ? 'partial_error'
          : 'failed',
    synced_count: syncedCount,
    error_count: errors.length,
    flagged_for_review: flaggedForReview,
    errors,
    notes: `Sincronização concluída: ${syncedCount} atualizados, ${errors.length} erros, ${flaggedForReview} sinalizados para revisão humana.`,
  };

  store.syncLogs = [log, ...store.syncLogs].slice(0, 100);
  await writeStore(store);

  return { log, repositories: store.repositories };
}

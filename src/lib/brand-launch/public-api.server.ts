/**
 * Public REST API v1 dispatcher for Brand Launch (/api/v1/*).
 * Authenticated by SHA-256 API keys (Authorization: Bearer bl_live_... or X-API-Key),
 * rate-limited per key, strictly validated with Zod, and scoped by userId.
 */
import { z } from 'zod';
import {
  TRADEMARK_DISCLAIMER,
  brandBriefSchema,
  refineRequestSchema,
} from './domain';
import {
  executeBrandRun,
  generateBrandDnaForRun,
  generateMockupsForRun,
  generateNameBatch,
  generateVisualIdentityForRun,
  generateWebsiteForRun,
  publishWebsiteForRun,
} from './pipeline.server';
import type { BrandRepository } from './repository';
import { getServerBrandRepository as getBrandRepository } from './supabase-repository.server';
import { aiBrandNameGenerator, type BrandNameGenerator } from './name-generator.server';
import { aiBrandDnaGenerator, type BrandDnaGenerator } from './brand-dna.server';
import { trademarkSearchService, type TrademarkSearchService } from './trademark-service.server';
import { brandApiKeyManager, type ApiKeyManager } from './api-keys.server';
import { brandWebhookManager, type WebhookManager } from './webhooks.server';
import { BRAND_LAUNCH_OPENAPI_SPEC } from './openapi';
import { SYMBOL_STYLES } from './visual-identity';
import { WEBSITE_THEMES } from './website';
import { checkBrandDomains } from './domain-check.server';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
};

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { ...CORS, ...extraHeaders } });
}

function extractApiKey(request: Request): string | null {
  const auth = request.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return request.headers.get('x-api-key')?.trim() ?? null;
}

async function readJsonBody(request: Request): Promise<unknown> {
  try {
    const text = await request.text();
    return text.trim() ? JSON.parse(text) : {};
  } catch {
    throw new Error('JSON inválido no corpo da requisição.');
  }
}

export type PublicApiDeps = {
  repo?: BrandRepository;
  keys?: ApiKeyManager;
  webhooks?: WebhookManager;
  generator?: BrandNameGenerator;
  dnaGenerator?: BrandDnaGenerator;
  trademarkService?: TrademarkSearchService;
  domainChecker?: typeof checkBrandDomains;
};

async function findLatestRunIdForBrand(repo: BrandRepository, userId: string, brandId: string): Promise<string | null> {
  const projects = await repo.listProjects(userId);
  const match = projects.find((p) => p.project.id === brandId);
  return match?.run?.id ?? null;
}

export async function handleBrandLaunchApiV1(
  request: Request,
  splat: string,
  deps: PublicApiDeps = {},
): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  const path = `/${splat.replace(/^\/+|\/+$/g, '')}`;
  const method = request.method.toUpperCase();

  // Public OpenAPI spec endpoint
  if (method === 'GET' && path === '/openapi.json') {
    return json(BRAND_LAUNCH_OPENAPI_SPEC, 200);
  }

  const keys = deps.keys ?? brandApiKeyManager;
  const auth = keys.authenticate(extractApiKey(request));
  if (!auth.ok) {
    return json(
      { error: auth.error },
      auth.status,
      auth.retryAfterSec ? { 'Retry-After': String(auth.retryAfterSec) } : {},
    );
  }

  const userId = auth.userId;
  const repo = deps.repo ?? getBrandRepository();
  const webhooks = deps.webhooks ?? brandWebhookManager;
  const pipelineDeps = {
    repo,
    generator: deps.generator ?? aiBrandNameGenerator,
    dnaGenerator: deps.dnaGenerator ?? aiBrandDnaGenerator,
    trademarkService: deps.trademarkService ?? trademarkSearchService,
    domainChecker: deps.domainChecker,
  };
  const rateHeader = { 'X-RateLimit-Remaining': String(auth.remaining) };

  try {
    // POST /api/v1/brand-runs
    if (method === 'POST' && path === '/brand-runs') {
      const body = brandBriefSchema.parse(await readJsonBody(request));
      const { project, run } = await repo.createProjectAndRun(userId, body);
      await repo.audit(userId, 'brand.run.created', run.id, { via: 'api_v1', projectId: project.id });
      void webhooks.dispatch(userId, 'brand.run.created', { projectId: project.id, runId: run.id });
      const executed = await executeBrandRun(pipelineDeps, userId, run.id);
      if (executed?.status === 'failed') {
        void webhooks.dispatch(userId, 'brand.run.failed', { runId: run.id, error: executed.error });
      } else {
        void webhooks.dispatch(userId, 'brand.run.progress', { runId: run.id, status: executed?.status });
      }
      const names = await repo.listNames(userId, run.id);
      return json({ brandId: project.id, run: executed ?? run, names }, 201, rateHeader);
    }

    // GET /api/v1/brand-runs/:id
    const runMatch = /^\/brand-runs\/([^/]+)$/.exec(path);
    if (method === 'GET' && runMatch) {
      const run = await repo.getRun(userId, runMatch[1]);
      if (!run) return json({ error: 'Execução não encontrada.' }, 404, rateHeader);
      const names = await repo.listNames(userId, run.id);
      const trademarkReports = await repo.listTrademarkReports(userId, run.id);
      return json({ run, names, trademarkReports, disclaimer: TRADEMARK_DISCLAIMER }, 200, rateHeader);
    }

    // POST /api/v1/brand-runs/:id/regenerate-names
    const regenMatch = /^\/brand-runs\/([^/]+)\/regenerate-names$/.exec(path);
    if (method === 'POST' && regenMatch) {
      const run = await repo.getRun(userId, regenMatch[1]);
      if (!run) return json({ error: 'Execução não encontrada.' }, 404, rateHeader);
      const body = refineRequestSchema.parse(await readJsonBody(request));
      const positioning = run.steps.find((s) => s.key === 'positioning')?.message ?? run.brief.brief;
      const created = await generateNameBatch(pipelineDeps, run, positioning, body.mode, body.positioning);
      return json({ added: created.length, names: created }, 200, rateHeader);
    }

    // POST /api/v1/brand-runs/:id/approve-name
    const approveMatch = /^\/brand-runs\/([^/]+)\/approve-name$/.exec(path);
    if (method === 'POST' && approveMatch) {
      const body = z.object({ nameId: z.string().uuid() }).parse(await readJsonBody(request));
      const approved = await repo.approveName(userId, approveMatch[1], body.nameId);
      if (!approved) return json({ error: 'Nome ou execução não encontrado.' }, 404, rateHeader);
      void webhooks.dispatch(userId, 'brand.name.approved', { runId: approveMatch[1], nameId: approved.id, name: approved.name });
      let dna = null;
      try {
        dna = await generateBrandDnaForRun(pipelineDeps, userId, approveMatch[1]);
      } catch {
        // Approval succeeded even if DNA generation needs retry
      }
      return json({ approved, brandDna: dna }, 200, rateHeader);
    }

    // /api/v1/brands/:id/*
    const brandMatch = /^\/brands\/([^/]+)(?:\/([^/]+))?$/.exec(path);
    if (brandMatch) {
      const brandId = brandMatch[1];
      const action = brandMatch[2] ?? '';
      const project = await repo.getProject(userId, brandId);
      if (!project) return json({ error: 'Marca não encontrada.' }, 404, rateHeader);
      const runId = await findLatestRunIdForBrand(repo, userId, brandId);

      // GET /api/v1/brands/:id
      if (method === 'GET' && action === '') {
        const [dna, identity, mockups, website] = await Promise.all([
          repo.getBrandDna(userId, brandId),
          repo.getVisualIdentity(userId, brandId),
          repo.listMockups(userId, brandId),
          repo.getWebsite(userId, brandId),
        ]);
        return json({ project, brandDna: dna, visualIdentity: identity, mockupsCount: mockups.length, website }, 200, rateHeader);
      }

      // GET /api/v1/brands/:id/trademark-report
      if (method === 'GET' && action === 'trademark-report') {
        const reports = runId ? await repo.listTrademarkReports(userId, runId) : [];
        return json({ brandId, reports, disclaimer: TRADEMARK_DISCLAIMER }, 200, rateHeader);
      }

      // POST /api/v1/brands/:id/generate-identity
      if (method === 'POST' && action === 'generate-identity') {
        if (!runId) return json({ error: 'Execução da marca não encontrada.' }, 404, rateHeader);
        const body = z.object({ symbolStyle: z.enum(SYMBOL_STYLES).optional(), cycleStyle: z.boolean().optional() }).parse(await readJsonBody(request));
        const identity = await generateVisualIdentityForRun(repo, userId, runId, body);
        return json({ visualIdentity: identity }, 200, rateHeader);
      }

      // POST /api/v1/brands/:id/generate-mockups
      if (method === 'POST' && action === 'generate-mockups') {
        if (!runId) return json({ error: 'Execução da marca não encontrada.' }, 404, rateHeader);
        const mockups = await generateMockupsForRun(repo, userId, runId);
        return json({ count: mockups.length, mockups }, 200, rateHeader);
      }

      // POST /api/v1/brands/:id/generate-website
      if (method === 'POST' && action === 'generate-website') {
        if (!runId) return json({ error: 'Execução da marca não encontrada.' }, 404, rateHeader);
        const body = z.object({ theme: z.enum(WEBSITE_THEMES).optional() }).parse(await readJsonBody(request));
        const website = await generateWebsiteForRun(repo, userId, runId, body);
        void webhooks.dispatch(userId, 'brand.website.generated', { brandId, version: website.version });
        return json({ website }, 200, rateHeader);
      }

      // POST /api/v1/brands/:id/publish
      if (method === 'POST' && action === 'publish') {
        if (!runId) return json({ error: 'Execução da marca não encontrada.' }, 404, rateHeader);
        const body = z.object({ subdomain: z.string().trim().max(60).optional(), customDomain: z.string().trim().max(120).optional() }).parse(await readJsonBody(request));
        const website = await publishWebsiteForRun(repo, userId, runId, body);
        void webhooks.dispatch(userId, 'brand.website.published', { brandId, subdomain: website.subdomain });
        return json({ website }, 200, rateHeader);
      }

      // GET /api/v1/brands/:id/assets
      if (method === 'GET' && action === 'assets') {
        const [identity, mockups] = await Promise.all([
          repo.getVisualIdentity(userId, brandId),
          repo.listMockups(userId, brandId),
        ]);
        return json({ brandId, logos: identity?.logos ?? null, mockups }, 200, rateHeader);
      }

      // GET /api/v1/brands/:id/brand-book
      if (method === 'GET' && action === 'brand-book') {
        const [dna, identity, mockups] = await Promise.all([
          repo.getBrandDna(userId, brandId),
          repo.getVisualIdentity(userId, brandId),
          repo.listMockups(userId, brandId),
        ]);
        return json({ brandId, brandDna: dna, visualIdentity: identity, mockups, disclaimer: TRADEMARK_DISCLAIMER }, 200, rateHeader);
      }
    }

    return json({ error: `Rota não encontrada: ${method} /api/v1${path}` }, 404, rateHeader);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return json({ error: err.issues[0]?.message ?? 'Dados inválidos.', issues: err.issues }, 400, rateHeader);
    }
    const msg = err instanceof Error ? err.message : 'Erro interno.';
    return json({ error: msg }, 400, rateHeader);
  }
}

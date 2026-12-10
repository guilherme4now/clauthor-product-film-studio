import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { INITIAL_RECOMMENDED_REPOSITORIES } from '@/lib/repositories/catalog-seed';
import { computeExplainableRepositoryRanking } from '@/lib/repositories/ranking';
import {
  deduplicateRepositories,
  filterAndRankRepositories,
  invalidateRepositoryCatalogCache,
  syncRecommendedRepositories,
} from '@/lib/repositories/catalog.server';

describe('Repositórios Recomendados — Catálogo, Ranking, Sync e Segurança', () => {
  it('contém exatamente os 11 repositórios oficiais e exclui n8n, Zapier e Make', () => {
    expect(INITIAL_RECOMMENDED_REPOSITORIES).toHaveLength(11);
    const names = INITIAL_RECOMMENDED_REPOSITORIES.map((r) => r.name.toLowerCase());
    expect(names).toEqual(
      expect.arrayContaining([
        'supabase',
        'chatwoot',
        'metabase',
        'cal.com',
        'twenty',
        'appsmith',
        'medusa',
        'erpnext',
        'plane',
        'directus',
        'outline',
      ]),
    );
    for (const forbidden of ['n8n', 'zapier', 'make']) {
      expect(names.some((n) => n.includes(forbidden))).toBe(false);
    }
    // Deduplicação por URL do GitHub
    const doubled = deduplicateRepositories([
      ...INITIAL_RECOMMENDED_REPOSITORIES,
      INITIAL_RECOMMENDED_REPOSITORIES[0]!,
    ]);
    expect(doubled).toHaveLength(11);
  });

  it('executa busca e todos os filtros (categoria, porte, implantação, risco e tipo)', () => {
    const byQuery = filterAndRankRepositories(INITIAL_RECOMMENDED_REPOSITORIES, { q: 'whatsapp' });
    expect(byQuery.some((r) => r.id === 'chatwoot')).toBe(true);

    const bySize = filterAndRankRepositories(INITIAL_RECOMMENDED_REPOSITORIES, {
      company_size: 'large',
    });
    expect(bySize.some((r) => r.id === 'erpnext')).toBe(true);
    expect(bySize.some((r) => r.id === 'twenty')).toBe(false);

    const byRisk = filterAndRankRepositories(INITIAL_RECOMMENDED_REPOSITORIES, {
      risk_level: 'high',
    });
    expect(byRisk.map((r) => r.id)).toEqual(['erpnext']);

    const byRec = filterAndRankRepositories(INITIAL_RECOMMENDED_REPOSITORIES, {
      recommendation_type: 'reference_only',
    });
    expect(byRec.map((r) => r.id)).toEqual(['erpnext']);

    const byDeploy = filterAndRankRepositories(INITIAL_RECOMMENDED_REPOSITORIES, {
      deployment_type: 'self_hosted',
    });
    expect(byDeploy.some((r) => r.id === 'medusa')).toBe(true);
  });

  it('usa ranking explicável de 10 critérios e não depende apenas de estrelas', () => {
    const supabase = INITIAL_RECOMMENDED_REPOSITORIES.find((r) => r.id === 'supabase')!;
    const archivedGiant = {
      ...supabase,
      id: 'fake-giant',
      stars: 999_999,
      forks: 500_000,
      archived: true,
      risk_level: 'high' as const,
      license_changed_warning: true,
    };

    const scoreReal = computeExplainableRepositoryRanking(supabase);
    const scoreGiant = computeExplainableRepositoryRanking(archivedGiant);

    expect(scoreReal.factors).toHaveLength(10);
    expect(scoreReal.totalScore).toBeGreaterThan(scoreGiant.totalScore);
  });

  it('sincroniza com GitHub API simulando erro parcial, mudança de licença e arquivamento sem abortar o lote', async () => {
    invalidateRepositoryCatalogCache();

    const mockFetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('/chatwoot/chatwoot')) {
        return new Response('Internal Server Error', { status: 500 });
      }
      if (url.includes('/releases/latest')) {
        return new Response(JSON.stringify({ tag_name: 'v9.9.9' }), {
          status: 200,
          headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '50' },
        });
      }
      if (url.includes('/supabase/supabase')) {
        return new Response(
          JSON.stringify({
            description: 'Supabase Postgres platform',
            stargazers_count: 80000,
            forks_count: 8000,
            archived: false,
            pushed_at: '2026-12-09T10:00:00.000Z',
            license: { spdx_id: 'BSL-1.1' }, // simulated license change!
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '50' },
          },
        );
      }
      return new Response(
        JSON.stringify({
          description: 'Official repo',
          stargazers_count: 25000,
          forks_count: 3000,
          archived: url.includes('/outline/outline'),
          pushed_at: '2026-12-09T10:00:00.000Z',
          license: { spdx_id: 'MIT' },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '50' },
        },
      );
    }) as typeof fetch;

    const { log, repositories } = await syncRecommendedRepositories(
      mockFetch,
      new Date('2026-12-10T12:00:00.000Z'),
    );

    expect(log.status).toBe('partial_error');
    expect(log.error_count).toBe(1);
    expect(log.synced_count).toBe(10);
    expect(log.errors[0]?.repository_id).toBe('chatwoot');

    const supabase = repositories.find((r) => r.id === 'supabase')!;
    expect(supabase.license_changed_warning).toBe(true);
    expect(supabase.human_review_required).toBe(true);

    const outline = repositories.find((r) => r.id === 'outline')!;
    expect(outline.archived).toBe(true);
    expect(outline.human_review_required).toBe(true);
  });

  it('garante que nenhum token é exposto no frontend e nenhum repositório é clonado ou executado', () => {
    const frontendCode = readFileSync(
      resolve(process.cwd(), 'src/components/repositories/repositories-catalog-page.tsx'),
      'utf8',
    );
    const serverCode = readFileSync(
      resolve(process.cwd(), 'src/lib/repositories/catalog.server.ts'),
      'utf8',
    );

    expect(frontendCode).not.toContain('GITHUB_TOKEN');
    expect(frontendCode).not.toContain('CRON_SECRET');
    expect(frontendCode).not.toContain('SERVICE_ROLE');

    expect(serverCode).not.toContain('git clone');
    expect(serverCode).not.toContain('child_process');
    expect(serverCode).not.toContain('execSync');
    expect(serverCode).not.toContain('spawn(');
  });
});

import { createFileRoute } from '@tanstack/react-router';
import type {
  CompanySize,
  DeploymentType,
  RecommendationType,
  RiskLevel,
} from '@/lib/repositories/catalog-types';

export const Route = createFileRoute('/api/catalog/repositories')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const { listCatalogRepositories } = await import('@/lib/repositories/catalog.server');
        const data = await listCatalogRepositories({
          q: url.searchParams.get('q') ?? undefined,
          category: url.searchParams.get('category') ?? undefined,
          company_size: (url.searchParams.get('company_size') as CompanySize | 'any') ?? undefined,
          deployment_type:
            (url.searchParams.get('deployment_type') as DeploymentType | 'any') ?? undefined,
          risk_level: (url.searchParams.get('risk_level') as RiskLevel | 'any') ?? undefined,
          recommendation_type:
            (url.searchParams.get('recommendation_type') as RecommendationType | 'any') ?? undefined,
        });
        return Response.json({ ok: true, ...data }, { status: 200 });
      },
    },
  },
});

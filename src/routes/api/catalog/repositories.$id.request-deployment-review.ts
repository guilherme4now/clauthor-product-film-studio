import { createFileRoute } from '@tanstack/react-router';
import type { CompanySize, DeploymentType } from '@/lib/repositories/catalog-types';

const VALID_SIZES: CompanySize[] = ['small', 'medium', 'large', 'all'];
const VALID_DEPLOY: DeploymentType[] = ['cloud', 'self_hosted', 'both', 'reference'];
const VALID_SENSITIVITY = ['low', 'medium', 'high'] as const;

export const Route = createFileRoute('/api/catalog/repositories/$id/request-deployment-review')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const {
          requestRepositoryDeploymentReview,
          resolveAuthenticatedUserFromRequest,
        } = await import('@/lib/repositories/catalog.server');

        const auth = await resolveAuthenticatedUserFromRequest(request);
        if (!auth) {
          return Response.json(
            { ok: false, error: 'Faça login para solicitar uma avaliação humana de implantação.' },
            { status: 401 },
          );
        }

        let body: {
          company_size?: string;
          business_case?: string;
          data_sensitivity?: string;
          deployment_preference?: string;
        } = {};
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
        }

        const companySize = VALID_SIZES.includes(body.company_size as CompanySize)
          ? (body.company_size as CompanySize)
          : 'small';
        const deploymentPreference = VALID_DEPLOY.includes(body.deployment_preference as DeploymentType)
          ? (body.deployment_preference as DeploymentType)
          : 'cloud';
        const dataSensitivity = VALID_SENSITIVITY.includes(
          body.data_sensitivity as (typeof VALID_SENSITIVITY)[number],
        )
          ? (body.data_sensitivity as 'low' | 'medium' | 'high')
          : 'medium';

        const result = await requestRepositoryDeploymentReview({
          repositoryId: params.id,
          userId: auth.userId,
          companySize,
          businessCase: String(body.business_case ?? ''),
          dataSensitivity,
          deploymentPreference,
        });

        if (!result.ok) {
          return Response.json(result, { status: 400 });
        }

        return Response.json(result, { status: 201 });
      },
    },
  },
});

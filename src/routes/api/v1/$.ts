import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/v1/$')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { handleBrandLaunchApiV1 } = await import('@/lib/brand-launch/public-api.server');
        return handleBrandLaunchApiV1(request, params._splat ?? '');
      },
      POST: async ({ request, params }) => {
        const { handleBrandLaunchApiV1 } = await import('@/lib/brand-launch/public-api.server');
        return handleBrandLaunchApiV1(request, params._splat ?? '');
      },
      OPTIONS: async ({ request, params }) => {
        const { handleBrandLaunchApiV1 } = await import('@/lib/brand-launch/public-api.server');
        return handleBrandLaunchApiV1(request, params._splat ?? '');
      },
    },
  },
});

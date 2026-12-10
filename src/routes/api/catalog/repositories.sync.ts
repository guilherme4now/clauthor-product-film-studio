import { createFileRoute } from '@tanstack/react-router';

/**
 * Daily cron & admin-only endpoint to synchronize repository metadata from the official GitHub API.
 * Never clones, installs, or executes any repository.
 */
export const Route = createFileRoute('/api/catalog/repositories/sync')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const {
          resolveAuthenticatedUserFromRequest,
          syncRecommendedRepositories,
        } = await import('@/lib/repositories/catalog.server');

        const cronSecret =
          typeof process !== 'undefined' && process.env ? process.env.CRON_SECRET?.trim() : '';
        const providedCron = request.headers.get('x-cron-secret')?.trim() || '';
        const cronAuthorized = Boolean(cronSecret && providedCron && cronSecret === providedCron);

        if (!cronAuthorized) {
          const auth = await resolveAuthenticatedUserFromRequest(request);
          if (!auth?.isAdmin) {
            return Response.json(
              { ok: false, error: 'Acesso restrito a administradores ou cron autorizado.' },
              { status: 403 },
            );
          }
        }

        const { log } = await syncRecommendedRepositories();
        return Response.json({ ok: true, log }, { status: 200 });
      },
    },
  },
});

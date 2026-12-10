import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/catalog/repositories/$id/add-to-briefing')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const {
          addRepositoryToUserBriefing,
          resolveAuthenticatedUserFromRequest,
        } = await import('@/lib/repositories/catalog.server');

        const auth = await resolveAuthenticatedUserFromRequest(request);
        if (!auth) {
          return Response.json(
            { ok: false, error: 'Faça login para adicionar repositórios ao seu briefing.' },
            { status: 401 },
          );
        }

        let body: { justification?: string } = {};
        try {
          body = (await request.json()) as { justification?: string };
        } catch {
          return Response.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
        }

        const result = await addRepositoryToUserBriefing({
          repositoryId: params.id,
          userId: auth.userId,
          justification: String(body.justification ?? ''),
        });

        if (!result.ok) {
          return Response.json(result, { status: 400 });
        }

        return Response.json(result, { status: 201 });
      },
    },
  },
});

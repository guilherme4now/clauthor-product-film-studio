import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/catalog/repositories/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getCatalogRepositoryById } = await import('@/lib/repositories/catalog.server');
        const detail = await getCatalogRepositoryById(params.id);
        if (!detail) {
          return Response.json({ ok: false, error: 'Repositório não encontrado.' }, { status: 404 });
        }
        return Response.json({ ok: true, ...detail }, { status: 200 });
      },
    },
  },
});

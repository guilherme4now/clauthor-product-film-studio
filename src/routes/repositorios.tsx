import { createFileRoute } from '@tanstack/react-router';
import { RepositoriesCatalogPage } from '@/components/repositories/repositories-catalog-page';
import { buildSimpleHead } from '@/lib/i18n/seo';

export const Route = createFileRoute('/repositorios')({
  head: () =>
    buildSimpleHead(
      'Clauthor | Repositórios Recomendados para Empresas',
      'Catálogo curado de repositórios open-source oficiais com ranking explicável, fontes verificadas e avaliação humana de implantação.',
    ),
  component: RepositoriesCatalogPage,
});

import { createFileRoute } from '@tanstack/react-router';
import { TemplatesCatalogPage } from '@/components/templates/templates-catalog-page';
import { buildSimpleHead } from '@/lib/i18n/seo';

export const Route = createFileRoute('/templates')({
  head: () =>
    buildSimpleHead(
      'Clauthor | Catálogo de Templates Responsivos',
      'Catálogo de templates responsivos por segmento com busca, prévia, licenças oficiais e download direto via Storage.',
    ),
  component: TemplatesCatalogPage,
});

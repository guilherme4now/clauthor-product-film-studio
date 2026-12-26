import { createFileRoute } from '@tanstack/react-router';
import { TemplatesCatalogPage } from '@/components/templates/templates-catalog-page';
import { buildSimpleHead } from '@/lib/i18n/seo';

export const Route = createFileRoute('/templates')({
  head: () =>
    buildSimpleHead(
      'Clauthor | Sites com efeitos',
      'Explore sites HTML gratuitos com efeitos, navegação real, busca por segmento e prévias para computador e celular.',
    ),
  component: TemplatesCatalogPage,
});

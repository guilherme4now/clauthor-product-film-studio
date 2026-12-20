import { createFileRoute } from '@tanstack/react-router';
import { DirectAppEntry } from '@/components/pages/direct-app-entry';
import { buildSimpleHead } from '@/lib/i18n/seo';

export const Route = createFileRoute('/app')({
  ssr: false,
  head: () => ({
    ...buildSimpleHead('ClauThor App | Chat & Brand Launch', 'Entre direto no chat do ClauThor para criar sua marca, álbuns e projetos em 1 clique.'),
    meta: [
      ...buildSimpleHead('ClauThor App | Chat & Brand Launch', 'Entre direto no chat do ClauThor para criar sua marca, álbuns e projetos em 1 clique.').meta,
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => <DirectAppEntry redirectTo="/app" />,
});

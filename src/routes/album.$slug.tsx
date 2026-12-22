import { createFileRoute, redirect } from '@tanstack/react-router';
import { getModuleVisibility } from '@/lib/space/module-visibility.functions';
import { EstudioPage } from './estudio';
import { buildSimpleHead } from '@/lib/i18n/seo';

export const Route = createFileRoute('/album/$slug')({
  beforeLoad: async () => {
    const visible = await getModuleVisibility().then((flags) => flags.studio).catch(() => false);
    if (!visible) throw redirect({ href: '/space?view=home' });
  },
  head: () => buildSimpleHead('Álbum de Estúdio | Clauthor', 'Escolha suas cenas e crie 15 postagens com sua foto.'),
  component: AlbumPage,
});

function AlbumPage() {
  const { slug } = Route.useParams();
  return <EstudioPage key={slug} albumSlug={slug} />;
}

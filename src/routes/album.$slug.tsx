import { createFileRoute, redirect } from '@tanstack/react-router';
import { getModuleVisibility } from '@/lib/space/module-visibility.functions';
import { getPublicAlbumCampaign } from '@/lib/studio/public-album-route';
import { EstudioPage } from './estudio';
import { buildSimpleHead } from '@/lib/i18n/seo';

export const Route = createFileRoute('/album/$slug')({
  beforeLoad: async () => {
    const visible = await getModuleVisibility().then((flags) => flags.studio).catch(() => false);
    if (!visible) throw redirect({ href: '/space?view=home' });
  },
  head: ({ params }) => buildSimpleHead(`${getPublicAlbumCampaign(params.slug)?.title ?? 'Álbum de Estúdio'} | Clauthor`, 'Escolha os cenários, envie sua foto e crie seu álbum de estúdio.'),
  component: AlbumPage,
});

function AlbumPage() {
  const { slug } = Route.useParams();
  return <EstudioPage key={slug} albumSlug={slug} />;
}

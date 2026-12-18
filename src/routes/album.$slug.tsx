import { createFileRoute } from '@tanstack/react-router';
import { EstudioPage } from './estudio';
import { buildSimpleHead } from '@/lib/i18n/seo';

export const Route = createFileRoute('/album/$slug')({
  head: () => buildSimpleHead('Álbum de Estúdio | Clauthor', 'Escolha suas cenas e crie 15 postagens com sua foto.'),
  component: AlbumPage,
});

function AlbumPage() {
  const { slug } = Route.useParams();
  return <EstudioPage key={slug} albumSlug={slug} />;
}

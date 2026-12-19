import { ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import { createFileRoute } from '@tanstack/react-router';
import { ProposalsWorkspace } from '@/components/proposals/proposals-workspace';

export const Route = createFileRoute('/propostas')({
  head: () => ({
    meta: [
      { title: 'Propostas e Contratos — CLauthor' },
      {
        name: 'description',
        content:
          'Crie propostas comerciais ou contratos diretos com IA, rubrica, letra cursiva, assinatura eletrônica SHA-256 e pagamento direto.',
      },
    ],
  }),
  component: PropostasPage,
});

function PropostasPage() {
  if (ALBUM_LAUNCH_ONLY) return <div className="public-site is-clay"><Navbar /><main className="mx-auto max-w-3xl px-5 py-28 text-center"><p className="text-sm font-semibold">Em breve</p><h1 className="mt-3 text-4xl font-semibold">Propostas e Contratos</h1><p className="mt-4">Criação de propostas comerciais, contratos e assinatura eletrônica estão em preparação. Nesta fase, conheça nossos álbuns de fotos.</p><a href="/estudio?colecao=todos#galeria" className="mt-6 inline-flex rounded-full bg-black px-6 py-3 font-semibold text-white">Escolher álbum</a></main><Footer /></div>;
  return <ProposalsWorkspace embedded={false} />;
}

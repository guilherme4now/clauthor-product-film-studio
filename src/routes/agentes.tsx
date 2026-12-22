import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { Navbar } from '@/components/landing/navbar';
import { Footer } from '@/components/landing/footer';
import Link from '@/lib/next-compat/link';
import { SpecialistShowcase } from '@/components/space/specialist-showcase';

export const Route = createFileRoute('/agentes')({
  head: () => ({
    meta: [
      { title: 'Agentes de IA — Clauthor' },
      { name: 'description', content: 'Conheça o Estúdio de Álbuns disponível e as próximas soluções de inteligência artificial do Clauthor.' },
    ],
  }),
  component: AgentesPage,
});

function AgentesPage() {
  return (
    <div className="min-h-screen bg-[#050507] text-[#F5F5F7]">
      <Navbar />
      <main className="mx-auto max-w-6xl px-5 pb-20 pt-28 sm:px-8">
        <header className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Agentes de IA</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">O Estúdio de Álbuns está disponível. Os demais especialistas são soluções previstas; a orquestração dos agentes está em teste interno.</p>
        </header>
        <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#101013] sm:flex" aria-label="Estúdio de Álbuns disponível">
          <div className="grid aspect-[2/1] grid-cols-2 gap-1 overflow-hidden sm:aspect-[4/3] sm:w-2/5 sm:shrink-0">
            <img src="/images/pets/pet-bengalas-neve-cachorro.jpg" alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
            <img src="/images/christmas/natal-produto-bandeja-prateada-gorro.jpg" alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          </div>
          <div className="flex flex-1 flex-col items-start justify-center p-5 sm:p-8">
            <span className="text-xs font-medium text-emerald-400">Disponível</span>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Estúdio de Álbuns</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">Crie ensaios de pets, retratos e produtos a partir de suas fotos.</p>
            <Link href="/space?view=home&create=1" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200">Bora! Escolher álbum <ArrowRight size={16} /></Link>
          </div>
        </section>
        <section className="mt-10" aria-labelledby="upcoming-specialists-title">
          <h2 id="upcoming-specialists-title" className="text-xl font-semibold tracking-tight">Especialistas em breve</h2>
          <p className="mb-4 mt-1 text-sm text-zinc-400">Prévia visual das soluções futuras. Ainda não executam tarefas para clientes.</p>
          <SpecialistShowcase />
        </section>
        <p className="mt-8 text-sm text-zinc-400">Para consultar seus projetos e conversas, <Link href="/space?view=history" className="font-medium text-white underline underline-offset-4">abra seu histórico no ClAuthor</Link>.</p>
      </main>
      <Footer />
    </div>
  );
}

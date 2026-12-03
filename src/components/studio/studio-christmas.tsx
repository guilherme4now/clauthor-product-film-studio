import { ArrowRight } from 'lucide-react';
import { ORDER_HREF } from '@/lib/studio-content';

const CHRISTMAS_SHOTS = [
  {
    src: '/images/christmas/Confronto_Natalino_na_Floresta_Nevada.webp',
    alt: 'Cena cinematográfica natalina em floresta nevada',
    className: 'col-span-2 aspect-[4/3]',
  },
  {
    src: '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.webp',
    alt: 'Retrato natalino caloroso dentro de um saco de presentes',
    className: 'aspect-[3/4]',
  },
];

export function StudioChristmas() {
  return (
    <section className="relative border-t border-white/[0.06] px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            Coleção Sazonal · Natal
          </p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl lg:text-[2.75rem]">
            Campanhas temáticas com estética de cinema.
          </h2>
          <p className="mt-5 max-w-xl text-[15px] leading-[1.7] text-zinc-400">
            Cenários sazonais prontos para produtos, retratos e pets — com iluminação quente, direção de arte
            sofisticada e entrega rápida para suas vendas de fim de ano.
          </p>
          <ul className="mt-8 grid gap-3 text-sm text-zinc-300 sm:grid-cols-2">
            {[
              'Cenários editoriais de luxo',
              'Iluminação quente e realista',
              'Embalagem e rótulo preservados',
              'Pronto para Reels, Stories e Feed',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <span className="h-1 w-1 rounded-full bg-zinc-400" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
          <a
            href={ORDER_HREF}
            className="group mt-9 inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#070708] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-200"
          >
            Criar álbum de Natal
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </a>
        </div>

        <div className="grid grid-cols-3 items-center gap-4">
          {CHRISTMAS_SHOTS.map((shot) => (
            <div
              key={shot.src}
              className={`overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E0E10] ${shot.className}`}
            >
              <img
                src={shot.src}
                alt={shot.alt}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

import { ORDER_HREF } from '@/lib/studio-content';

const CHRISTMAS_SHOTS = [
  {
    src: '/images/christmas/Confronto_Natalino_na_Floresta_Nevada.webp',
    alt: 'Cena cinematográfica natalina em floresta nevada',
    className: 'col-span-2 row-span-2 aspect-[4/3] sm:aspect-auto',
  },
  {
    src: '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.png',
    alt: 'Retrato natalino caloroso dentro de um saco de presentes',
    className: 'aspect-[4/5]',
  },
];

export function StudioChristmas() {
  return (
    <section className="relative overflow-hidden px-5 py-24 sm:px-8 lg:py-32">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-0 h-[420px] w-[700px] -translate-x-1/2 rounded-full bg-[#DC2626]/15 blur-[140px]" />
        <div className="absolute bottom-0 right-0 h-[360px] w-[360px] rounded-full bg-[#E5484D]/10 blur-[120px]" />
      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2 lg:gap-16">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#FCA5A5]">
            Álbum de Natal
          </span>
          <h2 className="mt-6 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-5xl">
            Neste Natal, o presente pode ser você.
          </h2>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-zinc-300">
            Os agentes criam um álbum especial de Natal, com imagens sofisticadas e memoráveis para celebrar a data com
            uma versão extraordinária de você.
          </p>
          <ul className="mt-8 grid gap-3 text-sm text-zinc-200 sm:grid-cols-2">
            {['Cenários natalinos luxuosos', 'Ambientes aconchegantes', 'Decoração sofisticada', 'Retratos temáticos', 'Estética cinematográfica'].map(
              (item) => (
                <li key={item} className="flex items-center gap-3">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D] shadow-[0_0_10px_#E5484D]" />
                  {item}
                </li>
              ),
            )}
          </ul>
          <a
            href={ORDER_HREF}
            className="mt-10 inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#E5484D] to-[#DC2626] px-7 py-4 text-sm font-semibold tracking-wide text-white shadow-[0_14px_40px_-12px_rgba(229,72,77,0.8)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_50px_-10px_rgba(220,38,38,0.8)]"
          >
            CRIAR MEU ÁLBUM DE NATAL
          </a>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {CHRISTMAS_SHOTS.map((shot) => (
            <div
              key={shot.src}
              className={`overflow-hidden rounded-3xl border border-white/10 shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)] transition-all duration-500 hover:border-[#E5484D]/30 ${shot.className}`}
            >
              <img src={shot.src} alt={shot.alt} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

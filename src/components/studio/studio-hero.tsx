import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { ORDER_HREF, TRUST_ITEMS } from '@/lib/studio-content';

const EDITORIAL_SHOWCASE = [
  {
    src: '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp',
    alt: 'Frasco de sérum em direção de arte editorial criada no Clauthor Estúdio',
    tag: 'Produto',
    aspect: 'aspect-[4/5]',
  },
  {
    src: '/images/pets/pet-studio-1.jpg',
    alt: 'Retrato editorial de pet em estúdio criado com 1 clique no Clauthor Estúdio',
    tag: 'Álbum Pets',
    aspect: 'aspect-[4/5]',
  },
  {
    src: '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp',
    alt: 'Campanha cinematográfica de skincare criada no Clauthor Estúdio',
    tag: 'Campanha',
    aspect: 'aspect-[4/5]',
  },
  {
    src: '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp',
    alt: 'Embalagem preservada em cena de estúdio com iluminação natural',
    tag: 'Embalagem fiel',
    aspect: 'aspect-[4/5]',
  },
];

export function StudioHero() {
  return (
    <section id="topo" className="relative overflow-hidden border-b border-white/[0.06] pt-28 pb-20 sm:pt-36 lg:pt-40 lg:pb-28">
      {/* Subtle architectural top hairline light — zero neon clouds */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(255,255,255,0.055),transparent_70%)]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
        <div>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            Clauthor Estúdio
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08 }}
            className="mt-6 font-[family-name:var(--font-sora)] text-[2.5rem] font-semibold leading-[1.06] tracking-[-0.035em] text-[#F5F5F7] sm:text-[3.5rem] lg:text-[4rem]"
          >
            Uma foto.
            <span className="block text-zinc-500">Uma campanha inteira.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.16 }}
            className="mt-7 max-w-lg text-[15px] leading-[1.7] text-zinc-400 sm:text-base"
          >
            Envie seu produto, seu gato, seu cachorro ou um retrato. Nosso time criativo produz um álbum inteiro com
            luz de estúdio, direção de arte e preservação fiel de cada detalhe.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.24 }}
            className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <a
              href={ORDER_HREF}
              className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#070708] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-200 active:translate-y-0"
            >
              Criar meu álbum
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
            </a>
            <a
              href="#galeria"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/14 bg-white/[0.02] px-6 py-3.5 text-sm font-medium text-zinc-200 transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.06] hover:text-white"
            >
              Explorar galeria
              <ArrowUpRight className="h-4 w-4 opacity-60" aria-hidden="true" />
            </a>
          </motion.div>

          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.34 }}
            className="mt-12 grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-7 sm:grid-cols-3"
          >
            {TRUST_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label} className="flex items-center gap-2.5 text-[13px] font-medium text-zinc-300">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-300">
                    <Icon size={14} strokeWidth={1.4} />
                  </span>
                  {item.label}
                </li>
              );
            })}
          </motion.ul>
        </div>

        {/* Museum-grade editorial contact sheet — zero tilted stickers, zero pills blocking photos */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.16 }}
          className="grid grid-cols-2 gap-3.5 sm:gap-4"
        >
          <div className="flex flex-col gap-3.5 sm:gap-4">
            {[EDITORIAL_SHOWCASE[0], EDITORIAL_SHOWCASE[2]].map((shot) => (
              <figure
                key={shot.src}
                className={`group relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0E0E10] ${shot.aspect}`}
              >
                <img
                  src={shot.src}
                  alt={shot.alt}
                  loading="eager"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]"
                />
                <figcaption className="absolute bottom-3 left-3 rounded-full border border-white/15 bg-[#070708]/75 px-2.5 py-1 text-[11px] font-medium tracking-wide text-zinc-200 backdrop-blur-md">
                  {shot.tag}
                </figcaption>
              </figure>
            ))}
          </div>

          <div className="flex flex-col gap-3.5 pt-8 sm:gap-4 sm:pt-10">
            {[EDITORIAL_SHOWCASE[1], EDITORIAL_SHOWCASE[3]].map((shot) => (
              <figure
                key={shot.src}
                className={`group relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0E0E10] ${shot.aspect}`}
              >
                <img
                  src={shot.src}
                  alt={shot.alt}
                  loading="eager"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]"
                />
                <figcaption className="absolute bottom-3 left-3 rounded-full border border-white/15 bg-[#070708]/75 px-2.5 py-1 text-[11px] font-medium tracking-wide text-zinc-200 backdrop-blur-md">
                  {shot.tag}
                </figcaption>
              </figure>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

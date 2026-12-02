import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { TRUST_ITEMS } from '@/lib/studio-content';

const CHRISTMAS_SHOWCASE = [
  {
    src: '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp',
    alt: 'Produto em cenário natalino de estúdio criado no Clauthor Estúdio',
    tag: 'Produto · Natal',
  },
  {
    src: '/images/pets/pet-bengalas-neve-cachorro.jpg',
    alt: 'Cachorro em retrato natalino de estúdio com neve e bengalas',
    tag: 'Pet · Cachorro',
  },
  {
    src: '/images/pets/pet-bolas-natal-gato.jpg',
    alt: 'Gato em retrato natalino rodeado por enfeites dourados e vermelhos',
    tag: 'Pet · Gato',
  },
  {
    src: '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp',
    alt: 'Embalagem original preservada em campanha editorial de Natal',
    tag: 'Campanha · Natal',
  },
];

export function StudioHero() {
  return (
    <section id="topo" className="relative overflow-hidden border-b border-white/[0.06] pt-28 pb-20 sm:pt-36 lg:pt-40 lg:pb-28">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(255,255,255,0.055),transparent_70%)]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
        <div>
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            Edição Especial · Álbum de Natal
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.06 }}
            className="mt-6 font-[family-name:var(--font-sora)] text-[2.45rem] font-semibold leading-[1.06] tracking-[-0.035em] text-[#F5F5F7] sm:text-[3.4rem] lg:text-[3.9rem]"
          >
            Neste Natal, uma foto
            <span className="block text-zinc-500">vira um álbum de cinema.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className="mt-7 max-w-lg text-[15px] leading-[1.7] text-zinc-400 sm:text-base"
          >
            Envie uma foto simples do seu produto, da sua família ou do seu pet (gato ou cachorro). Nosso estúdio monta
            seu álbum completo de Natal preservando cada detalhe real.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.18 }}
            className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <Link
              href="/space?view=studio&album=natal"
              className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#070708] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-200 active:translate-y-0"
            >
              Criar meu álbum de Natal
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <a
              href="#galeria"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/14 bg-white/[0.02] px-6 py-3.5 text-sm font-medium text-zinc-200 transition-colors duration-200 hover:border-white/30 hover:bg-white/[0.06] hover:text-white"
            >
              Ver cenários prontos
              <ArrowUpRight className="h-4 w-4 opacity-60" aria-hidden="true" />
            </a>
          </motion.div>

          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.26 }}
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

        {/* Verified Christmas editorial showcase — Produtos + Pets (Gato & Cachorro) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.14 }}
          className="grid grid-cols-2 gap-3.5 sm:gap-4"
        >
          <div className="flex flex-col gap-3.5 sm:gap-4">
            {[CHRISTMAS_SHOWCASE[0], CHRISTMAS_SHOWCASE[2]].map((shot) => (
              <figure
                key={shot.src}
                className="group relative aspect-[4/5] overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0E0E10]"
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
            {[CHRISTMAS_SHOWCASE[1], CHRISTMAS_SHOWCASE[3]].map((shot) => (
              <figure
                key={shot.src}
                className="group relative aspect-[4/5] overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0E0E10]"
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

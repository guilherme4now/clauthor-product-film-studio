
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { STUDIO_STEPS } from '@/lib/studio-content';

export function StudioHowItWorks() {
  return (
    <section id="como-funciona" className="scroll-mt-20 px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E5484D]">Como funciona</p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl">
            Da foto ao álbum completo, em quatro etapas.
          </h2>
        </div>

        <div className="relative mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="pointer-events-none absolute left-[12%] right-[12%] top-12 hidden h-px bg-gradient-to-r from-transparent via-[#E5484D]/50 to-transparent lg:block" />
          {STUDIO_STEPS.map((step, index) => (
            <motion.article
              key={step.id}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, delay: index * 0.12 }}
              className="group relative rounded-3xl border border-white/10 bg-[#111]/70 p-7 backdrop-blur-xl transition-all duration-500 hover:-translate-y-1 hover:border-[#E5484D]/40 hover:shadow-[0_0_50px_-12px_rgba(229,72,77,0.45)]"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-gradient-to-br from-[#E5484D]/20 to-white/[0.02] text-white transition-transform duration-500 group-hover:scale-110">
                  <step.icon className="h-5 w-5 text-[#E5484D]" aria-hidden="true" />
                </span>
                <span className="font-[family-name:var(--font-sora)] text-sm font-semibold tracking-widest text-zinc-500">
                  ETAPA 0{index + 1}
                </span>
              </div>
              <h3 className="mt-7 font-[family-name:var(--font-sora)] text-xl font-semibold text-white">{step.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-300">{step.description}</p>
              {index < STUDIO_STEPS.length - 1 ? (
                <ArrowRight
                  className="absolute -right-4 top-12 hidden h-4 w-4 text-[#E5484D]/70 lg:block"
                  aria-hidden="true"
                />
              ) : null}
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

import { motion } from 'framer-motion';
import { STUDIO_STEPS } from '@/lib/studio-content';

export function StudioHowItWorks() {
  return (
    <section id="como-funciona" className="scroll-mt-20 border-t border-white/[0.06] px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            Processo
          </p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl lg:text-[2.75rem]">
            Da foto ao álbum completo, em quatro passos.
          </h2>
        </div>

        <div className="mt-14 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0B0B0D]">
          <div className="grid divide-y divide-white/[0.08] md:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {STUDIO_STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <motion.article
                  key={step.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.45, delay: index * 0.08 }}
                  className="flex flex-col justify-between p-7 sm:p-8"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-200">
                        <Icon size={17} strokeWidth={1.4} />
                      </span>
                      <span className="font-mono text-xs tracking-[0.2em] text-zinc-500">0{index + 1}</span>
                    </div>
                    <h3 className="mt-8 font-[family-name:var(--font-sora)] text-lg font-semibold text-white">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">{step.description}</p>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

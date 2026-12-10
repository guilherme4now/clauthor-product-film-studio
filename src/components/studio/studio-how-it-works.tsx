import { motion } from 'framer-motion';
import { IconContactSheet, IconDirectorMark, IconUploadTray } from '@/components/studio/studio-icons';
import { useI18n } from '@/lib/i18n/provider';

export function StudioHowItWorks() {
  const { locale } = useI18n();

  const copy =
    locale === 'en'
      ? {
          eyebrow: 'How it works',
          heading: 'From one photo to a complete studio album in three steps.',
          steps: [
            {
              id: 'upload',
              icon: IconUploadTray,
              title: 'Upload 1 simple photo',
              description: 'Straight from your phone: your product, portrait, couple, baby, or pet.',
            },
            {
              id: 'scenes',
              icon: IconDirectorMark,
              title: 'Pick your favorite scenes',
              description: 'Choose any album — art direction, studio lighting, and framing are already dialed in.',
            },
            {
              id: 'deliver',
              icon: IconContactSheet,
              title: 'Download ready to post',
              description: 'Get high-definition images for Reels 9:16, Stories, and Feed with true fidelity.',
            },
          ],
        }
      : locale === 'es'
        ? {
            eyebrow: 'Cómo funciona',
            heading: 'De una foto a tu álbum de estudio en tres pasos.',
            steps: [
              {
                id: 'upload',
                icon: IconUploadTray,
                title: 'Sube 1 foto simple',
                description: 'Directo desde tu móvil: tu producto, retrato, pareja, bebé o mascota.',
              },
              {
                id: 'scenes',
                icon: IconDirectorMark,
                title: 'Elige tus escenas favoritas',
                description: 'Selecciona cualquier álbum: dirección de arte, luz de estudio y encuadre ya listos.',
              },
              {
                id: 'deliver',
                icon: IconContactSheet,
                title: 'Descarga listo para publicar',
                description: 'Recibe tu álbum en alta definición para Reels 9:16, Stories y Feed con total fidelidad.',
              },
            ],
          }
        : {
            eyebrow: 'Como funciona',
            heading: 'Da sua foto ao álbum de estúdio em três passos.',
            steps: [
              {
                id: 'upload',
                icon: IconUploadTray,
                title: 'Envie 1 foto simples',
                description: 'Pode ser do celular mesmo: seu produto, retrato, casal, bebê ou pet.',
              },
              {
                id: 'scenes',
                icon: IconDirectorMark,
                title: 'Escolha seus cenários favoritos',
                description: 'Selecione o álbum ideal — direção de arte, luz de estúdio e enquadramento já prontos.',
              },
              {
                id: 'deliver',
                icon: IconContactSheet,
                title: 'Baixe pronto para publicar',
                description: 'Receba seu álbum em alta definição para Reels 9:16, Stories e Feed preservando cada detalhe.',
              },
            ],
          };

  return (
    <section id="como-funciona" className="scroll-mt-20 border-t border-white/[0.06] px-5 py-20 sm:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-xl">
          <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            {copy.eyebrow}
          </p>
          <h2 className="mt-3.5 font-[family-name:var(--font-sora)] text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] text-[#F5F5F7] sm:text-3xl lg:text-[2.35rem]">
            {copy.heading}
          </h2>
        </div>

        <div className="mt-11 overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0E0E11]">
          <div className="grid divide-y divide-white/[0.08] md:grid-cols-3 md:divide-x md:divide-y-0">
            {copy.steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <motion.article
                  key={step.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col justify-between p-7 sm:p-8"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-200">
                        <Icon size={17} strokeWidth={1.4} />
                      </span>
                      <span className="font-mono text-xs tracking-[0.16em] text-zinc-500">0{index + 1}</span>
                    </div>
                    <h3 className="mt-7 font-[family-name:var(--font-sora)] text-base font-semibold text-white sm:text-lg">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-400">{step.description}</p>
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

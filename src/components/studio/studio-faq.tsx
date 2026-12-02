import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { FAQ_ITEMS } from '@/lib/studio-content';

export function StudioFaq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t border-white/[0.06] px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.9fr_1.4fr] lg:gap-20">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            Dúvidas
          </p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-[#F5F5F7] sm:text-4xl">
            Perguntas frequentes
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-zinc-400">
            Respostas diretas sobre referência, fidelidade visual e entrega digital.
          </p>
        </div>

        <Accordion type="single" collapsible className="w-full border-t border-white/[0.08]">
          {FAQ_ITEMS.map((item) => (
            <AccordionItem
              key={item.id}
              value={item.id}
              className="border-white/[0.08] transition-colors duration-200"
            >
              <AccordionTrigger className="py-5 text-left font-[family-name:var(--font-sora)] text-[15px] font-medium text-white hover:no-underline sm:text-base">
                {item.question}
              </AccordionTrigger>
              <AccordionContent className="pb-6 text-sm leading-relaxed text-zinc-400 sm:text-[15px]">
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}


import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { FAQ_ITEMS } from '@/lib/studio-content';

export function StudioFaq() {
  return (
    <section id="faq" className="scroll-mt-20 px-5 py-24 sm:px-8 lg:py-32">
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E5484D]">FAQ</p>
          <h2 className="mt-4 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl">
            Perguntas frequentes
          </h2>
          <p className="mt-5 text-base leading-relaxed text-zinc-300">
            Respostas claras e honestas sobre o processo. Se a sua dúvida não estiver aqui, fale com a nossa equipe.
          </p>
        </div>

        <Accordion type="single" collapsible className="w-full">
          {FAQ_ITEMS.map((item) => (
            <AccordionItem
              key={item.id}
              value={item.id}
              className="border-white/10 px-1 transition-colors duration-300 data-[state=open]:bg-white/[0.03]"
            >
              <AccordionTrigger className="py-5 text-left font-[family-name:var(--font-sora)] text-base font-medium text-white hover:no-underline sm:text-lg">
                {item.question}
              </AccordionTrigger>
              <AccordionContent className="pb-6 text-sm leading-relaxed text-zinc-300 sm:text-base">
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

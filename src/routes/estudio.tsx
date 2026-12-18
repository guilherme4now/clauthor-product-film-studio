import { createFileRoute } from "@tanstack/react-router";
import { ClayReveal, ClayScrollProgress } from "@/components/landing/clay-motion";
import { StudioNavbar } from "@/components/studio/studio-navbar";
import { StudioHero } from "@/components/studio/studio-hero";
import { StudioGallery } from "@/components/studio/studio-gallery";
import { StudioIdentity } from "@/components/studio/studio-identity";
import { StudioHowItWorks } from "@/components/studio/studio-how-it-works";
import { StudioPricing } from "@/components/studio/studio-pricing";
import { StudioFaq } from "@/components/studio/studio-faq";
import { StudioFinalCta } from "@/components/studio/studio-final-cta";
import { StudioFooter } from "@/components/studio/studio-footer";
import { buildSimpleHead } from "@/lib/i18n/seo";
import { useSearchParams } from "@/lib/next-compat/navigation";
import { readStudioSurfaceScope } from "@/lib/studio/studio-surface";

export const Route = createFileRoute("/estudio")({
  head: () =>
    buildSimpleHead(
      "Clauthor Estúdio | Sem Prompt: 1 Foto Vira 15 Postagens Prontas",
      "Esqueça prompts complicados. Envie 1 foto do seu produto, retrato, casal, bebê ou pet e receba 15 postagens prontas de estúdio em minutos.",
    ),
  component: EstudioPage,
});

export function EstudioPage() {
  const scope = readStudioSurfaceScope(useSearchParams());
  return (
    <main className="public-site is-clay min-h-screen scroll-smooth bg-[#FAF9F6] text-[#111111] antialiased">
      <ClayScrollProgress />
      <StudioNavbar />
      {scope === 'general' && <nav aria-label="Álbuns por segmento" className="mx-auto flex max-w-7xl flex-wrap justify-center gap-2 px-4 pt-4 text-sm">
        {([['pet','Pet'],['bebe','Bebê'],['produto','Produto'],['casal','Casal'],['familia','Família']] as const).map(([slug,label]) => <a key={slug} className="inline-flex min-h-11 items-center rounded-full border border-[#E7E5DF] bg-white px-4 font-medium hover:border-black focus-visible:outline-2" href={'/album/' + slug}>{label}</a>)}
      </nav>}
      <StudioHero key={scope} scope={scope} />
      <StudioGallery key={scope} scope={scope} />
      <div className="rounded-t-[36px] bg-[#07070A] text-[#F5F5F7]">
        <ClayReveal y={32}>
          <StudioIdentity />
        </ClayReveal>
        <ClayReveal y={32}>
          <StudioHowItWorks />
        </ClayReveal>
        <ClayReveal y={32}>
          <StudioPricing />
        </ClayReveal>
        <ClayReveal y={32}>
          <StudioFaq />
        </ClayReveal>
        <ClayReveal y={28}>
          <StudioFinalCta />
        </ClayReveal>
        <StudioFooter />
      </div>
    </main>
  );
}

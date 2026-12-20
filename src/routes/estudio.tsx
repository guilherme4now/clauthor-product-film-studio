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
import { readPublicStudioSurfaceScope } from "@/lib/studio/studio-surface";

export const Route = createFileRoute("/estudio")({
  head: () =>
    buildSimpleHead(
      "Clauthor Estúdio | Sem Prompt: 1 Foto Vira 15 Postagens Prontas",
      "Esqueça prompts complicados. Envie 1 foto do seu produto, retrato, casal, bebê ou pet e receba 15 postagens prontas de estúdio em minutos.",
    ),
  component: EstudioPage,
});

export function EstudioPage({ albumSlug }: { albumSlug?: string } = {}) {
  const scope = readPublicStudioSurfaceScope(useSearchParams());
  return (
    <main className="public-site is-clay album-public-surface min-h-screen scroll-smooth bg-[#FAF9F6] text-[#111111] antialiased">
      <ClayScrollProgress />
      <StudioNavbar />
      <StudioHero key={albumSlug ?? scope} scope={scope} albumSlug={albumSlug} />
      <StudioGallery key={albumSlug ?? scope} scope={scope} albumSlug={albumSlug} />
      <div className="rounded-t-[36px] bg-[#07070A] text-[#F5F5F7]">
        <ClayReveal y={32}>
          <StudioIdentity key={albumSlug ?? scope} albumSlug={albumSlug} />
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



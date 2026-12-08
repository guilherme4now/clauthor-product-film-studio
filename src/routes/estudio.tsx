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

export const Route = createFileRoute("/estudio")({
  head: () =>
    buildSimpleHead(
      "Clauthor Estúdio | Álbum de Natal com 1 Foto",
      "Transforme 1 foto do seu produto, pet, bebê, homem ou mulher em um álbum de Natal com 15 fotos em alta qualidade.",
    ),
  component: EstudioPage,
});

function EstudioPage() {
  return (
    <main className="studio-page min-h-screen scroll-smooth antialiased">
      <ClayScrollProgress />
      <StudioNavbar />
      <StudioHero />
      <ClayReveal y={28}>
        <StudioGallery />
      </ClayReveal>
      <ClayReveal y={28}>
        <StudioIdentity />
      </ClayReveal>
      <ClayReveal y={28}>
        <StudioHowItWorks />
      </ClayReveal>
      <ClayReveal y={28}>
        <StudioPricing />
      </ClayReveal>
      <ClayReveal y={28}>
        <StudioFaq />
      </ClayReveal>
      <ClayReveal y={24}>
        <StudioFinalCta />
      </ClayReveal>
      <StudioFooter />
    </main>
  );
}

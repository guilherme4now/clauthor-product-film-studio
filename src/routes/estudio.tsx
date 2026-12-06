import { lazy, Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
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

const StudioCreator = lazy(() =>
  import("@/components/studio/studio-creator").then((m) => ({ default: m.StudioCreator })),
);

export const Route = createFileRoute("/estudio")({
  head: () =>
    buildSimpleHead(
      "Clauthor Estúdio | Álbum de Natal com 1 Foto",
      "Transforme 1 foto do seu produto, da sua família ou do seu pet em um álbum de Natal com acabamento de estúdio e fidelidade real.",
    ),
  component: EstudioPage,
});

function EstudioPage() {
  return (
    <main className="studio-page min-h-screen scroll-smooth antialiased">
      <StudioNavbar />
      <StudioHero />
      <Suspense fallback={<div id="criar" className="min-h-[480px]" />}>
        <StudioCreator />
      </Suspense>
      <StudioGallery />
      <StudioIdentity />
      <StudioHowItWorks />
      <StudioPricing />
      <StudioFaq />
      <StudioFinalCta />
      <StudioFooter />
    </main>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { StudioNavbar } from "@/components/studio/studio-navbar";
import { StudioHero } from "@/components/studio/studio-hero";
import { StudioCreator } from "@/components/studio/studio-creator";
import { StudioOrchestration } from "@/components/studio/studio-orchestration";
import { StudioGallery } from "@/components/studio/studio-gallery";
import { StudioIdentity } from "@/components/studio/studio-identity";
import { StudioHowItWorks } from "@/components/studio/studio-how-it-works";
import { StudioPricing } from "@/components/studio/studio-pricing";
import { StudioChristmas } from "@/components/studio/studio-christmas";
import { StudioFaq } from "@/components/studio/studio-faq";
import { StudioFinalCta } from "@/components/studio/studio-final-cta";
import { StudioFooter } from "@/components/studio/studio-footer";
import { buildSimpleHead } from "@/lib/i18n/seo";

export const Route = createFileRoute("/estudio")({
  head: () =>
    buildSimpleHead(
      "Clauthor Studio | Pré-lançamento",
      "Conheça a demonstração do Clauthor Studio. Checkout Stripe e geração real de imagens ainda não estão ativados.",
    ),
  component: EstudioPage,
});

function EstudioPage() {
  return (
    <main className="studio-page min-h-screen scroll-smooth antialiased">
      <div role="status" className="studio-prelaunch-banner">
        <strong>Pré-lançamento:</strong>{" "}
        <span className="studio-prelaunch-full">
          o checkout Stripe e a geração real de imagens ainda não estão ativados. Esta página é demonstrativa; não há cobrança nem
          entrega de campanhas reais.
        </span>
        <span className="studio-prelaunch-short">demonstração, sem cobrança.</span>
      </div>
      <StudioNavbar />
      <StudioHero />
      <StudioCreator />
      <StudioOrchestration />
      <StudioGallery />
      <StudioIdentity />
      <StudioHowItWorks />
      <StudioPricing />
      <StudioChristmas />
      <StudioFaq />
      <StudioFinalCta />
      <StudioFooter />
    </main>
  );
}

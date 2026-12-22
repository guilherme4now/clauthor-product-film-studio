import { createFileRoute, redirect } from "@tanstack/react-router";
import { getModuleVisibility } from '@/lib/space/module-visibility.functions';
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
import { isChristmasText, readStudioSurfaceScope } from "@/lib/studio/studio-surface";

export const Route = createFileRoute("/estudio")({
  beforeLoad: async () => {
    const visible = await getModuleVisibility().then((flags) => flags['studio']).catch(() => false);
    if (!visible) throw redirect({ href: '/space?view=home' });
  },
  head: () =>
    buildSimpleHead(
      "Clauthor Estúdio | Sem Prompt: 1 Foto Vira 15 Postagens Prontas",
      "Esqueça prompts complicados. Envie 1 foto do seu produto, retrato, casal, bebê ou pet e receba 15 postagens prontas de estúdio em minutos.",
    ),
  component: EstudioPage,
});

export function EstudioPage({ albumSlug }: { albumSlug?: string } = {}) {
  const search = useSearchParams();
  const scope = albumSlug ? (isChristmasText(albumSlug) ? "christmas" : "general") : readStudioSurfaceScope(search);
  return (
    <main className="public-site is-clay min-h-screen scroll-smooth bg-[#07070A] text-[#F5F5F7] antialiased">
      <ClayScrollProgress />
      <StudioNavbar />
      <StudioHero key={albumSlug || scope} scope={scope} albumSlug={albumSlug} />
      <StudioGallery key={albumSlug || scope} scope={scope} albumSlug={albumSlug} />
      {albumSlug === "pets-natal" ? <StudioFooter /> : <div className="border-t border-white/[0.08] bg-[#07070A] text-[#F5F5F7]">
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
      </div>}
    </main>
  );
}

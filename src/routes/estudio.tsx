import { lazy, Suspense, useState } from "react";
import { getPublicAlbumCampaign } from "@/lib/studio/public-album-route";
import { PostAlbumOfferModal } from "@/components/space/post-album-offer-modal";
const AlbumPanel = lazy(async () => {
  await import("@/styles/workspace.css");
  const m = await import("@/components/studio/seasonal-studio-panel");
  return { default: m.SeasonalStudioPanel };
});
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
  const campaignHref = albumSlug ? `/album/${encodeURIComponent(albumSlug)}` : undefined;
  const campaign = albumSlug ? getPublicAlbumCampaign(albumSlug) : undefined;
  const scope = albumSlug ? campaign?.scope ?? (isChristmasText(albumSlug) ? "christmas" : "general") : readStudioSurfaceScope(search);
  const [checkout, setCheckout] = useState<{albumId: string; sessionId: string; title: string} | null>(null);
  if (albumSlug && search.get("etapa") === "album") return (
    <main className="min-h-screen bg-[#07070A] text-white"><StudioNavbar campaignHref={campaignHref} order /><div className="mx-auto max-w-5xl px-4 pb-12 pt-28"><h1 className="mb-4 text-2xl font-semibold">{campaign?.title ?? "Seu álbum de estúdio"}</h1><Suspense fallback={<p role="status">Recuperando seu álbum…</p>}><AlbumPanel key={albumSlug} publicAlbumSlug={albumSlug} initialAlbumId={search.get("album")} onBackHome={() => window.location.assign(`/album/${encodeURIComponent(albumSlug)}`)} onOpenAlbumOffer={setCheckout} /></Suspense></div><PostAlbumOfferModal open={Boolean(checkout)} albumId={checkout?.albumId ?? ""} sessionId={checkout?.sessionId} albumTitle={checkout?.title} onClose={() => setCheckout(null)} singleAlbumOnly onPixApproved={() => { window.dispatchEvent(new CustomEvent("clauthor:credits-updated")); window.dispatchEvent(new CustomEvent("clauthor:pix-album-approved", {detail: checkout})); setCheckout(null); }} /><StudioFooter campaignHref={campaignHref} order /></main>
  );
  return (
    <main className="public-site is-clay min-h-screen scroll-smooth bg-[#07070A] text-[#F5F5F7] antialiased">
      <ClayScrollProgress />
      <StudioNavbar campaignHref={campaignHref} />
      <StudioHero key={albumSlug || scope} scope={scope} albumSlug={albumSlug} />
      <StudioGallery key={albumSlug || scope} scope={scope} albumSlug={albumSlug} />
      {albumSlug ? <StudioFooter campaignHref={campaignHref} /> : <div className="border-t border-white/[0.08] bg-[#07070A] text-[#F5F5F7]">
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

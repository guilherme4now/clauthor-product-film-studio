import { createFileRoute } from "@tanstack/react-router";
import { InfluencerIaPage } from "@/components/landing/influencer-ia-page";
import { buildSimpleHead } from "@/lib/i18n/seo";

export const Route = createFileRoute("/time-de-influencer-ia")({
  head: () =>
    buildSimpleHead(
      "Time de Influencer IA | Clauthor",
      "Crie uma influencer virtual para sua marca e transforme seu produto em vídeos para TikTok e Instagram. Confira os planos e créditos disponíveis.",
    ),
  component: InfluencerIaPage,
});

import { createFileRoute, redirect } from "@tanstack/react-router";
import { getModuleVisibility } from '@/lib/space/module-visibility.functions';
import { InfluencerIaPage } from "@/components/landing/influencer-ia-page";
import { buildSimpleHead } from "@/lib/i18n/seo";

export const Route = createFileRoute("/time-de-influencer-ia")({
  beforeLoad: async () => {
    const visible = await getModuleVisibility().then((flags) => flags['influencer']).catch(() => false);
    if (!visible) throw redirect({ href: '/space?view=home' });
  },
  head: () =>
    buildSimpleHead(
      "Time de Influencer IA | Clauthor",
      "Crie uma influencer virtual para sua marca e transforme seu produto em vídeos para TikTok e Instagram. Confira os planos e créditos disponíveis.",
    ),
  component: InfluencerIaPage,
});

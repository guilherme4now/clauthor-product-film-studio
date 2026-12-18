import { createFileRoute, notFound } from '@tanstack/react-router';
import { StudioCampaignPage } from '@/components/studio/studio-campaign-page';
import { getStudioCampaign } from '@/lib/studio/studio-campaigns';
import { buildSimpleHead } from '@/lib/i18n/seo';

export const Route = createFileRoute('/album/$campanha')({
  loader: ({ params }) => {
    const config = getStudioCampaign(params.campanha);
    if (!config) throw notFound();
    return config;
  },
  head: ({ params, loaderData }) => {
    if (!loaderData) return buildSimpleHead('Álbuns | Clauthor', 'Álbuns de estúdio Clauthor.');
    const url = `https://clauthor.com/album/${params.campanha}`;
    const head = buildSimpleHead(`${loaderData.label} | ${loaderData.title} Clauthor`, loaderData.description);
    return { ...head, links: [{ rel: 'canonical', href: url }], meta: [...head.meta, { property: 'og:url', content: url }] };
  },
  component: CampaignRoute,
});
function CampaignRoute() {
  const { campanha } = Route.useParams();
  return <StudioCampaignPage key={campanha} slug={campanha} />;
}

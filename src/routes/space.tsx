import { createFileRoute } from "@tanstack/react-router";
import SpacePage from "@/components/pages/space-page";
import { buildSimpleHead } from "@/lib/i18n/seo";

// Signed-in page: the session lives in the browser, so it renders client-side and checks access on load.
export const Route = createFileRoute("/space")({
  ssr: false,
  head: () => ({
    ...buildSimpleHead("Workspace | ClAuthor", "Seu espaço de trabalho com times de agentes de IA."),
    meta: [...buildSimpleHead("Workspace | ClAuthor", "Seu espaço de trabalho com times de agentes de IA.").meta, { name: "robots", content: "noindex" }],
  }),
  component: SpacePage,
});

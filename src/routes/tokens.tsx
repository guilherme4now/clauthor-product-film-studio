import { createFileRoute } from "@tanstack/react-router";
import TokensPage from "@/components/pages/tokens-page";
import { buildSimpleHead } from "@/lib/i18n/seo";

// Signed-in page: the session lives in the browser, so it renders client-side and checks access on load.
export const Route = createFileRoute("/tokens")({
  ssr: false,
  head: () => ({
    ...buildSimpleHead("Tokens de acesso | ClAuthor", "Gerencie os tokens de acesso para conectar o ClAuthor a assistentes externos."),
    meta: [...buildSimpleHead("Tokens de acesso | ClAuthor", "Gerencie os tokens de acesso para conectar o ClAuthor a assistentes externos.").meta, { name: "robots", content: "noindex" }],
  }),
  component: TokensPage,
});

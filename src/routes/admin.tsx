import { createFileRoute } from "@tanstack/react-router";
import AdminPage from "@/components/pages/admin-page";
import { buildSimpleHead } from "@/lib/i18n/seo";

// Signed-in page: the session lives in the browser, so it renders client-side and checks access on load.
export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    ...buildSimpleHead("Painel administrativo | Clauthor", "Gestão de contas, agentes, times, tokens e integrações do Clauthor."),
    meta: [...buildSimpleHead("Painel administrativo | Clauthor", "Gestão de contas, agentes, times, tokens e integrações do Clauthor.").meta, { name: "robots", content: "noindex" }],
  }),
  component: AdminPage,
});

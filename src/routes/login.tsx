import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/pages/public-pages";
import { IMPORTED_SITE_TEMPLATES } from "@/lib/templates/imported-site-templates";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/login")({
  head: () => publicPageHead("pt-BR", "login"),
  validateSearch: (search:Record<string,unknown>)=>({modelo:IMPORTED_SITE_TEMPLATES.some(t=>t.id===search.modelo)?String(search.modelo):undefined}),
  component: function LoginRoute(){const {modelo}=Route.useSearch();return <LoginPage redirectTo={modelo?"/templates?modelo="+encodeURIComponent(modelo):undefined}/>;},
});

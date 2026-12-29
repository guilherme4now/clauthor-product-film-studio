import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/pages/public-pages";
import { IMPORTED_SITE_TEMPLATES } from "@/lib/templates/imported-site-templates";
import { validCustomProjectId } from "@/lib/templates/custom-site-project";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/login")({
  head: () => publicPageHead("pt-BR", "login"),
  validateSearch: (search:Record<string,unknown>)=>({reset:search.reset===1||search.reset==='1'?'1':undefined,modelo:IMPORTED_SITE_TEMPLATES.some(t=>t.id===search.modelo)?String(search.modelo):undefined,projeto:validCustomProjectId(search.projeto)?search.projeto:undefined,etapa:search.etapa==='ia'?'ia':undefined}),
  component: function LoginRoute(){const {modelo,projeto,etapa}=Route.useSearch();return <LoginPage redirectTo={modelo?"/templates?modelo="+encodeURIComponent(modelo)+(projeto?"&projeto="+encodeURIComponent(projeto):"")+(etapa?"&etapa=ia":""):undefined}/>;},
});

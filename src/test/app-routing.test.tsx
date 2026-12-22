import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  const routes = [
    ["/", "/"], ["/app", "/app"], ["/space", "/space"], ["/estudio", "/estudio"],
    ["/album/pet", "/album/$slug"], ["/album/casal", "/album/$slug"], ["/album/produto", "/album/$slug"],
    ["/solucoes", "/solucoes"], ["/propostas", "/propostas"], ["/login", "/login"],
    ["/templates", "/templates"], ["/agentes", "/agentes"], ["/crm", "/crm"],
    ["/repositorios", "/repositorios"], ["/integracoes", "/integracoes"], ["/contexto", "/contexto"],
    ["/admin", "/admin"], ["/politica-privacidade", "/politica-privacidade"], ["/termos-uso", "/termos-uso"],
    ["/en/estudio", "/$lang/estudio"], ["/es/estudio", "/$lang/estudio"],
    ["/time-de-influencer-ia", "/time-de-influencer-ia"], ["/time-venda-de-fim-de-ano", "/time-venda-de-fim-de-ano"],
  ];
  it.each(routes)("matches %s to %s", (path, routeId) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes(path).at(-1)?.routeId).toBe(routeId);
  });
});

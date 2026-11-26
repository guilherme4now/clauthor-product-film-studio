import { createFileRoute } from "@tanstack/react-router";
import { YearEndSalesPage } from "@/components/landing/year-end-sales-page";
import { buildSimpleHead } from "@/lib/i18n/seo";

export const Route = createFileRoute("/time-venda-de-fim-de-ano")({
  head: () =>
    buildSimpleHead(
      "Time Venda de Fim de Ano | Clauthor",
      "Um time de agentes de IA para criar ofertas, mensagens de WhatsApp, reativação de clientes e campanhas de vendas para Black Friday, Natal e Ano Novo.",
    ),
  component: YearEndSalesPage,
});

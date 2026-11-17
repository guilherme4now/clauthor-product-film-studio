import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/pages/public-pages";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/politica-privacidade")({
  head: () => publicPageHead("pt-BR", "privacy"),
  component: () => <LegalPage kind="privacy" />,
});

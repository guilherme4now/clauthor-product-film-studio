import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/pages/public-pages";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/termos-uso")({
  head: () => publicPageHead("pt-BR", "terms"),
  component: () => <LegalPage kind="terms" />,
});

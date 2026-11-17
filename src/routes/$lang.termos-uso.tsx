import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/pages/public-pages";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/$lang/termos-uso")({
  head: ({ params }) => publicPageHead(params.lang === "en" ? "en" : "es", "terms"),
  component: () => <LegalPage kind="terms" />,
});

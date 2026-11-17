import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/pages/public-pages";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/$lang/")({
  head: ({ params }) => publicPageHead(params.lang === "en" ? "en" : "es", "home"),
  component: HomePage,
});

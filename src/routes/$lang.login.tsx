import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/pages/public-pages";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/$lang/login")({
  head: ({ params }) => publicPageHead(params.lang === "en" ? "en" : "es", "login"),
  component: LoginPage,
});

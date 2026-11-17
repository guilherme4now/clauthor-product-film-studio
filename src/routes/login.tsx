import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/pages/public-pages";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/login")({
  head: () => publicPageHead("pt-BR", "login"),
  component: LoginPage,
});

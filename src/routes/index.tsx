import { createFileRoute } from "@tanstack/react-router";
import { DirectAppEntry } from "@/components/pages/direct-app-entry";
import { publicPageHead } from "@/lib/i18n/route-head";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => publicPageHead("pt-BR", "home"),
  component: () => <DirectAppEntry redirectTo="/" />,
});

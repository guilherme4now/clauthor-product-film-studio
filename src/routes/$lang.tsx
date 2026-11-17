import { Outlet, createFileRoute, notFound } from "@tanstack/react-router";

/** /en/... and /es/... versions of the public pages. */
export const Route = createFileRoute("/$lang")({
  beforeLoad: ({ params }) => {
    if (params.lang !== "en" && params.lang !== "es") throw notFound();
  },
  component: () => <Outlet />,
});

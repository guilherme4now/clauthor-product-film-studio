import { createFileRoute } from "@tanstack/react-router";
import { LOCALES, LOCALE_META, PUBLIC_PATHS, localizedPath } from "@/lib/i18n/config";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const origin = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/+$/, "") || new URL(request.url).origin;
        const urls = PUBLIC_PATHS.flatMap((path) =>
          LOCALES.map((locale) => {
            const alternates = LOCALES.map(
              (alt) =>
                `<xhtml:link rel="alternate" hreflang="${LOCALE_META[alt].htmlLang}" href="${origin}${localizedPath(alt, path)}"/>`,
            ).join("");
            return `<url><loc>${origin}${localizedPath(locale, path)}</loc>${alternates}</url>`;
          }),
        );
        const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join("")}</urlset>`;
        return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8" } });
      },
    },
  },
});

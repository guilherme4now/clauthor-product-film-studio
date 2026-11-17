import { LOCALES, LOCALE_META, SITE_URL, localizedPath, type Locale } from './config';

function absolute(path: string): string {
  return SITE_URL ? `${SITE_URL.replace(/\/+$/, '')}${path}` : path;
}

/** Route head() payload with title, description, Open Graph and hreflang alternates for a public page. */
export function buildPublicHead({
  locale,
  path,
  title,
  description,
}: {
  locale: Locale;
  path: string;
  title: string;
  description: string;
}) {
  const canonical = absolute(localizedPath(locale, path));
  const links: Array<{ rel: string; href: string; hrefLang?: string }> = [{ rel: 'canonical', href: canonical }];
  for (const item of LOCALES) {
    links.push({ rel: 'alternate', hrefLang: LOCALE_META[item].htmlLang, href: absolute(localizedPath(item, path)) });
  }
  links.push({ rel: 'alternate', hrefLang: 'x-default', href: absolute(localizedPath('pt-BR', path)) });

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
      { property: 'og:site_name', content: 'clauthor' },
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: LOCALE_META[locale].ogLocale },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
    ],
    links,
  };
}

/** head() payload for pages that are not localized. */
export function buildSimpleHead(title: string, description: string) {
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  };
}

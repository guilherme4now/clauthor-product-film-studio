import { DEFAULT_LOCALE, type Locale } from './config';

/** Resolves the page language from the URL: /en/... and /es/... are localized, everything else is pt-BR. */
export function localeFromPathname(pathname: string): Locale {
  const match = pathname.match(/^\/(en|es)(\/|$)/);
  if (!match) return DEFAULT_LOCALE;
  return match[1] === 'en' ? 'en' : 'es';
}

export const LOCALES = ['pt-BR', 'en', 'es'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'pt-BR';

export const LOCALE_COOKIE = 'clauthor_locale';
export const LOCALE_HEADER = 'x-clauthor-locale';

export const LOCALE_META: Record<Locale, { htmlLang: string; ogLocale: string; prefix: string; short: string }> = {
  'pt-BR': { htmlLang: 'pt-BR', ogLocale: 'pt_BR', prefix: '', short: 'PT' },
  en: { htmlLang: 'en', ogLocale: 'en_US', prefix: '/en', short: 'EN' },
  es: { htmlLang: 'es', ogLocale: 'es_ES', prefix: '/es', short: 'ES' },
};

export const PUBLIC_PATHS = ['/', '/estudio', '/login', '/termos-uso', '/politica-privacidade'] as const;

export function isLocale(value: string | null | undefined): value is Locale {
  return value !== null && value !== undefined && (LOCALES as readonly string[]).includes(value);
}

export function isPublicPath(path: string): boolean {
  return (PUBLIC_PATHS as readonly string[]).includes(path);
}

export function localizedPath(locale: Locale, path: string): string {
  const prefix = LOCALE_META[locale].prefix;
  if (!prefix) return path;
  return path === '/' ? prefix : `${prefix}${path}`;
}

export function pathWithoutLocale(pathname: string): string {
  const match = pathname.match(/^\/(en|es)(\/.*)?$/);
  if (!match) return pathname;
  return match[2] ?? '/';
}

export const SITE_URL = import.meta.env.VITE_SITE_URL ?? '';

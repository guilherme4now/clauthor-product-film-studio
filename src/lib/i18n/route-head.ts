import { getMessages } from './messages';
import { buildPublicHead } from './seo';
import type { Locale } from './config';

export type PublicPageKey = 'home' | 'login' | 'terms' | 'privacy';

const PATHS: Record<PublicPageKey, string> = {
  home: '/',
  login: '/login',
  terms: '/termos-uso',
  privacy: '/politica-privacidade',
};

/** head() for a localized public page, using the page's translated title and description. */
export function publicPageHead(locale: Locale, page: PublicPageKey) {
  const meta = getMessages(locale).meta as Record<string, { title: string; description: string } | undefined>;
  const entry = meta[page] ?? meta.home!;
  return buildPublicHead({ locale, path: PATHS[page], title: entry.title, description: entry.description });
}

// Pricing for verified, dedicated test identities. Never rely on a client-provided email.
export const STANDARD_ALBUM_TEST_EMAILS = ['demo1@clauthor.com', 'demo2@clauthor.com', 'demo3@clauthor.com'] as const;
export const ALBUM_TEST_EMAILS = ['demo@clauthor.com', ...STANDARD_ALBUM_TEST_EMAILS] as const;

export function isStandardAlbumTestEmail(email?: string | null): boolean {
  return STANDARD_ALBUM_TEST_EMAILS.some(testEmail => testEmail === email?.trim().toLowerCase());
}
export const DEFAULT_ALBUM_TEST_PRICING = { enabled: true, priceBrl: 1 } as const;

export type AlbumTestPricing = { enabled: boolean; priceBrl: number };
export function normalizeAlbumTestPricing(value?: Partial<AlbumTestPricing> | null): AlbumTestPricing {
  if (!value) return { ...DEFAULT_ALBUM_TEST_PRICING };
  const price = value.priceBrl;
  return { enabled: value.enabled === true, priceBrl: typeof price === 'number' && Number.isFinite(price) && price >= 1 && price <= 50_000 ? Math.round(price * 100) / 100 : 1 };
}
export function isAlbumTestCustomer(user?: { email?: string | null; email_confirmed_at?: string | null } | null): boolean {
  return Boolean(user?.email_confirmed_at && ALBUM_TEST_EMAILS.some(email => email === user.email?.trim().toLowerCase()));
}
export function selectAlbumPrice<T extends { priceBrl: number; installmentsCount: number }>(offer: T, settings: AlbumTestPricing, user?: { email?: string | null; email_confirmed_at?: string | null } | null): T {
  if (!settings.enabled || !isAlbumTestCustomer(user)) return offer;
  return { ...offer, priceBrl: settings.priceBrl, installmentsCount: 1 };
}
export function matchesDisplayedAlbumPrice(amount: number, posts: number, expectedCents?: number, expectedPosts?: number): boolean {
  // Older clients remain compatible. New checkout UI always provides both fields.
  return (expectedCents === undefined || (Number.isSafeInteger(expectedCents) && expectedCents === Math.round(amount * 100))) &&
    (expectedPosts === undefined || (Number.isSafeInteger(expectedPosts) && expectedPosts === posts));
}

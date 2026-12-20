// Mirror the current web display rule; this is a read-only display, not a grant or debit.
export const TOKENS_PER_ALBUM_PHOTO = 50_000;
export type ProfileCreditFields = {
  tokens_limit: number | null;
  tokens_used: number | null;
  tokens_reserved: number | null;
};
export function getRemainingPhotos(row: ProfileCreditFields): number | null {
  const { tokens_limit: limit, tokens_used: used, tokens_reserved: reserved } = row;
  if (limit === null || used === null) return null;
  if (![limit, used, reserved ?? 0].every(value => Number.isSafeInteger(value) && value >= 0)) return null;
  return Math.floor(Math.max(0, limit - used - (reserved ?? 0)) / TOKENS_PER_ALBUM_PHOTO);
}

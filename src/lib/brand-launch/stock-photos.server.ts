/**
 * Optional public stock-photography adapter for professional Brand Launch websites.
 * Uses official Pexels or Unsplash APIs ONLY when the user configures a server secret
 * (`PEXELS_API_KEY` or `UNSPLASH_ACCESS_KEY` — never exposed to browser code).
 * Never scrapes or invents broken image URLs.
 */

export type EditorialPhoto = {
  url: string;
  alt: string;
  credit: string;
  provider: 'pexels' | 'unsplash';
};

export async function fetchEditorialPhoto(
  query: string,
  fetchImpl: typeof fetch = fetch,
): Promise<EditorialPhoto | null> {
  const cleanQuery = query.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim().slice(0, 80) || 'minimalist design studio';

  const pexelsKey = process.env.PEXELS_API_KEY?.trim();
  if (pexelsKey) {
    try {
      const res = await fetchImpl(
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(cleanQuery)}&orientation=landscape&per_page=1`,
        { headers: { Authorization: pexelsKey } },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          photos?: Array<{ src?: { large2x?: string; large?: string }; alt?: string; photographer?: string }>;
        };
        const p = json.photos?.[0];
        const url = p?.src?.large2x || p?.src?.large;
        if (url) {
          return {
            url,
            alt: p?.alt || cleanQuery,
            credit: p?.photographer ? `Foto por ${p.photographer} (Pexels)` : 'Pexels',
            provider: 'pexels',
          };
        }
      }
    } catch {
      // Fall through cleanly if Pexels is unreachable
    }
  }

  const unsplashKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (unsplashKey) {
    try {
      const res = await fetchImpl(
        `https://api.unsplash.com/search/photos?query=${encodeURIComponent(cleanQuery)}&orientation=landscape&per_page=1`,
        { headers: { Authorization: `Client-ID ${unsplashKey}` } },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          results?: Array<{ urls?: { regular?: string }; alt_description?: string; user?: { name?: string } }>;
        };
        const p = json.results?.[0];
        if (p?.urls?.regular) {
          return {
            url: p.urls.regular,
            alt: p.alt_description || cleanQuery,
            credit: p.user?.name ? `Foto por ${p.user.name} (Unsplash)` : 'Unsplash',
            provider: 'unsplash',
          };
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  return null;
}

export function getPhotoApiStatus(): { configured: boolean; provider: 'pexels' | 'unsplash' | null } {
  if (process.env.PEXELS_API_KEY?.trim()) return { configured: true, provider: 'pexels' };
  if (process.env.UNSPLASH_ACCESS_KEY?.trim()) return { configured: true, provider: 'unsplash' };
  return { configured: false, provider: null };
}

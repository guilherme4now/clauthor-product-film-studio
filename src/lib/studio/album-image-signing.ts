type SignedUrl = string | null | undefined;

interface SigningOptions {
  cached: (path: string) => SignedUrl;
  remember: (path: string, url: string) => void;
  signBatch?: (paths: string[]) => Promise<Map<string, string>>;
  signOne: (path: string) => Promise<SignedUrl>;
}

/** Resolve published reference paths without one storage request per image.
 * Missing/failed batch results fall back to the existing single-file signer.
 * No URL is fabricated and no authentication or bucket policy is changed. */
export async function resolveAlbumImageUrls(paths: Iterable<string>, options: SigningOptions): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  const missing: string[] = [];
  for (const path of new Set(paths)) {
    const cached = options.cached(path);
    if (cached) urls.set(path, cached);
    else missing.push(path);
  }
  const save = (path: string, url: SignedUrl) => {
    if (!url) return;
    urls.set(path, url);
    options.remember(path, url);
  };
  if (options.signBatch) {
    for (let offset = 0; offset < missing.length; offset += 50) {
      const chunk = missing.slice(offset, offset + 50);
      try {
        const signed = await options.signBatch(chunk);
        for (const path of chunk) save(path, signed.get(path));
      } catch { /* retain the existing per-file fallback */ }
    }
  }
  await Promise.all(missing.filter(path => !urls.has(path)).map(async path => {
    try { save(path, await options.signOne(path)); }
    catch { /* retain the original reference if signing failed */ }
  }));
  return urls;
}

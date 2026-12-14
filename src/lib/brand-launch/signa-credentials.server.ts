/**
 * Loads the Signa API key (covering INPI Brazil + WIPO International trademarks).
 * Priority matches AGENTS.md: server env secret (`SIGNA_API_KEY`) first,
 * Admin panel `api_keys_config` (`id = 'signa_trademarks'`) second, cached 45s.
 */
import { createServiceClient, env } from '@/lib/backend/clients.server';

let cached: { key: string | null; expiresAt: number } | null = null;

export function clearSignaKeyCache(): void {
  cached = null;
}

export async function loadSignaApiKey(): Promise<string | null> {
  const envKey = env('SIGNA_API_KEY')?.trim() || process.env.SIGNA_API_KEY?.trim();
  if (envKey) return envKey;

  if (cached && Date.now() < cached.expiresAt) {
    return cached.key;
  }

  let dbKey: string | null = null;
  let dbOk = false;
  try {
    const admin = createServiceClient();
    const { data, error } = await admin
      .from('api_keys_config')
      .select('config_data')
      .eq('id', 'signa_trademarks')
      .maybeSingle();
    if (!error) dbOk = true;
    const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
    const raw = typeof cfg.api_key === 'string' ? cfg.api_key.trim() : '';
    if (raw) dbKey = raw;
  } catch {
    // Database may be unavailable in unit tests; fail closed cleanly without caching failure.
  }

  if (dbKey) {
    cached = { key: dbKey, expiresAt: Date.now() + 45_000 };
  } else if (dbOk) {
    cached = { key: null, expiresAt: Date.now() + 5_000 };
  }
  return dbKey;
}

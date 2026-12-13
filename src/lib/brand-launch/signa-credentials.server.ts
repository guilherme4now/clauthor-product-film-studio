/**
 * Loads the Signa API key (covering INPI Brazil + WIPO International trademarks).
 * Priority matches AGENTS.md: server env secret (`SIGNA_API_KEY`) first,
 * Admin panel `api_keys_config` (`id = 'signa_trademarks'`) second, cached 45s.
 */
import { createServiceClient } from '@/lib/backend/clients.server';

let cached: { key: string | null; expiresAt: number } | null = null;

export function clearSignaKeyCache(): void {
  cached = null;
}

export async function loadSignaApiKey(): Promise<string | null> {
  const envKey = process.env.SIGNA_API_KEY?.trim();
  if (envKey) return envKey;

  if (cached && Date.now() < cached.expiresAt) {
    return cached.key;
  }

  let dbKey: string | null = null;
  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from('api_keys_config')
      .select('config_data')
      .eq('id', 'signa_trademarks')
      .maybeSingle();
    const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
    const raw = typeof cfg.api_key === 'string' ? cfg.api_key.trim() : '';
    if (raw) dbKey = raw;
  } catch {
    // Database may be unavailable in unit tests; fail closed cleanly.
  }

  cached = { key: dbKey, expiresAt: Date.now() + 45_000 };
  return dbKey;
}

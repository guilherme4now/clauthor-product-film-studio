/**
 * Loads the Infosimples API token (`inpi/marcas` live INPI Brazil search).
 * Priority matches project rules: server env secret (`INFOSIMPLES_API_TOKEN`) first,
 * Admin panel `api_keys_config` (`id = 'infosimples_inpi'`) second, cached 45s.
 */
import { createServiceClient, env } from '@/lib/backend/clients.server';

let cached: { token: string | null; expiresAt: number } | null = null;

export function clearInfosimplesTokenCache(): void {
  cached = null;
}

export async function loadInfosimplesApiToken(): Promise<string | null> {
  const envToken =
    env('INFOSIMPLES_API_TOKEN')?.trim() ||
    process.env.INFOSIMPLES_API_TOKEN?.trim() ||
    env('INFOSIMPLES_TOKEN')?.trim() ||
    process.env.INFOSIMPLES_TOKEN?.trim();
  if (envToken) return envToken;

  if (cached && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  let dbToken: string | null = null;
  let dbOk = false;
  try {
    const admin = createServiceClient();
    const { data, error } = await admin
      .from('api_keys_config')
      .select('config_data')
      .eq('id', 'infosimples_inpi')
      .maybeSingle();
    if (!error) dbOk = true;
    const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
    const raw =
      (typeof cfg.api_token === 'string' ? cfg.api_token.trim() : '') ||
      (typeof cfg.api_key === 'string' ? cfg.api_key.trim() : '');
    if (raw) dbToken = raw;
  } catch {
    // Database may be unavailable in unit tests; fail closed cleanly without caching failure.
  }

  if (dbToken) {
    cached = { token: dbToken, expiresAt: Date.now() + 45_000 };
  } else if (dbOk) {
    cached = { token: null, expiresAt: Date.now() + 5_000 };
  }
  return dbToken;
}

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Ported handlers were written against an untyped client; keep them untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyClient = SupabaseClient<any, "public", any>;

function isOpaqueKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

const fetchCache = new Map<string, typeof fetch>();

/** Opaque API keys are not JWTs: send them as `apikey` and never as the bearer. */
function keyAwareFetch(key: string): typeof fetch {
  const cached = fetchCache.get(key);
  if (cached) return cached;

  const opaque = isOpaqueKey(key);
  const wrapped: typeof fetch = (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    if (opaque && headers.get("Authorization") === `Bearer ${key}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
  if (fetchCache.size >= 8) fetchCache.clear();
  fetchCache.set(key, wrapped);
  return wrapped;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing server environment variable ${name}`);
  return value;
}

const serverAuth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

let cachedServiceKey = "";
let cachedServiceClient: AnyClient | null = null;

/** Service-role client (bypasses RLS), memoized per (URL, key) to avoid per-query client instantiation overhead. Only use after the caller is authorized. */
export function createServiceClient(): AnyClient {
  const url = requireEnv("SUPABASE_URL");
  const key = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const cacheKey = `${url}\0${key}`;
  if (cachedServiceClient && cachedServiceKey === cacheKey) {
    return cachedServiceClient;
  }
  const client = createClient(url, key, {
    auth: serverAuth,
    global: { fetch: keyAwareFetch(key) },
  }) as AnyClient;
  cachedServiceKey = cacheKey;
  cachedServiceClient = client;
  return client;
}

/** Resets cached service client (useful in unit tests when swapping env vars). */
export function resetServiceClientCache(): void {
  cachedServiceClient = null;
  cachedServiceKey = "";
  fetchCache.clear();
}

/** Client acting as the caller (RLS applies). Pass the incoming Authorization header. */
export function createUserClient(authorization: string | null | undefined): AnyClient {
  const key = requireEnv("SUPABASE_PUBLISHABLE_KEY");
  return createClient(requireEnv("SUPABASE_URL"), key, {
    auth: serverAuth,
    global: {
      fetch: keyAwareFetch(key),
      headers: authorization ? { Authorization: authorization } : {},
    },
  }) as AnyClient;
}

/** Equivalent of Deno.env.get for ported handlers; reads at call time. */
export function env(name: string): string | undefined {
  return process.env[name];
}

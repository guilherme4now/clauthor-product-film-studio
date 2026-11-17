import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Ported handlers were written against an untyped client; keep them untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyClient = SupabaseClient<any, "public", any>;

function isOpaqueKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

/** Opaque API keys are not JWTs: send them as `apikey` and never as the bearer. */
function keyAwareFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    if (isOpaqueKey(key) && headers.get("Authorization") === `Bearer ${key}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing server environment variable ${name}`);
  return value;
}

const serverAuth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Service-role client (bypasses RLS). Only use after the caller is authorized. */
export function createServiceClient(): AnyClient {
  const key = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  return createClient(requireEnv("SUPABASE_URL"), key, {
    auth: serverAuth,
    global: { fetch: keyAwareFetch(key) },
  }) as AnyClient;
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

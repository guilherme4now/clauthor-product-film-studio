import { createServiceClient, createUserClient } from "../../clients.server";

// Keep the reference's raw PostgREST response bodies, status codes and query strings.
// SupabaseClient's authenticated fetch also handles opaque keys via clients.server.
export function serviceFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const client = createServiceClient();
  const authenticated = client as unknown as { fetch: typeof fetch };
  return authenticated.fetch(input, init);
}

export async function userResponseFor(authorization: string | null): Promise<Response> {
  const { data, error } = await createUserClient(authorization).auth.getUser();
  return new Response(JSON.stringify(error ? error : data.user), { status: error ? error.status || 401 : 200 });
}

export function backendConfigured(): boolean {
  try {
    createUserClient(null);
    createServiceClient();
    return true;
  } catch {
    return false;
  }
}

import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";

const corsHeaders = {
  "Access-Control-Allow-Origin": env("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, X-Client-Info, Apikey, Content-Type",
};

type Check = { status: "ok" | "down"; latencyMs: number };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return json({ error: "Autenticação necessária." }, 401);



  if (!backendConfigured()) return json({ error: "Serviço não configurado." }, 503);

  const authStartedAt = Date.now();
  const userResponse = await userResponseFor(authorization).catch(() => null);
  if (!userResponse?.ok) {
    return json({ error: "Sessão inválida ou autenticação indisponível." }, 401);
  }
  const user = await userResponse.json().catch(() => null) as { id?: string } | null;
  if (!user?.id) return json({ error: "Sessão inválida." }, 401);
  const authCheck: Check = { status: "ok", latencyMs: Date.now() - authStartedAt };

  const admin = createServiceClient();
  const roleResult = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();
  if (roleResult.error) {
    return json({ error: "Não foi possível verificar a conta administradora.", checks: { auth: authCheck, edge: { status: "ok", latencyMs: 0 }, database: { status: "down", latencyMs: 0 }, storage: { status: "down", latencyMs: 0 } } }, 503);
  }
  if (!roleResult.data) return json({ error: "Acesso restrito a administradores." }, 403);

  const databaseStartedAt = Date.now();
  const storageStartedAt = Date.now();
  const [databaseResult, storageResult] = await Promise.all([
    admin.from("company_profiles").select("id").limit(1),
    admin.storage.from("squad-attachments").list("", { limit: 1 }),
  ]);
  const databaseCheck: Check = {
    status: databaseResult.error ? "down" : "ok",
    latencyMs: Date.now() - databaseStartedAt,
  };
  const storageCheck: Check = {
    status: storageResult.error ? "down" : "ok",
    latencyMs: Date.now() - storageStartedAt,
  };

  return json({
    checks: {
      database: databaseCheck,
      auth: authCheck,
      // A successful response confirms this Edge Function is running.
      edge: { status: "ok", latencyMs: 0 } satisfies Check,
      storage: storageCheck,
    },
    checkedAt: new Date().toISOString(),
  });
}

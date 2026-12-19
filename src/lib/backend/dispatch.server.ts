import { readAlbumLaunchRestricted } from '@/lib/auth/tester-access.server';
import { ALBUM_LAUNCH_MESSAGE } from '@/lib/billing/album-only-access';
import type { BackendFunctionName } from "./function-names";
import { PUBLIC_BACKEND_FUNCTIONS } from "./function-names";
import { readAlbumOnlyAccess } from "@/lib/billing/album-only-access.server";
import { ALBUM_ONLY_MESSAGE } from "@/lib/billing/album-only-access";
import { createServiceClient } from "./clients.server";

type Handler = (req: Request) => Promise<Response>;

async function loadHandler(name: BackendFunctionName): Promise<Handler> {
  switch (name) {
    case "analyze-company":
      return (await import("./handlers/analyze-company.server")).handler;
    case "approve-execution":
      return (await import("./handlers/approve-execution.server")).handler;
    case "generate-influencer-video":
      return (await import("./handlers/generate-influencer-video.server")).handler;
    case "gpt-action":
      return (await import("./handlers/gpt-action.server")).handler;
    case "health-check":
      return (await import("./handlers/health-check.server")).handler;
    case "manage-integration":
      return (await import("./handlers/manage-integration.server")).handler;
    case "manage-whatsapp":
      return (await import("./handlers/manage-whatsapp.server")).handler;
    case "plan-influencer-campaign":
      return (await import("./handlers/plan-influencer-campaign.server")).handler;
    case "route-request":
      return (await import("./handlers/route-request.server")).handler;
    case "run-agent":
      return (await import("./handlers/run-agent.server")).handler;
    case "run-squad":
      return (await import("./handlers/run-squad.server")).handler;
    case "sherlock-poc":
      return (await import("./handlers/sherlock-poc.server")).handler;
  }
}

/** `json` is the handler's JSON body as text, so the RPC result stays plainly serializable. */
export type BackendFunctionResult = { status: number; json: string };

async function validatedUserId(authorization: string | null): Promise<string | null> {
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  if (!token || token.split(".").length !== 3) return null;
  const { data, error } = await createServiceClient().auth.getUser(token);
  return !error && data.user ? data.user.id : null;
}

/** Runs a ported handler with a synthetic Request mirroring the original edge-function call. */
export async function dispatchBackendFunction(
  name: BackendFunctionName,
  body: unknown,
  authorization: string | null,
): Promise<BackendFunctionResult> {
  // Source functions marked verify_jwt=true only accepted signed-in callers.
  if (!PUBLIC_BACKEND_FUNCTIONS.includes(name)) {
    const userId = await validatedUserId(authorization);
    if (!userId) return { status: 401, json: JSON.stringify({ error: "Sessão expirada. Entre novamente." }) };
    if (name !== "health-check") {
      try {
        if (await readAlbumLaunchRestricted(userId)) return { status: 403, json: JSON.stringify({ error: ALBUM_LAUNCH_MESSAGE }) };
        if (await readAlbumOnlyAccess(userId)) return { status: 403, json: JSON.stringify({ error: ALBUM_ONLY_MESSAGE }) };
      } catch {
        return { status: 503, json: JSON.stringify({ error: "Não foi possível verificar seu acesso. Tente novamente." }) };
      }
    }
  }

  const headers = new Headers({ "content-type": "application/json" });
  if (authorization) headers.set("authorization", authorization);
  const request = new Request(`https://backend.internal/functions/v1/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body ?? {}),
  });

  try {
    const handler = await loadHandler(name);
    const response = await handler(request);
    const text = await response.text();
    try {
      JSON.parse(text || "null");
      return { status: response.status, json: text || "null" };
    } catch {
      return { status: response.status, json: JSON.stringify({ error: text.slice(0, 500) }) };
    }
  } catch (error) {
    console.error(`[backend:${name}]`, error);
    return { status: 500, json: JSON.stringify({ error: "Erro interno no servidor." }) };
  }
}

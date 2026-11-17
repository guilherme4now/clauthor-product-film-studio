import { createServiceClient, createUserClient, env, type AnyClient } from "../clients.server";
import { serviceFetch, userResponseFor, backendConfigured } from "./shared/supabase-http.server";
// Edge Function: approve-execution
// Records the user's decision on a squad execution that is waiting for approval.
// Approving never sends anything externally: integrations are not available yet, so the
// approved content is marked awaiting_integration.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COMMENT_CHARS = 1000;

type Decision = "approve" | "reject" | "request_changes";

const DECISIONS: Record<Decision, { approvalStatus: string; runStatus: string; eventType: string }> = {
  approve: { approvalStatus: "awaiting_integration", runStatus: "completed", eventType: "execution_approved" },
  reject: { approvalStatus: "rejected", runStatus: "cancelled", eventType: "execution_rejected" },
  request_changes: { approvalStatus: "request_changes", runStatus: "cancelled", eventType: "execution_changes_requested" },
};

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return json({ error: "Metodo nao permitido" }, 405);
  }

  const supabaseUrl = env("SUPABASE_URL")!;


  const serviceHeaders: Record<string, string> = {
    
    
    "Content-Type": "application/json",
  };

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return json({ error: "Faca login para decidir sobre a execucao." }, 401);
    }
    const userResponse = await userResponseFor(authHeader);
    if (!userResponse.ok) {
      return json({ error: "Sua sessao expirou. Faca login novamente." }, 401);
    }
    const userId: string = (await userResponse.json()).id;

    const body = await req.json() as { executionId?: unknown; action?: unknown; comment?: unknown };
    const executionId = typeof body.executionId === "string" ? body.executionId : "";
    const action = body.action;
    const comment = typeof body.comment === "string" ? body.comment.trim().substring(0, MAX_COMMENT_CHARS) : null;

    if (!UUID_PATTERN.test(executionId)) return json({ error: "Execucao invalida." }, 400);
    if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(DECISIONS, action)) {
      return json({ error: "Acao invalida. Use aprovar, rejeitar ou pedir ajustes." }, 400);
    }
    const decision = action as Decision;

    const runResp = await serviceFetch(
      `${supabaseUrl}/rest/v1/squad_runs?id=eq.${executionId}&user_id=eq.${userId}&select=id,status&limit=1`,
      { headers: serviceHeaders },
    );
    if (!runResp.ok) return json({ error: "Nao foi possivel carregar a execucao." }, 500);
    const [run] = await runResp.json() as Array<{ id: string; status: string }>;
    if (!run) return json({ error: "Execucao nao encontrada." }, 404);
    if (run.status !== "waiting_approval") {
      return json({ error: "Esta execucao nao esta aguardando aprovacao." }, 409);
    }

    const pendingResp = await serviceFetch(
      `${supabaseUrl}/rest/v1/approvals?execution_id=eq.${executionId}&user_id=eq.${userId}&status=eq.pending&select=id`,
      { headers: serviceHeaders },
    );
    if (!pendingResp.ok) return json({ error: "Nao foi possivel carregar as aprovacoes." }, 500);
    const pending = await pendingResp.json() as Array<{ id: string }>;
    if (pending.length === 0) return json({ error: "Nenhuma aprovacao pendente para esta execucao." }, 404);

    const outcome = DECISIONS[decision];
    const resolvedAt = new Date().toISOString();
    const approvalResp = await serviceFetch(
      `${supabaseUrl}/rest/v1/approvals?execution_id=eq.${executionId}&user_id=eq.${userId}&status=eq.pending`,
      {
        method: "PATCH",
        headers: { ...serviceHeaders, Prefer: "return=representation" },
        body: JSON.stringify({ status: outcome.approvalStatus, approved_by: userId, comment, resolved_at: resolvedAt }),
      },
    );
    if (!approvalResp.ok) return json({ error: "Nao foi possivel registrar a decisao." }, 500);
    const updated = await approvalResp.json() as unknown[];
    if (updated.length === 0) return json({ error: "Esta aprovacao ja foi decidida." }, 409);

    const runPatch: Record<string, unknown> = { status: outcome.runStatus, completed_at: resolvedAt };
    if (decision === "approve") {
      runPatch['error_message'] = null;
    } else {
      runPatch['cancelled_at'] = resolvedAt;
      runPatch['error_message'] = decision === "reject"
        ? `Rejeitado pelo usuario${comment ? `: ${comment}` : "."}`
        : `Ajustes solicitados${comment ? `: ${comment}` : "."}`;
    }
    const runUpdate = await serviceFetch(`${supabaseUrl}/rest/v1/squad_runs?id=eq.${executionId}`, {
      method: "PATCH",
      headers: { ...serviceHeaders, Prefer: "return=minimal" },
      body: JSON.stringify(runPatch),
    });
    if (!runUpdate.ok) return json({ error: "Decisao registrada, mas o status da execucao nao foi atualizado. Atualize a pagina." }, 500);

    const auditResp = await serviceFetch(`${supabaseUrl}/rest/v1/audit_logs`, {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({
        user_id: userId,
        execution_id: executionId,
        event_type: outcome.eventType,
        metadata: { comment, decidedAt: resolvedAt, approvalsResolved: updated.length },
      }),
    });
    if (!auditResp.ok) console.error("approve-execution audit failed:", auditResp.status);

    const messages: Record<Decision, string> = {
      approve: "Conteudo aprovado e salvo com seguranca. O envio automatico por WhatsApp, e-mail ou redes sociais ainda nao esta disponivel nesta versao — use o botao de copiar para enviar o conteudo manualmente por onde preferir.",
      reject: "Execucao rejeitada. Nenhuma acao foi executada.",
      request_changes: "Ajustes solicitados. Envie um novo briefing para gerar outra versao.",
    };

    return json({
      executionId,
      status: outcome.runStatus,
      decision,
      integrationAvailable: false,
      message: messages[decision],
    }, 200);
  } catch (err) {
    console.error("approve-execution error:", err);
    return json({ error: "Ocorreu um erro inesperado. Tente novamente." }, 500);
  }
}

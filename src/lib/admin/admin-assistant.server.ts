import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
} from "@lovable.dev/ai-gateway";
import { createServiceClient } from "@/lib/backend/clients.server";
import { computeAdminStats } from "./admin-metrics";

const MODEL = "google/gemini-3.8-flash";

export type AdminAssistantInput = {
  message: string;
  sessionId: string;
};

export type AdminAssistantResult =
  | { ok: true; response: string; tokensUsed: number; updatedTitle?: string }
  | { ok: false; error: string };

const SYSTEM_PROMPT = `Você é o Assistente Administrativo interno da plataforma Clauthor.
Responda sempre em português do Brasil, de forma objetiva, clara e baseada estritamente nos dados operacionais fornecidos abaixo.
Regras:
- Nunca invente números, receitas, clientes ou incidentes que não estejam nos dados.
- Se algum dado específico não estiver disponível no resumo (por exemplo, data exata de vencimento de fatura ou e-mail pessoal não presente no snapshot), informe com transparência o que está disponível e o que falta.
- Use listas curtas e destaques claros quando listar contas, chamados ou eventos técnicos.
- Não exponha chaves de API, segredos ou tokens.`;

async function buildOperationalSnapshot(): Promise<string> {
  const admin = createServiceClient();
  const [profilesRes, ticketsRes, eventsRes, campaignsRes, reserveRes] = await Promise.all([
    admin
      .from("company_profiles")
      .select(
        "id, full_name, company_name, company_segment, role, plan, subscription_status, tokens_used, tokens_limit, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("support_tickets")
      .select("id, subject, status, priority, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("system_events")
      .select("severity, source, message, resolved, created_at")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("campaigns")
      .select(
        "name, status, type, total_sent, total_delivered, total_opened, total_responded, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(20),
    admin.from("token_reserve").select("total_tokens, updated_at").limit(1).maybeSingle(),
  ]);

  const profiles = (profilesRes.data ?? []) as Array<{
    id: string;
    full_name: string;
    company_name: string;
    company_segment: string;
    role: string;
    plan: string;
    subscription_status: string;
    tokens_used: number;
    tokens_limit: number;
    created_at: string;
  }>;
  const tickets = (ticketsRes.data ?? []) as Array<{
    id: string;
    subject: string;
    status: "open" | "in_progress" | "resolved" | "closed";
    priority: string;
    created_at: string;
  }>;
  const systemEvents = (eventsRes.data ?? []) as Array<{
    severity: string;
    source: string;
    message: string;
    resolved: boolean;
    created_at: string;
  }>;
  const campaigns = (campaignsRes.data ?? []) as Array<{
    name: string;
    status: string;
    type: string;
    total_sent: number;
    total_delivered: number;
    total_opened: number;
    total_responded: number;
    created_at: string;
  }>;

  const stats = computeAdminStats(profiles, tickets);
  const atRiskAccounts = profiles
    .filter(
      (p) =>
        p.role !== "admin" &&
        (p.subscription_status === "past_due" ||
          p.subscription_status === "canceled" ||
          p.tokens_used === 0),
    )
    .slice(0, 15)
    .map(
      (p) =>
        `- ${p.full_name} (${p.company_name}) | plano: ${p.plan} | assinatura: ${p.subscription_status} | tokens: ${p.tokens_used}/${p.tokens_limit}`,
    );

  const topUsageAccounts = [...profiles]
    .sort((a, b) => b.tokens_used - a.tokens_used)
    .slice(0, 10)
    .map(
      (p) =>
        `- ${p.full_name} (${p.company_name}) | plano: ${p.plan} | uso: ${p.tokens_used}/${p.tokens_limit}`,
    );

  const openTickets = tickets
    .filter((t) => t.status === "open" || t.status === "in_progress")
    .slice(0, 10)
    .map(
      (t) =>
        `- [${t.priority}/${t.status}] ${t.subject} (${new Date(t.created_at).toLocaleDateString("pt-BR")})`,
    );

  const recentIssues = systemEvents
    .filter((e) => !e.resolved)
    .slice(0, 10)
    .map(
      (e) =>
        `- [${e.severity}/${e.source}] ${e.message} (${new Date(e.created_at).toLocaleString("pt-BR")})`,
    );

  const campaignSummary = campaigns
    .slice(0, 10)
    .map(
      (c) =>
        `- ${c.name} [${c.status}] | enviados: ${c.total_sent}, entregues: ${c.total_delivered}, abertos: ${c.total_opened}, respondidos: ${c.total_responded}`,
    );

  const reserveTotal = (reserveRes.data as { total_tokens?: number } | null)?.total_tokens ?? null;

  return [
    `Data de referência (UTC): ${new Date().toISOString()}`,
    `Resumo geral: ${profiles.length} contas (${stats.adminCount} admins) | ${stats.activeSubs} assinaturas pagantes ativas | MRR estimado: R$ ${stats.mrr.toLocaleString("pt-BR")} | ARR estimado: R$ ${stats.arr.toLocaleString("pt-BR")} | ARPU: R$ ${stats.arpu.toLocaleString("pt-BR")} | Churn: ${stats.churnRate}%`,
    `Distribuição de planos: Essencial=${stats.essentialCount}, Escala=${stats.scaleCount}, Enterprise=${stats.enterpriseCount}`,
    `Status de assinaturas: ativas=${stats.activeSubs}, atrasadas=${stats.pastDueSubs}, canceladas=${stats.canceledSubs} | Novos este mês=${stats.newThisMonth}, últimos 7 dias=${stats.newThisWeek}`,
    `Atividade e tokens: ativos=${stats.activeUsers}, inativos=${stats.inactiveUsers}, tokens usados=${stats.totalTokensUsed.toLocaleString("pt-BR")}, limites somados=${stats.totalTokensLimit.toLocaleString("pt-BR")}${reserveTotal !== null ? `, reserva global=${reserveTotal.toLocaleString("pt-BR")}` : ""}`,
    `Suporte: ${stats.openTickets} chamados abertos/em andamento, ${stats.resolvedTickets} resolvidos/fechados.`,
    openTickets.length > 0
      ? `Chamados pendentes:\n${openTickets.join("\n")}`
      : "Chamados pendentes: nenhum.",
    atRiskAccounts.length > 0
      ? `Contas com sinal de atenção/risco (atrasadas, canceladas ou sem uso):\n${atRiskAccounts.join("\n")}`
      : "Contas em risco: nenhuma identificada.",
    topUsageAccounts.length > 0 ? `Maior consumo de tokens:\n${topUsageAccounts.join("\n")}` : "",
    recentIssues.length > 0
      ? `Eventos técnicos não resolvidos:\n${recentIssues.join("\n")}`
      : "Eventos técnicos não resolvidos: nenhum.",
    campaignSummary.length > 0
      ? `Campanhas recentes:\n${campaignSummary.join("\n")}`
      : "Campanhas recentes: nenhuma.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function runAdminAssistant(
  callerUserId: string,
  input: AdminAssistantInput,
): Promise<AdminAssistantResult> {
  const admin = createServiceClient();

  const { data: adminRole, error: roleError } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", callerUserId)
    .eq("role", "admin")
    .maybeSingle();

  if (roleError || !adminRole) {
    return { ok: false, error: "Acesso restrito a administradores." };
  }

  const { data: sessionRow } = await admin
    .from("admin_chat_sessions")
    .select("id, admin_id, title")
    .eq("id", input.sessionId)
    .maybeSingle();

  if (!sessionRow || sessionRow.admin_id !== callerUserId) {
    return { ok: false, error: "Conversa não encontrada ou sem permissão." };
  }

  const [snapshot, historyRes] = await Promise.all([
    buildOperationalSnapshot(),
    admin
      .from("admin_chat_messages")
      .select("role, content")
      .eq("session_id", input.sessionId)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  const history = ((historyRes.data ?? []) as Array<{ role: string; content: string }>)
    .reverse()
    .filter(
      (m) =>
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0,
    )
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  // Ensure the latest user prompt is present at the end of messages
  const lastMsg = history[history.length - 1];
  const messages = [
    {
      role: "system" as const,
      content: `${SYSTEM_PROMPT}\n\n=== DADOS OPERACIONAIS ATUAIS ===\n${snapshot}`,
    },
    ...history,
    ...(lastMsg?.role === "user" && lastMsg.content.trim() === input.message.trim()
      ? []
      : [{ role: "user" as const, content: input.message }]),
  ];

  try {
    const completion = await generateChatCompletion({
      model: MODEL,
      messages,
      temperature: 0.3,
    });

    const rawContent = completion.choices?.[0]?.message?.content;
    const responseText = typeof rawContent === "string" ? rawContent.trim() : "";
    if (!responseText) {
      return { ok: false, error: "O assistente não retornou resposta. Tente novamente." };
    }

    const tokensUsed =
      (completion as { usage?: { total_tokens?: number } }).usage?.total_tokens ?? 0;

    let updatedTitle: string | undefined;
    const nextTitle =
      sessionRow.title === "Nova conversa" ? input.message.trim().slice(0, 60) : undefined;

    await admin
      .from("admin_chat_sessions")
      .update({
        updated_at: new Date().toISOString(),
        ...(nextTitle ? { title: nextTitle } : {}),
      })
      .eq("id", input.sessionId);

    if (nextTitle) updatedTitle = nextTitle;

    return { ok: true, response: responseText, tokensUsed, updatedTitle };
  } catch (error) {
    if (error instanceof RateLimitError) {
      return {
        ok: false,
        error: "Muitas consultas ao mesmo tempo. Aguarde um minuto e tente novamente.",
      };
    }
    if (error instanceof PaymentRequiredError) {
      console.error("[admin-assistant] AI credits exhausted", error.ids);
      return { ok: false, error: "Os créditos de IA estão pausados no momento." };
    }
    if (error instanceof GatewayError) {
      console.error("[admin-assistant] gateway error", error.code, error.httpStatus, error.ids);
    } else {
      console.error("[admin-assistant] unexpected error", error);
    }
    return { ok: false, error: "Não foi possível consultar o assistente agora. Tente novamente." };
  }
}

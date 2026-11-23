import { createUserClient, env } from "../clients.server";
import {
  fullTechnicalError,
  resolveRunnerUrl,
  sanitizeTechnicalText,
  SHERLOCK_COMMIT,
  SHERLOCK_VERSION,
  validateSingleGithubUsername,
} from "./shared/sherlock-poc";

type JsonObject = Record<string, unknown>;

function unavailableReport(technicalError: string): JsonObject {
  return {
    installed: false,
    version: null,
    expectedVersion: SHERLOCK_VERSION,
    source: {
      repository: "https://github.com/sherlock-project/sherlock",
      commit: SHERLOCK_COMMIT,
    },
    scope: { sites: ["GitHub"], singleUsername: true, proxies: false },
    execution: null,
    username: null,
    sites: [],
    results: [],
    errors: ["O serviço isolado do Sherlock não está disponível."],
    logs: "",
    technicalError: sanitizeTechnicalText(technicalError),
  };
}

function json(payload: JsonObject, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function requireAdmin(req: Request): Promise<Response | null> {
  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Token de autenticação ausente." }, 401);
  const userClient = createUserClient(authorization);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "Sessão inválida." }, 401);
  const { data: isAdmin, error: roleError } = await userClient.rpc("has_role", {
    _user_id: userData.user.id,
    _role: "admin",
  });
  if (roleError) return json({ error: `Falha ao validar permissão: ${roleError.message}` }, 500);
  if (isAdmin !== true) return json({ error: "Acesso restrito a administradores." }, 403);
  return null;
}

export async function handler(req: Request): Promise<Response> {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  let body: { action?: unknown; username?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "JSON inválido." }, 400);
  }
  if (body.action !== "status" && body.action !== "run") {
    return json({ error: "Ação deve ser status ou run." }, 400);
  }
  if (body.action === "run" && !validateSingleGithubUsername(body.username)) {
    return json({ error: "Informe um único nome de usuário válido do GitHub (1–39 caracteres)." }, 400);
  }

  const production = process.env["NODE_ENV"] === "production";
  const runnerUrl = resolveRunnerUrl(env("SHERLOCK_POC_RUNNER_URL"), production);
  if (!runnerUrl) {
    return json(unavailableReport(
      production
        ? "SHERLOCK_POC_RUNNER_URL ausente ou inválida. Implante services/sherlock-poc em um serviço Python isolado e configure uma origem HTTPS."
        : "URL local do runner ausente ou inválida. Use http://127.0.0.1:8765 durante a validação.",
    ));
  }

  const secret = env("SHERLOCK_POC_SHARED_SECRET");
  if (production && !secret) {
    return json(unavailableReport("SHERLOCK_POC_SHARED_SECRET ausente no backend publicado."));
  }

  const endpoint = body.action === "status" ? "/health" : "/run";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), body.action === "status" ? 10_000 : 55_000);
  try {
    const response = await fetch(`${runnerUrl}${endpoint}`, {
      method: body.action === "status" ? "GET" : "POST",
      headers: {
        Accept: "application/json",
        ...(body.action === "run" ? { "Content-Type": "application/json" } : {}),
        ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
      },
      ...(body.action === "run" ? { body: JSON.stringify({ username: body.username }) } : {}),
      signal: controller.signal,
    });
    const text = await response.text();
    let report: JsonObject;
    try {
      report = JSON.parse(text) as JsonObject;
    } catch {
      return json(unavailableReport(`Runner respondeu HTTP ${response.status} com corpo não JSON:\n${text}`));
    }
    if (!response.ok) {
      return json({
        ...unavailableReport(`Runner respondeu HTTP ${response.status}:\n${text}`),
        runnerReport: report,
      });
    }
    return json(report);
  } catch (error) {
    return json(unavailableReport(fullTechnicalError(error)));
  } finally {
    clearTimeout(timeout);
  }
}

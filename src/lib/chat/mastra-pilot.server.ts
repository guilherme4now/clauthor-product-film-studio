/** Text-only pilot. Only the explicitly selected agent thread can supply context. */
import { boundedPilotHistory, readPilotUsage, type PilotTurn } from './mastra-pilot-usage';
const localHistory = new Map<string, PilotTurn[]>();
const ENDPOINT = 'https://agents.clauthor.com/api/agents/clauthor-orchestrator/generate';
const DAILY_LIMIT = 10;
let day = '';
let attempts = 0;
let active = false;

export function isMastraPilotIdentity(user: { id?: string; email?: string | null; email_confirmed_at?: string | null } | null): boolean {
  return Boolean(user?.email_confirmed_at && user.email?.trim().toLowerCase() === 'demo@clauthor.com');
}

export async function runMastraPilot(message: string, user: Parameters<typeof isMastraPilotIdentity>[0], threadId?: string) {
  const fail = (error: string) => ({ ok: false as const, error });
  if (!isMastraPilotIdentity(user)) return fail('Acesso restrito à conta demo com e-mail confirmado. (DEMO_ACCESS)');
  if (process.env.MASTRA_PILOT_ENABLED !== 'true') {
    return fail('Agente de teste desativado. Ative MASTRA_PILOT_ENABLED no servidor e publique a versão de teste. (DEMO_DISABLED)');
  }
  // Hostinger's generation route accepts a dedicated Bearer token, not Studio Basic auth.
  // Prefer the shared CLAUTHOR_SERVICE_TOKEN so an obsolete override cannot mask it.
  const serviceToken = process.env.CLAUTHOR_SERVICE_TOKEN?.trim();
  const authorization = serviceToken
    ? (/^[A-Za-z0-9]{32,}$/.test(serviceToken) ? `Bearer ${serviceToken}` : '')
    : (process.env.MASTRA_PILOT_AUTHORIZATION?.trim() || '');
  if (!/^Bearer [A-Za-z0-9._~+/=-]+$/.test(authorization)) {
    return fail('Agente em configuração: confira o CLAUTHOR_SERVICE_TOKEN nos Secrets do Lovable. (DEMO_TOKEN)');
  }
  const prompt = message.trim();
  if (!prompt || prompt.length > 2000) return fail('Envie uma solicitação de até 2.000 caracteres.');
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; attempts = 0; localHistory.clear(); }
  const persistent = process.env.MASTRA_PILOT_DURABLE_ENABLED === 'true';
  const scope = user?.id && threadId ? `${user.id}:${threadId}` : null;
  let reservation: string | null = null;
  let history: PilotTurn[] = [];
  let usage = readPilotUsage(null);
  let reply: string | null = null;
  let db: ReturnType<typeof import('@/lib/backend/clients.server').createServiceClient> | null = null;
  if (persistent) {
    if (!user?.id) return fail('Sessão inválida. (DEMO_SESSION)');
    try {
      const { createServiceClient } = await import('@/lib/backend/clients.server');
      db = createServiceClient();
      const id = crypto.randomUUID();
      const {data, error} = await db.rpc('mastra_demo_begin', {p_user:user.id,p_request:id,p_thread:scope ? threadId : null});
      if (error || !data || typeof data.allowed !== 'boolean') return fail('Controle de consumo indisponível. Nenhuma chamada foi enviada. (MASTRA_METER)');
      if (!data.allowed) return fail('Limite temporário do teste atingido. Aguarde ou tente amanhã.');
      reservation = id;
      history = boundedPilotHistory(data.history);
    } catch {
      return fail('Controle de consumo indisponível. Nenhuma chamada foi enviada. (MASTRA_METER)');
    }
  } else {
    if (active || attempts >= DAILY_LIMIT) return fail('Limite temporário do teste atingido. Aguarde ou tente amanhã.');
    active = true;
    attempts++;
    history = scope ? boundedPilotHistory(localHistory.get(scope)) : [];
  }
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(35_000),
      headers: { Authorization: authorization, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ messages: [...history, { role: 'user', content: prompt }], maxSteps: 1, modelSettings: { maxOutputTokens: 1500, maxRetries: 0 } }),
    });
    if (response.status === 401 || response.status === 403) return fail('Mastra recusou a autenticação. Confira se o token de serviço coincide no Lovable e na Hostinger. (MASTRA_AUTH)');
    if (response.status === 429) return fail('O agente atingiu um limite de requisições ou consumo. Aguarde e confira a configuração do provedor. (MASTRA_LIMIT)');
    if (response.status >= 500) return fail(`O servidor Mastra está indisponível (HTTP ${response.status}). Confira o container clauthor-agents na Hostinger. (MASTRA_UPSTREAM)`);
    if (!response.ok) return fail(`O agente não respondeu (HTTP ${response.status}). Confira a configuração do serviço.`);
    const payload: unknown = await response.json();
    usage = readPilotUsage(payload);
    if (payload && typeof payload === 'object' && 'finishReason' in payload && payload.finishReason === 'length' &&
        (!('text' in payload) || typeof payload.text !== 'string' || !payload.text.trim())) {
      return fail('O modelo atingiu seu limite de resposta. Tente um pedido mais curto. (MASTRA_LENGTH)');
    }
    if (!payload || typeof payload !== 'object' || !('text' in payload) || typeof payload.text !== 'string' || !payload.text.trim()) {
      return fail('O agente não retornou uma resposta de texto válida. (MASTRA_EMPTY)');
    }
    reply = payload.text.slice(0, 12000);
    if (!persistent && scope) localHistory.set(scope, boundedPilotHistory([...history,{role:'user',content:prompt},{role:'assistant',content:reply}]));
    return { ok: true as const, reply, usage };
  } catch {
    return fail('Não foi possível conectar ao agente agora. Nenhuma nova tentativa automática foi realizada. (MASTRA_CONNECTION)');
  } finally {
    if (persistent && db && reservation && user?.id) {
      // A failed or timed-out generation is still an attempt. Unknown provider counts stay null.
      // If recording fails, the reservation remains pending and expires; never retry generation.
      try {
        const { error } = await db.rpc('mastra_demo_finish', {
          p_user:user.id,p_request:reservation,p_input:usage.inputTokens,p_output:usage.outputTokens,
          p_prompt:reply && scope ? prompt : null,p_reply:reply && scope ? reply.slice(0,2000) : null,p_success:reply !== null,
        });
        if (error) console.error('[Mastra pilot] usage record could not be finalized');
      } catch { console.error('[Mastra pilot] usage record could not be finalized'); }
    } else { active = false; }
  }
}

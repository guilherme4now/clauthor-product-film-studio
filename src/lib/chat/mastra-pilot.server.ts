/** Text-only pilot. Never forward sessions, attachments, conversation history or user-supplied URLs. */
const ENDPOINT = 'https://agents.clauthor.com/api/agents/clauthor-orchestrator/generate';
const DAILY_LIMIT = 10;
let day = '';
let attempts = 0;
let active = false;

export function isMastraPilotIdentity(user: { email?: string | null; email_confirmed_at?: string | null } | null): boolean {
  return Boolean(user?.email_confirmed_at && user.email?.trim().toLowerCase() === 'demo@clauthor.com');
}

export async function runMastraPilot(message: string, user: Parameters<typeof isMastraPilotIdentity>[0]) {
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
  if (today !== day) { day = today; attempts = 0; }
  if (active || attempts >= DAILY_LIMIT) return fail('Limite temporário do teste atingido. Aguarde ou tente amanhã.');
  active = true;
  attempts++;
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(35_000),
      headers: { Authorization: authorization, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: prompt }], maxSteps: 1, modelSettings: { maxOutputTokens: 1500, maxRetries: 0 } }),
    });
    if (response.status === 401 || response.status === 403) return fail('Mastra recusou a autenticação. Confira se o token de serviço coincide no Lovable e na Hostinger. (MASTRA_AUTH)');
    if (response.status === 429) return fail('O agente atingiu um limite de requisições ou consumo. Aguarde e confira a configuração do provedor. (MASTRA_LIMIT)');
    if (response.status >= 500) return fail(`O servidor Mastra está indisponível (HTTP ${response.status}). Confira o container clauthor-agents na Hostinger. (MASTRA_UPSTREAM)`);
    if (!response.ok) return fail(`O agente não respondeu (HTTP ${response.status}). Confira a configuração do serviço.`);
    const payload: unknown = await response.json();
    if (payload && typeof payload === 'object' && 'finishReason' in payload && payload.finishReason === 'length' &&
        (!('text' in payload) || typeof payload.text !== 'string' || !payload.text.trim())) {
      return fail('O modelo atingiu seu limite de resposta. Tente um pedido mais curto. (MASTRA_LENGTH)');
    }
    if (!payload || typeof payload !== 'object' || !('text' in payload) || typeof payload.text !== 'string' || !payload.text.trim()) {
      return fail('O agente não retornou uma resposta de texto válida. (MASTRA_EMPTY)');
    }
    return { ok: true as const, reply: payload.text.slice(0, 12000) };
  } catch {
    return fail('Não foi possível conectar ao agente agora. Nenhuma nova tentativa automática foi realizada. (MASTRA_CONNECTION)');
  } finally { active = false; }
}

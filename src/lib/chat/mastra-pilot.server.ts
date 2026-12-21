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
  if (!isMastraPilotIdentity(user)) return fail('Acesso restrito à conta demo confirmada.');
  const authorization = process.env.MASTRA_PILOT_AUTHORIZATION?.trim();
  if (process.env.MASTRA_PILOT_ENABLED !== 'true' || !authorization || !/^(Basic [A-Za-z0-9+/=]+|Bearer [A-Za-z0-9._~+/=-]+)$/.test(authorization)) {
    return fail('Agente em configuração. A integração ainda não foi habilitada.');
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
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25_000),
      headers: { Authorization: authorization, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: prompt }], maxSteps: 1, modelSettings: { maxOutputTokens: 800, maxRetries: 0 } }),
    });
    if (!response.ok) return fail('O agente não respondeu. Verifique a configuração do serviço e os créditos do provedor.');
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || !('text' in payload) || typeof payload.text !== 'string' || !payload.text.trim()) {
      return fail('O agente não retornou uma resposta de texto válida.');
    }
    return { ok: true as const, reply: payload.text.slice(0, 12000) };
  } catch {
    return fail('Não foi possível conectar ao agente agora. Nenhuma nova tentativa automática foi realizada.');
  } finally { active = false; }
}

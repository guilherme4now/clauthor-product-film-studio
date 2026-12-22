export type PilotUsage = { inputTokens: number | null; outputTokens: number | null };
export type PilotTurn = { role: 'user' | 'assistant'; content: string };

// Only provider-reported counts. Never claim estimated counts were billed.
export function readPilotUsage(payload: unknown): PilotUsage {
  const data = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  const usage = data.usage && typeof data.usage === 'object' ? data.usage as Record<string, unknown> : {};
  const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
  return { inputTokens: count(usage.inputTokens ?? usage.promptTokens ?? usage.prompt_tokens), outputTokens: count(usage.outputTokens ?? usage.completionTokens ?? usage.completion_tokens) };
}

// Full pairs only, newest first when choosing what fits. Bound history separately from current input.
export function boundedPilotHistory(value: unknown): PilotTurn[] {
  if (!Array.isArray(value)) return [];
  const turns: PilotTurn[] = [];
  let chars = 0;
  for (let i = value.length - 2; i >= Math.max(0, value.length - 6); i -= 2) {
    const a = value[i], b = value[i+1];
    if (a?.role !== 'user' || b?.role !== 'assistant' || typeof a.content !== 'string' || typeof b.content !== 'string') break;
    const user = a.content.slice(0, 2000), assistant = b.content.slice(0, 2000);
    if (chars + user.length + assistant.length > 6000) break;
    chars += user.length + assistant.length;
    turns.unshift({role:'user',content:user},{role:'assistant',content:assistant});
  }
  return turns;
}

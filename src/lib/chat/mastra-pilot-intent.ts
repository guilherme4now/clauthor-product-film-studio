/** Only an explicitly selected demo mode or a direct command may use the text pilot. */
export function resolveMastraPilotMessage(text: string, selected: boolean): string | null {
  const trimmed = text.trim();
  if (/^\/agente(?:\s|$)/i.test(trimmed)) return trimmed.replace(/^\/agente\s*/i, '').trim();
  return selected ? trimmed : null;
}

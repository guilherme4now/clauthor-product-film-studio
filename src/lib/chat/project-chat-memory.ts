const sensitive = /\b(?:senha|password|token|api[ _-]?key|chave secreta|cart[aã]o de cr[eé]dito|cvv|cpf|bearer|private key)\b|https?:\/\/|data:[^\s]+;base64/i;

export function looksSensitiveProjectText(text: string): boolean {
  return sensitive.test(text) || /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(text);
}

/** Explicit, reversible memory action; never silently rewrite the brand DNA. */
export function parseProjectMemoryCommand(text: string): string | null {
  const match = text.trim().match(/^(?:lembre(?:-se)? de que|lembre que|memorize|guarde na mem[oó]ria|salve na mem[oó]ria)\s*[:,-]?\s+(.+)$/is);
  return match?.[1].trim() || null;
}
export function isSafeProjectMemoryNote(note: string): boolean {
  return note.trim().length >= 4 && note.length <= 1200 && !looksSensitiveProjectText(note);
}

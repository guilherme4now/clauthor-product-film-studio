export function formatTokensCompact(tokens: number): string {
  const safe = Math.max(0, Math.round(Number(tokens) || 0));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1)}M`;
  if (safe >= 1_000) return `${Math.round(safe / 1_000)}k`;
  return String(safe);
}

export function formatTokensFull(tokens: number): string {
  const safe = Math.max(0, Math.round(Number(tokens) || 0));
  return safe.toLocaleString('pt-BR');
}

export function tokensToWords(tokens: number): string {
  const words = Math.max(0, Math.round((Number(tokens) || 0) * 0.75));
  if (words >= 1_000_000) return `${(words / 1_000_000).toFixed(1)}M`;
  if (words >= 1_000) return `${(words / 1_000).toFixed(0)}k`;
  return String(words);
}

export function tokensToWordsFull(tokens: number): string {
  return Math.max(0, Math.round((Number(tokens) || 0) * 0.75)).toLocaleString('pt-BR');
}

export const TOKEN_TOOLTIP =
  'Tokens são usados para gerar fotos de álbum (50 mil tokens por foto), textos, roteiros e conversas com agentes. Vídeos animados e Influencer IA usam Créditos de Vídeo separados.';

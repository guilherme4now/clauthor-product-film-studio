export type AlbumFocusStep = 0 | 1 | 2 | 3;
export type AlbumFocusTarget = 'gallery' | 'format' | 'upload' | 'launch' | 'darkroom' | 'results' | null;

/** Progress follows persisted album/photo and actual generation state, not navigation alone. */
export function resolveAlbumFocusStep(input: {
  hasPhoto: boolean;
  photoNeedsReview: boolean;
  generating: boolean;
  resultCount: number;
  target: AlbumFocusTarget;
}): AlbumFocusStep {
  if (input.generating) return 2;
  if (input.resultCount > 0) return 3;
  if (input.photoNeedsReview) return 1;
  if (input.hasPhoto) return 2;
  return input.target === 'upload' || input.target === 'format' ? 1 : 0;
}

/** Export is only safe after the current generation and history writes settle. */
export function albumExportBlock(input: {
  generating: boolean;
  saving: boolean;
  saveFailed: boolean;
  persistedStatus?: string;
}): 'processing' | 'save_failed' | 'saved_processing' | null {
  if (input.generating || input.saving) return 'processing';
  if (input.saveFailed) return 'save_failed';
  if (['creating', 'queued', 'processing'].includes(input.persistedStatus ?? '')) return 'saved_processing';
  return null;
}


/** Only explicitly safe failures can be retried; an unknown response might have charged. */
export function albumGenerationFailure(input: { code?: string; retrySafe?: boolean; refundConfirmed?: boolean }): { message: string; canRetry: boolean; pause: boolean } {
  const safe = input.retrySafe === true || input.refundConfirmed === true;
  if (input.code === 'payment_required') return { message: 'Saldo insuficiente para esta foto. Atualize seu saldo antes de continuar.', canRetry: true, pause: true };
  if (input.code === 'rate_limited' && safe) return { message: 'A geração está com alta demanda. Aguarde um pouco. Seu crédito desta tentativa foi preservado.', canRetry: true, pause: true };
  if (input.code === 'provider_unavailable' && safe) return { message: 'A geração está temporariamente indisponível. Seu crédito foi preservado. Não faça outro pagamento.', canRetry: true, pause: true };
  if (input.code === 'quota_unavailable') return { message: 'Estamos conferindo seu saldo. Atualize-o antes de continuar. Não faça outro pagamento.', canRetry: safe, pause: true };
  if (safe) return { message: 'Não conseguimos criar esta foto. Seu crédito foi preservado. Tente novamente somente esta imagem.', canRetry: true, pause: false };
  return { message: 'Não foi possível confirmar esta tentativa. Confira o histórico e o saldo com o suporte antes de repetir ou pagar novamente.', canRetry: false, pause: true };
}

export function albumProgressLabel(ready: number, total: number, saving: boolean) {
  const count = Math.max(0, Math.min(ready, total));
  return { count, percent: total > 0 ? Math.floor(count / total * 100) : 0,
    title: saving && count === total ? 'Salvando seu álbum…' : total === 1 ? 'Criando sua foto…' : 'Criando seu álbum…' };
}

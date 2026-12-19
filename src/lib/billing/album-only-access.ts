/** Narrow restriction for verified, album-only customers; never infer paid access from a token balance. */
export type AlbumAccessEvidence = {
  hasAlbumPurchase: boolean;
  hasSeparateGrant: boolean;
  hasActiveRecurringPlan: boolean;
  hasActiveTeam: boolean;
  isPrivileged?: boolean;
};

export function isAlbumOnlyAccount(evidence: AlbumAccessEvidence): boolean {
  return evidence.hasAlbumPurchase && !evidence.hasSeparateGrant && !evidence.hasActiveRecurringPlan &&
    !evidence.hasActiveTeam && !evidence.isPrivileged;
}

export function isAlbumOnlyQuotaKindAllowed(kind: string): boolean {
  return kind === 'scene_swap' || kind === 'album_image';
}

export function constrainAlbumOnlyView<T extends string>(view: T, albumOnly: boolean): T | 'studio' {
  return albumOnly && view !== 'studio' && view !== 'account' ? 'studio' : view;
}

export function canStartAlbumOnlyPurchase(albumOnly: boolean, kind: string): boolean {
  return !albumOnly || kind === 'plan' || kind === 'album';
}

export const ALBUM_ONLY_MESSAGE = 'Sua compra avulsa dá acesso apenas ao Estúdio de Álbuns. Para acessar outros recursos, faça upgrade para um plano. Você pode comprar novos álbuns avulsos quando quiser.';

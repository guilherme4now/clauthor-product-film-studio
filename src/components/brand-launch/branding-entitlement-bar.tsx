import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Coins, Lock, ShieldCheck, BadgeCheck } from 'lucide-react';
import {
  TRIAL_FREE_CREDITS,
  TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE,
  computeBrandingCreditQuote,
  type BrandingEntitlementState,
} from '@/lib/branding/branding-entitlements';
import {
  authorizeBrandingDownloadFn,
  getBrandingEntitlementFn,
} from '@/lib/branding/branding-entitlements.functions';

export function useBrandingEntitlement(initial?: BrandingEntitlementState | null) {
  const fetchFn = useServerFn(getBrandingEntitlementFn);
  const authorizeFn = useServerFn(authorizeBrandingDownloadFn);
  const [entitlement, setEntitlement] = useState<BrandingEntitlementState | null>(initial ?? null);
  const [loading, setLoading] = useState(!initial);
  const [downloadLockError, setDownloadLockError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const state = await fetchFn();
      setEntitlement(state);
    } catch {
      // Keep graceful fallback without blocking viewing
    } finally {
      setLoading(false);
    }
  }, [fetchFn]);

  useEffect(() => {
    if (!initial) {
      void refresh();
    }
  }, [initial, refresh]);

  const requestAuthorizedDownload = useCallback(
    async (input: {
      projectId?: string;
      assetType:
        | 'logo_svg'
        | 'logo_png'
        | 'social_art'
        | 'canvas_export'
        | 'website_html'
        | 'brand_kit_zip';
      assetId?: string;
      filename?: string;
      onAuthorized: () => void | Promise<void>;
    }): Promise<{ allowed: boolean; message: string | null }> => {
      setDownloadLockError(null);
      try {
        const res = await authorizeFn({
          data: {
            projectId: input.projectId,
            assetType: input.assetType,
            assetId: input.assetId,
            filename: input.filename,
          },
        });
        if (res.state) setEntitlement(res.state);
        if (!res.allowed) {
          const msg = res.message || TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE;
          setDownloadLockError(msg);
          return { allowed: false, message: msg };
        }
        await input.onAuthorized();
        return { allowed: true, message: null };
      } catch {
        const msg = TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE;
        setDownloadLockError(msg);
        return { allowed: false, message: msg };
      }
    },
    [authorizeFn],
  );

  return {
    entitlement,
    setEntitlement,
    loading,
    refresh,
    downloadLockError,
    setDownloadLockError,
    requestAuthorizedDownload,
  };
}

export function BrandingEntitlementBar({
  entitlement,
  operationCost = 1,
  actionLabel = 'Gerar imagem',
  downloadLockError,
}: {
  entitlement: BrandingEntitlementState | null;
  operationCost?: number;
  actionLabel?: string;
  downloadLockError?: string | null;
}) {
  const quote = entitlement ? computeBrandingCreditQuote(entitlement, operationCost) : null;

  return (
    <div className="space-y-2">
      <div
        data-testid="branding-entitlement-bar"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs"
      >
        <div className="flex flex-wrap items-center gap-2 text-white/80">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 font-semibold text-white">
            <Coins size={12} className="text-amber-300" aria-hidden="true" />
            {entitlement
              ? entitlement.isTrialMode
                ? `Teste gratuito: ${entitlement.trialCreditsRemaining} de ${TRIAL_FREE_CREDITS} créditos`
                : `Créditos disponíveis: ${entitlement.availableCredits}`
              : 'Carregando créditos…'}
          </span>

          {quote && (
            <span className="text-white/65">
              {actionLabel}: <strong>{quote.operationCost} crédito</strong>
              {quote.canAfford ? (
                <>
                  {' '}
                  · Saldo após gerar: <strong>{quote.remainingAfter}</strong>
                </>
              ) : null}
            </span>
          )}

          <span className="text-[11px] text-emerald-300/85">
            Navegar, visualizar e editar textos: 0 créditos
          </span>
        </div>

        {entitlement?.isTrialMode ? (
          <a
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-semibold text-black hover:bg-amber-300"
          >
            <BadgeCheck size={11} aria-hidden="true" />
            {entitlement.availableCredits === 0
              ? 'Créditos esgotados — Assinar plano'
              : 'Assinar plano para baixar arquivos'}
          </a>
        ) : entitlement?.hasActiveSubscription ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
            <ShieldCheck size={12} aria-hidden="true" /> Plano ativo · Downloads liberados
          </span>
        ) : null}
      </div>

      {entitlement?.isTrialMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-[11.5px] text-sky-100">
          <span className="flex items-center gap-1.5">
            <Lock size={12} aria-hidden="true" />
            {TRIAL_LOGO_DOWNLOAD_LOCKED_MESSAGE}
          </span>
          <a href="/pricing" className="font-semibold underline hover:text-white">
            Ver planos
          </a>
        </div>
      )}

      {downloadLockError && (
        <div
          role="alert"
          data-testid="trial-download-locked-alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-100"
        >
          <span className="flex items-center gap-1.5 font-medium">
            <Lock size={13} aria-hidden="true" />
            {downloadLockError}
          </span>
          <a
            href="/pricing"
            className="rounded-full bg-amber-400 px-3 py-1 text-[11px] font-semibold text-black hover:bg-amber-300"
          >
            Assinar plano agora
          </a>
        </div>
      )}
    </div>
  );
}

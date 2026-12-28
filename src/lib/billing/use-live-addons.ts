import { BASIC_SITE_HOSTING } from './site-hosting-offer';
import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ECOSYSTEM_ADDON_PACKS } from './mp-store-catalog';
import { getPublicPricingCatalog } from './plans-store.functions';
import type { DynamicEcosystemAddon, DynamicPaymentConfig } from './plans-store.server';

const FALLBACK_PAYMENT_CONFIG: DynamicPaymentConfig = {
  officialGateway: 'mercado_pago',
  pixEnabled: true,
  cardEnabled: true,
  subscriptionEnabled: true,
  stripeFallbackEnabled: false,
  statementDescriptor: 'CLAUTHOR',
};

const FALLBACK_ADDONS: DynamicEcosystemAddon[] = ECOSYSTEM_ADDON_PACKS.map((p, idx) => ({
  id: p.id,
  label: p.label,
  description: p.id === BASIC_SITE_HOSTING.id ? BASIC_SITE_HOSTING.description : p.label,
  priceBrl: p.priceBrl,
  tokens: p.tokens,
  credits: p.credits,
  billingCycle: 'monthly',
  active: p.id !== BASIC_SITE_HOSTING.id,
  paymentGateway: 'mercado_pago',
  allowedMethods: ['pix', 'card'],
  isBuiltIn: true,
  sortOrder: (idx + 1) * 10,
}));

let cachedLiveCatalog: {
  addons: DynamicEcosystemAddon[];
  paymentConfig: DynamicPaymentConfig;
  expiresAt: number;
} | null = null;

/**
 * Fetches live Admin-configured ecosystem add-on prices and official payment methods
 * (Mercado Pago Pix / Cartão) with instant fallback so UI never flickers.
 */
export function useLiveAddons() {
  const fetchPublicCatalog = useServerFn(getPublicPricingCatalog);
  const [addons, setAddons] = useState<DynamicEcosystemAddon[]>(
    () => cachedLiveCatalog?.addons ?? FALLBACK_ADDONS,
  );
  const [paymentConfig, setPaymentConfig] = useState<DynamicPaymentConfig>(
    () => cachedLiveCatalog?.paymentConfig ?? FALLBACK_PAYMENT_CONFIG,
  );

  useEffect(() => {
    if (cachedLiveCatalog && Date.now() < cachedLiveCatalog.expiresAt) {
      setAddons(cachedLiveCatalog.addons);
      setPaymentConfig(cachedLiveCatalog.paymentConfig);
      return;
    }
    let cancelled = false;
    void fetchPublicCatalog()
      .then((res) => {
        if (cancelled || !res?.ok) return;
        const nextAddons = res.ecosystemAddons?.length ? res.ecosystemAddons : FALLBACK_ADDONS;
        const nextPay = res.paymentConfig ?? FALLBACK_PAYMENT_CONFIG;
        cachedLiveCatalog = {
          addons: nextAddons,
          paymentConfig: nextPay,
          expiresAt: Date.now() + 60_000,
        };
        setAddons(nextAddons);
        setPaymentConfig(nextPay);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [fetchPublicCatalog]);

  const getAddon = (id: string) => addons.find((a) => a.id === id);
  const getPrice = (id: string, fallback: number) => getAddon(id)?.priceBrl ?? fallback;

  return { addons, paymentConfig, getAddon, getPrice };
}

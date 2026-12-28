import { BASIC_SITE_HOSTING } from './site-hosting-offer';
import { hasExactPaidAmount, isAllowedMercadoPagoMethod, type MercadoPagoReceipt } from './payment-integrity';
import { GLOBAL_PLANS } from './pricing-catalog';
import { TOKEN_PACKS, VIDEO_CREDIT_PACKS } from './token-packs';

export type EcosystemAddonPack = {
  id: typeof BASIC_SITE_HOSTING.id | 'site-publish-49' | 'crm-funnel' | 'prospecting-wa' | 'erp-finance' | 'ecosystem-combo';
  label: string;
  priceBrl: number;
  tokens: number;
  credits: number;
};

export const ECOSYSTEM_ADDON_PACKS: EcosystemAddonPack[] = [
  { id: 'site-publish-49', label: 'Publicar Site + Domínio Próprio + CRM (Mensal)', priceBrl: 49, tokens: 250_000, credits: 0 },
  { id: 'crm-funnel', label: 'CRM & Funil de Vendas (Mensal)', priceBrl: 79, tokens: 250_000, credits: 0 },
  { id: 'prospecting-wa', label: 'Prospecção & WhatsApp IA (Mensal)', priceBrl: 79, tokens: 500_000, credits: 0 },
  { id: 'erp-finance', label: 'ERP & Financeiro Completo (Mensal)', priceBrl: 79, tokens: 500_000, credits: 0 },
  { id: 'ecosystem-combo', label: 'Combo Ecossistema Completo (CRM + Prospecção + ERP)', priceBrl: 179, tokens: 1_500_000, credits: 3 },
  { id: BASIC_SITE_HOSTING.id, label: BASIC_SITE_HOSTING.label, priceBrl: BASIC_SITE_HOSTING.priceBrl, tokens: 0, credits: 0 },
];

/** What the customer is buying through Mercado Pago (tokens, video credits, ecosystem addon or a plan). */
export type MpStoreItem =
  | { kind: 'token_pack'; packId: string }
  | { kind: 'credit_pack'; packId: string }
  | { kind: 'ecosystem_addon'; packId: string }
  | { kind: 'plan'; planId: string; interval: 'month' | 'year' };

export type MpStoreGrant = {
  kind: MpStoreItem['kind'];
  ref: string; // pack id or "planId:interval"
  title: string;
  amountBrl: number;
  tokens: number;
  credits: number;
  planId?: string;
  interval?: 'month' | 'year';
};

/** Price and what is granted always come from the server catalog, never from the browser. */
export function resolveMpStoreItem(item: MpStoreItem): MpStoreGrant | null {
  if (item.kind === 'token_pack') {
    const p = TOKEN_PACKS.find((x) => x.id === item.packId);
    if (!p) return null;
    return { kind: item.kind, ref: p.id, title: `Clauthor · ${p.label}`, amountBrl: p.priceBrl, tokens: p.tokens, credits: 0 };
  }
  if (item.kind === 'credit_pack') {
    const p = VIDEO_CREDIT_PACKS.find((x) => x.id === item.packId);
    if (!p) return null;
    return { kind: item.kind, ref: p.id, title: `Clauthor · ${p.label}`, amountBrl: p.priceBrl, tokens: 0, credits: p.credits };
  }
  if (item.kind === 'ecosystem_addon') {
    const p = ECOSYSTEM_ADDON_PACKS.find((x) => x.id === item.packId);
    if (!p) return null;
    return { kind: item.kind, ref: p.id, title: `Clauthor · ${p.label}`, amountBrl: p.priceBrl, tokens: p.tokens, credits: p.credits };
  }
  const plan = GLOBAL_PLANS.find((x) => x.id === item.planId);
  if (!plan || (item.interval !== 'month' && item.interval !== 'year')) return null;
  const amountBrl = item.interval === 'year' ? plan.annualPriceBrl * 12 : plan.monthlyPriceBrl;
  return {
    kind: 'plan',
    ref: `${plan.id}:${item.interval}`,
    title: `Clauthor · Plano ${plan.name} (${item.interval === 'year' ? 'Anual' : 'Mensal'})`,
    amountBrl,
    tokens: plan.tokensLimit,
    credits: plan.creditsIncluded,
    planId: plan.id,
    interval: item.interval,
  };
}

/** external_reference format: "<kind>|<userId>|<ref>" */
export function buildMpStoreReference(userId: string, grant: MpStoreGrant): string {
  return `${grant.kind}|${userId}|${grant.ref}`;
}

export function parseMpStoreReference(ref: unknown): { userId: string; item: MpStoreItem } | null {
  if (typeof ref !== 'string') return null;
  const [kind, userId, itemRef] = ref.split('|');
  if (!userId || !itemRef) return null;
  if (kind === 'token_pack' || kind === 'credit_pack' || kind === 'ecosystem_addon') {
    return { userId, item: { kind, packId: itemRef } };
  }
  if (kind === 'plan') {
    const [planId, interval] = itemRef.split(':');
    if (interval !== 'month' && interval !== 'year') return null;
    return { userId, item: { kind, planId, interval } };
  }
  return null;
}

/** A payment unlocks only when approved, in BRL and for exactly the catalog price. */
export function isMpPaymentValidFor(
  payment: MercadoPagoReceipt,
  grant: MpStoreGrant,
): boolean {
  return hasExactPaidAmount(payment, grant.amountBrl) && isAllowedMercadoPagoMethod(payment);
}

/** Allowed hosts for Mercado Pago return pages (MP rejects preview hosts). */
export function pickMpReturnOrigin(raw: string | undefined): string {
  const allowed = ['clauthor.com', 'www.clauthor.com', 'clauthor-product-film-studio.lovable.app'];
  try {
    const u = new URL(raw ?? '');
    if (u.protocol === 'https:' && allowed.includes(u.hostname)) return `https://${u.hostname}`;
  } catch {
    // fall through
  }
  return 'https://clauthor.com';
}

/** An authorized subscription charge may be scheduled, failed, or paid. Both provider objects must confirm the same capture. */
export function isMpSubscriptionPaymentValid(
  invoice: { preapproval_id?: string; payment?: {id?:number;status?:string} },
  payment: MercadoPagoReceipt,
  preapprovalId: string,
  grant: MpStoreGrant,
): boolean {
  return invoice.preapproval_id===preapprovalId && Boolean(invoice.payment?.id) &&
    String(invoice.payment?.id)===String(payment.id) && invoice.payment?.status==='approved' &&
    payment.payment_type_id === 'credit_card' && isMpPaymentValidFor(payment,grant);
}


import { hasExactPaidAmount, isAllowedMercadoPagoMethod, type MercadoPagoReceipt } from './payment-integrity';

/**
 * Standalone project offer, not an album, subscription or balance top-up.
 * Homologation only: a dedicated checkout and durable project entitlement must
 * be integrated and validated before selling this offer to customers.
 */
export const BRAND_COMPLETE_OFFER = {
  id: 'brand-complete-v3',
  title: 'Clauthor Brand Completo',
  priceCents: 9900,
  artCount: 15,
  videoCount: 2,
  videoDurationSeconds: 8,
  projectCount: 1,
  billingCycle: 'one_time',
  status: 'homologation',
  features: [
    'Naming e pesquisa preliminar de domínio e INPI',
    'Logo profissional, paleta e tipografia',
    'Brand DNA e manual da marca',
    '15 artes para redes sociais com planejamento e legendas',
    'Mockups profissionais',
    'Criação de site de uma página em rascunho',
    '1 vídeo Influencer IA de 8 segundos',
    '1 vídeo publicitário de 8 segundos',
  ],
  exclusions: [
    'Publicação e hospedagem do site',
    'Compra de domínio e taxas INPI',
    'Vídeos adicionais e gerações extras',
  ],
} as const;

export const BRAND_COMMERCIAL_OFFER = {
  id: 'brand-commercial-v1', priceCents: 3000, videoCount: 1, videoDurationSeconds: 8,
  billingCycle: 'one_time', status: 'homologation',
} as const;
export function formatBrandCommercialPrice(): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(BRAND_COMMERCIAL_OFFER.priceCents / 100);
}

export function formatBrandCompletePrice(): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format(BRAND_COMPLETE_OFFER.priceCents / 100);
}

/** Inputs to verification must be read from durable, server-owned storage, not
 * accepted as an order from the client. This pure contract does not create
 * orders, charge a payment, or grant generation rights by itself. */
export type BrandCompleteOrder = {
  id: string;
  ownerId: string;
  projectId: string;
  nameId: string;
  offerId: typeof BRAND_COMPLETE_OFFER.id;
  amountCents: number;
  artCount: number;
  paymentId: string;
};

export type BrandCompleteProject = Pick<BrandCompleteOrder, 'ownerId' | 'projectId' | 'nameId'>;

export function brandCompletePaymentReference(orderId: string): string {
  return `${BRAND_COMPLETE_OFFER.id}|${orderId}`;
}

export function verifyBrandCompleteReceipt(
  order: BrandCompleteOrder,
  project: BrandCompleteProject,
  receipt: MercadoPagoReceipt,
): boolean {
  return Boolean(order.id && order.ownerId && order.projectId && order.nameId) &&
    order.ownerId === project.ownerId &&
    order.projectId === project.projectId &&
    order.nameId === project.nameId &&
    order.offerId === BRAND_COMPLETE_OFFER.id &&
    order.amountCents === BRAND_COMPLETE_OFFER.priceCents &&
    order.artCount === BRAND_COMPLETE_OFFER.artCount &&
    /^\d+$/.test(order.paymentId) &&
    String(receipt.id ?? '') === order.paymentId &&
    receipt.external_reference === brandCompletePaymentReference(order.id) &&
    hasExactPaidAmount(receipt, order.amountCents / 100) &&
    isAllowedMercadoPagoMethod(receipt);
}

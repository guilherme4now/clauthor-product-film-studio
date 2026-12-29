import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BRAND_COMPLETE_OFFER, brandCompletePaymentReference, formatBrandCompletePrice, verifyBrandCompleteReceipt, type BrandCompleteOrder } from '@/lib/billing/brand-complete-offer';
import { resolveMpStoreItem } from '@/lib/billing/mp-store-catalog';
import type { MercadoPagoReceipt } from '@/lib/billing/payment-integrity';
import { BrandCompleteOfferPreview } from '@/components/admin/brand-complete-offer-preview';

const order: BrandCompleteOrder = {
  id: 'order-1', ownerId: 'owner-1', projectId: 'project-1', nameId: 'name-1',
  offerId: BRAND_COMPLETE_OFFER.id, amountCents: 17899, artCount: 15, paymentId: '12345',
};
const project = { ownerId: order.ownerId, projectId: order.projectId, nameId: order.nameId };
const receipt: MercadoPagoReceipt = {
  id: 12345, status: 'approved', currency_id: 'BRL', transaction_amount: 178.99,
  payment_method_id: 'pix', external_reference: brandCompletePaymentReference(order.id),
};

afterEach(cleanup);

describe('Brand Complete commercial contract (homologation)', () => {
  it('has an exact one-time price and covers one project with 15 social arts', () => {
    expect(BRAND_COMPLETE_OFFER).toMatchObject({ priceCents: 17899, artCount: 15, videoCount: 1, videoDurationSeconds: 8, projectCount: 1, billingCycle: 'one_time', status: 'homologation' });
    expect(formatBrandCompletePrice().replace(/\s/g, '')).toBe('R$178,99');
  });
  it('accepts only a matching confirmed receipt at the offer price', () => {
    expect(verifyBrandCompleteReceipt(order, project, receipt)).toBe(true);
    expect(verifyBrandCompleteReceipt(order, project, { ...receipt, payment_method_id: 'visa', payment_type_id: 'credit_card' })).toBe(true);
  });
  it.each([
    { status: 'pending' }, { status: 'rejected' }, { status: 'refunded' },
    { transaction_amount: 89 }, { transaction_amount: 1 }, { transaction_amount: 90 },
    { currency_id: 'USD' }, { transaction_amount_refunded: 0.01 },
    { payment_method_id: 'bolbradesco' }, { id: 12346 },
    { external_reference: 'another-order' },
  ])('rejects invalid receipt %j', patch => {
    expect(verifyBrandCompleteReceipt(order, project, { ...receipt, ...patch })).toBe(false);
  });
  it.each([{ ownerId: 'other' }, { projectId: 'other' }, { nameId: 'other' }])('rejects a different project scope %j', patch => {
    expect(verifyBrandCompleteReceipt(order, { ...project, ...patch }, receipt)).toBe(false);
  });
  it('rejects altered order terms or an empty payment id', () => {
    for (const patch of [{ amountCents: 1 }, { artCount: 30 }, { paymentId: '' }, { id: '' }]) {
      expect(verifyBrandCompleteReceipt({ ...order, ...patch }, project, receipt)).toBe(false);
    }
  });
  it('does not make a project offer purchasable as a token pack or recurring add-on', () => {
    for (const kind of ['token_pack', 'credit_pack', 'ecosystem_addon'] as const) {
      expect(resolveMpStoreItem({ kind, packId: BRAND_COMPLETE_OFFER.id })).toBeNull();
    }
    expect(resolveMpStoreItem({ kind: 'ecosystem_addon', packId: 'site-publish-49' })?.amountBrl).toBe(49);
  });
  it('shows the offer only as a preview with no payment action', () => {
    render(<BrandCompleteOfferPreview/>);
    expect(screen.getByRole('region', { name: 'Oferta Brand Completo' })).toBeInTheDocument();
    expect(screen.getByText('Em homologação · venda desativada')).toBeInTheDocument();
    expect(screen.getByText('15 artes para redes sociais com planejamento e legendas')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

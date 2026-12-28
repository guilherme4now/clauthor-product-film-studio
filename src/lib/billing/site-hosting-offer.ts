/** Website-only hosting. This SKU is deliberately distinct from the old CRM add-on. */
export const BASIC_SITE_HOSTING = {
  id: 'site-hosting-10',
  priceBrl: 10,
  days: 30,
  label: 'Hospedagem básica de site',
  description: 'Criação e edição de site por modelo grátis. Hospedagem de um site por 30 dias no endereço do Clauthor. Sem CRM, tokens de IA ou compra de domínio.',
} as const;

export type BasicHostingBinding = { ownerId: string; projectId: string };
export type HostingPayment = {
  userId?: string; provider?: string; externalId?: string; status?: string;
  providerConfirmed?: boolean; amountBrl?: number; paidAt?: string; productId?: string;
};

export function basicHostingPaymentState(
  userId: string, payment: HostingPayment, hasGrant: boolean, now = Date.now(),
): 'active' | 'expired' | 'review' {
  if (!userId || payment.userId !== userId || payment.productId !== BASIC_SITE_HOSTING.id ||
      payment.provider !== 'mercadopago' || !/^\d+$/.test(payment.externalId ?? '') ||
      payment.status !== 'approved' || payment.providerConfirmed !== true ||
      payment.amountBrl !== BASIC_SITE_HOSTING.priceBrl || !hasGrant) return 'review';
  const date = Date.parse(payment.paidAt ?? '');
  if (!Number.isFinite(date) || !Number.isFinite(now) || date > now) return 'review';
  return now < date + BASIC_SITE_HOSTING.days * 86_400_000 ? 'active' : 'expired';
}

export function sameBasicHostingBinding(a: BasicHostingBinding, b: BasicHostingBinding): boolean {
  return Boolean(a.ownerId && a.projectId && a.ownerId === b.ownerId && a.projectId === b.projectId);
}

/** The adapter's create operation must be create-only, not an upsert. Re-read on
 * conflicts/network uncertainty so repeated calls resume the same project.
 */
export async function claimBasicHostingBinding(
  wanted: BasicHostingBinding,
  store: { read: () => Promise<BasicHostingBinding | null>; create: (binding:BasicHostingBinding) => Promise<boolean> },
): Promise<BasicHostingBinding> {
  if (!wanted.ownerId || !wanted.projectId) throw new Error('Projeto de hospedagem inválido.');
  let existing = await store.read();
  if (!existing) {
    if (await store.create(wanted)) return wanted;
    existing = await store.read();
  }
  if (!existing || !sameBasicHostingBinding(existing,wanted)) throw new Error('A hospedagem básica já está vinculada a outro site. Edite o site original; não faça outra cobrança.');
  return wanted;
}

import {describe,it,expect} from 'vitest';
import {confirmedRevenueByMonth} from '@/lib/billing/confirmed-revenue';
import {isMpPaymentValidFor,isMpSubscriptionPaymentValid,resolveMpStoreItem} from '@/lib/billing/mp-store-catalog';
const grant=resolveMpStoreItem({kind:'plan',planId:'essential',interval:'month'})!;
const payment={id:55,status:'approved',currency_id:'BRL',payment_type_id:'credit_card',transaction_amount:117};
const invoice={preapproval_id:'sub1',payment:{id:55,status:'approved'}};
describe('verified billing',()=>{
  it('requires exact paid amount and currency',()=>{
    expect(isMpPaymentValidFor(payment,grant)).toBe(true);
    expect(isMpPaymentValidFor({...payment,transaction_amount:116.99},grant)).toBe(false);
    expect(isMpPaymentValidFor({...payment,currency_id:undefined},grant)).toBe(false);
  });
  it('does not grant on authorization, failed or mismatched invoice',()=>{
    expect(isMpSubscriptionPaymentValid(invoice,payment,'sub1',grant)).toBe(true);
    expect(isMpSubscriptionPaymentValid({...invoice,payment:{id:55,status:'authorized'}},payment,'sub1',grant)).toBe(false);
    expect(isMpSubscriptionPaymentValid(invoice,{...payment,status:'rejected'},'sub1',grant)).toBe(false);
    expect(isMpSubscriptionPaymentValid(invoice,{...payment,id:56},'sub1',grant)).toBe(false);
    expect(isMpSubscriptionPaymentValid(invoice,payment,'sub2',grant)).toBe(false);
  });
  it('counts only verified approved unique gross payments and excludes old unverified amounts',()=>{
    const paid={provider:'mercadopago',externalId:'1',status:'approved',providerConfirmed:true,paidAt:'2026-12-01T03:00:00Z',amountBrl:117,totalPaidBrl:130};
    const result=confirmedRevenueByMonth([paid,paid,{...paid,externalId:'2',status:'refunded'},{...paid,externalId:'3',providerConfirmed:false}],new Date('2026-12-17T15:00:00Z'));
    expect(result.months.at(-1)).toEqual({month:'2026-12',received:117,transactions:1});
    expect(result.excluded).toBe(1);
  });
});


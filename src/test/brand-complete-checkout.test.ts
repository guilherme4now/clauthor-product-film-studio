import { describe, expect, it } from 'vitest';
import { buildBrandCompleteCheckoutIntent as build, verifyBrandCompleteCheckoutApproval as verify, type BrandCompleteCheckoutRow } from '@/lib/billing/brand-complete-checkout';
import { brandCompletePaymentReference } from '@/lib/billing/brand-complete-offer';
const ids=Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
const row: BrandCompleteCheckoutRow={id:ids[0],owner_id:ids[1],project_id:ids[2],name_id:ids[3],offer_id:'brand-complete-v1',amount_cents:8990,art_count:15,status:'awaiting_payment',checkout_state:'creating',checkout_method:'pix',checkout_request_id:ids[4],payment_id:null};
const project={ownerId:ids[1],projectId:ids[2],nameId:ids[3]};
const receipt={id:'12345',status:'approved',currency_id:'BRL',transaction_amount:89.90,payment_method_id:'pix',external_reference:brandCompletePaymentReference(row.id)};
describe('Brand Complete checkout contract (no provider call)',()=>{
  it('builds the exact single product for the persisted checkout claim',()=>{
    const payload=build({action:'start',order:row},project);
    expect(payload.item).toMatchObject({id:'brand-complete-v1',quantity:1,currency_id:'BRL',unit_price:89.90});
    expect(payload.externalReference).toBe(receipt.external_reference);
    expect(payload.idempotencyKey).toBe(ids[4]);
  });
  it.each(['resume','in_flight','review'] as const)('does not start a second checkout for %s',action=>{
    expect(()=>build({action,order:row},project)).toThrow('brand_checkout_not_claimed');
  });
  it('rejects price, count, owner, method and payment identity tampering',()=>{
    for(const patch of [{amount_cents:1},{art_count:16},{owner_id:ids[0]},{checkout_method:null},{payment_id:'12345'},{status:'paid'}] as Partial<BrandCompleteCheckoutRow>[])
      expect(()=>build({action:'start',order:{...row,...patch}},project)).toThrow();
  });
  it('verifies provider approval only with correct order, project and chosen method',()=>{
    expect(verify(row,project,receipt)).toBe(true);
    expect(verify({...row,checkout_method:'checkout'},project,receipt)).toBe(false);
    expect(verify({...row,checkout_method:'checkout'},project,{...receipt,payment_type_id:'credit_card',payment_method_id:'visa'})).toBe(true);
    expect(verify({...row,payment_id:'999'},project,receipt)).toBe(false);
    expect(verify(row,{...project,ownerId:ids[0]},receipt)).toBe(false);
    expect(verify(row,project,{...receipt,status:'pending'})).toBe(false);
    expect(verify(row,project,{...receipt,transaction_amount_refunded:.01})).toBe(false);
    expect(verify({...row,status:'revoked'},project,receipt)).toBe(false);
  });
});

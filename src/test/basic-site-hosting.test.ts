import {describe,expect,it} from 'vitest';
import {BASIC_SITE_HOSTING,basicHostingPaymentState,claimBasicHostingBinding,sameBasicHostingBinding,type BasicHostingBinding,type HostingPayment} from '@/lib/billing/site-hosting-offer';
import {resolveMpStoreItem} from '@/lib/billing/mp-store-catalog';
import {buildDefaultEcosystemAddons} from '@/lib/billing/plans-store.server';
import {createMemoryBrandRepository} from '@/lib/brand-launch/repository';
import {publishImportedSite,getOwnedImportedSite,listImportedSites} from '@/lib/templates/imported-site-publication.server';
import {initialSiteDraft} from '@/lib/templates/imported-site-editor';
const now=Date.parse('2026-12-27T12:00:00Z');
const receipt:HostingPayment={userId:'alice',productId:BASIC_SITE_HOSTING.id,provider:'mercadopago',externalId:'123',status:'approved',providerConfirmed:true,amountBrl:10,paidAt:'2026-12-27T11:00:00Z'};
describe('standalone website hosting',()=>{
  it('sets the new server-priced SKU with no AI/CRM credits and preserves legacy',()=>{
    expect(resolveMpStoreItem({kind:'ecosystem_addon',packId:BASIC_SITE_HOSTING.id})).toMatchObject({amountBrl:10,tokens:0,credits:0});
    expect(resolveMpStoreItem({kind:'ecosystem_addon',packId:'site-publish-49'})).toMatchObject({amountBrl:49,tokens:250000});
    expect(buildDefaultEcosystemAddons().find(a=>a.id===BASIC_SITE_HOSTING.id)).toMatchObject({active:false,billingCycle:'monthly',priceBrl:10});
  });
  it('renews only for 30 days from confirmed payment, never from page reload',()=>{
    expect(basicHostingPaymentState('alice',receipt,true,now)).toBe('active');
    const expires=Date.parse(receipt.paidAt!)+30*86400000;
    expect(basicHostingPaymentState('alice',receipt,true,expires-1)).toBe('active');
    expect(basicHostingPaymentState('alice',receipt,true,expires)).toBe('expired');
  });
  it.each([{userId:'bob'},{productId:'site-publish-49'},{amountBrl:0.1},{status:'pending'},{status:'refunded'},{providerConfirmed:false},{provider:'stripe'},{externalId:'bad'},{paidAt:'invalid'},{paidAt:'2026-12-28T00:00:00Z'}])('rejects invalid payment %j',patch=>{
    expect(basicHostingPaymentState('alice',{...receipt,...patch},true,now)).toBe('review');
  });
  it('requires an applied purchase event and the correct project binding',()=>{
    expect(basicHostingPaymentState('alice',receipt,false,now)).toBe('review');
    expect(sameBasicHostingBinding({ownerId:'alice',projectId:'project-a'},{ownerId:'alice',projectId:'project-b'})).toBe(false);
    expect(sameBasicHostingBinding({ownerId:'alice',projectId:'project-a'},{ownerId:'bob',projectId:'project-a'})).toBe(false);
  });
  it('uses a create-only claim under simultaneous requests and resumes the same project',async()=>{
    let existing:BasicHostingBinding|null=null;
    const store={read:async()=>existing,create:async(wanted:BasicHostingBinding)=>{if(existing)return false;existing=wanted;return true;}};
    const results=await Promise.allSettled([
      claimBasicHostingBinding({ownerId:'alice',projectId:'a'},store),
      claimBasicHostingBinding({ownerId:'alice',projectId:'b'},store),
    ]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect(results.filter(r=>r.status==='rejected')).toHaveLength(1);
    expect(existing).not.toBeNull();
    await expect(claimBasicHostingBinding(existing!,store)).resolves.toEqual(existing);
  });
  it('blocks a second project simulated using the same hosting binding, keeps draft and lets same project resume',async()=>{
    const repo=createMemoryBrandRepository();
    const input={templateId:'tavola',draft:{...initialSiteDraft(),name:'Restaurante A',font:'Original' as const}};
    let bound:string|undefined;
    const bind=async(projectId:string)=>{
      if(bound&&bound!==projectId)throw new Error('Já vinculado');
      bound=projectId;return {ownerId:'alice',projectId};
    };
    const first=await publishImportedSite(repo,'alice',input,'active',bind);
    expect((await getOwnedImportedSite(repo,'alice',first.runId)).publication.basicHosting?.projectId).toBe(bound);
    await expect(publishImportedSite(repo,'alice',input,'active',bind)).rejects.toThrow('Já vinculado');
    const sites=await listImportedSites(repo,'alice','tavola');
    expect(sites.filter(s=>s.published)).toHaveLength(1);
    expect(sites.filter(s=>!s.published)).toHaveLength(1);
    expect((await publishImportedSite(repo,'alice',{...input,runId:first.runId},'active',bind)).subdomain).toBe(first.subdomain);
  });
});

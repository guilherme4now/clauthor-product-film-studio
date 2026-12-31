import {describe,expect,it} from 'vitest';
import {createMemoryBrandRepository} from '@/lib/brand-launch/repository';
import {brandBriefSchema} from '@/lib/brand-launch/domain';
import {normalizeBrandDNA} from '@/lib/brand-launch/brand-dna';
import {generateVisualIdentity} from '@/lib/brand-launch/visual-identity';
import {generateWebsiteFromBrand} from '@/lib/brand-launch/website';
import {prepareNativeDomain,verifyNativeDomain} from '@/lib/brand-launch/native-domain.server';
const brief=brandBriefSchema.parse({brief:'Cafeteria teste em ambiente local'});
async function setup(){
 const r=createMemoryBrandRepository(),{project,run}=await r.createProjectAndRun('owner',brief);
 const dna=normalizeBrandDNA({name:'Cafe'},{name:'Cafe',brief:brief.brief})!;
 await r.saveWebsite('owner',project.id,generateWebsiteFromBrand(dna,generateVisualIdentity(dna),[]));
 return {r,project,run};
}
describe('native site domain proof without false hosting activation',()=>{
 it('creates a stable owner-bound challenge, rejects other users and invalid hostnames',async()=>{
  const {r,run}=await setup();
  const domain=await prepareNativeDomain(r,'owner',run.id,'www.example.com');
  expect((await prepareNativeDomain(r,'owner',run.id,'www.example.com')).token).toBe(domain.token);
  await expect(prepareNativeDomain(r,'other',run.id,'www.example.com')).rejects.toThrow('não encontrado');
  await expect(prepareNativeDomain(r,'owner',run.id,'clauthor.com')).rejects.toThrow('válido');
 });
 it('checks independent TXT and CNAME records but never marks certificate or live domain active',async()=>{
  const {r,project,run}=await setup();
  const d=await prepareNativeDomain(r,'owner',run.id,'www.example.com');
  const dns=(txt:boolean)=>async(input:RequestInfo|URL)=>{
   const url=new URL(input.toString()),name=url.searchParams.get('name');
   const answer=url.searchParams.get('type')==='TXT'?{name,type:16,data:txt?'"'+d.token+'"':'"wrong"'}:{name,type:5,data:'sites.clauthor.site.'};
   return Response.json({Status:0,Answer:[answer]});
  };
  expect(await verifyNativeDomain(r,'owner',run.id,dns(false) as typeof fetch)).toMatchObject({ownershipVerified:false,cnameVerified:true,httpsActive:false});
  expect(await verifyNativeDomain(r,'owner',run.id,dns(true) as typeof fetch)).toMatchObject({ownershipVerified:true,cnameVerified:true,httpsActive:false,domain:{dnsVerified:true}});
  expect((await r.getWebsite('owner',project.id))?.published).toBe(false);
  expect((await r.getWebsite('owner',project.id))?.customDomain).toBe('');
 });
});

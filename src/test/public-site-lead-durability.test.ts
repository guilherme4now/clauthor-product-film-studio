import {beforeEach,describe,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({published:vi.fn(),save:vi.fn(),access:vi.fn()}));
vi.mock('@tanstack/react-router',()=>({createFileRoute:()=> (options:unknown)=>options}));
vi.mock('@/lib/brand-launch/supabase-repository.server',()=>({getServerBrandRepository:()=>({getPublishedWebsiteBySubdomain:mocks.published})}));
vi.mock('@/lib/ecosystem/suite.server',()=>({createCrmLead:mocks.save}));
vi.mock('@/lib/templates/site-publication-access.server',()=>({readSitePublicationAccess:mocks.access}));
import {Route} from '@/routes/api/public/site-lead';
const post=(Route as unknown as {server:{handlers:{POST:(args:{request:Request})=>Promise<Response>}}}).server.handlers.POST;
const request=()=>new Request('https://clauthor.com/api/public/site-lead',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({subdomain:'cafe',name:'Cliente teste',contact:'teste@example.com',message:'Quero informações'})});
const website={subdomain:'cafe',brandName:'Café Teste',nativeHosting:{kind:'crm'}};
beforeEach(()=>{vi.clearAllMocks();mocks.access.mockResolvedValue('active');mocks.published.mockResolvedValue({website,ownerUserId:'owner-a'});mocks.save.mockResolvedValue({id:'lead'});});
describe('public site contacts',()=>{
 it('returns success only after durable owner-scoped CRM save',async()=>{
  const response=await post({request:request()});expect(response.status).toBe(200);
  expect(mocks.save).toHaveBeenCalledWith('owner-a',expect.objectContaining({brandName:'Café Teste',source:'site'}),{requireDurable:true});
  expect(await response.json()).toMatchObject({ok:true,routedTo:['clauthor_crm']});
 });
 it('does not silently acknowledge a missing owner or a failed CRM save',async()=>{
  mocks.published.mockResolvedValueOnce({website});
  expect((await post({request:request()})).status).toBe(503);expect(mocks.save).not.toHaveBeenCalled();
  mocks.save.mockRejectedValueOnce(new Error('offline'));
  const response=await post({request:request()});expect(response.status).toBe(503);expect(await response.json()).toMatchObject({ok:false});
 });
 it('cannot post leads to basic hosting or suspended CRM sites',async()=>{
  mocks.published.mockResolvedValueOnce({website:{...website,nativeHosting:{kind:'basic'}},ownerUserId:'owner-a'});
  expect((await post({request:request()})).status).toBe(404);
  mocks.access.mockResolvedValueOnce('review');
  expect((await post({request:request()})).status).toBe(503);expect(mocks.save).not.toHaveBeenCalled();
 });
});

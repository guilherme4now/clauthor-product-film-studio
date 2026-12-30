import { beforeEach,describe,it,expect,vi } from 'vitest';
const mocks=vi.hoisted(()=>({upload:vi.fn(),list:vi.fn(),download:vi.fn(),from:vi.fn(),getProject:vi.fn(),middleware:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const builder={middleware:(v:unknown)=>{mocks.middleware(v);return builder;},inputValidator:()=>builder,handler:(f:unknown)=>f};return builder;}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:'auth-required'}));
vi.mock('@/lib/backend/clients.server',()=>({createServiceClient:()=>({storage:{from:mocks.from}})}));
vi.mock('@/lib/brand-launch/supabase-repository.server',()=>({getServerBrandRepository:()=>({getProject:mocks.getProject})}));
import {saveSiteDraftVersion,listSiteDraftVersions,loadSiteDraftVersion} from '@/lib/templates/site-draft-vault.functions';
import {siteDraftVaultRecordSchema,siteDraftFolder,siteDraftVersionName,parseSiteDraftVersion,type SiteDraftVaultRecord} from '@/lib/templates/site-draft-vault';
import {createCustomSiteBlock} from '@/lib/templates/custom-site-block';
import {initialSiteDraft} from '@/lib/templates/imported-site-editor';
const record=siteDraftVaultRecordSchema.parse({templateId:'tavola',draft:{...initialSiteDraft(),name:'Café do Guilherme',extraSections:{'index.html':[createCustomSiteBlock('text','one')]}}});
const id=siteDraftVersionName(record,Date.parse('2026-12-30T14:00:00Z'),'b06828ba-f865-4532-bcf2-48866c288eff');
const owner={owner:'alice',scope:'account'};
const context={userId:'alice'};
const save=saveSiteDraftVersion as unknown as (a:{data:typeof owner & {record:SiteDraftVaultRecord};context:typeof context})=>Promise<{version:{id:string}}>;
const list=listSiteDraftVersions as unknown as (a:{data:typeof owner;context:typeof context})=>Promise<{versions:{id:string}[]}>;
const load=loadSiteDraftVersion as unknown as (a:{data:typeof owner & {id:string};context:typeof context})=>Promise<{record:SiteDraftVaultRecord}>;
beforeEach(()=>{for(const fn of [mocks.upload,mocks.list,mocks.download,mocks.from,mocks.getProject])fn.mockClear();mocks.from.mockReturnValue({upload:mocks.upload,list:mocks.list,download:mocks.download});mocks.upload.mockResolvedValue({error:null});mocks.list.mockResolvedValue({data:[{name:id},{name:'malformed.json'}],error:null});mocks.download.mockResolvedValue({data:{size:500,text:async()=>JSON.stringify(record)},error:null});mocks.getProject.mockResolvedValue(null);});
describe('private versioned site drafts',()=>{
  it('saves immutable revisions and retrieves the exact blocks and branding',async()=>{
    expect(mocks.middleware).toHaveBeenCalledWith(['auth-required']);
    const first=await save({data:{...owner,record},context});
    const second=await save({data:{...owner,record},context});
    expect(first.version.id).not.toBe(second.version.id);
    expect(mocks.upload).toHaveBeenCalledWith('alice/site-draft-vault/v1/account/'+first.version.id,expect.anything(),{contentType:'application/json',upsert:false});
    expect((await list({data:owner,context})).versions.map(v=>v.id)).toEqual([id]);
    expect((await load({data:{...owner,id},context})).record).toEqual(record);
    expect(parseSiteDraftVersion(id)?.label).toBe('cafe do guilherme');
  });
  it('prevents cross-account and unowned project access before accessing storage',async()=>{
    await expect(save({data:{...owner,record},context:{userId:'bob'}})).rejects.toThrow('conta mudou');
    await expect(list({data:owner,context:{userId:'bob'}})).rejects.toThrow('conta mudou');
    await expect(load({data:{...owner,id},context:{userId:'bob'}})).rejects.toThrow('conta mudou');
    await expect(list({data:{...owner,scope:'b06828ba-f865-4532-bcf2-48866c288eff'},context})).rejects.toThrow('Projeto não encontrado');
    expect(mocks.from).not.toHaveBeenCalled();
    expect(()=>siteDraftFolder('alice','alice','../../bob')).toThrow();
  });
  it('accepts incomplete names but rejects unknown pages, invalid assets, invalid models and unsafe scopes',()=>{
    expect(siteDraftVaultRecordSchema.safeParse({...record,draft:{...record.draft,name:''}}).success).toBe(true);
    expect(siteDraftVaultRecordSchema.safeParse({...record,draft:{...record.draft,extraSections:{'missing.html':[createCustomSiteBlock('faq','two')]}}}).success).toBe(false);
    expect(siteDraftVaultRecordSchema.safeParse({...record,draft:{...record.draft,pages:{'index.html':{i0:'javascript:alert(1)'}}}}).success).toBe(false);
    expect(siteDraftVaultRecordSchema.safeParse({...record,templateId:'../tavola'}).success).toBe(false);
    expect(siteDraftVaultRecordSchema.safeParse({...record,templateId:'personalizado-servicos'}).success).toBe(false);
  });
  it('reports storage failures and does not pretend a draft was saved or recovered',async()=>{
    mocks.upload.mockResolvedValueOnce({error:{message:'offline'}});
    await expect(save({data:{...owner,record},context})).rejects.toThrow('Não foi possível guardar');
    mocks.list.mockResolvedValueOnce({error:{message:'offline'}});
    await expect(list({data:owner,context})).rejects.toThrow('Não foi possível consultar');
    mocks.download.mockResolvedValueOnce({error:{message:'offline'}});
    await expect(load({data:{...owner,id},context})).rejects.toThrow('Não foi possível recuperar');
  });
});

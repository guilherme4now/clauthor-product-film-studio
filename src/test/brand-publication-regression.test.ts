import {describe,it,expect,vi} from 'vitest';
vi.mock('@/lib/branding/brand-project-media.server',()=>({loadBrandProjectMediaData:vi.fn(async()=>({}))}));
const mock=vi.hoisted(()=>({db:vi.fn(),legacy:vi.fn(),basic:vi.fn(),bind:vi.fn()}));
vi.mock('@/lib/backend/clients.server',async original=>({...await original<typeof import('@/lib/backend/clients.server')>(),createServiceClient:mock.db}));
vi.mock('@/lib/templates/site-publication-access.server',()=>({readSitePublicationAccess:mock.legacy}));
vi.mock('@/lib/templates/basic-site-hosting.server',()=>({readBasicHostingAccess:mock.basic,bindBasicHosting:mock.bind}));
import {createMemoryBrandRepository,type BrandRepository} from '@/lib/brand-launch/repository';
import {createStorageBrandRepository,userBrandStorePath} from '@/lib/brand-launch/storage-repository.server';
import {createSupabaseBrandRepository} from '@/lib/brand-launch/supabase-repository.server';
import {normalizeBrandDNA} from '@/lib/brand-launch/brand-dna';
import {generateVisualIdentity} from '@/lib/brand-launch/visual-identity';
import {generateWebsiteFromBrand,exportWebsiteHtml} from '@/lib/brand-launch/website';
import {generateWebsiteForRun,publishWebsiteForRun,updateWebsiteForRun} from '@/lib/brand-launch/pipeline.server';
import {authorizeNativeSitePublication} from '@/lib/brand-launch/native-site-hosting.server';
import {brandBriefSchema} from '@/lib/brand-launch/domain';
import type {StorageProvider} from '@/lib/ai/providers.server';
const owner='owner-a',brief=brandBriefSchema.parse({brief:'Cafeteria de teste, sem dados reais'});
const dna=normalizeBrandDNA({name:'Café Teste',category:'Cafeteria'},{name:'Café Teste',brief:brief.brief})!;
const identity=generateVisualIdentity(dna);
const website=generateWebsiteFromBrand(dna,identity,[]);
const allow=async()=>({kind:'crm' as const});
async function setup(repo:BrandRepository,user=owner){
 const {project,run}=await repo.createProjectAndRun(user,brief);
 await repo.saveBrandDna(user,project.id,dna);
 await repo.saveVisualIdentity(user,project.id,identity);
 await repo.saveWebsite(user,project.id,{...website,subdomain:'cafe-teste'});
 return {project,run};
}
// Separate adapters share only remote state and remote create-only write arbitration.
function createRemoteStorage(){
 const files=new Map<string,string>(),locks=new Map<string,Promise<void>>();
 let failRead=false;
 const provider=():StorageProvider=>({
  async readJson<T>(p:string,f:T):Promise<T>{return files.has(p)?JSON.parse(files.get(p)!):structuredClone(f);},
  async readJsonStrict<T>(p:string,f:T):Promise<T>{if(failRead)throw new Error('temporary read failure');const raw=files.get(p);await new Promise(r=>setTimeout(r,1));return raw?JSON.parse(raw):structuredClone(f);},
  async withExclusiveWrite<T>(p:string,fn:()=>Promise<T>){
   const before=locks.get(p)??Promise.resolve();let release!:()=>void;
   const current=new Promise<void>(r=>release=r);const next=before.then(()=>current);locks.set(p,next);
   await before;try{return await fn();}finally{release();if(locks.get(p)===next)locks.delete(p);}
  },
  async writeJson(p:string,v:unknown){files.set(p,JSON.stringify(v));},
  async uploadBinary(){},async downloadBinary(){return null;},async removeFiles(paths){for(const p of paths)files.delete(p);},async createSignedUrl(){return null;}
 });
 return {provider,files,setReadFailure:(f:boolean)=>failRead=f};
}

describe('Brand complete — regressions from production audit',()=>{
 it('rejects a native publication without a server-confirmed entitlement',async()=>{
  const repo=createMemoryBrandRepository();const {run}=await setup(repo);
  mock.legacy.mockResolvedValue('purchase_required');mock.basic.mockResolvedValue('purchase_required');
  await expect(publishWebsiteForRun(repo,owner,run.id)).rejects.toThrow('Ative a hospedagem');
  expect(await repo.getPublishedWebsiteBySubdomain('cafe-teste')).toBeNull();
 });
 it('a confirmed basic hosting binding is project scoped, disables CRM and cannot be reused for another project',async()=>{
  mock.legacy.mockResolvedValue('purchase_required');mock.basic.mockResolvedValue('active');
  const repo=createMemoryBrandRepository();const {project,run}=await setup(repo);
  mock.bind.mockImplementation(async(u:string,p:string)=>{if(p!==project.id)throw new Error('outro site');return {ownerId:u,projectId:p};});
  const published=await publishWebsiteForRun(repo,owner,run.id);
  expect(published.nativeHosting).toEqual({kind:'basic',binding:{ownerId:owner,projectId:project.id}});
  expect(exportWebsiteHtml(published,identity)).not.toContain("fetch('/api/public/site-lead'");
  expect(published.conciergeEnabled).toBe(false);
  await expect(authorizeNativeSitePublication(owner,'another-project')).rejects.toThrow('outro site');
 });
 it('confirms publication and permits retry on storage fallback with owner and project metadata',async()=>{
  const storage=createRemoteStorage();
  const repo=createStorageBrandRepository(storage.provider());const {run,project}=await setup(repo);
  expect((await publishWebsiteForRun(repo,owner,run.id,{},allow)).published).toBe(true);
  const otherWorker=createStorageBrandRepository(storage.provider());
  expect(await otherWorker.getPublishedWebsiteBySubdomain('cafe-teste')).toMatchObject({projectId:project.id,ownerUserId:owner});
  expect((await publishWebsiteForRun(otherWorker,owner,run.id,{},allow)).published).toBe(true);
 });
 it('SQL public lookup includes the owner and never returns unapproved draft blocks or slug',async()=>{
  const live={...website,subdomain:'cafe-teste',published:true};
  const draft={...live,subdomain:'novo-cafe',publishedRevision:live,blocks:[]};
  const select=vi.fn();
  const table=(name:string)=>{
   const result={data:name==='website_projects'?{project_id:'p1',user_id:owner,blocks:draft,published_at:'today'}:null};
   const q:any={select:(columns:string)=>{select(columns);return q;},eq:()=>q,not:()=>q,order:()=>q,limit:()=>q,maybeSingle:async()=>result,then:(resolve:any)=>resolve(result)};
   return q;
  };
  mock.db.mockReturnValue({from:table});
  const published=await createSupabaseBrandRepository().getPublishedWebsiteBySubdomain('cafe-teste');
  expect(select).toHaveBeenCalledWith(expect.stringContaining('user_id'));
  expect(published).toMatchObject({projectId:'p1',ownerUserId:owner,website:{subdomain:'cafe-teste',blocks:live.blocks}});
 });
 it('regenerates without losing custom blocks or taking the live site offline',async()=>{
  const repo=createMemoryBrandRepository();const {run}=await setup(repo);
  const custom=website.blocks.map((b,i)=>i===0?{...b,title:'Título personalizado'}:b);
  await updateWebsiteForRun(repo,owner,run.id,{blocks:custom});
  await publishWebsiteForRun(repo,owner,run.id,{},allow);
  const regenerated=await generateWebsiteForRun(repo,owner,run.id,{theme:'modern_bold'});
  expect(regenerated.blocks[0].title).toBe('Título personalizado');
  expect(regenerated.publishedRevision?.theme).not.toBe('modern_bold');
  expect((await repo.getPublishedWebsiteBySubdomain('cafe-teste'))?.website.blocks[0].title).toBe('Título personalizado');
 });
 it('keeps draft modifications private, with old slug active until explicit paid publication',async()=>{
  const remote=createRemoteStorage();const repo=createStorageBrandRepository(remote.provider());const {run}=await setup(repo);
  const published=await publishWebsiteForRun(repo,owner,run.id,{},allow);
  await updateWebsiteForRun(repo,owner,run.id,{subdomain:'cafe-novo',blocks:published.blocks.map((b,i)=>i?b:{...b,title:'Rascunho privado'})});
  const old=await repo.getPublishedWebsiteBySubdomain('cafe-teste');
  expect(old?.website.blocks[0].title).toBe(published.blocks[0].title);
  expect(await repo.getPublishedWebsiteBySubdomain('cafe-novo')).toBeNull();
  await publishWebsiteForRun(repo,owner,run.id,{},allow);
  expect(await repo.getPublishedWebsiteBySubdomain('cafe-teste')).toBeNull();
  expect((await repo.getPublishedWebsiteBySubdomain('cafe-novo'))?.website.blocks[0].title).toBe('Rascunho privado');
 });
 it('simultaneous worker mutations retain both projects, and failed reads never replace existing state',async()=>{
  const remote=createRemoteStorage();const a=createStorageBrandRepository(remote.provider()),b=createStorageBrandRepository(remote.provider());
  const projects=await Promise.all([a.createProjectAndRun(owner,brief),b.createProjectAndRun(owner,brief)]);
  expect((await b.listProjects(owner)).map(x=>x.project.id)).toEqual(expect.arrayContaining(projects.map(x=>x.project.id)));
  const before=remote.files.get(userBrandStorePath(owner));remote.setReadFailure(true);
  await expect(a.createProjectAndRun(owner,brief)).rejects.toThrow('temporary read failure');
  expect(remote.files.get(userBrandStorePath(owner))).toBe(before);
  remote.setReadFailure(false);expect(await b.listProjects(owner)).toHaveLength(2);expect(await b.listProjects('other')).toHaveLength(0);
 });
 it('arbitrates simultaneous publication at the same address across different accounts',async()=>{
  const remote=createRemoteStorage();const a=createStorageBrandRepository(remote.provider()),b=createStorageBrandRepository(remote.provider());
  const [first,second]=await Promise.all([setup(a),setup(b,'other')]);
  const results=await Promise.allSettled([publishWebsiteForRun(a,owner,first.run.id,{},allow),publishWebsiteForRun(b,'other',second.run.id,{},allow)]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect((await a.getPublishedWebsiteBySubdomain('cafe-teste'))?.projectId).toBeTruthy();
 });
});

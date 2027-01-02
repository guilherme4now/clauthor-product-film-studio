import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks=vi.hoisted(()=>({
  memory:vi.fn(),getIdentity:vi.fn(),getVersion:vi.fn(),acquire:vi.fn(),rpc:vi.fn(),
  user:vi.fn(),from:vi.fn(),userDownload:vi.fn(),download:vi.fn(),signed:vi.fn(),planner:vi.fn(),insert:vi.fn(),update:vi.fn(),video:vi.fn(),direct:vi.fn(),check:vi.fn(),release:vi.fn(),settle:vi.fn(),
}));
vi.mock('@/lib/chat/business-context.server',()=>({resolveBusinessChatMemory:mocks.memory}));
vi.mock('@/lib/branding/brand-influencer-identity.server',()=>({loadBrandInfluencerIdentity:mocks.getIdentity,loadBrandInfluencerVersion:mocks.getVersion}));
vi.mock('@/lib/backend/clients.server',()=>({createUserClient:()=>({storage:{from:()=>({download:mocks.userDownload})}}),createServiceClient:()=>({from:mocks.from,rpc:mocks.rpc,storage:{from:()=>({download:mocks.download,createSignedUrl:mocks.signed})}}),env:()=>''}));
vi.mock('@/lib/backend/handlers/shared/supabase-http.server',()=>({userResponseFor:mocks.user}));
vi.mock('@/lib/ai/usage-guard.server',()=>({acquireAiQuota:mocks.acquire,releaseAiQuota:mocks.release,settleAiQuota:mocks.settle}));
vi.mock('@/lib/ai/ai-failover.server',()=>({shouldPreferGoogleAIStudio:vi.fn().mockResolvedValue(false),generateChatWithFailover:vi.fn(),downloadDirectGoogleVeoVideo:vi.fn(),loadBackupAICredentials:vi.fn(),pollDirectGoogleVeoJob:vi.fn(),startDirectGoogleVeoJob:mocks.direct}));
vi.mock('@lovable.dev/ai-gateway',async()=>({...await vi.importActual<typeof import('@lovable.dev/ai-gateway')>('@lovable.dev/ai-gateway'),generateChatCompletion:mocks.planner,generateVideo:mocks.video,getVideo:mocks.check}));
import { handler as planHandler } from '@/lib/backend/handlers/plan-influencer-campaign.server';
import { RequestRejectedError } from '@lovable.dev/ai-gateway';
import { handler as videoHandler } from '@/lib/backend/handlers/generate-influencer-video.server';
import { brandInfluencerIdentitySchema } from '@/lib/branding/brand-influencer-identity';

const id='f47987f3-dd7a-40bf-9848-814d1fb749a1';
const revision='c4ff60bb-6e5f-41a2-979d-5053f62438ab';
const official=brandInfluencerIdentitySchema.parse({projectId:'brand-a',revision,savedAt:'2026-12-27T00:00:00.000Z',
  referencePath:`owner/influencer-brand/brand-a/${revision}.jpg`,
  profile:{gender:'woman',name:'Luna',age:'27',eyes:'',hair:'',skinTone:'',appearance:'natural',bodyType:'',clothing:'',personality:'direta',languageAccent:'Português brasileiro',speechStyle:'calma',extraDetails:'',realPersonAuthorized:true,aiNoticeAccepted:true}});
let draft: Record<string,unknown>;
let campaign: Record<string,unknown>;
let generation: Record<string,unknown>;
let recoveredOperations: Array<{metadata:{providerOperation:string}}>;
let savedTicket: {id:string} | null;
let failPlanSave: boolean;
const request=(body:unknown)=>new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer fake','Content-Type':'application/json'},body:JSON.stringify(body)});
beforeEach(()=>{
  vi.clearAllMocks();
  draft={id,user_id:'owner',product:{brandProjectId:'brand-a',confirmed:true,name:'Café'},influencer:official.profile,product_image_path:'owner/influencer/product-1.jpg',reference_image_path:official.referencePath};
  campaign={id,user_id:'owner',draft_id:id,status:'completed',plan:{revisora:{aprovado:true}},brief:{format:'vertical',brandProjectId:'brand-a',brandIdentityRevision:revision,productImagePath:draft.product_image_path}};
  mocks.user.mockImplementation(async()=>new Response(JSON.stringify({id:'owner'})));
  mocks.memory.mockResolvedValue({projectContext:'Café | tom acolhedor'});
  mocks.getIdentity.mockResolvedValue(official); mocks.getVersion.mockResolvedValue(official);
  generation={id,user_id:'owner',status:'processing',credits_cost:3,video_url:null,error_message:null,provider_operation:null,created_at:new Date(Date.now()-20*60_000).toISOString()};
  recoveredOperations=[]; savedTicket=null; failPlanSave=false;
  mocks.check.mockResolvedValue({status:'in_progress'});
  mocks.from.mockImplementation(table=>{
    let updatePayload:any;
    const query:any={select:()=>query,eq:()=>query,gte:()=>query,is:()=>query,order:()=>query,limit:()=>query,
      maybeSingle:async()=>({data:table==='influencer_drafts'?draft:table==='credit_pricing'?{pricing:{8:3}}:table==='company_profiles'?{credits:10}:table==='video_generations'?(updatePayload?{id}:generation):table==='support_tickets'?savedTicket:table==='influencer_campaigns'&&updatePayload&&failPlanSave?null:campaign,error:table==='influencer_campaigns'&&updatePayload&&failPlanSave?{message:'save failed'}:null}),
      then:(resolve:(v:unknown)=>void)=>Promise.resolve({count:0,data:table==='audit_logs'?recoveredOperations:[],error:null}).then(resolve),
      insert:(payload:unknown)=>{mocks.insert(payload);return query;},single:async()=>({data:{id},error:null}),update:(payload:unknown)=>{updatePayload=payload;mocks.update(payload);return query;}};
    return query;
  });
  mocks.signed.mockResolvedValue({data:null,error:{message:'not found'}});
  mocks.download.mockImplementation(async(path:string)=>path===draft.product_image_path?{data:{arrayBuffer:async()=>new Uint8Array([255,216,255]).buffer,type:'image/jpeg'},error:null}:{data:null,error:{message:'not found'}});
  mocks.rpc.mockImplementation(async(name:string)=>({data:name==='start_video_generation'?id:null,error:null}));
  mocks.direct.mockResolvedValue(null);
  mocks.userDownload.mockResolvedValue({data:null,error:{message:'not found'}});
  mocks.acquire.mockResolvedValue({ok:true,reservation:{}});
});
afterEach(()=>vi.unstubAllGlobals());
describe('Guards de campanha oficial antes de créditos',()=>{
  const brief={description:'Apresente este café artesanal',format:'vertical',durationSeconds:8,style:'natural'};
  it('rejects a stale identity in the draft before acquiring planning quota',async()=>{
    draft.influencer={...official.profile,name:'Outra pessoa'};
    const response=await planHandler(request({draftId:id,brief}));
    expect(response.status).toBe(400);
    expect(mocks.acquire).not.toHaveBeenCalled();
    expect(mocks.planner).not.toHaveBeenCalled();
  });
  it('uses verified brand memory before planning a scoped UGC and keeps the product photo and official presenter', async()=>{
    mocks.download.mockImplementation(async(path:string)=>[draft.product_image_path,official.referencePath].includes(path)?{data:{arrayBuffer:async()=>new Uint8Array([255,216,255]).buffer,type:'image/jpeg'},error:null}:{data:null,error:'missing'});
    mocks.planner.mockResolvedValue({choices:[{message:{content:JSON.stringify({roteiro:{cenas:[{duracaoSegundos:8,fala:'Conheça este café.'}]},revisora:{aprovado:true}})}}],usage:{total_tokens:200}});
    const response=await planHandler(request({draftId:id,brief}));
    expect(response.status).toBe(200);
    expect(mocks.memory).toHaveBeenCalledWith('owner',brief.description,'brand-a',{includeKnowledge:false,includeHistory:false});
    expect(JSON.stringify(mocks.planner.mock.calls[0][0])).toContain('tom acolhedor');
    expect(mocks.video).not.toHaveBeenCalled();
  });
  it('rejects unavailable brand memory before consuming planning quota',async()=>{
    mocks.memory.mockRejectedValueOnce(new Error('foreign'));
    const response=await planHandler(request({draftId:id,brief}));
    expect(response.status).toBe(400);
    expect(mocks.acquire).not.toHaveBeenCalled();
  });
  it('verifies a standalone product before planning quota is acquired',async()=>{
    draft.product={name:'Café',confirmed:true};
    draft.reference_image_path=null;
    mocks.download.mockResolvedValue({data:null,error:{message:'not found'}});
    const response=await planHandler(request({draftId:id,brief}));
    expect(response.status).toBe(400);
    expect(mocks.acquire).not.toHaveBeenCalled();
    expect(mocks.planner).not.toHaveBeenCalled();
  });
  it('explicitly repairs the snapshot with the current verified draft photo before reserving credits',async()=>{
    draft.product_image_path='owner/influencer/product-new.jpg';
    mocks.download.mockImplementation(async(path:string)=>[draft.product_image_path,official.referencePath].includes(path)?{data:{arrayBuffer:async()=>new Uint8Array([255,216,255]).buffer},error:null}:{data:null,error:'missing'});
    const r=await videoHandler(request({action:'repair-product-reference',campaignId:id,durationSeconds:8}));
    expect(await r.json()).toEqual({ready:true});
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({brief:expect.objectContaining({brandIdentityRevision:revision,productImagePath:draft.product_image_path})}));
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.video).not.toHaveBeenCalled();
  });
  it('fails before starting a video if the official portrait cannot be read, even when product photo exists',async()=>{
    const response=await videoHandler(request({campaignId:id,durationSeconds:8}));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({error:expect.stringContaining('foto oficial')});
    expect(mocks.getVersion).toHaveBeenCalledWith('owner','brand-a',revision);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe('Read-only image check before generating', () => {
  beforeEach(()=>{campaign.brief={format:'vertical'};draft.reference_image_path=null;});
  const payload=()=>({action:'validate-reference',campaignId:id,durationSeconds:8});
  it('checks the stored JPG and does not reserve credits or call video provider',async()=>{
    const r=await videoHandler(request(payload())); expect(await r.json()).toEqual({ready:true});
    expect(mocks.rpc).not.toHaveBeenCalled();expect(mocks.video).not.toHaveBeenCalled();
  });
  it('recovers an owner-scoped read under the authenticated storage policy',async()=>{
    mocks.download.mockResolvedValue({data:null,error:{message:'denied'}});
    mocks.userDownload.mockResolvedValue({data:{arrayBuffer:async()=>new Uint8Array([255,216,255]).buffer},error:null});
    const r=await videoHandler(request(payload())); expect(await r.json()).toEqual({ready:true});
    expect(mocks.userDownload).toHaveBeenCalledWith(draft.product_image_path);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('recovers SDK download failure through an owner-scoped signed URL',async()=>{
    mocks.download.mockResolvedValue({data:null,error:{message:'denied'}});
    mocks.signed.mockResolvedValue({data:{signedUrl:'https://example.test/signed'},error:null});
    const fetchMock=vi.fn().mockResolvedValue(new Response(new Uint8Array([255,216,255]),{status:200}));
    vi.stubGlobal('fetch',fetchMock);
    const r=await videoHandler(request(payload()));expect(await r.json()).toEqual({ready:true});
    expect(mocks.signed).toHaveBeenCalledWith(draft.product_image_path,60);
    expect(fetchMock).toHaveBeenCalledWith('https://example.test/signed',expect.objectContaining({redirect:'error'}));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('returns actionable reference error for incompatible actual bytes before reservation',async()=>{
    mocks.download.mockResolvedValue({data:{arrayBuffer:async()=>new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80]).buffer,type:'image/jpeg'},error:null});
    const r=await videoHandler(request({campaignId:id,durationSeconds:8}));
    expect(r.status).toBe(400);expect(await r.json()).toMatchObject({code:'PRODUCT_IMAGE',reason:'format',noCharge:true});
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('rejects a non-owner path before any download',async()=>{
    draft.product_image_path='other/influencer/photo.jpg';
    const r=await videoHandler(request(payload()));expect(await r.json()).toMatchObject({code:'PRODUCT_IMAGE',noCharge:true});
    expect(mocks.download).not.toHaveBeenCalled();expect(mocks.userDownload).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe('UGC video recovery guard', () => {
  it('blocks an unapproved script at the server before reserving credits', async () => {
    campaign.plan={revisora:{aprovado:false}};
    const r=await videoHandler(request({campaignId:id,durationSeconds:8}));
    expect(r.status).toBe(400); expect(await r.json()).toMatchObject({noCharge:true});
    expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.video).not.toHaveBeenCalled();
  });
  it('restores an accepted operation from the same generation audit without starting or charging again', async () => {
    recoveredOperations=[{metadata:{providerOperation:'existing-job'}}];
    const r=await videoHandler(request({action:'status',generationId:id}));
    expect(await r.json()).toMatchObject({status:'processing'});
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({provider_operation:'existing-job'}));
    expect(mocks.check).toHaveBeenCalledWith('existing-job');
    expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.video).not.toHaveBeenCalled();
  });
  it('offers human review if the provider operation is unconfirmed, rather than refunding or resubmitting blindly', async () => {
    const status=await videoHandler(request({action:'status',generationId:id}));
    expect(await status.json()).toMatchObject({status:'processing',reviewRequired:true});
    const review=await videoHandler(request({action:'request-review',generationId:id}));
    expect(await review.json()).toMatchObject({ticketId:id});
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({user_id:'owner',subject:expect.stringContaining(id)}));
    expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.video).not.toHaveBeenCalled();
    mocks.insert.mockClear(); savedTicket={id};
    const repeat=await videoHandler(request({action:'request-review',generationId:id}));
    expect(await repeat.json()).toMatchObject({ticketId:id});
    expect(mocks.insert).not.toHaveBeenCalled();
  });
  it('does not claim a completed script or settle tokens if the plan was not saved', async () => {
    draft.product={name:'Café',confirmed:true}; draft.reference_image_path=null;
    failPlanSave=true;
    mocks.planner.mockResolvedValue({choices:[{message:{content:JSON.stringify({roteiro:{cenas:[{duracaoSegundos:8,fala:'Conheça este café.'}]},revisora:{aprovado:true}})}}],usage:{total_tokens:200}});
    const response=await planHandler(request({draftId:id,brief:{description:'Apresente este café artesanal',format:'vertical',durationSeconds:8,style:'natural'}}));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({status:'failed',error:expect.stringContaining('salvamento')});
    expect(mocks.settle).not.toHaveBeenCalled(); expect(mocks.release).toHaveBeenCalled();
  });
});

describe('Video rejection and reconciliation', () => {
  beforeEach(() => {
    campaign.brief={format:'vertical'};
    draft.reference_image_path=null;
    mocks.video.mockReset();
  });
  it('refunds a confirmed rejected submission when no backup accepts the request', async () => {
    mocks.video.mockRejectedValue(new RequestRejectedError('invalid model', {httpStatus:400}));
    const res=await videoHandler(request({campaignId:id,durationSeconds:8}));
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({generationId:id,status:'failed'});
    expect(mocks.direct).toHaveBeenCalledTimes(1);
    expect(mocks.rpc.mock.calls.filter(([name])=>name==='fail_video_generation_and_refund')).toHaveLength(1);
  });
  it('keeps the reservation for uncertain submission without trying a second provider', async () => {
    mocks.video.mockRejectedValue(new Error('connection lost'));
    const res=await videoHandler(request({campaignId:id,durationSeconds:8}));
    expect(await res.json()).toMatchObject({generationId:id,status:'processing'});
    expect(mocks.direct).not.toHaveBeenCalled();
    expect(mocks.rpc.mock.calls.filter(([name])=>name==='fail_video_generation_and_refund')).toHaveLength(0);
  });
});

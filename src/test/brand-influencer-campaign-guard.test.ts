import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks=vi.hoisted(()=>({
  getIdentity:vi.fn(),getVersion:vi.fn(),acquire:vi.fn(),rpc:vi.fn(),
  user:vi.fn(),from:vi.fn(),download:vi.fn(),signed:vi.fn(),planner:vi.fn(),insert:vi.fn(),
}));
vi.mock('@/lib/branding/brand-influencer-identity.server',()=>({loadBrandInfluencerIdentity:mocks.getIdentity,loadBrandInfluencerVersion:mocks.getVersion}));
vi.mock('@/lib/backend/clients.server',()=>({createServiceClient:()=>({from:mocks.from,rpc:mocks.rpc,storage:{from:()=>({download:mocks.download,createSignedUrl:mocks.signed})}}),env:()=>''}));
vi.mock('@/lib/backend/handlers/shared/supabase-http.server',()=>({userResponseFor:mocks.user}));
vi.mock('@/lib/ai/usage-guard.server',()=>({acquireAiQuota:mocks.acquire,releaseAiQuota:vi.fn(),settleAiQuota:vi.fn()}));
vi.mock('@/lib/ai/ai-failover.server',()=>({shouldPreferGoogleAIStudio:vi.fn().mockResolvedValue(false),generateChatWithFailover:vi.fn(),downloadDirectGoogleVeoVideo:vi.fn(),loadBackupAICredentials:vi.fn(),pollDirectGoogleVeoJob:vi.fn(),startDirectGoogleVeoJob:vi.fn()}));
vi.mock('@lovable.dev/ai-gateway',async()=>({...await vi.importActual<typeof import('@lovable.dev/ai-gateway')>('@lovable.dev/ai-gateway'),generateChatCompletion:mocks.planner}));
import { handler as planHandler } from '@/lib/backend/handlers/plan-influencer-campaign.server';
import { handler as videoHandler } from '@/lib/backend/handlers/generate-influencer-video.server';
import { brandInfluencerIdentitySchema } from '@/lib/branding/brand-influencer-identity';

const id='f47987f3-dd7a-40bf-9848-814d1fb749a1';
const revision='c4ff60bb-6e5f-41a2-979d-5053f62438ab';
const official=brandInfluencerIdentitySchema.parse({projectId:'brand-a',revision,savedAt:'2026-12-27T00:00:00.000Z',
  referencePath:`owner/influencer-brand/brand-a/${revision}.jpg`,
  profile:{gender:'woman',name:'Luna',age:'27',eyes:'',hair:'',skinTone:'',appearance:'natural',bodyType:'',clothing:'',personality:'direta',languageAccent:'Português brasileiro',speechStyle:'calma',extraDetails:'',realPersonAuthorized:true,aiNoticeAccepted:true}});
let draft: Record<string,unknown>;
let campaign: Record<string,unknown>;
const request=(body:unknown)=>new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer fake','Content-Type':'application/json'},body:JSON.stringify(body)});
beforeEach(()=>{
  vi.clearAllMocks();
  draft={id,user_id:'owner',product:{brandProjectId:'brand-a',confirmed:true,name:'Café'},influencer:official.profile,product_image_path:'owner/influencer/product-1.jpg',reference_image_path:official.referencePath};
  campaign={id,user_id:'owner',draft_id:id,status:'completed',plan:{},brief:{format:'vertical',brandProjectId:'brand-a',brandIdentityRevision:revision,productImagePath:draft.product_image_path}};
  mocks.user.mockImplementation(async()=>new Response(JSON.stringify({id:'owner'})));
  mocks.getIdentity.mockResolvedValue(official); mocks.getVersion.mockResolvedValue(official);
  mocks.from.mockImplementation(table=>{
    const query:any={select:()=>query,eq:()=>query,gte:()=>query,maybeSingle:async()=>({data:table==='influencer_drafts'?draft:campaign,error:null}),then:(resolve:(v:unknown)=>void)=>Promise.resolve({count:0,error:null}).then(resolve),
      insert:(payload:unknown)=>{mocks.insert(payload);return query;},single:async()=>({data:{id},error:null}),update:()=>query};
    return query;
  });
  mocks.signed.mockResolvedValue({data:{signedUrl:'https://example.test/signed'},error:null});
  mocks.download.mockImplementation(async(path:string)=>path===draft.product_image_path?{data:{arrayBuffer:async()=>new Uint8Array([255,216,255]).buffer,type:'image/jpeg'},error:null}:{data:null,error:{message:'not found'}});
  mocks.acquire.mockResolvedValue({ok:true,reservation:{}});
});
describe('Guards de campanha oficial antes de créditos',()=>{
  const brief={description:'Apresente este café artesanal',format:'vertical',durationSeconds:8,style:'natural'};
  it('rejects a stale identity in the draft before acquiring planning quota',async()=>{
    draft.influencer={...official.profile,name:'Outra pessoa'};
    const response=await planHandler(request({draftId:id,brief}));
    expect(response.status).toBe(400);
    expect(mocks.acquire).not.toHaveBeenCalled();
    expect(mocks.planner).not.toHaveBeenCalled();
  });
  it('fails before starting a video if the official portrait cannot be read, even when product photo exists',async()=>{
    const response=await videoHandler(request({campaignId:id,durationSeconds:8}));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({error:expect.stringContaining('foto oficial')});
    expect(mocks.getVersion).toHaveBeenCalledWith('owner','brand-a',revision);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

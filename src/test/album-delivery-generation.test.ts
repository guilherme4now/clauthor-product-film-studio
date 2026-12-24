import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks=vi.hoisted(()=>({claim:vi.fn(),finish:vi.fn(),resume:vi.fn(),rpc:vi.fn(),create:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
  const builder={middleware:()=>builder,inputValidator:()=>builder,handler:(handler:unknown)=>handler};return builder;
}}));
vi.mock('@/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('@/lib/studio/album-delivery.server',()=>({claimAlbumPhoto:mocks.claim,finishAlbumPhoto:mocks.finish,resumeClaimedPhoto:mocks.resume,deliveryRpc:mocks.rpc}));
vi.mock('@/lib/studio/album-image.server',()=>({createAlbumImage:mocks.create}));

import { generateAlbumImage } from '@/lib/studio/album-image.functions';
type TestHandler=(args:{data:Record<string,unknown>;context:{userId:string}})=>Promise<{ok:boolean;image?:string;error?:string}>;
const generate=generateAlbumImage as unknown as TestHandler;
const args={data:{sessionId:'alb_test',sceneId:'scene-1',productImage:'data:image/png;base64,YQ==',sceneIndex:0,sceneCount:15},context:{userId:'owner'}};
const claim={fresh:true,state:'processing',attempt_id:'attempt',scene:{title:'Purchased scene',prompt:'Frozen direction'}};
beforeEach(()=>{vi.clearAllMocks();mocks.claim.mockResolvedValue(claim);mocks.create.mockResolvedValue({ok:true,image:'data:image/png;base64,YQ=='});mocks.finish.mockResolvedValue(undefined);mocks.rpc.mockResolvedValue({});});

describe('Album generation server entry',()=>{
  it('blocks unpaid generation before any AI call',async()=>{mocks.claim.mockRejectedValue(new Error('album_payment_required'));expect((await generate(args)).ok).toBe(false);expect(mocks.create).not.toHaveBeenCalled();});
  it('does not read prior balances or administrative permissions to authorize',async()=>{mocks.claim.mockRejectedValue(new Error('album_payment_required'));expect((await generate({...args,context:{userId:'admin'}})).ok).toBe(false);expect(mocks.create).not.toHaveBeenCalled();});
  it('persists output before reporting successful delivery',async()=>{expect((await generate(args)).ok).toBe(true);expect(mocks.finish).toHaveBeenCalledWith('owner','alb_test','scene-1',claim,expect.any(String),expect.any(Object));});
  it('uses frozen scene direction instead of browser-provided direction',async()=>{await generate({...args,data:{...args.data,editedPrompt:'Unpurchased scene'}});expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({sceneHint:'Purchased scene',editedPrompt:'Frozen direction'}));});
  it('recovers a completed image without a second AI call',async()=>{mocks.claim.mockResolvedValue({...claim,fresh:false,state:'completed'});mocks.resume.mockResolvedValue('saved-image');expect((await generate(args)).image).toBe('saved-image');expect(mocks.create).not.toHaveBeenCalled();});
  it('does not retry an uncertain interrupted generation',async()=>{mocks.claim.mockResolvedValue({...claim,fresh:false});mocks.resume.mockResolvedValue(null);expect((await generate(args)).ok).toBe(false);expect(mocks.create).not.toHaveBeenCalled();});
  it('permits only the failed position to be retried after a confirmed failure',async()=>{mocks.create.mockResolvedValue({ok:false,error:'rejected'});expect((await generate(args)).ok).toBe(false);expect(mocks.rpc).toHaveBeenCalledWith('album_delivery_finish',expect.objectContaining({p_failed:true,p_scene:'scene-1'}));});
  it('does not report completion or release an uncertain upload failure',async()=>{mocks.finish.mockRejectedValue(new Error('storage_failed'));await expect(generate(args)).rejects.toThrow('storage_failed');expect(mocks.rpc).not.toHaveBeenCalled();});
});
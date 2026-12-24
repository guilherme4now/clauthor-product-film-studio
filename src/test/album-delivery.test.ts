import { beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { prepareAlbumDeliverySchema, validateDeliveryReceipt } from '@/lib/studio/album-delivery';

const mocks=vi.hoisted(()=>({rpc:vi.fn(),upload:vi.fn(),download:vi.fn(),create:vi.fn(),claim:vi.fn(),finish:vi.fn(),resume:vi.fn()}));
vi.mock('@/lib/backend/clients.server',()=>({createServiceClient:()=>({rpc:mocks.rpc})}));
vi.mock('@/lib/ai/providers.server',()=>({storageProvider:{uploadBinary:mocks.upload,downloadBinary:mocks.download}}));

import { finishAlbumPhoto, resumeClaimedPhoto, type DeliveryPhotoClaim } from '@/lib/studio/album-delivery.server';

const claim:DeliveryPhotoClaim={fresh:true,state:'processing',attempt_id:'10000000-0000-0000-0000-000000000001',storage_path:null,reference_path:'reference',scene:{id:'scene-1',title:'Cena 1',src:'https://example.com/scene.png'}};
const selection=Array.from({length:15},(_,i)=>({id:`scene-${i}`,title:`Cena ${i}`,src:'https://example.com/scene.png'}));
const input={sessionId:'alb_test',catalogAlbumId:'catalog',scenes:selection,photo:'data:image/png;base64,YQ==',title:'Álbum',category:'produto',format:'feed-4-5'};
const expected={userId:'owner',sessionId:'alb_test',selectionHash:'hash',attemptId:'attempt'};
const payment={id:'123',status:'approved',currency_id:'BRL',transaction_amount:50,payment_method_id:'pix',external_reference:'album15|attempt',metadata:{user_id:'owner',session_id:'alb_test',selection_hash:'hash',posts_count:15}};

beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('crypto',webcrypto);mocks.rpc.mockResolvedValue({data:{state:'completed'},error:null});mocks.upload.mockResolvedValue(undefined);});

describe('Paid album business rules',()=>{
  it('accepts exactly 15 distinct references',()=>{expect(prepareAlbumDeliverySchema.safeParse(input).success).toBe(true);});
  it.each([14,16])('rejects %i references',n=>{expect(prepareAlbumDeliverySchema.safeParse({...input,scenes:Array.from({length:n},(_,i)=>({...selection[0],id:`scene-${i}`}))}).success).toBe(false);});
  it('rejects duplicate references',()=>{expect(prepareAlbumDeliverySchema.safeParse({...input,scenes:Array(15).fill(selection[0])}).success).toBe(false);});
  it('accepts only the approved R$ 50 Pix tied to this session',()=>{expect(validateDeliveryReceipt(payment,expected)).toBe(true);});
  it.each(['pending','rejected','cancelled','refunded'])('never authorizes %s payment',status=>{expect(validateDeliveryReceipt({...payment,status},expected)).toBe(false);});
  it.each([{transaction_amount:49},{transaction_amount:51},{currency_id:'USD'},{payment_method_id:'visa'},{transaction_amount_refunded:1},{external_reference:'another'},{metadata:{...payment.metadata,session_id:'other'}},{metadata:{...payment.metadata,user_id:'other'}},{metadata:{...payment.metadata,selection_hash:'other'}}])('rejects receipt mismatch %j',change=>{expect(validateDeliveryReceipt({...payment,...change},expected)).toBe(false);});
  it('never marks a photo completed when its upload failed',async()=>{
    mocks.upload.mockRejectedValue(new Error('storage_failed'));
    await expect(finishAlbumPhoto('owner','alb_test','scene-1',claim,'data:image/png;base64,YQ==',{})).rejects.toThrow('storage_failed');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('saves each photo before marking the position complete',async()=>{
    await finishAlbumPhoto('owner','alb_test','scene-1',claim,'data:image/png;base64,YQ==',{});
    expect(mocks.upload).toHaveBeenCalledTimes(1);expect(mocks.rpc).toHaveBeenCalledWith('album_delivery_finish',expect.objectContaining({p_user:'owner',p_session:'alb_test',p_scene:'scene-1',p_attempt:claim.attempt_id}));
    expect(mocks.upload.mock.invocationCallOrder[0]!).toBeLessThan(mocks.rpc.mock.invocationCallOrder[0]!);
  });
  it('recovers uploaded output after an interrupted completion, without calling AI',async()=>{
    mocks.download.mockResolvedValue({bytes:new Uint8Array([97]),contentType:'image/png'});
    expect(await resumeClaimedPhoto('owner','alb_test','scene-1',claim)).toBe('data:image/png;base64,YQ==');
    expect(mocks.rpc).toHaveBeenCalledWith('album_delivery_finish',expect.objectContaining({p_attempt:claim.attempt_id}));
  });
  it('retains an uncertain claim without retrying AI or declaring completion',async()=>{
    mocks.download.mockResolvedValue(null);
    expect(await resumeClaimedPhoto('owner','alb_test','scene-1',claim)).toBeNull();expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
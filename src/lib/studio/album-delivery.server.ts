import { createServiceClient } from '@/lib/backend/clients.server';
import { storageProvider } from '@/lib/ai/providers.server';
import { deliveryHash, deliveryReferencePath, type PrepareAlbumDelivery } from './album-delivery';
import type { UserAlbumRecord } from './user-albums';
import { computeAlbumExpiresAt } from './user-albums';

type DeliveryClient = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: {message: string} | null}>;
};

export async function deliveryRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  // New schema is deployed only after isolated tests; this adapter keeps the pre-deploy build valid.
  const client = createServiceClient() as unknown as DeliveryClient;
  const { data, error } = await client.rpc(name, args);
  if (error || !data) throw new Error(error?.message ?? 'album_delivery_unavailable');
  return data as T;
}

export async function prepareAlbumDelivery(userId: string, input: PrepareAlbumDelivery) {
  const photoHash = await deliveryHash(input.photo);
  const admin=createServiceClient();
  const {data:existing,error:readError}=await admin.from('album_delivery_sessions').select('reference_hash,selection,status').eq('id',input.sessionId).eq('user_id',userId).maybeSingle();
  if (readError) throw new Error('album_delivery_unavailable');
  if (existing) {
    const oldIds=(existing.selection as Array<{id:string}>).map(s=>s.id);
    if (existing.reference_hash!==photoHash || JSON.stringify([...oldIds].sort())!==JSON.stringify(input.scenes.map(s=>s.id).sort())) throw new Error('album_session_identity_conflict');
    return {status:String(existing.status)};
  }
  const {listPublishedAlbumsServer}=await import('./albums-catalog.server');
  const albums=await listPublishedAlbumsServer();
  const album=albums.find(a=>a.id===input.catalogAlbumId);
  if (!album) throw new Error('invalid_album_catalog');
  const scenes=input.scenes.map(requested=>{
    const scene=album.scenes.find(s=>s.id===requested.id);
    if (!scene) throw new Error('invalid_album_reference');
    return {id:scene.id,title:scene.title,src:scene.storagePath?`storage:${scene.storagePath}`:scene.src,...(scene.storagePath?{storagePath:scene.storagePath}:{}),...(scene.swapPrompt?{prompt:scene.swapPrompt}:{})};
  });
  const selectionHash = await deliveryHash(JSON.stringify(scenes));
  const path = deliveryReferencePath(userId,input.sessionId,photoHash);
  const comma = input.photo.indexOf(',');
  const bytes = Uint8Array.from(atob(input.photo.slice(comma+1)),c => c.charCodeAt(0));
  const mime = input.photo.slice(5,input.photo.indexOf(';'));
  await storageProvider.uploadBinary(path,bytes,mime);
  return deliveryRpc<{status: string}>('album_delivery_create',{
    p_user:userId,p_id:input.sessionId,p_catalog:input.catalogAlbumId,p_selection:scenes,
    p_selection_hash:selectionHash,p_reference_path:path,p_reference_hash:photoHash,
    p_presentation:{title:input.title,category:input.category,format:input.format},
  });
}

export type DeliveryPhotoClaim = {
  fresh: boolean; state: string; attempt_id: string; storage_path: string | null; reference_path: string;
  scene: {id:string;title:string;src:string;storagePath?:string;prompt?:string};
};
export async function claimAlbumPhoto(userId: string, sessionId: string | undefined, sceneId: string | undefined, photo: string) {
  if (!sessionId || !sceneId) throw new Error('album_payment_required');
  return deliveryRpc<DeliveryPhotoClaim>('album_delivery_claim',{
    p_user:userId,p_session:sessionId,p_scene:sceneId,p_reference_hash:await deliveryHash(photo),
  });
}

export function deliveryOutputPath(userId: string, sessionId: string, attemptId: string) {
  return `users/${userId}/studio-albums/${sessionId}/original-${attemptId}.png`;
}

export async function finishAlbumPhoto(userId: string,sessionId: string,sceneId: string,claim: DeliveryPhotoClaim,image: string,metadata: Record<string,unknown>) {
  const path = deliveryOutputPath(userId,sessionId,claim.attempt_id);
  const comma = image.indexOf(',');
  if (!/^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(image) || comma<0) throw new Error('invalid_generated_image');
  await storageProvider.uploadBinary(path,Uint8Array.from(atob(image.slice(comma+1)),c => c.charCodeAt(0)),image.slice(5,image.indexOf(';')));
  await deliveryRpc('album_delivery_finish',{p_user:userId,p_session:sessionId,p_scene:sceneId,p_attempt:claim.attempt_id,p_path:path,p_metadata:metadata});
}

export async function resumeClaimedPhoto(userId: string,sessionId: string,sceneId: string,claim: DeliveryPhotoClaim) {
  const path=claim.storage_path ?? deliveryOutputPath(userId,sessionId,claim.attempt_id);
  const saved=await storageProvider.downloadBinary(path);
  if (!saved) return null;
  if (claim.state!=='completed') await deliveryRpc('album_delivery_finish',{p_user:userId,p_session:sessionId,p_scene:sceneId,p_attempt:claim.attempt_id,p_path:path,p_metadata:{}});
  let raw='';
  for (const byte of saved.bytes) raw+=String.fromCharCode(byte);
  return `data:${saved.contentType};base64,${btoa(raw)}`;
}

export async function confirmAlbumDeliveryPayment(payment: Record<string,unknown>) {
  const m=payment['metadata'] as Record<string,unknown> | undefined;
  const userId=m?.['user_id'],sessionId=m?.['session_id'];
  if (typeof userId!=='string' || typeof sessionId!=='string') return {paid:false,status:'unrecognized'};
  return deliveryRpc<{paid:boolean;status:string}>('album_delivery_confirm',{p_user:userId,p_session:sessionId,p_receipt:payment});
}

export async function startAlbumDeliveryPix(userId: string,sessionId: string,payerEmail: string,token: string,notificationUrl: string) {
  const attempt=await deliveryRpc<{id:string;fresh:boolean;response?:Record<string,unknown>}>('album_delivery_checkout',{p_user:userId,p_session:sessionId});
  if (attempt.response) return attempt.response;
  const admin=createServiceClient();
  // Narrow service-only REST reads avoid depending on generated types before migration.
  const {data:session,error}=await admin.from('album_delivery_sessions').select('selection_hash').eq('id',sessionId).eq('user_id',userId).single();
  if (error || !session) throw new Error('album_session_not_found');
  const response=await fetch('https://api.mercadopago.com/v1/payments',{
    method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json','X-Idempotency-Key':`album15-${attempt.id}`},
    body:JSON.stringify({transaction_amount:50,description:'Clauthor — Álbum de 15 fotos',payment_method_id:'pix',external_reference:`album15|${attempt.id}`,payer:{email:payerEmail},notification_url:notificationUrl,
      metadata:{user_id:userId,session_id:sessionId,selection_hash:session.selection_hash,posts_count:15}}),signal:AbortSignal.timeout(15000),
  });
  const body=await response.text();
  if (!response.ok) {console.error(`Mercado Pago album Pix [${response.status}]: ${body}`);throw new Error('album_pix_confirmation_unknown');}
  const receipt=JSON.parse(body) as Record<string,unknown>;
  const transaction=(receipt['point_of_interaction'] as {transaction_data?:{qr_code?:string;qr_code_base64?:string}}|undefined)?.transaction_data;
  const result={ok:true,status:'pending_pix',provider:'mercadopago',amountBrl:50,postsCount:15,albumId:sessionId,paymentId:String(receipt['id']??''),pixCopyPaste:transaction?.qr_code,qrCodeBase64:transaction?.qr_code_base64,message:'Pague este Pix para liberar as 15 fotos desta sessão.'};
  if (!/^\d+$/.test(result.paymentId) || !transaction?.qr_code) throw new Error('album_pix_confirmation_unknown');
  const saved=await admin.from('album_delivery_attempts').update({payment_id:result.paymentId,response:result,status:'pending'}).eq('id',attempt.id);
  if (saved.error) throw new Error('album_pix_confirmation_unknown');
  return result;
}

type DeliverySessionRow = {
  id:string;user_id:string;catalog_album_id:string;status:string;reference_path:string;created_at:string;updated_at:string;
  selection:PrepareAlbumDelivery['scenes'];presentation:{title:string;category:PrepareAlbumDelivery['category'];format:PrepareAlbumDelivery['format']};
  album_delivery_photos:Array<{scene_id:string;state:string;storage_path:string|null;metadata:Record<string,unknown>}>;
};

export async function listDeliveredAlbums(userId:string):Promise<UserAlbumRecord[]> {
  const {data,error}=await createServiceClient().from('album_delivery_sessions').select('id,user_id,catalog_album_id,status,reference_path,created_at,updated_at,selection,presentation,album_delivery_photos(scene_id,state,storage_path,metadata)').eq('user_id',userId).order('created_at',{ascending:false}).limit(100);
  if (error) throw new Error('album_delivery_history_unavailable');
  return Promise.all(((data??[]) as DeliverySessionRow[]).map(async row=>{
    const images=await Promise.all(row.album_delivery_photos.filter(p=>p.state==='completed' && p.storage_path).map(async p=>{
      const scene=row.selection.find(s=>s.id===p.scene_id)!;
      const url=await storageProvider.createSignedUrl(p.storage_path!);
      const sceneSrc=scene.storagePath?await storageProvider.createSignedUrl(scene.storagePath):scene.src;
      return {id:p.scene_id,sceneId:p.scene_id,sceneTitle:scene.title,sceneSrc:sceneSrc??scene.src,...(scene.storagePath?{sceneStoragePath:scene.storagePath}:{}),seasonTag:row.presentation.title,category:row.presentation.category,format:row.presentation.format,watermarked:false,storagePath:p.storage_path!,...(url?{imageUrl:url}:{}),variationCount:0};
    }));
    const reference=await storageProvider.createSignedUrl(row.reference_path);
    return {id:row.id,ownerUserId:userId,title:row.presentation.title,productName:row.presentation.title,catalogAlbumId:row.catalog_album_id,category:row.presentation.category,format:row.presentation.format,status:row.status==='completed'?'completed':images.length?'partial':'queued',isPaid:['paid','completed'].includes(row.status),imageCount:images.length,expectedCount:15,creditsUsed:0,referencePath:row.reference_path,...(reference?{referenceUrl:reference}:{}),images,createdAt:row.created_at,updatedAt:row.updated_at,expiresAt:computeAlbumExpiresAt(row.created_at),deliveryScenes:row.selection};
  }));
}
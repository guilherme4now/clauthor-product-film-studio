import { z } from 'zod';
import { createServiceClient } from '@/lib/backend/clients.server';
import { storageProvider } from '@/lib/ai/providers.server';
import { detectBrandRasterMime } from './admin-branding-upload-rules';
import { BRAND_PROJECT_MEDIA_LABELS, BRAND_PROJECT_MEDIA_MAX_BYTES, BRAND_PROJECT_MEDIA_SLOTS, isProjectMediaPath, type BrandProjectMedia, type BrandProjectMediaSlot } from './brand-project-media';

const slotRecord = z.object({id:z.string().uuid(),title:z.string().max(80),storagePath:z.string().max(300),createdAt:z.string().max(50)});
const pointer=(user:string,project:string,slot:BrandProjectMediaSlot)=>`users/${user}/brand-launch/media/${project}/${slot}.json`;
function validateScope(user:string,project:string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(user) || !/^[a-zA-Z0-9_-]+$/.test(project)) throw new Error('Projeto inválido.');
}
async function readSlot(user:string,project:string,slot:BrandProjectMediaSlot) {
  validateScope(user,project);
  // Avoid readJson's fallback on a network error: a failed lookup is not an absent asset.
  const res=await createServiceClient().storage.from('squad-attachments').download(pointer(user,project,slot));
  if(res.error) {
    const status=String((res.error as {statusCode?:unknown}).statusCode??'');
    if(status==='404'||/object not found/i.test(res.error.message)) return null;
    throw new Error('Não foi possível consultar os arquivos da marca.');
  }
  if(!res.data) throw new Error('Arquivo da marca indisponível.');
  const item=slotRecord.parse(JSON.parse(await res.data.text()));
  if(!isProjectMediaPath(user,project,slot,item.storagePath)) throw new Error('Arquivo da marca inválido.');
  return item;
}
/** Availability only: do not create signed URLs or download binary assets for text chat. */
export async function listBrandProjectMediaSlots(user:string,project:string): Promise<BrandProjectMediaSlot[]> {
  const entries = await Promise.all(BRAND_PROJECT_MEDIA_SLOTS.map(async slot => (await readSlot(user,project,slot)) ? slot : null));
  return entries.filter((slot): slot is BrandProjectMediaSlot => slot !== null);
}
export async function loadBrandProjectMediaServer(user:string,project:string): Promise<BrandProjectMedia> {
  const entries=await Promise.all(BRAND_PROJECT_MEDIA_SLOTS.map(async slot=>{
    const item=await readSlot(user,project,slot);
    return item?[slot,{...item,previewUrl:await storageProvider.createSignedUrl(item.storagePath,3600)}] as const:null;
  }));
  return Object.fromEntries(entries.filter(entry=>entry!==null));
}
export async function saveBrandProjectMediaServer(user:string,project:string,slot:BrandProjectMediaSlot,dataUrl:string) {
  validateScope(user,project);
  const match=/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if(!match) throw new Error('Envie uma imagem JPG ou PNG.');
  const bytes=Buffer.from(match[2]!, 'base64');
  if(bytes.length>BRAND_PROJECT_MEDIA_MAX_BYTES||detectBrandRasterMime(bytes)!==match[1]) throw new Error('Imagem inválida ou acima de 2 MB.');
  const id=crypto.randomUUID();
  const storagePath=`${user}/brand-media/${project}/${slot}/${id}.${match[1]==='image/png'?'png':'jpg'}`;
  // Retain versioned files so replacing the product never breaks an existing video draft.
  await storageProvider.uploadBinary(storagePath,bytes,match[1]!);
  await storageProvider.writeJson(pointer(user,project,slot),{id,title:BRAND_PROJECT_MEDIA_LABELS[slot],storagePath,createdAt:new Date().toISOString()});
  return loadBrandProjectMediaServer(user,project);
}
/** Resolve private raster bytes server-side. No customer-supplied URLs or expiring public links. */
export async function loadBrandProjectMediaData(user:string,project:string,slots:readonly BrandProjectMediaSlot[]) {
  const result:Partial<Record<BrandProjectMediaSlot,string>>={};
  await Promise.all(slots.map(async slot=>{
    const item=await readSlot(user,project,slot);
    if(!item) return;
    const file=await storageProvider.downloadBinary(item.storagePath);
    if(!file||file.bytes.length>BRAND_PROJECT_MEDIA_MAX_BYTES||!['image/jpeg','image/png'].includes(file.contentType)||detectBrandRasterMime(file.bytes)!==file.contentType) throw new Error('Arquivo original da marca indisponível. Reenvie em Minha marca.');
    result[slot]=`data:${file.contentType};base64,${Buffer.from(file.bytes).toString('base64')}`;
  }));
  return result;
}

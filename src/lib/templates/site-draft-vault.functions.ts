import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { parseSiteDraftVersion,siteDraftAccessSchema,siteDraftFolder,siteDraftVaultRecordSchema,siteDraftVersionName,siteDraftVersionSchema } from './site-draft-vault';
import { getServerBrandRepository as getBrandRepository } from '@/lib/brand-launch/supabase-repository.server';

async function folderFor(userId:string,owner:string,scope:string){
  const folder=siteDraftFolder(userId,owner,scope);
  if(scope!=='account'&&!(await getBrandRepository().getProject(userId,scope)))throw new Error('Projeto não encontrado nesta conta.');
  return folder;
}
const bucket=()=>createServiceClient().storage.from('squad-attachments');
export const saveSiteDraftVersion=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>siteDraftAccessSchema.extend({record:siteDraftVaultRecordSchema}).parse(input))
  .handler(async({data,context})=>{
    const folder=await folderFor(context.userId,data.owner,data.scope);
    const body=JSON.stringify(data.record);
    if(Buffer.byteLength(body,'utf8')>3_100_000)throw new Error('Rascunho muito grande. Reduza as imagens.');
    const name=siteDraftVersionName(data.record);
    const {error}=await bucket().upload(folder+'/'+name,new Blob([body],{type:'application/json'}),{contentType:'application/json',upsert:false});
    if(error)throw new Error('Não foi possível guardar a versão na nuvem. O rascunho local permanece.');
    return {version:parseSiteDraftVersion(name)!};
  });
export const listSiteDraftVersions=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>siteDraftAccessSchema.parse(input))
  .handler(async({data,context})=>{
    const folder=await folderFor(context.userId,data.owner,data.scope);
    const {data:files,error}=await bucket().list(folder,{limit:100,sortBy:{column:'name',order:'desc'}});
    if(error)throw new Error('Não foi possível consultar seus sites na nuvem.');
    return {versions:(files??[]).flatMap(f=>{const version=parseSiteDraftVersion(f.name);return version?[version]:[];})};
  });
export const loadSiteDraftVersion=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>siteDraftAccessSchema.extend({id:siteDraftVersionSchema}).parse(input))
  .handler(async({data,context})=>{
    const folder=await folderFor(context.userId,data.owner,data.scope);
    const {data:blob,error}=await bucket().download(folder+'/'+data.id);
    if(error||!blob||blob.size>3_100_000)throw new Error('Não foi possível recuperar esta versão.');
    const record=siteDraftVaultRecordSchema.parse(JSON.parse(await blob.text()));
    if(record.templateId!==parseSiteDraftVersion(data.id)?.templateId)throw new Error('Versão inválida.');
    return {record};
  });

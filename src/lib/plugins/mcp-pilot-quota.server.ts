import { createHash } from 'node:crypto';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
/** Cross-worker, create-only reservations; no refunds after an attempt. */
export async function reserveMcpPilotSlot(root:string,userId:string,action:string,limits:{perAccount:number;total:number}){
  const day=new Date().toISOString().slice(0,10),owner=createHash('sha256').update(userId).digest('hex');
  const bucket=supabaseAdmin.storage.from('squad-attachments');
  async function reserve(prefix:string,limit:number){
    const {data,error}=await bucket.list(prefix,{limit,search:'slot-'});
    if(error||!data)throw new Error('Controle de uso indisponível. Nenhuma chamada externa foi realizada.');
    const used=new Set(data.map(item=>item.name));
    for(let i=0;i<limit;i++){
      const name=`slot-${i}.json`;if(used.has(name))continue;
      const {error:err}=await bucket.upload(`${prefix}/${name}`,new TextEncoder().encode(JSON.stringify({action,at:new Date().toISOString()})),{contentType:'application/json',upsert:false});
      if(!err)return;
      if(String((err as {statusCode?:string|number}).statusCode??'')!=='409'&&!/already exists|duplicate/i.test(err.message))throw new Error('Controle de uso indisponível. Nenhuma chamada externa foi realizada.');
    }
    throw new Error('Limite diário do piloto atingido. Tente amanhã.');
  }
  await reserve(`${root}/usage/${day}/owners/${owner}`,limits.perAccount);
  await reserve(`${root}/usage/${day}/global`,limits.total);
}

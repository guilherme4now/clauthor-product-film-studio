import {createHash} from 'node:crypto';
import {createServiceClient} from '@/lib/backend/clients.server';
import {canvasEditableStateSchema,type CanvasEditableState} from './canvas-editable-state';

export type CanvasSnapshotTarget={kind:'artwork'|'campaign'|'mockup';id:string;renderedUrl?:string};
export function canvasSnapshotPath(owner:string,project:string,target:CanvasSnapshotTarget){
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(owner)||!/^[a-zA-Z0-9_-]{4,80}$/.test(project)||!/^[a-zA-Z0-9_-]{1,100}$/.test(target.id))throw new Error('Identificador inválido.');
  if(target.kind==='mockup'&&!target.renderedUrl)throw new Error('Mockup sem imagem salva.');
  const key=target.kind==='mockup'?target.id+'-'+createHash('sha256').update(target.renderedUrl!).digest('hex'):target.id;
  return `${owner}/brand-canvas/v1/${project}/${target.kind}/${key}.json`;
}
export async function saveCanvasSnapshot(owner:string,project:string,target:CanvasSnapshotTarget,state:CanvasEditableState|undefined){
  if(!state)return false;
  const path=canvasSnapshotPath(owner,project,target);
  const payload=JSON.stringify(canvasEditableStateSchema.parse(state));
  if(Buffer.byteLength(payload,'utf8')>7_000_000)throw new Error('Arquivo de edição muito grande.');
  const {error}=await createServiceClient().storage.from('squad-attachments').upload(path,new Blob([payload],{type:'application/json'}),{contentType:'application/json',upsert:false});
  if(error)throw new Error('Não foi possível salvar as camadas editáveis.');
  return true;
}
export async function loadCanvasSnapshot(owner:string,project:string,target:CanvasSnapshotTarget){
  const {data,error}=await createServiceClient().storage.from('squad-attachments').download(canvasSnapshotPath(owner,project,target));
  if(error){if(String((error as {statusCode?:unknown}).statusCode)==='404'||/object not found/i.test(error.message))return null;throw new Error('Não foi possível consultar as camadas editáveis.');}
  if(!data||data.size>7_000_000)throw new Error('Arquivo de edição indisponível.');
  return canvasEditableStateSchema.parse(JSON.parse(await data.text()));
}

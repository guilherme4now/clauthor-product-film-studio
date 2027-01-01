import { z } from 'zod';
import type { BrandRepository } from '@/lib/brand-launch/repository';
import { getOwnedImportedSite } from './imported-site-publication.server';
import { importedPublishSchema,normalizeCustomerDomain,SITE_DNS_TXT_PREFIX,type HostingerRelease } from './imported-site-publication';
import { buildFreeSiteHostingFiles } from './imported-site-published.server';
import { buildZipBytes } from '@/lib/studio/zip-export';

const bindingSchema=z.object({
  ownerId:z.string().uuid(),runId:z.string().uuid(),
  siteFolder:z.string().regex(/^domains\/[a-z0-9.-]+\/public_html(?:\/[a-zA-Z0-9_-]+)*$/).max(240),
  username:z.string().regex(/^u\d{6,20}$/),hostname:z.string().refine(v=>normalizeCustomerDomain(v)===v),
  ipv4:z.string().ip({version:'v4'}), // Confirmed hosting IP from hPanel; never supplied by visitors.
}).strict().refine(b=>{
  const root=b.siteFolder.split('/')[1];
  return normalizeCustomerDomain(root)===root&&(b.hostname===root||b.hostname.endsWith('.'+root));
},'Diretório de publicação incompatível com o domínio.');
type Binding=z.infer<typeof bindingSchema>;
const API='https://developers.hostinger.com';
const jobSchema=z.string().uuid();
const jobs=z.enum(['queued','running','succeeded','failed']);
const sslStates=z.enum(['active','installing','waiting_for_retry','failed','expired','not_installed']);
type Fetcher=typeof fetch;

export function hostingerBinding(ownerId:string,runId:string,raw=process.env.HOSTINGER_SITE_BINDINGS):Binding|null {
  try{
    const bindings=z.array(bindingSchema).max(1000).parse(JSON.parse(raw||'[]'));
    // One distinct site per configured owner/project. Reject ambiguous bindings, rather than selecting a target.
    const match=bindings.filter(b=>b.ownerId===ownerId&&b.runId===runId);
    if(match.length!==1||bindings.filter(b=>b.hostname===match[0].hostname||b.username===match[0].username&&(b.siteFolder===match[0].siteFolder||b.siteFolder.startsWith(match[0].siteFolder+'/')||match[0].siteFolder.startsWith(b.siteFolder+'/'))).length!==1)return null;
    return match[0];
  }catch{return null;}
}
function basePath(b:Binding){return '/api/hosting/v1/accounts/'+b.username+'/websites/'+b.hostname;}
async function apiRequest(token:string,path:string,method:'GET'|'POST',fetcher:Fetcher,body?:unknown):Promise<unknown>{
  const r=await fetcher(API+path,{method,redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12_000)});
  if(!r.ok){if(r.status===409)throw new Error('Há uma operação da Hostinger em andamento. Verifique o painel antes de tentar novamente.');throw new Error('Hostinger recusou a operação ('+r.status+'). Verifique a configuração no hPanel.');}
  const raw=await r.text();return raw?JSON.parse(raw):null;
}
const uploadSchema=z.object({url:z.string().url(),auth_key:z.string().min(1),rest_auth_key:z.string().min(1)});
/** Credential URLs are only accepted from the authenticated provider and constrained to its file servers. */
function uploadDestination(value:string,siteFolder:string,archive:string){
  const url=new URL(value);
  if(url.protocol!=='https:'||!/^srv\d+-files\.hstgr\.io$/.test(url.hostname)||url.port||url.username||url.password||url.search||url.hash)throw new Error('Endereço de upload da Hostinger inesperado.');
  url.pathname=url.pathname.replace(/\/$/,'')+'/'+siteFolder+'/'+archive;
  // A random filename makes every upload independent; never overwrite preexisting website archives.
  url.searchParams.set('override','true');
  return url.href;
}
/** Hostinger's documented TUS POST/PATCH plus asynchronous v2 deployment. Server-generated ZIP only. */
export async function queueHostingerRelease(binding:Binding,token:string,zip:Uint8Array,fetcher:Fetcher=fetch){
  if(!zip.length||zip.length>12_000_000)throw new Error('O site é grande demais para a publicação integrada.');
  const credential=uploadSchema.parse(await apiRequest(token,'/api/hosting/v1/files/upload-urls','POST',fetcher,{username:binding.username,domain:binding.hostname}));
  const archive='clauthor-'+crypto.randomUUID()+'.zip';
  const destination=uploadDestination(credential.url,binding.siteFolder,archive);
  const headers={'X-Auth':credential.auth_key,'X-Auth-Rest':credential.rest_auth_key,'Tus-Resumable':'1.0.0','Upload-Offset':'0'};
  const created=await fetcher(destination,{method:'POST',redirect:'error',headers:{...headers,'Upload-Length':String(zip.length)},signal:AbortSignal.timeout(12_000)});
  if(created.status!==201)throw new Error('A Hostinger não iniciou o envio do site.');
  const sent=await fetcher(destination,{method:'PATCH',redirect:'error',headers:{...headers,'Content-Type':'application/offset+octet-stream'},body:new Uint8Array(zip).buffer,signal:AbortSignal.timeout(30_000)});
  if(sent.status!==204||sent.headers.get('Upload-Offset')!==String(zip.length))throw new Error('O envio do site não foi confirmado.');
  const result=z.object({job_id:jobSchema}).parse(await apiRequest(token,basePath(binding).replace('/v1/','/v2/')+'/deploy','POST',fetcher,{archive_path:archive}));
  return result.job_id;
}
type Answer={name?:string;type?:number;data?:string};
async function dns(name:string,type:'TXT'|'A'|'AAAA',fetcher:Fetcher){
  const url='https://cloudflare-dns.com/dns-query?name='+encodeURIComponent(name)+'&type='+type;
  const response=await fetcher(url,{headers:{Accept:'application/dns-json'},redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw new Error('DNS indisponível.');
  const r=await response.json() as {Status:number;Answer?:Answer[]};
  if(![0,3].includes(r.Status))throw new Error('DNS indisponível.');
  return r.Answer??[];
}
export async function checkHostingerDns(binding:Binding,proof:string,fetcher:Fetcher=fetch){
  const name=SITE_DNS_TXT_PREFIX+binding.hostname;
  const [txt,addresses,ipv6]=await Promise.all([dns(name,'TXT',fetcher),dns(binding.hostname,'A',fetcher),dns(binding.hostname,'AAAA',fetcher)]);
  const canon=(value?:string)=>value?.toLowerCase().replace(/\.$/,'');
  const ownership=txt.some(r=>r.type===16&&canon(r.name)===name&&r.data?.replace(/^"|"$/g,'')===proof);
  const a=addresses.filter(r=>r.type===1&&canon(r.name)===binding.hostname);
  // No stale alternate A or AAAA records can route a fraction of traffic elsewhere.
  const pointed=a.length>0&&a.every(r=>r.data===binding.ipv4)&&!ipv6.some(r=>r.type===28);
  return {ownership,pointed};
}
export async function readHostingerState(binding:Binding,token:string,release:HostingerRelease|undefined,fetcher:Fetcher=fetch){
  const status=release&&['succeeded','failed'].includes(release.status)?release.status:release?jobs.parse(z.object({status:jobs}).parse(await apiRequest(token,'/api/hosting/v1/jobs/'+jobSchema.parse(release.jobId),'GET',fetcher)).status):null;
  const ssl=z.object({status:sslStates}).parse(await apiRequest(token,basePath(binding)+'/ssl/status','GET',fetcher)).status;
  return {status,ssl};
}
export async function requestHostingerSsl(binding:Binding,token:string,fetcher:Fetcher=fetch){
  await apiRequest(token,basePath(binding)+'/ssl/setup','POST',fetcher);
}
export async function manageHostingerSite(repo:BrandRepository,ownerId:string,runId:string,action:'status'|'deploy'|'ssl',confirmed:boolean,fetcher:Fetcher=fetch){
  const {run,site,publication}=await getOwnedImportedSite(repo,ownerId,runId);
  const binding=hostingerBinding(ownerId,runId),token=process.env.HOSTINGER_API_TOKEN?.trim();
  if(!binding||!token||publication.templateId!=='personalizado-livre')return {configured:false as const};
  if(!site.published)throw new Error('Publique a versão revisada no Clauthor primeiro.');
  const prepared=publication.domain;
  let release=publication.hostinger?.hostname===binding.hostname?publication.hostinger:undefined;
  const dnsState=prepared?.hostname===binding.hostname?await checkHostingerDns(binding,prepared.token,fetcher):{ownership:false,pointed:false};
  if(action==='deploy'){
    if(!confirmed)throw new Error('Confirme que o destino pode ser substituído.');
    if(release?.status==='succeeded'&&release.version===site.version)throw new Error('Esta versão já foi publicada na Hostinger.');
    if(!dnsState.ownership)throw new Error('Confirme o TXT de propriedade antes de publicar.');
    if(release&&['queued','running'].includes(release.status))throw new Error('Uma publicação já está em andamento. Atualize a situação.');
    const input=importedPublishSchema.parse({templateId:publication.templateId,draft:publication.draft});
    const zip=buildZipBytes(buildFreeSiteHostingFiles({...publication,draft:input.draft}));
    const jobId=await queueHostingerRelease(binding,token,zip,fetcher);
    release={hostname:binding.hostname,jobId,version:site.version,status:'queued'};
    const latest=await getOwnedImportedSite(repo,ownerId,runId);
    if(latest.site.version!==site.version||latest.publication.domain?.token!==prepared?.token)throw new Error('A publicação foi enfileirada, mas a versão local mudou. Confira a Hostinger antes de tentar novamente.');
    if(!await repo.saveWebsite(ownerId,run.projectId,{...latest.site,importedSite:{...latest.publication,hostinger:release}}))throw new Error('A Hostinger recebeu o pedido, mas não foi possível salvar o identificador. Consulte o hPanel antes de repetir.');
    return {configured:true as const,hostname:binding.hostname,ipv4:binding.ipv4,...dnsState,release,siteVersion:site.version,ssl:null};
  }
  let remote=await readHostingerState(binding,token,release,fetcher);
  if(release&&remote.status&&remote.status!==release.status){
    release={...release,status:remote.status};
    const latest=await getOwnedImportedSite(repo,ownerId,runId);
    if(latest.publication.hostinger?.jobId===release.jobId)await repo.saveWebsite(ownerId,run.projectId,{...latest.site,importedSite:{...latest.publication,hostinger:release}});
  }
  if(action==='ssl'){
    if(!confirmed||!dnsState.ownership||!dnsState.pointed||release?.status!=='succeeded')throw new Error('Aguarde a publicação e a verificação dos registros TXT e A.');
    if(!['active','installing','waiting_for_retry'].includes(remote.ssl)){
      await requestHostingerSsl(binding,token,fetcher);remote={...remote,ssl:'installing'};
    }
  }
  return {configured:true as const,hostname:binding.hostname,ipv4:binding.ipv4,...dnsState,release,siteVersion:site.version,ssl:remote.ssl};
}

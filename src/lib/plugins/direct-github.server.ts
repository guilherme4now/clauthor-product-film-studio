import { createHash, createHmac, randomBytes } from 'node:crypto';
import { storageProvider } from '@/lib/ai/providers.server';
import { sealGoogleMcpData, unsealGoogleMcpData } from './google-mcp.server';
import { DIRECT_GITHUB_CALLBACK,DIRECT_MCP_PILOT_LIMIT,type DirectGithubStatus,type DirectGithubPreview } from './direct-mcp';
import { mcpMeter } from './mcp-usage.server';
import { reserveMcpPilotSlot } from './mcp-pilot-quota.server';
import { queryDirectGithub } from './direct-github-transport.server';
const ROOT='system/mcp-direct-v1';
const SCOPE='read:user';
const TOKEN_URL='https://github.com/login/oauth/access_token';
const unavailable='GitHub MCP aguarda configuração segura pelo administrador.';
type Sealed=ReturnType<typeof sealGoogleMcpData>;
type Config={clientId:string;secret:string;key:Buffer;enabled:boolean};
type Pending={userId:string;state:string;verifier:string;expires:number;clientId:string};
type Credential={accessToken:string;scope:string;clientId:string;verifiedAt?:string};
function config():Config|null{
 const clientId=process.env.GITHUB_MCP_CLIENT_ID?.trim(),secret=process.env.GITHUB_MCP_CLIENT_SECRET?.trim(),hex=process.env.MCP_DIRECT_ENCRYPTION_KEY?.trim()||process.env.GOOGLE_MCP_ENCRYPTION_KEY?.trim();
 if(!clientId||!/^[A-Za-z0-9._-]{1,128}$/.test(clientId)||!secret||!hex||!/^[a-f0-9]{64}$/i.test(hex)||!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)return null;
 return {clientId,secret,key:createHmac('sha256',Buffer.from(hex,'hex')).update('clauthor-direct-mcp-github-v1').digest(),enabled:process.env.DIRECT_GITHUB_MCP_ENABLED==='true'};
}
function requireConfig(allowDisabled=false){const cfg=config();if(!cfg||(!cfg.enabled&&!allowDisabled))throw new Error(unavailable);return cfg;}
const path=(userId:string,name:string)=>`${ROOT}/accounts/${createHash('sha256').update(userId).digest('hex')}/github/${name}.json`;
async function load<T>(userId:string,name:string,cfg:Config){if(!storageProvider.readJsonStrict)throw new Error('Armazenamento seguro indisponível.');const file=path(userId,name),record=await storageProvider.readJsonStrict<Sealed|null>(file,null);if(!record)return null;try{return unsealGoogleMcpData<T>(record,cfg.key,file);}catch{throw new Error('Não foi possível validar a conexão salva.');}}
async function save(userId:string,name:string,cfg:Config,value:unknown){const file=path(userId,name);await storageProvider.writeJson(file,value===null?null:sealGoogleMcpData(value,cfg.key,file));}
function locked<T>(userId:string,operation:()=>Promise<T>){if(!storageProvider.withExclusiveWrite)throw new Error('Armazenamento seguro indisponível.');return storageProvider.withExclusiveWrite(path(userId,'lock'),operation);}
export async function directGithubStatus(userId:string):Promise<DirectGithubStatus>{const cfg=config();if(!cfg)return {app:'github',status:'setup_required'};const receipt=await load<Credential>(userId,'credential',cfg);if(receipt?.clientId===cfg.clientId&&receipt.scope===SCOPE)return {app:'github',status:!cfg.enabled?'paused':receipt.verifiedAt?'verified':'authorized',verifiedAt:receipt.verifiedAt};return {app:'github',status:cfg.enabled?'disconnected':'setup_required'};}
export async function beginDirectGithub(userId:string){const cfg=requireConfig();return locked(userId,async()=>{
  if(await load<Credential>(userId,'credential',cfg))throw new Error('Desconecte a conta atual antes de conectar outra.');
  const state=randomBytes(32).toString('base64url'),verifier=randomBytes(32).toString('base64url');await save(userId,'pending',cfg,{userId,state,verifier,expires:Date.now()+10*60_000,clientId:cfg.clientId} satisfies Pending);
  const url=new URL('https://github.com/login/oauth/authorize');url.search=new URLSearchParams({client_id:cfg.clientId,redirect_uri:DIRECT_GITHUB_CALLBACK,scope:SCOPE,state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}).toString();return {url:url.href};
 });}
async function revoke(userId:string,cfg:Config,accessToken:string){return mcpMeter(userId,'direct','github')('oauth_revoke',async()=>{
 const response=await fetch(`https://api.github.com/applications/${encodeURIComponent(cfg.clientId)}/token`,{method:'DELETE',redirect:'error',signal:AbortSignal.timeout(12_000),headers:{Authorization:`Basic ${Buffer.from(`${cfg.clientId}:${cfg.secret}`).toString('base64')}`,'Content-Type':'application/json',Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10'},body:JSON.stringify({access_token:accessToken})});
 if(response.status!==204&&response.status!==404)throw new Error('O GitHub não confirmou a revogação. Revise as autorizações da sua conta.');
 });}
export async function finishDirectGithub(userId:string,code:string,state:string){const cfg=requireConfig();return locked(userId,async()=>{
 const pending=await load<Pending>(userId,'pending',cfg);if(!pending||pending.userId!==userId||pending.clientId!==cfg.clientId||pending.state!==state||pending.expires<Date.now()||await load<Credential>(userId,'credential',cfg))throw new Error('Autorização expirada, inválida ou de outra conta.');
 await reserveMcpPilotSlot(ROOT,userId,'oauth_token',DIRECT_MCP_PILOT_LIMIT);await save(userId,'pending',cfg,null);
 const result=await mcpMeter(userId,'direct','github')('oauth_token',async()=>{
  const response=await fetch(TOKEN_URL,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12_000),headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({client_id:cfg.clientId,client_secret:cfg.secret,code,redirect_uri:DIRECT_GITHUB_CALLBACK,code_verifier:pending.verifier})});
  if(!response.ok)throw new Error('O GitHub não confirmou a autorização.');const data=await response.json() as {access_token?:string;scope?:string;token_type?:string;error?:string};if(data.error||!data.access_token||data.token_type?.toLowerCase()!=='bearer')throw new Error('O GitHub não confirmou a autorização.');return data;
 });
 if(result.scope!==SCOPE){try{await revoke(userId,cfg,result.access_token!);}catch{/* do not expose the token */}throw new Error('O GitHub retornou permissões diferentes das solicitadas. Revise e revogue a autorização no GitHub.');}
 await save(userId,'credential',cfg,{accessToken:result.access_token!,scope:SCOPE,clientId:cfg.clientId} satisfies Credential);
 return {app:'github',status:'authorized'} as const;
 });}
export async function previewDirectGithub(userId:string):Promise<DirectGithubPreview>{const cfg=requireConfig();return locked(userId,async()=>{
 const credential=await load<Credential>(userId,'credential',cfg);if(!credential||credential.clientId!==cfg.clientId||credential.scope!==SCOPE)throw new Error('Conecte o GitHub primeiro.');
 await reserveMcpPilotSlot(ROOT,userId,'read',DIRECT_MCP_PILOT_LIMIT);await save(userId,'credential',cfg,{...credential,verifiedAt:undefined});
 const result=await queryDirectGithub(credential.accessToken,mcpMeter(userId,'direct','github'));const verifiedAt=new Date().toISOString();await save(userId,'credential',cfg,{...credential,verifiedAt});return {...result,verifiedAt};
 });}
export async function disconnectDirectGithub(userId:string){const cfg=requireConfig(true);return locked(userId,async()=>{const credential=await load<Credential>(userId,'credential',cfg);if(credential){if(credential.clientId!==cfg.clientId)throw new Error('Revogue a autorização pelo GitHub antes de trocar o cliente OAuth.');await revoke(userId,cfg,credential.accessToken);}await save(userId,'credential',cfg,null);await save(userId,'pending',cfg,null);});}

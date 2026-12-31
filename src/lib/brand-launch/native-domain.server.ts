import type {BrandRepository} from './repository';
import {normalizeCustomerDomain,type ImportedSiteDomain} from '@/lib/templates/imported-site-publication';
import {verifyCustomerDomainDns} from '@/lib/templates/customer-domain-verification.server';

async function ownedSite(repo:BrandRepository,userId:string,runId:string){
  const run=await repo.getRun(userId,runId);
  if(!run||run.userId!==userId)throw new Error('Projeto não encontrado.');
  const site=await repo.getWebsite(userId,run.projectId);
  if(!site||site.importedSite)throw new Error('Site nativo não encontrado.');
  return {run,site};
}
export async function prepareNativeDomain(repo:BrandRepository,userId:string,runId:string,rawHost:string){
  const hostname=normalizeCustomerDomain(rawHost);
  if(!hostname)throw new Error('Informe um domínio válido, sem URL (ex.: www.suamarca.com.br).');
  const {run,site}=await ownedSite(repo,userId,runId);
  if(site.domainProof?.hostname===hostname)return site.domainProof;
  const domain:ImportedSiteDomain={hostname,token:crypto.randomUUID(),dnsVerified:false};
  if(!await repo.saveWebsite(userId,run.projectId,{...site,domainProof:domain}))throw new Error('Não foi possível salvar a verificação.');
  return domain;
}
export async function verifyNativeDomain(repo:BrandRepository,userId:string,runId:string,fetcher=fetch){
  const {site}=await ownedSite(repo,userId,runId);
  if(!site.domainProof)throw new Error('Prepare a verificação do domínio antes de consultar o DNS.');
  const result=await verifyCustomerDomainDns(site.domainProof,fetcher);
  const latest=await ownedSite(repo,userId,runId);
  if(latest.site.domainProof?.token!==site.domainProof.token)throw new Error('Domínio alterado. Verifique novamente.');
  if(!await repo.saveWebsite(userId,latest.run.projectId,{...latest.site,domainProof:result.domain}))throw new Error('Não foi possível salvar o DNS.');
  return result;
}

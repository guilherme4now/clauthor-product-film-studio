import { SITE_CNAME_TARGET,SITE_DNS_TXT_PREFIX,type ImportedSiteDomain } from './imported-site-publication';
type DnsAnswer={name?:string;type?:number;data?:string};
async function lookupDns(host:string,type:'TXT'|'CNAME',fetcher=fetch):Promise<DnsAnswer[]> {
  const res=await fetcher('https://cloudflare-dns.com/dns-query?name='+encodeURIComponent(host)+'&type='+type,{headers:{Accept:'application/dns-json'},signal:AbortSignal.timeout(5000)});
  if(!res.ok)throw new Error('Consulta DNS indisponível. Tente novamente.');
  const json=await res.json() as {Status?:number;Answer?:DnsAnswer[]};
  if(json.Status!==0&&json.Status!==3)throw new Error('Não foi possível consultar o DNS.');
  return json.Answer||[];
}

/** DNS proof is not hosting or certificate activation. */
export async function verifyCustomerDomainDns(domain:ImportedSiteDomain,fetcher=fetch){
  const txtName=SITE_DNS_TXT_PREFIX+domain.hostname;
  const canon=(s?:string)=>String(s||'').toLowerCase().replace(/\.$/,'');
  const [txt,cname]=await Promise.all([lookupDns(txtName,'TXT',fetcher),lookupDns(domain.hostname,'CNAME',fetcher)]);
  const ownershipVerified=txt.some(r=>r.type===16&&canon(r.name)===txtName&&String(r.data||'').replace(/^"|"$/g,'')===domain.token);
  const cnameVerified=cname.some(r=>r.type===5&&canon(r.name)===domain.hostname&&canon(r.data)===SITE_CNAME_TARGET);
  const checked={...domain,dnsVerified:ownershipVerified&&cnameVerified,checkedAt:new Date().toISOString()};
  return {domain:checked,ownershipVerified,cnameVerified,httpsActive:false as const};
}

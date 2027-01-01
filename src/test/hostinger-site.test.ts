import { describe,it,expect,vi,afterEach } from 'vitest';
import { hostingerBinding,queueHostingerRelease,checkHostingerDns,readHostingerState,requestHostingerSsl,manageHostingerSite } from '@/lib/templates/hostinger-site.server';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import { publishImportedSite } from '@/lib/templates/imported-site-publication.server';
import { initialSiteDraft } from '@/lib/templates/imported-site-editor';
const ownerId='11111111-1111-4111-8111-111111111111',runId='22222222-2222-4222-8222-222222222222',jobId='33333333-3333-4333-8333-333333333333';
const binding={ownerId,runId,hostname:'example.com',siteFolder:'domains/example.com/public_html',username:'u123456789',ipv4:'192.0.2.10'};
afterEach(()=>vi.unstubAllEnvs());
describe('Hostinger: isolated and explicit deployment',()=>{
  it('only allows a unique administrator-provisioned target for this owner and run',()=>{
    expect(hostingerBinding(ownerId,runId,JSON.stringify([binding]))).toEqual(binding);
    expect(hostingerBinding('different',runId,JSON.stringify([binding]))).toBeNull();
    expect(hostingerBinding(ownerId,runId,JSON.stringify([binding,{...binding,ownerId:'44444444-4444-4444-8444-444444444444'}]))).toBeNull();
    expect(hostingerBinding(ownerId,runId,JSON.stringify([{...binding,hostname:'clauthor.com'}]))).toBeNull();
  });
  it('uses documented upload then asynchronous deployment and no token on the file server',async()=>{
    const stub=vi.fn(async(url:string,init?:RequestInit)=>{
      if(url.endsWith('/upload-urls'))return Response.json({url:'https://srv123-files.hstgr.io/upload',auth_key:'file-auth',rest_auth_key:'rest-auth'});
      if(init?.method==='PATCH')return new Response(null,{status:204,headers:{'Upload-Offset':'3'}});
      if(url.startsWith('https://srv123-files.hstgr.io/'))return new Response(null,{status:201});
      if(url.endsWith('/deploy'))return Response.json({job_id:jobId},{status:202});
      throw Error('unexpected request');
    }) as unknown as ReturnType<typeof vi.fn>;
    expect(await queueHostingerRelease(binding,'secret',new Uint8Array([1,2,3]),stub as typeof fetch)).toBe(jobId);
    const calls=stub.mock.calls;
    expect(calls[0][0]).toBe('https://developers.hostinger.com/api/hosting/v1/files/upload-urls');
    expect(calls[1][1].headers.Authorization).toBeUndefined();
    expect(calls[1][1].headers['X-Auth']).toBe('file-auth');
    expect(calls[3][0]).toContain('/api/hosting/v2/accounts/u123456789/websites/example.com/deploy');
    expect(JSON.parse(calls[3][1].body).archive_path).toMatch(/^clauthor-[a-f0-9-]+\.zip$/);
  });
  it('rejects unexpected upload hosts and incomplete byte confirmation',async()=>{
    const bad=vi.fn(async()=>Response.json({url:'https://evil.example/upload',auth_key:'a',rest_auth_key:'b'}));
    await expect(queueHostingerRelease(binding,'secret',new Uint8Array([1]),bad as typeof fetch)).rejects.toThrow('inesperado');
    expect(bad).toHaveBeenCalledTimes(1);
    const partial=vi.fn(async(_url:string,init?:RequestInit)=>init?.method==='PATCH'?new Response(null,{status:204,headers:{'Upload-Offset':'0'}}):partial.mock.calls.length===1?Response.json({url:'https://srv123-files.hstgr.io/upload',auth_key:'a',rest_auth_key:'b'}):new Response(null,{status:201}));
    await expect(queueHostingerRelease(binding,'secret',new Uint8Array([1]),partial as typeof fetch)).rejects.toThrow('não foi confirmado');
    expect(partial).toHaveBeenCalledTimes(3);
  });
  it('requires exact ownership TXT, exact A and no conflicting IPv6 routing',async()=>{
    const resolver=(conflict=false)=>vi.fn(async(raw:string)=>{
      const url=new URL(raw),type=url.searchParams.get('type'),name=url.searchParams.get('name');
      return Response.json({Status:0,Answer:type==='TXT'?[{type:16,name:name+'.',data:'"proof"'}]:type==='A'?[{type:1,name:name+'.',data:binding.ipv4}]:conflict?[{type:28,name:name+'.',data:'2001:db8::1'}]:[]});
    }) as typeof fetch;
    expect(await checkHostingerDns(binding,'proof',resolver())).toEqual({ownership:true,pointed:true});
    expect(await checkHostingerDns(binding,'wrong',resolver(true))).toEqual({ownership:false,pointed:false});
  });
  it('separates a queued job from an active certificate and installs SSL through the official endpoint',async()=>{
    const stub=vi.fn(async(url:string)=>Response.json(url.includes('/jobs/')?{status:'queued'}:{status:'active'})) as typeof fetch;
    const release={hostname:binding.hostname,jobId,version:1,status:'queued' as const};
    expect(await readHostingerState(binding,'secret',release,stub)).toEqual({status:'queued',ssl:'active'});
    const install=vi.fn(async()=>new Response(null,{status:200}));
    await requestHostingerSsl(binding,'secret',install as typeof fetch);
    expect(install).toHaveBeenCalledWith(expect.stringContaining('/ssl/setup'),expect.objectContaining({method:'POST'}));
  });
  it('does not contact hosting without a server binding or for a different owner',async()=>{
    const repo=createMemoryBrandRepository();
    const site=await publishImportedSite(repo,ownerId,{templateId:'personalizado-livre',draft:{...initialSiteDraft(),font:'Original' as const,name:'Minha empresa'}},'active');
    const fetcher=vi.fn();
    vi.stubEnv('HOSTINGER_SITE_BINDINGS','[]');vi.stubEnv('HOSTINGER_API_TOKEN','test-only');
    expect(await manageHostingerSite(repo,ownerId,site.runId,'status',false,fetcher as typeof fetch)).toEqual({configured:false});
    await expect(manageHostingerSite(repo,'other',site.runId,'deploy',true,fetcher as typeof fetch)).rejects.toThrow('nesta conta');
    expect(fetcher).not.toHaveBeenCalled();
  });
});

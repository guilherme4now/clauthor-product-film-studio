import {describe,it,expect,vi} from 'vitest';
// @ts-expect-error jsdom is already installed for tests, without its optional declaration package.
import {JSDOM} from 'jsdom';
import {createMemoryBrandRepository} from '@/lib/brand-launch/repository';
import {publishImportedSite,listImportedSites,getOwnedImportedSite,prepareImportedDomain,verifyImportedDomain,unpublishImportedSite} from '@/lib/templates/imported-site-publication.server';
import {renderPublishedImportedSite} from '@/lib/templates/imported-site-published.server';
import {importedPublishSchema,normalizeCustomerDomain,SITE_CNAME_TARGET} from '@/lib/templates/imported-site-publication';
import {confirmedSitePublicationAccess} from '@/lib/templates/site-publication-access.server';
import {IMPORTED_SITE_TEMPLATES} from '@/lib/templates/imported-site-templates';
import {initialSiteDraft,modelPages,getEditFields,renderImportedSite} from '@/lib/templates/imported-site-editor';
import {readFileSync} from 'node:fs';
const draft={...initialSiteDraft(),name:'Minha marca',font:'Original' as const,color:'#123456'};
const input={templateId:'tavola',draft};
describe('sites HTML publicáveis',()=>{
  it('requires the existing confirmed Mercado Pago add-on and creates no project without access',async()=>{
    const repo=createMemoryBrandRepository();
    await expect(publishImportedSite(repo,'alice',input,'purchase_required')).rejects.toThrow('Mercado Pago');
    await expect(publishImportedSite(repo,'alice',input,'review')).rejects.toThrow('Não faça outro pagamento');
    expect(await repo.listProjects('alice')).toHaveLength(0);
    const addon={status:'active',payment_provider:'mercadopago',external_reference:'mp:123'};
    const ledger={userId:'alice',provider:'mercadopago',externalId:'123',status:'approved',providerConfirmed:true};
    expect(confirmedSitePublicationAccess('alice',addon,ledger,true)).toBe('active');
    expect(confirmedSitePublicationAccess('bob',addon,ledger,true)).toBe('review');
    expect(confirmedSitePublicationAccess('alice',addon,{...ledger,status:'refunded'},true)).toBe('review');
    expect(confirmedSitePublicationAccess('alice',addon,ledger,false)).toBe('review');
  });
  it('publishes the real model without AI, separates users, updates the same project, and unpublishes',async()=>{
    const repo=createMemoryBrandRepository();
    const first=await publishImportedSite(repo,'alice',input,'active');
    const second=await publishImportedSite(repo,'bob',input,'active');
    expect(first.subdomain).not.toBe(second.subdomain);
    expect(await listImportedSites(repo,'alice','tavola')).toHaveLength(1);
    expect(await listImportedSites(repo,'bob','tavola')).toHaveLength(1);
    expect(await listImportedSites(repo,'eve','tavola')).toHaveLength(0);
    await expect(getOwnedImportedSite(repo,'bob',first.runId)).rejects.toThrow('nesta conta');
    await expect(publishImportedSite(repo,'bob',{...input,runId:first.runId},'active')).rejects.toThrow('nesta conta');
    const updated=await publishImportedSite(repo,'alice',{...input,runId:first.runId,draft:{...draft,name:'Marca nova'}},'active');
    expect(updated.subdomain).toBe(first.subdomain);
    expect((await repo.getPublishedWebsiteBySubdomain(first.subdomain))?.website.importedSite?.draft.name).toBe('Marca nova');
    await unpublishImportedSite(repo,'alice',first.runId);
    expect(await repo.getPublishedWebsiteBySubdomain(first.subdomain)).toBeNull();
    expect((await getOwnedImportedSite(repo,'alice',first.runId)).site.published).toBe(false);
    await publishImportedSite(repo,'alice',{...input,runId:first.runId},'active');
    expect(await repo.getPublishedWebsiteBySubdomain(first.subdomain)).not.toBeNull();
  });
  it('validates exact TXT ownership and CNAME without claiming HTTPS active',async()=>{
    const repo=createMemoryBrandRepository();
    const site=await publishImportedSite(repo,'alice',input,'active');
    expect(normalizeCustomerDomain('https://www.example.com')).toBeNull();
    expect(normalizeCustomerDomain('admin.clauthor.com')).toBeNull();
    expect(normalizeCustomerDomain('www.exemplo.com.br')).toBe('www.exemplo.com.br');
    await expect(prepareImportedDomain(repo,'bob',site.runId,'www.exemplo.com.br')).rejects.toThrow('nesta conta');
    const domain=await prepareImportedDomain(repo,'alice',site.runId,'www.exemplo.com.br');
    const fetcher=vi.fn(async(url:string|URL|Request)=>{
      const u=new URL(String(url));
      const name=u.searchParams.get('name');
      const isTxt=u.searchParams.get('type')==='TXT';
      return Response.json({Status:0,Answer:[{name:name+'.',type:isTxt?16:5,data:isTxt?'"'+domain.token+'"':SITE_CNAME_TARGET+'.'}]});
    }) as typeof fetch;
    const verified=await verifyImportedDomain(repo,'alice',site.runId,fetcher);
    expect(verified.ownershipVerified).toBe(true);
    expect(verified.cnameVerified).toBe(true);
    expect(verified.httpsActive).toBe(false);
    expect((await getOwnedImportedSite(repo,'alice',site.runId)).site.customDomain).toBe('');
    const spoof=vi.fn(async()=>Response.json({Status:0,Answer:[{name:'other.example.com.',type:16,data:'"'+domain.token+'"'}]})) as typeof fetch;
    expect((await verifyImportedDomain(repo,'alice',site.runId,spoof)).domain.dnsVerified).toBe(false);
  });
  it('validates structured input, rejects unknown page and arbitrary image URL',()=>{
    expect(importedPublishSchema.safeParse({...input,templateId:'../x'}).success).toBe(false);
    expect(importedPublishSchema.safeParse({...input,draft:{...draft,pages:{'other.html':{t0:'test'}}}}).success).toBe(false);
    expect(importedPublishSchema.safeParse({...input,draft:{...draft,pages:{'index.html':{i0:'javascript:alert(1)'}}}}).success).toBe(false);
  });
  it.each([
    {category:'legacy',expectedPages:111,templates:IMPORTED_SITE_TEMPLATES.filter(t=>!('premium' in t)&&!('custom' in t)&&!('studio' in t)),stylesheet:'bootstrap.min.css',demo:true},
    {category:'studio',expectedPages:21,templates:IMPORTED_SITE_TEMPLATES.filter(t=>'studio' in t),stylesheet:'original-studio-sites.css',demo:true},
    {category:'premium',expectedPages:4,templates:IMPORTED_SITE_TEMPLATES.filter(t=>'premium' in t),stylesheet:'premium-sites.css',demo:true},
    {category:'custom',expectedPages:3,templates:IMPORTED_SITE_TEMPLATES.filter(t=>'custom' in t&&t.id!=='personalizado-livre'),stylesheet:'custom-sites.css',demo:false},
  ])('renders all $category pages and keeps data inert in sandboxed public HTML',({templates,expectedPages,stylesheet,demo})=>{
    let pages=0;
    for(const template of templates)for(const page of modelPages(template.id)){
      pages++;
      const source=readFileSync('public/site-models/'+template.id+'/'+page,'utf8');
      const first=getEditFields(source).find(f=>f.kind==='text')!;
      const content={...draft,name:'Marca A',pages:{[page]:{[first.key]:'</script><script>window.evil=1</script>'}}};
      const rendered=renderPublishedImportedSite({templateId:template.id,draft:content},'marca-a',page,'https://clauthor.com');
      expect(rendered).not.toBeNull();
      expect(rendered!.csp).toContain('sandbox allow-scripts');
      expect(rendered!.csp).not.toContain('allow-same-origin');
      expect(rendered!.csp).toContain("connect-src 'none'");
      const dom=new JSDOM(rendered!.html,{runScripts:'outside-only',url:'https://clauthor.com/site/marca-a'});
      const document:Document=dom.window.document;
      const runtime=Array.from(document.scripts).at(-1)!.textContent!;
      expect(runtime).not.toContain('</script><script>window.evil');
      dom.window.eval(runtime);
      expect(dom.window.document.title).toBe('Marca A');
      expect(dom.window.document.body.textContent).toContain('</script><script>window.evil=1</script>');
      expect((dom.window as unknown as {evil?:number}).evil).toBeUndefined();
      expect(dom.window.document.querySelector('script[src^="https://clauthor.com/site-models/"]')).not.toBeNull();
      expect(dom.window.document.querySelector('link[href="https://clauthor.com/site-models/_vendor/'+stylesheet+'"]')).not.toBeNull();
      if(demo)expect(dom.window.document.body.textContent).toContain('Demonstração');
      else {expect(dom.window.document.body.textContent).not.toContain('Demonstração');expect(dom.window.document.querySelector('[data-cl-preview-only]')).toBeNull();}
      if(template.pages>1)expect(dom.window.document.querySelector('a[href^="/site/marca-a"]')).not.toBeNull();
      dom.window.close();
    }
    expect(pages).toBe(expectedPages);
    expect(renderPublishedImportedSite({templateId:'tavola',draft},'marca-a','../secret','https://clauthor.com')).toBeNull();
  },30000);
});

it('renders custom sections on the intended published page and keeps all text inert',()=>{
  const block={id:'custom-abc',kind:'custom' as const,label:'Texto',enabled:true,title:'<script>window.bad=true</script>',body:'Texto de teste',items:[{title:'Serviço',description:'Descrição'}]};
  const content={...draft,extraSections:{'index.html':[block,{...block,id:'custom-hidden',title:'Oculto',enabled:false}]}};
  expect(importedPublishSchema.safeParse({templateId:'tavola',draft:content}).success).toBe(true);
  const rendered=renderPublishedImportedSite({templateId:'tavola',draft:content},'marca-a','index.html','https://clauthor.com')!;
  const dom=new JSDOM(rendered.html,{runScripts:'outside-only'});
  dom.window.eval(Array.from(dom.window.document.scripts as HTMLCollectionOf<HTMLScriptElement>).at(-1)!.textContent!);
  expect(dom.window.document.querySelector('.cl-custom-section h2')?.textContent).toBe(block.title);
  expect(dom.window.document.querySelectorAll('.cl-custom-section')).toHaveLength(1);
  expect(dom.window.bad).toBeUndefined();
  expect(dom.window.document.querySelector('.cl-custom-grid article')?.textContent).toBe('ServiçoDescrição');
});

import {afterEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {readFileSync} from 'node:fs';
// @ts-expect-error jsdom has no installed declaration file in this project
import {JSDOM} from 'jsdom';
import {ImportedSiteEditor} from '@/components/templates/imported-site-editor';
import {IMPORTED_SITE_TEMPLATES} from '@/lib/templates/imported-site-templates';
import {duplicateSitePage,removeAddedSitePage,sitePageSource,getEditFields,getSiteSections,initialSiteDraft,readSiteDraft,renderImportedSite,siteDraftKey,buildImportedSiteZip} from '@/lib/templates/imported-site-editor';
import {importedPublishSchema} from '@/lib/templates/imported-site-publication';
import {renderPublishedImportedSite} from '@/lib/templates/imported-site-published.server';
import {siteDraftHistoryReducer} from '@/lib/templates/site-draft-history';
import {applySiteChatCommand,parseSiteChatCommand} from '@/lib/templates/site-chat-edit';
vi.mock('@/lib/templates/site-chat-edit.functions',()=>({proposeSiteTextEdits:vi.fn()}));
const media=vi.hoisted(()=>({read:vi.fn()}));
vi.mock('@/lib/branding/brand-project-media.functions',()=>({readBrandProjectImageFn:media.read}));
const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id==='ledgerline')!;
const html=readFileSync('public/site-models/ledgerline/index.html','utf8');
const fields=getEditFields(html),title=fields.find(f=>f.heading&&!f.readOnly)!,photo=fields.find(f=>f.kind==='image')!,section=getSiteSections(html)[0];
const initial=()=>initialSiteDraft({scope:'owner',name:'Minha empresa'});
const parse=(h:string)=>new DOMParser().parseFromString(h,'text/html');
const png='data:image/png;base64,'+'a'.repeat(120);
afterEach(()=>{cleanup();localStorage.clear();vi.restoreAllMocks();vi.unstubAllGlobals();media.read.mockReset();});
describe('Website Studio: edição profissional',()=>{
  it('applies allowlisted responsive text, image, section styling and SEO to preview, export and published runtime',()=>{
    const draft={...initial(),visual:{'index.html':{[title.key]:{color:'#123456',size:48,weight:'bold' as const,font:'Georgia' as const},[photo.key]:{ratio:'16 / 9' as const,fit:'cover' as const,focalX:20,focalY:80,radius:12,alt:'Produto da marca'},[section.key]:{background:'#abcdef',padding:48}}},seo:{'index.html':{title:'Título $& personalizado',description:'Conheça nossa empresa.'}}};
    expect(importedPublishSchema.safeParse({templateId:model.id,draft}).success).toBe(true);
    const preview=parse(renderImportedSite(html,model,'index.html',draft,'https://clauthor.com'));
    const h=preview.querySelector('[data-cl-edit="'+title.key+'"]') as HTMLElement;
    expect(h.style.color).toBe('rgb(18, 52, 86)');expect(h.style.fontWeight).toBe('bold');
    const img=preview.querySelector('[data-cl-edit="'+photo.key+'"]') as HTMLImageElement;
    expect(img.style.objectFit).toBe('cover');expect(img.style.objectPosition).toBe('20% 80%');expect(img.alt).toBe('Produto da marca');
    expect((preview.querySelector('[data-cl-edit-section="'+section.key+'"]') as HTMLElement).style.paddingTop).toBe('48px');
    const output=parse(renderImportedSite(html,model,'index.html',draft));
    expect(output.querySelector('[data-cl-edit-section]')).toBeNull();expect(output.title).toBe('Título $& personalizado');
    expect(output.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Conheça nossa empresa.');
    const publication=renderPublishedImportedSite({templateId:model.id,draft},'minha-empresa','index.html','https://clauthor.com')!;
    const dom=new JSDOM(publication.html,{runScripts:'outside-only',url:'https://clauthor.com/site/minha-empresa'});
    expect(dom.window.document.title).toBe('Título $& personalizado');
    expect(dom.window.document.querySelector('meta[name="description"]').content).toBe('Conheça nossa empresa.');
    dom.window.eval(Array.from(dom.window.document.scripts as HTMLCollectionOf<HTMLScriptElement>).at(-1)!.textContent);
    expect(dom.window.document.querySelector('img[alt="Produto da marca"]').style.objectPosition).toBe('20% 80%');
    expect(dom.window.document.querySelector('[data-cl-edit-section]')).toBeNull();
    dom.window.close();
    localStorage.setItem(siteDraftKey(model.id,'owner'),JSON.stringify(draft));
    expect(readSiteDraft(model.id,{scope:'owner',name:''}).visual).toEqual(draft.visual);
    expect(readSiteDraft(model.id,{scope:'owner',name:''}).seo).toEqual(draft.seo);
  });
  it('renders a genuine WhatsApp contact button with a safely encoded message only for valid numbers',()=>{
    const draft={...initial(),whatsapp:'5511999999999',whatsappMessage:'Olá! Quero saber mais & receber orçamento.',whatsappButton:true};
    expect(importedPublishSchema.safeParse({templateId:model.id,draft}).success).toBe(true);
    const doc=parse(renderImportedSite(html,model,'index.html',draft));
    const button=doc.querySelector('a[aria-label="Fale pelo WhatsApp"]') as HTMLAnchorElement;
    const url=new URL(button.href);
    expect(url.origin).toBe('https://wa.me');expect(url.pathname).toBe('/5511999999999');
    expect(url.searchParams.get('text')).toBe(draft.whatsappMessage);
    expect(parse(renderImportedSite(html,model,'index.html',{...draft,whatsapp:'abc'})).querySelector('a[aria-label="Fale pelo WhatsApp"]')).toBeNull();
  });
  it('rejects untrusted style properties, selectors, CSS, and invalid page sources',()=>{
    for(const visual of [
      {'index.html':{[title.key]:{color:'red;url(evil)'}}},
      {'index.html':{[title.key]:{size:999}}},
      {'index.html':{[title.key]:{css:'background:url(evil)'}}},
      {'index.html':{'body > *':{size:20}}},
      {'other.html':{[title.key]:{size:20}}},
    ])expect(importedPublishSchema.safeParse({templateId:model.id,draft:{...initial(),visual}}).success).toBe(false);
    expect(importedPublishSchema.safeParse({templateId:model.id,draft:{...initial(),addedPages:[{path:'pagina-a.html',source:'other.html',label:'A'}]}}).success).toBe(false);
  });
  it('duplicates pages with independent edits and stable alias, exports and serves the copy, and removes all associated state',async()=>{
    const original={...initial(),pages:{'index.html':{[title.key]:'Título original'}},seo:{'index.html':{title:'SEO original',description:'Descrição original'}}};
    const copied=duplicateSitePage(model.id,original,'index.html','Serviços especiais')!;
    expect(copied.page).toBe('pagina-servicos-especiais.html');
    expect(sitePageSource(model.id,copied.page,copied.draft)).toBe('index.html');
    const draft={...copied.draft,pages:{...copied.draft.pages,[copied.page]:{[title.key]:'Título da cópia'}}};
    expect(draft.pages['index.html'][title.key]).toBe('Título original');
    expect(importedPublishSchema.safeParse({templateId:model.id,draft}).success).toBe(true);
    const duplicate=duplicateSitePage(model.id,draft,copied.page,'Serviços especiais')!;
    expect(duplicate.page).toBe('pagina-servicos-especiais-2.html');
    expect(sitePageSource(model.id,duplicate.page,duplicate.draft)).toBe('index.html');
    localStorage.setItem(siteDraftKey(model.id,'owner'),JSON.stringify(draft));
    expect(readSiteDraft(model.id,{scope:'owner',name:''}).pages[copied.page]).toEqual(draft.pages[copied.page]);
    const preview=parse(renderImportedSite(html,model,copied.page,draft,'https://clauthor.com'));
    expect(preview.body.textContent).toContain('Título da cópia');
    expect(preview.querySelector('a[href="'+copied.page+'"]')?.getAttribute('aria-current')).toBe('page');
    const published=renderPublishedImportedSite({templateId:model.id,draft},'minha-empresa',copied.page,'https://clauthor.com')!;
    const dom=new JSDOM(published.html,{runScripts:'outside-only',url:'https://clauthor.com/site/minha-empresa?pagina='+copied.page});
    dom.window.eval(Array.from(dom.window.document.scripts as HTMLCollectionOf<HTMLScriptElement>).at(-1)!.textContent);
    expect(dom.window.document.body.textContent).toContain('Título da cópia');
    expect(dom.window.document.querySelector('a[href="/site/minha-empresa?pagina='+copied.page+'"]')).not.toBeNull();
    dom.window.close();
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(new Uint8Array(readFileSync('public'+url)))));
    const zip=await buildImportedSiteZip(model,draft);
    expect(new TextDecoder().decode(zip.find(e=>e.filename===copied.page)!.data)).toContain('Título da cópia');
    const removed=removeAddedSitePage(draft,copied.page);
    expect(removed.pages[copied.page]).toBeUndefined();expect(removed.seo?.[copied.page]).toBeUndefined();
    expect(renderPublishedImportedSite({templateId:model.id,draft:removed},'minha-empresa',copied.page,'https://clauthor.com')).toBeNull();
  });
  it('undoes and redoes edits across all categories; a new edit clears redo',()=>{
    const base=initial(),changed={...base,name:'Novo nome'},style={...changed,color:'#123456'};
    let history=siteDraftHistoryReducer({past:[],present:base,future:[]},{type:'edit',value:changed});
    history=siteDraftHistoryReducer(history,{type:'edit',value:style});
    history=siteDraftHistoryReducer(history,{type:'undo'});expect(history.present).toBe(changed);
    history=siteDraftHistoryReducer(history,{type:'undo'});expect(history.present).toBe(base);
    history=siteDraftHistoryReducer(history,{type:'redo'});expect(history.present).toBe(changed);
    history=siteDraftHistoryReducer(history,{type:'edit',value:{...changed,color:'#ffffff'}});expect(history.future).toEqual([]);
  });
  it('recognizes safe visual chat commands and rejects ambiguous titles or injected CSS',()=>{
    const command=parseSiteChatCommand('mudar fundo da seção '+section.label+' para azul');
    expect(command?.kind).toBe('style');
    if(command?.kind!=='style')throw Error('Comando inválido');
    const result=applySiteChatCommand(command,initial(),'index.html',fields,getSiteSections(html));
    expect(result).toMatchObject({ok:true,draft:{visual:{'index.html':{[section.key]:{background:'#2563eb'}}}}});
    expect(applySiteChatCommand({...command,value:'url(javascript:evil)'},initial(),'index.html',fields,getSiteSections(html)).ok).toBe(false);
  });
  it('lets the customer create a new page, customize SEO and undo/redo, restoring the local saved draft',async()=>{
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(readFileSync('public'+url,'utf8'))));
    render(<ImportedSiteEditor template={model} autoSave/>);
    await screen.findByTitle('Prévia personalizada Ledgerline');
    fireEvent.click(screen.getByRole('button',{name:'Páginas e SEO'}));
    fireEvent.change(screen.getByLabelText('Nome da nova página'),{target:{value:'Serviços'}});
    fireEvent.click(screen.getByRole('button',{name:'Duplicar página atual'}));
    await waitFor(()=>expect((screen.getByLabelText('Página do site') as HTMLSelectElement).value).toBe('pagina-servicos.html'));
    fireEvent.change(screen.getByLabelText(/Título da página/),{target:{value:'Serviços premium'}});
    await waitFor(()=>expect(readSiteDraft(model.id).seo?.['pagina-servicos.html']?.title).toBe('Serviços premium'));
    fireEvent.click(screen.getByRole('button',{name:'Desfazer última alteração'}));
    await waitFor(()=>expect(readSiteDraft(model.id).seo?.['pagina-servicos.html']).toBeUndefined());
    fireEvent.click(screen.getByRole('button',{name:'Refazer alteração'}));
    await waitFor(()=>expect(readSiteDraft(model.id).seo?.['pagina-servicos.html']?.title).toBe('Serviços premium'));
  });
  it('reuses the selected brand product via an owner-scoped request, without changing other pictures',async()=>{
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(readFileSync('public'+url,'utf8'))));
    vi.stubGlobal('createImageBitmap',vi.fn(async()=>({width:1200,height:800,close:vi.fn()})));
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({fillStyle:'',fillRect:vi.fn(),drawImage:vi.fn()} as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue(png);media.read.mockResolvedValue(png);
    render(<ImportedSiteEditor template={model} ownerId="owner" cloudScope="brand-a" brand={{scope:'owner:brand-a',name:'Marca A'}} autoSave/>);
    await screen.findByTitle('Prévia personalizada Ledgerline');
    fireEvent.click(screen.getByRole('button',{name:'Imagens'}));
    const card=screen.getByLabelText('Trocar imagem '+photo.label).closest('[data-editor-field]')!;
    fireEvent.click(Array.from(card.querySelectorAll('button')).find(b=>b.textContent==='Editar aparência')!);
    fireEvent.click(screen.getByRole('button',{name:'Foto do produto'}));
    await waitFor(()=>expect(media.read).toHaveBeenCalledWith({data:{owner:'owner',projectId:'brand-a',slot:'product'}}));
    await waitFor(()=>expect(readSiteDraft(model.id,{scope:'owner:brand-a',name:'Marca A'}).pages['index.html']).toEqual({[photo.key]:png}));
  });
});

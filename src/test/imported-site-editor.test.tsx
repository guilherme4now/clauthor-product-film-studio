import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { IMPORTED_SITE_TEMPLATES } from '@/lib/templates/imported-site-templates';
import { SITE_MODEL_FILES } from '@/lib/templates/imported-site-files';
import { buildImportedSiteZip, getEditFields, initialSiteDraft, modelPages, readSiteDraft, renderImportedSite, siteDraftKey, siteContactLinks } from '@/lib/templates/imported-site-editor';
import { ImportedSiteEditor } from '@/components/templates/imported-site-editor';
import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';
import { buildZipBytes } from '@/lib/studio/zip-export';
import { proposeSiteTextEdits } from '@/lib/templates/site-chat-edit.functions';
vi.mock('@/lib/templates/site-chat-edit.functions',()=>({proposeSiteTextEdits:vi.fn()}));

const template=IMPORTED_SITE_TEMPLATES.find(t=>t.id==='tavola')!;
const root='public/site-models';
const source=(id:string,page:string)=>readFileSync(join(root,id,page),'utf8');
const parse=(html:string)=>new DOMParser().parseFromString(html,'text/html');
const image='data:image/png;base64,aGVsbG8=';
function mockFiles(){
  vi.stubGlobal('fetch',vi.fn(async (url:string)=>{
    try{return new Response(readFileSync('public'+url),{status:200});}
    catch{return new Response('missing',{status:404});}
  }));
}
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();});

describe('personalização dos sites HTML originais',()=>{
  it('covers all bundled models and every actual asset/page without altering source files',()=>{
    const walk=(dir:string):string[]=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(dir,entry.name)).map(p=>entry.name+'/'+p):[entry.name]);
    for(const [id,files] of Object.entries(SITE_MODEL_FILES))expect([...files].sort()).toEqual(walk(join(root,id)).sort());
    for(const model of IMPORTED_SITE_TEMPLATES){
      expect(modelPages(model.id)).toHaveLength(model.pages);
      for(const page of modelPages(model.id)){
        const html=source(model.id,page);
        const original=parse(html);
        const fields=getEditFields(html);
        expect(fields.some(f=>f.kind==='text')).toBe(true);
        const d=initialSiteDraft({scope:'test',name:'Marca Teste',color:'#123456'});
        const preview=parse(renderImportedSite(html,model,page,d,'https://clauthor.com'));
        const output=parse(renderImportedSite(html,model,page,d));
        expect(preview.title).toBe('Marca Teste');
        expect(output.title).toBe('Marca Teste');
        expect(output.querySelectorAll('script').length).toBe(original.querySelectorAll('script').length);
        if(model.id==='personalizado-livre'){
          expect(output.querySelector('meta[name="clauthor-site-scaffold"]')).not.toBeNull();
          expect(output.querySelector('[src],link[href]')).toBeNull();
        }else{
          expect(preview.querySelector('script[src$="/assets/js/preview.bundle.js"]')?.getAttribute('src')).toBe('https://clauthor.com/site-models/'+model.id+'/assets/js/preview.bundle.js');
          expect(output.querySelector('link[href="_vendor/'+('custom' in model?'custom-sites.css':'premium' in model?'premium-sites.css':'studio' in model?'original-studio-sites.css':'bootstrap.min.css')+'"]')).not.toBeNull();
        }
        expect(output.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toContain("form-action 'none'");
        if ('custom' in model) expect(output.querySelector('[data-cl-preview-only]')).toBeNull();
        else expect(output.body.textContent).toContain('Demonstração');
        expect(output.querySelector('[data-cl-edit]')).toBeNull();
        expect(output.querySelector('style')?.textContent).toBeTruthy();
      }
    }
  }, 30000);
  it('edits content, preserves scripts and markup, constrains CSS and contact URLs, and keeps user text inert',()=>{
    const html=source(template.id,'index.html');
    const fields=getEditFields(html);
    const title=fields.find(f=>f.label==='h1')!;
    const img=fields.find(f=>f.kind==='image')!;
    const d={...initialSiteDraft(),name:'Minha Loja',color:'#334455',font:'Georgia',logo:image,whatsapp:'55 11 99999 9999',instagram:'https://instagram.com/minhaloja',facebook:'javascript:alert(1)',pages:{'index.html':{[title.key]:'<script>alert(1)</script>',[img.key]:image}}};
    const doc=parse(renderImportedSite(html,template,'index.html',d));
    expect(doc.querySelector('h1')?.textContent).toContain('<script>alert(1)</script>');
    expect([...doc.scripts].some(s=>s.textContent?.includes('alert(1)'))).toBe(false);
    expect(doc.querySelector('.wordmark img')?.getAttribute('src')).toBe(image);
    expect(doc.querySelectorAll('img[src^="data:image/png"]').length).toBeGreaterThanOrEqual(2);
    expect(doc.querySelector('a[href="https://wa.me/5511999999999"]')).not.toBeNull();
    expect(siteContactLinks(d)).toHaveLength(2);
    expect(doc.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(getEditFields(html).some(f=>f.value.includes('Demonstração · sem'))).toBe(false);
  });
  it('keeps local drafts separate for every project and template, and rejects invalid stored CSS/images',()=>{
    const draft=initialSiteDraft({scope:'u:p',name:'Marca A'});
    localStorage.setItem(siteDraftKey('tavola','u:p'),JSON.stringify({...draft,color:'red; background:url(evil)',pages:{'index.html':{i0:'javascript:alert(1)',t0:'Teste'}}}));
    const same=readSiteDraft('tavola',{scope:'u:p',name:'Marca A'});
    expect(same.color).toBe('');
    expect(same.pages['index.html']).toEqual({t0:'Teste'});
    expect(readSiteDraft('tavola',{scope:'other:p',name:'Marca B'}).name).toBe('Marca B');
    expect(readSiteDraft('atelier',{scope:'u:p',name:'Marca C'}).name).toBe('Marca C');
  });
  it('exports a complete self-contained ZIP with all pages, original assets, license and contacts',async()=>{
    mockFiles();
    const entries=await buildImportedSiteZip(template,{...initialSiteDraft(),name:'Restaurante A'});
    const names=entries.map(e=>e.filename);
    expect(names).toContain('index.html');
    expect(names).toContain('menu.html');
    expect(names).toContain('_vendor/bootstrap.min.css');
    expect(names).toContain('assets/js/preview.bundle.js');
    expect(names).toContain('CREDITS.txt');
    expect(names).toContain('LICENSE.txt');
    for(const p of modelPages(template.id)){
      const doc=parse(new TextDecoder().decode(entries.find(e=>e.filename===p)!.data));
      expect(doc.title).toBe('Restaurante A');
      for(const el of doc.querySelectorAll('[src],link[href]')){
        const attr=el.getAttribute('src')||el.getAttribute('href')||'';
        if(attr && !attr.startsWith('data:'))expect(names).toContain(attr);
      }
    }
    expect(Array.from(buildZipBytes(entries).slice(0,4))).toEqual([80,75,3,4]);
  });
  it('exports both business pages, licensed design, photo and shared animation assets', async () => {
    mockFiles();
    for (const id of ['navalha','linha','patinhas','viva-pet']) {
      const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id)!;
      const entries=await buildImportedSiteZip(model,{...initialSiteDraft(),name:'Minha marca',color:'#123456'});
      const names=entries.map(item=>item.filename);
      expect(names).toEqual(expect.arrayContaining(['index.html','servicos.html','img/hero.webp','assets/css/style.css','_vendor/segment-business.css','LICENSE.txt','CREDITS.txt']));
      for (const page of ['index.html','servicos.html']) {
        const doc=parse(new TextDecoder().decode(entries.find(e=>e.filename===page)!.data));
        expect(doc.title).toBe('Minha marca');
        expect(doc.querySelector('a[href="servicos.html"]')).not.toBeNull();
        for (const element of doc.querySelectorAll('[src],link[href]')) {
          const value=element.getAttribute('src')||element.getAttribute('href')||'';
          if(value && !value.startsWith('data:'))expect(names).toContain(value);
        }
      }
    }
  });
  it('keeps new art direction, local OFL fonts and the editor font override in ZIP and preview',async()=>{
    mockFiles();
    const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id==='onda-one')!;
    const html=source(model.id,'index.html');
    const draft={...initialSiteDraft(),name:'Teste',font:'Georgia' as const,color:'#123456'};
    const preview=parse(renderImportedSite(html,model,'index.html',draft,'https://clauthor.com'));
    expect(preview.querySelector('link[href="https://clauthor.com/site-models/_vendor/reference-direction.css"]')).not.toBeNull();
    expect(preview.querySelector('link[href="https://clauthor.com/site-models/_vendor/fonts/bebas-neue.css"]')).not.toBeNull();
    expect(preview.querySelector('style')?.textContent).toContain('Georgia');
    const entries=await buildImportedSiteZip(model,draft);
    expect(entries.map(e=>e.filename)).toEqual(expect.arrayContaining(['_vendor/reference-direction.css','_vendor/fonts/bebas-neue.css','_vendor/fonts/dm-sans.css','_vendor/font-licenses/bebas-neue-OFL.txt','_vendor/font-licenses/dm-sans-OFL.txt']));
    const output=parse(new TextDecoder().decode(entries.find(e=>e.filename==='index.html')!.data));
    expect(output.querySelector('link[href="_vendor/fonts/bebas-neue.css"]')).not.toBeNull();
    expect(output.querySelector('style')?.textContent).toContain('font-family:"Georgia"');
  });
  it('exports the new editorial and campaign designs with local media, OFl fonts and editable text',async()=>{
    mockFiles();
    for(const model of IMPORTED_SITE_TEMPLATES.filter(t=>'collection' in t)){
      const html=source(model.id,'index.html');
      const fields=getEditFields(html);
      const heading=fields.find(f=>f.label==='h1')!;
      const entries=await buildImportedSiteZip(model,{...initialSiteDraft(),name:'Minha marca',pages:{'index.html':{[heading.key]:'Título personalizado'}}});
      const filenames=entries.map(e=>e.filename);
      expect(filenames).toEqual(expect.arrayContaining(['index.html','img/hero.webp','img/detail.webp','img/story.webp','_vendor/collection-showcase.css','_vendor/fonts/dm-sans.css','CREDITS.txt','LICENSE.txt']));
      const doc=parse(new TextDecoder().decode(entries.find(e=>e.filename==='index.html')!.data));
      expect(doc.querySelector('h1')?.textContent).toContain('Título personalizado');
      for(const el of doc.querySelectorAll('[src],link[href]'))expect(filenames).toContain(el.getAttribute('src')||el.getAttribute('href'));
    }
  },30000);
  it('exports the original audio, creative agency and padel templates with editable assets and interactive source',async()=>{
    mockFiles();
    for(const id of ['onda-one','prisma-flux','quadra-nove']){
      const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id)!;
      const html=source(model.id,'index.html');
      const fields=getEditFields(html);
      const photo=fields.find(f=>f.kind==='image')!;
      const heading=fields.find(f=>f.label==='h1')!;
      const draft={...initialSiteDraft(),name:'Minha nova marca',color:'#123456',pages:{'index.html':{[heading.key]:'Minha experiência',[photo.key]:image}}};
      const entries=await buildImportedSiteZip(model,draft);
      const names=entries.map(item=>item.filename);
      expect(names).toEqual(expect.arrayContaining(['index.html','img/hero.webp','_vendor/motion-showcase.css','assets/js/preview.bundle.js','CREDITS.txt','LICENSE.txt']));
      const doc=parse(new TextDecoder().decode(entries.find(e=>e.filename==='index.html')!.data));
      expect(doc.title).toBe('Minha nova marca');
      expect(doc.querySelector('h1')?.textContent).toBe('Minha experiência');
      expect(doc.querySelector('img[src^="data:image/"]')).not.toBeNull();
      expect(doc.querySelector('style')?.textContent).toContain('--brand:#123456');
      expect(doc.querySelector('[data-chooser]')).not.toBeNull();
      if(id==='onda-one')expect(names).toContain('img/grafite.webp');
      for(const el of doc.querySelectorAll('[src],link[href]')){
        const value=el.getAttribute('src')||el.getAttribute('href')||'';
        if(value&&!value.startsWith('data:'))expect(names).toContain(value);
      }
    }
  });
  it('exports the four original food templates with editable text, photos and local scripts', async () => {
    mockFiles();
    for(const id of ['sora-sushi','mesa-de-brasa','roxo-vivo','fatia-e-fogo']){
      const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id)!;
      const html=source(model.id,'index.html');
      const fields=getEditFields(html);
      const photo=fields.find(f=>f.kind==='image')!;
      const heading=fields.find(f=>f.label==='h1')!;
      const draft={...initialSiteDraft(),name:'Meu restaurante',color:'#123456',pages:{'index.html':{[heading.key]:'Bem-vindo à casa',[photo.key]:image}}};
      const entries=await buildImportedSiteZip(model,draft);
      const names=entries.map(item=>item.filename);
      expect(names).toEqual(expect.arrayContaining(['index.html','img/hero.webp','_vendor/gastronomia-showcase.css','assets/js/preview.bundle.js','CREDITS.txt','LICENSE.txt']));
      const doc=parse(new TextDecoder().decode(entries.find(e=>e.filename==='index.html')!.data));
      expect(doc.title).toBe('Meu restaurante');
      expect(doc.querySelector('h1')?.textContent).toBe('Bem-vindo à casa');
      expect(doc.querySelector('img[src^="data:image/"]')).not.toBeNull();
      expect(doc.querySelector('style')?.textContent).toContain('--brand:#123456');
      for(const el of doc.querySelectorAll('[src],link[href]')){
        const value=el.getAttribute('src')||el.getAttribute('href')||'';
        if(value&&!value.startsWith('data:'))expect(names).toContain(value);
      }
    }
  });
  it('exports the seven premium templates with all local photography and styles', async () => {
    mockFiles();
    for (const id of ['velora-skin','raiz-botanica','dente-vivo','refugio-alto','grao-e-pausa','alva-botanica','forno-nobre']) {
      const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id)!;
      const entries=await buildImportedSiteZip(model,{...initialSiteDraft(),name:'Marca premium',color:'#123456'});
      const names=entries.map(item=>item.filename);
      expect(names).toEqual(expect.arrayContaining(['index.html','img/hero.webp','_vendor/luxury-showcase.css','CREDITS.txt','LICENSE.txt']));
      const doc=parse(new TextDecoder().decode(entries.find(e=>e.filename==='index.html')!.data));
      expect(doc.title).toBe('Marca premium');
      for (const el of doc.querySelectorAll('[src],link[href]')) {
        const value=el.getAttribute('src')||el.getAttribute('href')||'';
        if(value && !value.startsWith('data:'))expect(names).toContain(value);
      }
    }
  });
  it('exports the two new reference-inspired HTML5 models with every local photo', async () => {
    mockFiles();
    for (const id of ['oficio','bicho-bom']) {
      const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id)!;
      const entries=await buildImportedSiteZip(model,{...initialSiteDraft(),name:'Minha empresa',color:'#123456'});
      const names=entries.map(e=>e.filename);
      expect(names).toEqual(expect.arrayContaining(['index.html','assets/css/style.css','assets/js/preview.bundle.js','CREDITS.txt','LICENSE.txt']));
      const html=new TextDecoder().decode(entries.find(e=>e.filename==='index.html')!.data);
      const doc=parse(html);
      expect(doc.title).toBe('Minha empresa');
      for (const element of doc.querySelectorAll('[src],link[href]')) {
        const value=element.getAttribute('src')||element.getAttribute('href')||'';
        if(value && !value.startsWith('data:'))expect(names).toContain(value);
      }
      expect(doc.querySelectorAll('img').length).toBeGreaterThan(3);
    }
  });
  it('exports all five new segment showcases and their editable photos',async()=>{
    mockFiles();
    for(const id of ['aura-beauty','fala-mundo','pulso-fit','loop-tech','via-motors']){
      const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id)!;
      const entries=await buildImportedSiteZip(model,{...initialSiteDraft(),name:'Minha empresa',color:'#123456'});
      const names=entries.map(e=>e.filename);
      expect(names).toEqual(expect.arrayContaining(['index.html','_vendor/segment-showcase.css','img/hero.webp','CREDITS.txt','LICENSE.txt']));
      const doc=parse(new TextDecoder().decode(entries.find(e=>e.filename==='index.html')!.data));
      expect(doc.title).toBe('Minha empresa');
      for(const element of doc.querySelectorAll('[src],link[href]')){
        const value=element.getAttribute('src')||element.getAttribute('href')||'';
        if(value&&!value.startsWith('data:'))expect(names).toContain(value);
      }
      expect(getEditFields(source(id,'index.html')).filter(f=>f.kind==='image').length).toBeGreaterThanOrEqual(5);
    }
  },30000);
  it('exports the new specialty websites with their local assets and editable photos',async()=>{
    mockFiles();
    for(const id of ['brasa-smash','noir-burger','clareza-financeira','ancora-juridica']){
      const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id===id)!;
      const entries=await buildImportedSiteZip(model,{...initialSiteDraft(),name:'Minha marca',color:'#123456'});
      const names=entries.map(e=>e.filename);
      expect(names).toEqual(expect.arrayContaining(['index.html','_vendor/segment-specialty.css','img/hero.webp','LICENSE.txt','CREDITS.txt']));
      const doc=parse(new TextDecoder().decode(entries.find(e=>e.filename==='index.html')!.data));
      expect(doc.title).toBe('Minha marca');
      for(const el of doc.querySelectorAll('[src],link[href]')){
        const value=el.getAttribute('src')||el.getAttribute('href')||'';
        if(value&&!value.startsWith('data:'))expect(names).toContain(value);
      }
    }
  },30000);
  it('opens personalisation from the existing gallery and maintains a sandboxed preview',async()=>{
    mockFiles();
    render(<ImportedSiteGallery/>);
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Liftoff'}));
    fireEvent.click(screen.getByRole('button',{name:'Personalizar este site'}));
    await waitFor(()=>expect(screen.getByTitle('Prévia personalizada Liftoff').getAttribute('sandbox')).toBe('allow-scripts'));
    fireEvent.change(screen.getByLabelText('Nome da marca'),{target:{value:'Bistrô Teste'}});
    fireEvent.click(screen.getByRole('button',{name:'Salvar rascunho'}));
    expect(readSiteDraft('liftoff').name).toBe('Bistrô Teste');
    await waitFor(()=>expect(screen.getByTitle('Prévia personalizada Liftoff').getAttribute('srcdoc')).toContain('Bistrô Teste'));
    fireEvent.change(screen.getByLabelText('Página do site'),{target:{value:'split.html'}});
    await waitFor(()=>expect(screen.getByTitle('Prévia personalizada Liftoff').getAttribute('srcdoc')).toContain('Bistrô Teste'));
    fireEvent.click(screen.getByRole('button',{name:'Prévia celular'}));
    expect(screen.getByTitle('Prévia personalizada Liftoff').style.width).toBe('390px');
  },20000);
  it('keeps the chat gallery and editor inline, autosaves changes and resumes them without a modal',async()=>{
    mockFiles();
    const { rerender } = render(<ImportedSiteGallery inChat/>);
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(6);
    fireEvent.click(screen.getByRole('button',{name:/Mostrar mais modelos/}));
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(12);
    rerender(<ImportedSiteGallery inChat searchRequest={{id:1,query:'Liftoff'}}/>);
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Liftoff'}));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('region',{name:'Editor de site no chat'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Personalizar este site'}));
    await waitFor(()=>expect(screen.getByTitle('Prévia personalizada Liftoff').getAttribute('sandbox')).toBe('allow-scripts'));
    fireEvent.change(screen.getByLabelText('Nome da marca'),{target:{value:'Clínica Horizonte'}});
    await waitFor(()=>expect(readSiteDraft('liftoff').name).toBe('Clínica Horizonte'));
    fireEvent.click(screen.getByRole('button',{name:'Modelos'}));
    fireEvent.click(screen.getByRole('button',{name:'Retomar rascunho · Liftoff'}));
    expect(await screen.findByLabelText('Nome da marca')).toHaveValue('Clínica Horizonte');
  });
  it('prefills an existing Brand project without changing the native website',async()=>{
    mockFiles();
    render(<ImportedSiteEditor template={template} brand={{scope:'customer:project',name:'Marca DNA',color:'#123456',logo:image}}/>);
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('Marca DNA');
    expect(screen.getByLabelText('Cor principal')).toHaveValue('#123456');
    await waitFor(()=>expect(screen.getByTitle('Prévia personalizada Tavola')).toBeTruthy());
    fireEvent.click(screen.getByRole('button',{name:'Salvar rascunho'}));
    expect(readSiteDraft('tavola',{scope:'customer:project',name:'Marca DNA'}).logo).toBe(image);
    expect(readSiteDraft('tavola').logo).toBe('');
  });
});

describe('edição pelo chat',()=>{
  it('opens the same editor from the preview, updates the draft and undoes a chat edit',async()=>{
    mockFiles();
    const reply=vi.fn();
    const {rerender}=render(<ImportedSiteGallery inChat onEditReply={reply}/>);
    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:'Cacau Dourado'}});
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Cacau Dourado'}));
    rerender(<ImportedSiteGallery inChat onEditReply={reply} editRequest={{id:1,command:{kind:'value',field:'name',value:'Cacau Horizonte'}}}/>);
    await waitFor(()=>expect(screen.getByLabelText('Nome da marca')).toHaveValue('Cacau Horizonte'));
    await waitFor(()=>expect(reply).toHaveBeenCalledTimes(1));
    const key=siteDraftKey('cacau-dourado');
    await waitFor(()=>expect(JSON.parse(localStorage.getItem(key)??'{}').name).toBe('Cacau Horizonte'));
    fireEvent.click(screen.getByRole('button',{name:'Desfazer edição do chat'}));
    await waitFor(()=>expect(screen.getByLabelText('Nome da marca')).toHaveValue(''));
    await waitFor(()=>expect(JSON.parse(localStorage.getItem(key)??'{}').name).toBe(''));
    rerender(<ImportedSiteGallery inChat onEditReply={reply} editRequest={{id:2,command:{kind:'logo'}}}/>);
    await waitFor(()=>expect(reply).toHaveBeenCalledWith(2,expect.stringContaining('Enviar logo')));
    expect(screen.getByLabelText('Enviar logo')).toBeTruthy();
  });
  it('does not undo a chat edit over a subsequent manual change',async()=>{
    mockFiles();
    const reply=vi.fn();
    const {rerender}=render(<ImportedSiteEditor template={template} autoSave onEditReply={reply} editRequest={{id:1,command:{kind:'value',field:'name',value:'Primeira'}}}/>);
    await waitFor(()=>expect(screen.getByLabelText('Nome da marca')).toHaveValue('Primeira'));
    fireEvent.change(screen.getByLabelText('Nome da marca'),{target:{value:'Manual'}});
    rerender(<ImportedSiteEditor template={template} autoSave onEditReply={reply} editRequest={{id:2,command:{kind:'undo'}}}/>);
    await waitFor(()=>expect(reply).toHaveBeenCalledWith(2,expect.stringContaining('sem afetar')));
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('Manual');
  });
  it('enables localized AI editing directly in a template without a chat command',async()=>{
    mockFiles();vi.mocked(proposeSiteTextEdits).mockClear();
    const title=getEditFields(source(template.id,'index.html')).find(f=>f.label==='h1')!;
    vi.mocked(proposeSiteTextEdits).mockResolvedValue({ok:true,changes:[{key:title.key,value:'Novo título localizado'}]});
    render(<ImportedSiteEditor template={template}/>);
    const iframe=await screen.findByTitle('Prévia personalizada Tavola') as HTMLIFrameElement;
    fireEvent(window,new MessageEvent('message',{source:iframe.contentWindow,origin:'null',data:{type:'cl-site-edit',key:title.key}}));
    fireEvent.click(screen.getByRole('button',{name:'Editar com IA'}));
    fireEvent.change(screen.getByLabelText('O que deseja mudar?'),{target:{value:'Melhore este título'}});
    fireEvent.click(screen.getByRole('button',{name:'Preparar sugestão deste texto'}));
    expect(proposeSiteTextEdits).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Gerar proposta'}));
    await screen.findByRole('region',{name:'Revisar alterações de IA'});
    expect(proposeSiteTextEdits).toHaveBeenCalledWith({data:expect.objectContaining({fields:[expect.objectContaining({key:title.key})]})});
    expect(localStorage.getItem(siteDraftKey(template.id))).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Aplicar alterações'}));
    fireEvent.click(screen.getByRole('button',{name:'Salvar rascunho'}));
    expect(readSiteDraft(template.id).pages['index.html']?.[title.key]).toBe('Novo título localizado');
    vi.mocked(proposeSiteTextEdits).mockClear();
  });
  it('asks before calling AI, reviews changes before applying and saves only on approval',async()=>{
    mockFiles();
    const reply=vi.fn();
    const title=getEditFields(source(template.id,'index.html')).find(f=>f.label==='h1')!;
    vi.mocked(proposeSiteTextEdits).mockResolvedValue({ok:true,changes:[{key:title.key,value:'Um novo título'}]});
    render(<ImportedSiteEditor template={template} autoSave onEditReply={reply} editRequest={{id:1,command:{kind:'ai',instruction:'Reescreva o título'}}}/>);
    await screen.findByRole('region',{name:'Confirmar proposta de IA'});
    expect(proposeSiteTextEdits).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Gerar proposta'}));
    await screen.findByRole('region',{name:'Revisar alterações de IA'});
    expect(proposeSiteTextEdits).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(siteDraftKey(template.id))).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Aplicar alterações'}));
    await waitFor(()=>expect(readSiteDraft(template.id).pages['index.html']?.[title.key]).toBe('Um novo título'));
    fireEvent.click(screen.getByRole('button',{name:'Desfazer edição do chat'}));
    await waitFor(()=>expect(readSiteDraft(template.id).pages['index.html']?.[title.key]).toBeUndefined());
  });
});

describe('novos blocos no editor HTML',()=>{
  it('adiciona, edita, salva, reabre e exporta blocos sem modificar o template original',async()=>{
    mockFiles();
    render(<ImportedSiteEditor template={template} autoSave/>);
    await screen.findByTitle('Prévia personalizada '+template.name);
    fireEvent.click(screen.getByRole('button',{name:'Blocos'}));
    fireEvent.change(screen.getByLabelText('Novo bloco'),{target:{value:'faq'}});
    fireEvent.click(screen.getByRole('button',{name:'Adicionar bloco'}));
    fireEvent.change(screen.getByLabelText('Título',{exact:true}),{target:{value:'Perguntas sobre encomendas'}});
    fireEvent.change(screen.getByLabelText('Pergunta 1'),{target:{value:'Quando posso retirar?'}});
    fireEvent.change(screen.getByLabelText('Resposta 1'),{target:{value:'Consulte nossa equipe.'}});
    fireEvent.click(screen.getByRole('button',{name:'Salvar seção'}));
    await waitFor(()=>expect(readSiteDraft(template.id).extraSections?.['index.html']?.[0]?.title).toBe('Perguntas sobre encomendas'));
    const restored=readSiteDraft(template.id);
    const zip=await buildImportedSiteZip(template,restored);
    const html=new TextDecoder().decode(zip.find(e=>e.filename==='index.html')!.data);
    const document=parse(html);
    expect(document.querySelector('.cl-custom-section summary')?.textContent).toBe('Quando posso retirar?');
    expect(document.querySelector('.cl-custom-section details p')?.textContent).toBe('Consulte nossa equipe.');
    expect(document.querySelector('footer')).not.toBeNull();
    expect(parse(source(template.id,'index.html')).querySelector('.cl-custom-section')).toBeNull();
  });
});

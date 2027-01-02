import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { ImportedSiteEditor } from '@/components/templates/imported-site-editor';
import { IMPORTED_SITE_TEMPLATES } from '@/lib/templates/imported-site-templates';
import { getEditFields, getSiteSections, initialSiteDraft, readSiteDraft, renderImportedSite, siteDraftKey } from '@/lib/templates/imported-site-editor';
import { importedPublishSchema } from '@/lib/templates/imported-site-publication';
import { applySiteChatCommand, parseSiteChatCommand, siteTranslationBatches } from '@/lib/templates/site-chat-edit';
import { prepareSiteImage } from '@/lib/templates/site-image-upload';
vi.mock('@/lib/templates/site-chat-edit.functions',()=>({proposeSiteTextEdits:vi.fn()}));
const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id==='ledgerline')!;
const source=(page='index.html')=>readFileSync('public/site-models/ledgerline/'+page,'utf8');
const parse=(html:string)=>new DOMParser().parseFromString(html,'text/html');
const image='data:image/jpeg;base64,'+'a'.repeat(100);
afterEach(()=>{cleanup();localStorage.clear();vi.restoreAllMocks();vi.unstubAllGlobals();});

describe('editor de sites profissional: regressões de uso',()=>{
  it('uses a single external chat composer while preserving site editing',async()=>{
    vi.stubGlobal('fetch',vi.fn(async (url:string)=>new Response(readFileSync('public'+url,'utf8'))));
    const reply=vi.fn();
    render(<ImportedSiteEditor template={model} autoSave externalComposer editRequest={{id:1,command:{kind:'value',field:'color',value:'azul'}}} onEditReply={reply}/>);
    await screen.findByTitle('Prévia personalizada Ledgerline');
    expect(screen.queryByRole('textbox',{name:'Assistente do site'})).not.toBeInTheDocument();
    await waitFor(()=>expect(readSiteDraft(model.id).color).toBe('#2563eb'));
    await waitFor(()=>expect(reply).toHaveBeenCalledWith(1,expect.stringContaining('Cor principal atualizada')));
    expect(screen.getByTitle('Prévia personalizada Ledgerline').getAttribute('srcdoc')).toContain('--brand:#2563eb');
  });
  it('aplica um comando local do assistente sem depender do chat ou consumir IA',async()=>{
    vi.stubGlobal('fetch',vi.fn(async (url:string)=>new Response(readFileSync('public'+url,'utf8'))));
    render(<ImportedSiteEditor template={model}/>);
    await screen.findByTitle('Prévia personalizada Ledgerline');
    const command=screen.getByRole('textbox',{name:'Assistente do site'});
    fireEvent.change(command,{target:{value:'mude a cor para azul'}});
    fireEvent.click(screen.getByRole('button',{name:'Aplicar pedido'}));
    await waitFor(()=>expect(readSiteDraft(model.id).color).toBe('#2563eb'));
    fireEvent.change(command,{target:{value:'coloque meu logo'}});
    fireEvent.click(screen.getByRole('button',{name:'Aplicar pedido'}));
    expect(screen.getByText(/Abra Enviar logo/)).toBeTruthy();
    fireEvent.change(command,{target:{value:'troque a imagem'}});
    fireEvent.click(screen.getByRole('button',{name:'Aplicar pedido'}));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Imagens'})).toHaveAttribute('aria-pressed','true'));
  });
  it('localiza as duas páginas do Ledgerline, com moeda demonstrativa e cálculo em BRL',()=>{
    for(const page of ['index.html','pricing.html']){
      const doc=parse(source(page));
      expect(doc.documentElement.lang).toBe('pt-BR');
      expect(doc.body.textContent).not.toContain('£');
      expect(doc.body.textContent).toMatch(/valores.*(fictícios|exemplos)/i);
      expect(doc.querySelector('[data-calc]')?.getAttribute('data-plans')).toContain('Crescimento');
      expect(doc.querySelector('h1')?.textContent).toMatch(/Infraestrutura|Simule/);
    }
    const js=readFileSync('public/site-models/ledgerline/assets/js/preview.bundle.js','utf8');
    expect(js).toContain("currency: 'BRL'");
    expect(js).toContain('menor custo simulado');
  });
  it('localiza os demais modelos que exibiam preços em euros sem perder as páginas',()=>{
    for(const id of ['atelier','lantern','locale']){
      const pages=id==='atelier'?['index.html','project.html']:id==='lantern'?['index.html','room.html']:['index.html','listing.html'];
      for(const page of pages){
        const html=readFileSync('public/site-models/'+id+'/'+page,'utf8');
        const doc=parse(html);
        expect(doc.documentElement.lang).toBe('pt-BR');
        expect(doc.body.textContent).not.toContain('€');
        expect(doc.body.textContent).toMatch(/ilustrativ|fictíci/i);
        expect(getEditFields(html).some(f=>f.kind==='text')).toBe(true);
      }
    }
    expect(readFileSync('public/site-models/atelier/assets/js/preview.bundle.js','utf8')).toContain('R$ ${e.value} mil');
  });
  it('interpreta comandos em PT sem enviar ao chat geral',()=>{
    for(const command of ['mudar cor para azul','muda a cor pra azul','deixe o site azul','quero mudar cor para azul']){
      expect(parseSiteChatCommand(command)).toEqual({kind:'value',field:'color',value:'azul'});
    }
    expect(parseSiteChatCommand('colocar em português')).toMatchObject({kind:'ai',translate:true});
    expect(parseSiteChatCommand('trocar imagem do banner')).toEqual({kind:'image',target:'banner'});
    expect(parseSiteChatCommand('adicionar bloco de benefícios')).toMatchObject({kind:'add-block',title:'benefícios',preset:'cards'});
    expect(parseSiteChatCommand('ocultar seção de Segurança')).toEqual({kind:'section',action:'hide',target:'Segurança'});
    expect(parseSiteChatCommand('Como mudar a cor para azul?')).toBeNull();
    expect(siteTranslationBatches(Array.from({length:19},(_,i)=>({key:'t'+i,label:'p',value:'texto '.repeat(50)}))).flat()).toHaveLength(19);
  });
  it('reordena e oculta seções, preservando chaves de textos e mantendo publicação e recuperação',()=>{
    const html=source(),sections=getSiteSections(html);
    const group=sections.find((s,i)=>sections[i+1]?.group===s.group)!;
    expect(group).toBeTruthy();
    const neighbor=sections[sections.indexOf(group)+1];
    const initial=initialSiteDraft({scope:'test',name:'Minha empresa'});
    const result=applySiteChatCommand({kind:'section',action:'down',target:group.key},initial,'index.html',getEditFields(html),sections);
    expect(result.ok).toBe(true);if(!result.ok)return;
    const hidden=applySiteChatCommand({kind:'section',action:'hide',target:neighbor.key},result.draft,'index.html',getEditFields(html),sections);
    expect(hidden.ok).toBe(true);if(!hidden.ok)return;
    expect(importedPublishSchema.safeParse({templateId:model.id,draft:hidden.draft}).success).toBe(true);
    localStorage.setItem(siteDraftKey(model.id,'test'),JSON.stringify(hidden.draft));
    expect(readSiteDraft(model.id,{scope:'test',name:'Minha empresa'}).sections).toEqual(hidden.draft.sections);
    const output=parse(renderImportedSite(html,model,'index.html',hidden.draft));
    const all=Array.from(output.querySelectorAll('body section')).filter(el=>!el.parentElement?.closest('section'));
    const concealed=all.find(el=>el.hasAttribute('hidden'));
    expect(concealed?.getAttribute('style')).toContain('display: none');
    expect(concealed?.querySelector('h1,h2,h3')?.textContent?.trim()).toBe(neighbor.label);
    expect(output.querySelector('[data-cl-edit]')).toBeNull();
  });
  it('remove fontes responsivas antigas ao trocar foto, sem permitir HTML',()=>{
    const html=source().replace(/(<img[^>]+>)/,'<picture><source srcset="old.webp">$1</picture>');
    const first=getEditFields(html).find(f=>f.kind==='image')!;
    const edited={...initialSiteDraft(),pages:{'index.html':{[first.key]:image}}};
    const doc=parse(renderImportedSite(html,model,'index.html',edited));
    expect(doc.querySelector('picture source')).toBeNull();
    expect(doc.querySelector('picture img')?.getAttribute('src')).toBe(image);
  });
  it('aceita foto móvel maior que 1 MB, redimensiona e respeita o orçamento de dados',async()=>{
    const close=vi.fn();
    vi.stubGlobal('createImageBitmap',vi.fn(async()=>({width:4000,height:3000,close})));
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({fillStyle:'',fillRect:vi.fn(),drawImage:vi.fn()} as unknown as CanvasRenderingContext2D);
    const output=vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValueOnce('data:image/jpeg;base64,'+'a'.repeat(800_000)).mockReturnValueOnce(image);
    const file=new File([new Uint8Array(5_000_000)],'celular.jpg',{type:'image/jpeg'});
    expect(await prepareSiteImage(file,500_000)).toBe(image);
    expect(output).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalled();
    await expect(prepareSiteImage(file,100)).rejects.toThrow('limite');
  });
  it('keeps preview device controls and a direct publish action available in the editor',async()=>{
    vi.stubGlobal('fetch',vi.fn(async (url:string)=>new Response(readFileSync('public'+url,'utf8'))));
    const {container}=render(<ImportedSiteEditor template={model} autoSave/>);
    await screen.findByTitle('Prévia personalizada Ledgerline');
    expect(screen.getByRole('button',{name:'Publicar site'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Prévia celular'}));
    expect(container.querySelector('.site-chat-editor-grid')).toHaveAttribute('data-preview-device','mobile');
    fireEvent.click(screen.getByRole('button',{name:'Prévia desktop'}));
    expect(container.querySelector('.site-chat-editor-grid')).toHaveAttribute('data-preview-device','desktop');
  });
  it('abre upload pelo chat, troca imagem na página e mantém o editor de fotos livre do assistente de texto',async()=>{
    vi.stubGlobal('fetch',vi.fn(async (url:string)=>new Response(readFileSync('public'+url,'utf8'))));
    let finishImage!: (bitmap:unknown)=>void;
    vi.stubGlobal('createImageBitmap',vi.fn(()=>new Promise(resolve=>{finishImage=resolve;})));
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({fillStyle:'',fillRect:vi.fn(),drawImage:vi.fn()} as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue(image);
    const reply=vi.fn();
    render(<ImportedSiteEditor template={model} autoSave editRequest={{id:1,command:{kind:'image',target:''}}} onEditReply={reply}/>);
    const field=getEditFields(source()).find(f=>f.kind==='image')!;
    const input=await screen.findByLabelText('Trocar imagem '+field.label);
    expect(screen.queryByRole('region',{name:'Assistente de edição do site'})).toBeNull();
    const file=new File([new Uint8Array(2_000_000)],'produto.jpg',{type:'image/jpeg'});
    fireEvent.change(input,{target:{files:[file]}});
    expect(screen.getByText(/Aguarde para publicar ou baixar o site/)).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Publicar site'})).toBeDisabled();
    expect(screen.getByRole('button',{name:'Publicar'})).toBeDisabled();
    fireEvent.click(screen.getByText('Mais opções'));
    expect(screen.getByRole('button',{name:'Baixar site'})).toBeDisabled();
    fireEvent.click(screen.getByRole('button',{name:'Textos'}));
    expect(screen.getByText(/Aguarde para publicar ou baixar o site/)).toBeInTheDocument();
    await act(async()=>finishImage({width:1200,height:800,close:vi.fn()}));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Publicar site'})).toBeEnabled());
    await waitFor(()=>expect(readSiteDraft(model.id).pages['index.html']?.[field.key]).toBe(image));
    await waitFor(()=>expect(screen.getByTitle('Prévia personalizada Ledgerline').getAttribute('srcdoc')).toContain(image));
    expect(reply).toHaveBeenCalledWith(1,expect.stringContaining('Trocar imagem'));
  });
});

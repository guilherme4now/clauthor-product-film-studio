import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { IMPORTED_SITE_TEMPLATES, VISIBLE_IMPORTED_SITE_TEMPLATES, RETIRED_SITE_MODEL_IDS, importedSiteUrl, FEATURED_SITE_MODEL_IDS, rankSiteModels } from '@/lib/templates/imported-site-templates';
import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';

afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('locally hosted original site templates', () => {
  it('ships all 108 bundled site structures, pages, offline assets and license notice', () => {
    expect(IMPORTED_SITE_TEMPLATES).toHaveLength(108);
    expect(readFileSync('public/site-models/LICENSE.txt','utf8')).toContain('MIT License');
    expect(existsSync('public/site-models/_vendor/bootstrap.min.css')).toBe(true);
    for (const template of IMPORTED_SITE_TEMPLATES) {
      const directory = 'public/site-models/' + template.id;
      const pages = readdirSync(directory).filter((p) => p.endsWith('.html'));
      expect(pages).toHaveLength(template.pages);
      for (const page of pages) {
        const html = readFileSync(directory + '/' + page,'utf8');
        expect(html).toContain("form-action 'none'");
        expect(html).toContain("connect-src 'none'");
        if(template.id==='personalizado-livre'){expect(html).toContain('clauthor-site-scaffold');expect(html).not.toContain('Demonstração');}
        else {expect(html).toContain('assets/js/preview.bundle.js');expect(html).toContain('Demonstração');}
        expect(html).not.toContain('type="importmap"');
      }
      if(template.id!=='personalizado-livre')expect(existsSync(directory+'/assets/js/preview.bundle.js')).toBe(true);
      expect(importedSiteUrl(template.id)).toBe('/site-models/'+template.id+'/index.html');
    }
  });

  it('ships all 81 new pages with local assets, working internal links and shared runtime',()=>{
    const newIds=['liftoff','ledgerline','marigold','northgate','syllabus','shortlist','locale','pressroom','caseworth','openhands','navalha','linha','patinhas','viva-pet','oficio','bicho-bom','aura-beauty','fala-mundo','pulso-fit','loop-tech','via-motors','brasa-smash','noir-burger','clareza-financeira','ancora-juridica','velora-skin','dente-vivo','refugio-alto','raiz-botanica','grao-e-pausa','alva-botanica','forno-nobre','sora-sushi','mesa-de-brasa','roxo-vivo','fatia-e-fogo','onda-one','prisma-flux','quadra-nove','tempo-nobre','trama-urbana','vertice-motors','sal-e-ambar','pulso-lider','design-fora','virada-criativa','orbita-criativa','canteiro-forte','fio-vivo','casa-da-esperanca','vista-casa','modulo-casa','ritmo-step','atelier-norte','concreto-studio','cacau-dourado','croca-club','brisa-botanical','grid-zero','eixo-eletrico','ciclo-rua','cume-livre','arco-movimento','marca-em-alta','dado-faro','forca-ativa'];
    const root=resolve('public');
    let total=0;
    for(const id of newIds){
      const directory=resolve(root,'site-models',id);
      expect(existsSync(resolve(directory,'CREDITS.txt'))).toBe(true);
      for(const page of readdirSync(directory).filter(file=>file.endsWith('.html'))){
        total++;
        const file=resolve(directory,page);
        const doc=new DOMParser().parseFromString(readFileSync(file,'utf8'),'text/html');
        expect(doc.querySelector('script[src="../_vendor/preview-base.js"]')).not.toBeNull();
        expect(doc.querySelector('link[href="../_vendor/preview-base.css"]')).not.toBeNull();
        expect(doc.querySelector('[data-cl-preview-title]')).not.toBeNull();
        for(const node of doc.querySelectorAll('[src],[href]')){
          const value=node.getAttribute('src') ?? node.getAttribute('href') ?? '';
          if(!value || value==='#' || value.startsWith('data:'))continue;
          expect(value).not.toMatch(/^(?:https?:|mailto:|tel:|\/\/)/);
          const [path,anchor]=value.split('#');
          const target=path ? resolve(dirname(file),path) : file;
          expect(relative(root,target)).not.toMatch(/^\.\./);
          expect(existsSync(target),id+'/'+page+' → '+value).toBe(true);
          if(anchor && target.endsWith('.html')){
            const linked=new DOMParser().parseFromString(readFileSync(target,'utf8'),'text/html');
            expect(linked.getElementById(anchor),id+'/'+page+' → '+value).not.toBeNull();
          }
        }
      }
    }
    expect(total).toBe(81);
    expect(readFileSync('public/site-models/_vendor/preview-base.css','utf8')).toContain('prefers-reduced-motion:no-preference');
  }, 30000);

  it('uses distinct local licensed display typography on all 29 original models without remote assets',()=>{
    const families={
      'onda-one':'bebas-neue','prisma-flux':'space-grotesk','quadra-nove':'manrope',
      'sora-sushi':'barlow-condensed','mesa-de-brasa':'cormorant-garamond','roxo-vivo':'nunito','fatia-e-fogo':'barlow-condensed',
      'grao-e-pausa':'nunito','alva-botanica':'manrope','forno-nobre':'barlow-condensed','velora-skin':'manrope','dente-vivo':'manrope',
      'refugio-alto':'cormorant-garamond','raiz-botanica':'cormorant-garamond','brasa-smash':'barlow-condensed','noir-burger':'cormorant-garamond',
      'clareza-financeira':'manrope','ancora-juridica':'cormorant-garamond','aura-beauty':'manrope','fala-mundo':'nunito',
      'pulso-fit':'barlow-condensed','loop-tech':'space-grotesk','via-motors':'manrope','oficio':'cormorant-garamond',
      'bicho-bom':'nunito','navalha':'cormorant-garamond','linha':'barlow-condensed','patinhas':'nunito','viva-pet':'manrope',
    };
    const root='public/site-models/';
    const original=IMPORTED_SITE_TEMPLATES.filter(t=>'origin' in t && !('collection' in t) && !('premium' in t) && !('custom' in t) && !('studio' in t));
    expect(Object.keys(families).sort()).toEqual(original.map(t=>t.id).sort());
    for(const [id,font] of Object.entries(families)){
      for(const page of readdirSync(root+id).filter(p=>p.endsWith('.html'))){
        const doc=new DOMParser().parseFromString(readFileSync(root+id+'/'+page,'utf8'),'text/html');
        expect(doc.querySelector('link[href="../_vendor/reference-direction.css"]')).not.toBeNull();
        expect(doc.querySelector('link[href="../_vendor/fonts/'+font+'.css"]')).not.toBeNull();
        expect(doc.querySelector('link[href="../_vendor/fonts/dm-sans.css"]')).not.toBeNull();
      }
      const css=readFileSync(root+'_vendor/fonts/'+font+'.css','utf8');
      expect(css).toContain('data:font/woff2;base64,');
      expect(css).not.toMatch(/url\(https?:/i);
      expect(readFileSync(root+'_vendor/font-licenses/'+font+'-OFL.txt','utf8')).toContain('SIL OPEN FONT LICENSE');
    }
    const directions=readFileSync(root+'_vendor/reference-direction.css','utf8');
    expect(directions).toContain('.onda .mv-copy h1');
    expect(directions).toContain('.prisma .mv-prisma-hero');
    expect(directions).toContain('.quadra .mv-hero-photo');
    expect(directions).toContain('prefers-reduced-motion:reduce');
  });
  it('shows premium models then the 27 campaign and editorial designs and keeps the previous catalog intact',()=>{
    const models=VISIBLE_IMPORTED_SITE_TEMPLATES.filter(t=>'collection' in t);
    expect(models).toHaveLength(27);
    const families=new Set<string>();
    for(const model of models){
      const root='public/site-models/'+model.id;
      const doc=new DOMParser().parseFromString(readFileSync(root+'/index.html','utf8'),'text/html');
      expect(doc.querySelector('link[href="../_vendor/collection-showcase.css"]')).not.toBeNull();
      expect(doc.querySelector('link[href="../_vendor/fonts/dm-sans.css"]')).not.toBeNull();
      expect(doc.querySelectorAll('img').length).toBeGreaterThanOrEqual(3);
      const design=Array.from(doc.body.classList).find(v=>v!=='nc-site')!;
      expect(families.has(design)).toBe(false);
      families.add(design);
      expect(doc.body.textContent).toContain('Demonstração');
    }
    render(<ImportedSiteGallery pageHeading/>);
    const shown=screen.getAllByTitle(/^Miniatura de /).map(el=>el.getAttribute('title'));
    const ranked=rankSiteModels(VISIBLE_IMPORTED_SITE_TEMPLATES);
    expect(shown).toEqual(ranked.map(m=>'Miniatura de '+m.name));
    expect(ranked.slice(0,6).map(m=>m.id)).toEqual([...FEATURED_SITE_MODEL_IDS]);
    expect(new Set(ranked.slice(0,6).map(m=>m.segment)).size).toBe(6);
    expect(ranked.filter(m=>'collection' in m)).toHaveLength(27);
    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:'biciclet'}});
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:'relojoaria'}});
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Tempo Nobre'}));
    expect(screen.getByTitle('Site original Tempo Nobre').getAttribute('src')).toBe('/site-models/tempo-nobre/index.html');
    expect(screen.getByRole('button',{name:'Personalizar este site'})).toBeTruthy();
  });
  it('renders the real website near the viewport and releases thumbnails when scrolled out',()=>{
    const observers=new Map<Element,IntersectionObserverCallback>();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private callback:IntersectionObserverCallback){}
      observe(node:Element){observers.set(node,this.callback);}
      disconnect(){for(const [node,callback] of observers)if(callback===this.callback)observers.delete(node);}
    });
    vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue({
      x:0,y:0,width:320,height:200,top:0,right:320,bottom:200,left:0,toJSON:()=>({})
    });
    const {container}=render(<ImportedSiteGallery pageHeading/>);
    const thumbnails=screen.getAllByTitle(/^Miniatura de /);
    expect(thumbnails).toHaveLength(87);
    expect(container.querySelectorAll('iframe')).toHaveLength(0);
    expect(container.querySelectorAll('article img')).toHaveLength(0);
    for(const model of VISIBLE_IMPORTED_SITE_TEMPLATES){
      const doc=new DOMParser().parseFromString(readFileSync('public'+importedSiteUrl(model.id),'utf8'),'text/html');
      expect(doc.body.querySelector('main, header, h1')).not.toBeNull();
    }
    const first=screen.getByTitle('Miniatura de Mesa de Brasa');
    const setNear=(element:Element,isIntersecting:boolean)=>act(()=>observers.get(element)?.([{target:element,isIntersecting} as IntersectionObserverEntry],{} as IntersectionObserver));
    setNear(first,true);
    const iframe=screen.getByTitle('Layout de Mesa de Brasa') as HTMLIFrameElement;
    expect(iframe).toHaveAttribute('src','/site-models/mesa-de-brasa/index.html');
    expect(iframe).toHaveAttribute('sandbox','allow-same-origin'); // scripts not enabled
    expect(iframe.style.transform).toBe('scale(0.25)');
    expect(container.querySelectorAll('iframe')).toHaveLength(1);
    // In jsdom, manually provide the same-origin document for the load event.
    const doc=iframe.contentDocument!;
    doc.open();doc.write('<html><body><header>Modelo real</header></body></html>');doc.close();
    fireEvent.load(iframe);
    expect(iframe.style.opacity).toBe('1');
    setNear(first,false);
    expect(container.querySelectorAll('iframe')).toHaveLength(0);
    setNear(first,true);
    const failed=screen.getByTitle('Layout de Mesa de Brasa') as HTMLIFrameElement;
    failed.contentDocument!.open();failed.contentDocument!.write('<html><body></body></html>');failed.contentDocument!.close();
    fireEvent.load(failed);
    expect(screen.getByText('Abra o site para visualizar o layout.')).toBeTruthy();
    const second=screen.getByTitle('Miniatura de Nacre Estética');
    vi.useFakeTimers();
    setNear(second,true);
    expect(container.querySelectorAll('iframe')).toHaveLength(1);
    act(()=>vi.advanceTimersByTime(12001));
    expect(container.querySelectorAll('iframe')).toHaveLength(0);
    expect(screen.getByRole('button',{name:'Abrir site Nacre Estética'})).toBeEnabled();
    vi.useRealTimers();
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Mesa de Brasa'}));
    expect(screen.getByTitle('Site original Mesa de Brasa')).toHaveAttribute('sandbox','allow-scripts');
    expect(container.querySelectorAll('iframe')).toHaveLength(0); // release other previews while full site is open
  });
  it('keeps manual creation secondary without hiding the main creation paths',()=>{
    render(<ImportedSiteGallery pageHeading/>);
    const secondary=screen.getByText('Mais opções · criar manualmente e meus sites').closest('details');
    expect(secondary?.open).toBe(false);
    expect(screen.getByRole('button',{name:'Usar modelo Mesa de Brasa'})).toBeTruthy();
    expect(screen.getByRole('button',{name:'Criar com IA'})).toBeTruthy();
  });
  it('offers the three entry paths and a one-click segment filter without generating or creating a project',()=>{
    const saved=vi.fn();
    render(<ImportedSiteGallery inChat onUseSavedBrand={saved}/>);
    fireEvent.click(screen.getByRole('button',{name:'Usar marca existente'}));
    expect(saved).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button',{name:'Criar com IA'}));
    expect(screen.getByLabelText('Descreva o site')).toHaveFocus();
    expect(screen.getByText('Adicionar referências (opcional)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Escolher modelo'}));
    expect(screen.getByRole('searchbox')).toHaveFocus();
    fireEvent.click(screen.getByRole('button',{name:'Automotivo'}));
    expect(screen.getByTitle('Miniatura de Vértice Motors')).toBeTruthy();
    expect(screen.queryByTitle('Miniatura de Mesa de Brasa')).toBeNull();
  });
  it('searches visually browsable sites by name and accent-insensitive segment',()=>{
    render(<ImportedSiteGallery/>);
    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:'juridica'}});
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
    expect(screen.getByTitle('Miniatura de Âncora Jurídica')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:'naoexiste'}});
    expect(screen.queryAllByTitle(/^Miniatura de /)).toHaveLength(0);
    expect(screen.getByText(/Não há um modelo compatível/)).toBeTruthy();
  });

  it('filters popular industries without requiring the visitor to type',()=>{
    render(<ImportedSiteGallery inChat/>);
    fireEvent.change(screen.getByLabelText('Filtrar segmento'),{target:{value:'grupo:automotivo'}});
    expect(screen.getByTitle('Miniatura de Vértice Motors')).toBeTruthy();
    expect(screen.getByTitle('Miniatura de Rota Viva')).toBeTruthy();
    expect(screen.queryByTitle('Miniatura de Mesa de Brasa')).toBeNull();
  });
  it('filters by the new business segments and opens their original previews', () => {
    render(<ImportedSiteGallery/>);
    const select=screen.getByLabelText('Filtrar segmento');
    fireEvent.change(select,{target:{value:'barbearia'}});
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(7);
    expect(screen.getByTitle('Miniatura de Ofício')).toBeTruthy();
    expect(screen.getByTitle('Miniatura de Navalha')).toBeTruthy();
    expect(screen.getByTitle('Miniatura de Linha')).toBeTruthy();
    fireEvent.change(select,{target:{value:'pet'}});
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(3);
    expect(screen.getByTitle('Miniatura de Bicho Bom')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Abrir site Patinhas'}));
    expect(screen.getByTitle('Site original Patinhas').getAttribute('src')).toBe('/site-models/patinhas/index.html');
    expect(screen.queryByRole('link',{name:'Código HTML'})).toBeNull();
    expect(screen.getByRole('button',{name:'Personalizar este site'})).toBeTruthy();
  });

  it('recommends and discovers each new food site by its actual Brand segment',()=>{
    for(const [context,name,id] of [['sushi','Sora Sushi','sora-sushi'],['restaurante','Mesa de Brasa','mesa-de-brasa'],['açaí','Roxo Vivo','roxo-vivo'],['pizzaria','Fatia & Fogo','fatia-e-fogo']]){
      const result=render(<ImportedSiteGallery segmentContext={context}/>);
      expect(screen.getAllByTitle(/^Miniatura de /)[0].getAttribute('title')).toBe('Miniatura de '+name);
      fireEvent.change(screen.getByLabelText('Filtrar segmento'),{target:{value:id}});
      expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
      expect(screen.getByTitle('Miniatura de '+name)).toBeTruthy();
      result.unmount();
    }
  },20000);
  it('prioritizes the three new audio, digital design and padel models in Brand',()=>{
    for(const [context,name,id] of [['fones de ouvido','Onda One','onda-one'],['agência digital','Prisma Flux','prisma-flux'],['padel','Quadra Nove','quadra-nove']]){
      const result=render(<ImportedSiteGallery segmentContext={context}/>);
      expect(screen.getAllByTitle(/^Miniatura de /)[0].getAttribute('title')).toBe('Miniatura de '+name);
      fireEvent.change(screen.getByLabelText('Filtrar segmento'),{target:{value:id}});
      expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
      expect(screen.getByTitle('Miniatura de '+name)).toBeTruthy();
      result.unmount();
    }
  });
  it('retires exactly the requested 17 models from both public and Brand discovery', () => {
    const ids=['marigold','northgate','syllabus','shortlist','locale','pressroom','caseworth','openhands','tavola','havenhomes','meridian','commerce','lantern','stratos','northmark','atelier','drafthouse'];
    expect([...RETIRED_SITE_MODEL_IDS].sort()).toEqual(ids.sort());
    expect(VISIBLE_IMPORTED_SITE_TEMPLATES).toHaveLength(87);
    expect(VISIBLE_IMPORTED_SITE_TEMPLATES.filter(t=>'origin' in t)).toHaveLength(81);
    for(const props of [{pageHeading:true},{segmentContext:'Restaurantes'}]){
      const result=render(<ImportedSiteGallery {...props}/>);
      expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(87);
      expect(screen.getByText(/87 modelos HTML gratuitos/)).toBeTruthy();
      // Read the rendered options and thumbnails once per catalog. Repeated
      // accessibility-tree scans over dozens of iframes time out on busy CI runners.
      const miniatureTitles=new Set(screen.getAllByTitle(/^Miniatura de /).map(element=>element.getAttribute('title')));
      const segmentValues=new Set(screen.getAllByRole('option').map(element=>(element as HTMLOptionElement).value));
      for(const model of IMPORTED_SITE_TEMPLATES.filter(t=>RETIRED_SITE_MODEL_IDS.has(t.id))){
        expect(miniatureTitles.has('Miniatura de '+model.name)).toBe(false);
        expect(segmentValues.has(model.id)).toBe(false);
        expect(existsSync('public'+importedSiteUrl(model.id))).toBe(true);
      }
      fireEvent.change(screen.getByLabelText('Buscar sites por nome ou segmento'),{target:{value:'Marigold'}});
      expect(screen.queryAllByTitle(/^Miniatura de /)).toHaveLength(0);
      result.unmount();
    }
  });

  it('shows local real miniatures, filters, opens a sandboxed full original site and supports mobile', () => {
    render(<ImportedSiteGallery/>);
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(87);
    fireEvent.change(screen.getByLabelText('Filtrar segmento'), {target:{value:'liftoff'}});
    expect(screen.getAllByTitle(/^Miniatura de /)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', {name:'Abrir site Liftoff'}));
    const iframe = screen.getByTitle('Site original Liftoff');
    expect(iframe.getAttribute('src')).toBe('/site-models/liftoff/index.html');
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts');
    expect(screen.getByRole('link',{name:'Código HTML'}).getAttribute('href')).toMatch(/ColorlibHQ\/bootstrap-templates\/tree\/[^/]+\/liftoff$/);
    fireEvent.click(screen.getByRole('button',{name:'Celular'}));
    expect(iframe.style.width).toBe('390px');
    fireEvent.click(screen.getByRole('button',{name:'Desktop'}));
    expect(iframe.style.width).toBe('100%');
    fireEvent.click(screen.getByRole('button',{name:'Fechar prévia'}));
    expect(screen.queryByTitle('Site original Liftoff')).toBeNull();
  });
});

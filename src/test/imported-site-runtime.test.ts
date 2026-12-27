import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { JSDOM, VirtualConsole } = createRequire(import.meta.url)('jsdom');

const folder = 'public/site-models/';
const shared = readFileSync(folder + '_vendor/preview-base.js', 'utf8');
const newIds = ['liftoff','ledgerline','marigold','northgate','syllabus','shortlist','locale','pressroom','caseworth','openhands','navalha','linha','patinhas','viva-pet','oficio','bicho-bom','aura-beauty','fala-mundo','pulso-fit','loop-tech','via-motors','brasa-smash','noir-burger','clareza-financeira','ancora-juridica','velora-skin','dente-vivo','refugio-alto','raiz-botanica','grao-e-pausa','alva-botanica','forno-nobre','sora-sushi','mesa-de-brasa','roxo-vivo','fatia-e-fogo','onda-one','prisma-flux','quadra-nove','tempo-nobre','trama-urbana','vertice-motors','sal-e-ambar','pulso-lider','design-fora','virada-criativa','orbita-criativa','canteiro-forte','fio-vivo','casa-da-esperanca','vista-casa','modulo-casa','ritmo-step','atelier-norte','concreto-studio','cacau-dourado','croca-club','brisa-botanical','grid-zero','eixo-eletrico','ciclo-rua','cume-livre','arco-movimento','marca-em-alta','dado-faro','forca-ativa'];

async function withPreview(id: string, page: string, check?: (document: any, window: any) => unknown) {
  const errors: string[] = [];
  const console = new VirtualConsole();
  console.on('jsdomError', (error: Error) => errors.push(error.message));
  const dom = new JSDOM(readFileSync(folder + id + '/' + page, 'utf8'), {
    url: 'https://preview.invalid/site-models/' + id + '/' + page,
    runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: console,
  });
  try {
    const w = dom.window;
    w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
    w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.addEventListener('error', (event: ErrorEvent) => errors.push(event.message));
    w.eval(shared);
    w.eval(readFileSync(folder + id + '/assets/js/preview.bundle.js', 'utf8'));
    await new Promise(resolve => w.setTimeout(resolve, 10));
    if (check) await check(w.document, w);
    expect(errors, id + '/' + page).toEqual([]);
  } finally {
    dom.window.close();
  }
}

describe('shared runtime for new HTML site previews', () => {
  it('initializes all 81 pages without JavaScript exceptions', async () => {
    let pages = 0;
    for (const id of newIds) {
      for (const page of readdirSync(folder + id).filter(name => name.endsWith('.html'))) {
        await withPreview(id, page);
        pages++;
      }
    }
    expect(pages).toBe(81);
  }, 30000);
  it('filters the new product, construction and architecture galleries without network calls',async()=>{
    for(const [id,filter,count] of [['tempo-nobre','clássico',2],['trama-urbana','feminino',1],['vertice-motors','esportivo',2],['canteiro-forte','obras',2],['fio-vivo','residencial',2],['vista-casa','casas',2],['modulo-casa','estrutura',1],['ritmo-step','corrida',1],['atelier-norte','interiores',1],['concreto-studio','residencial',2],['cacau-dourado','gelados',1],['croca-club','ervas',1],['grid-zero','jaquetas',2],['ciclo-rua','gravel',1],['cume-livre','escalada',1],['arco-movimento','motion',1],['dado-faro','analise',1]] as const){
      await withPreview(id,'index.html',doc=>{
        expect(doc.querySelectorAll('[data-nc-category]:not([hidden])')).toHaveLength(3);
        const selected=doc.querySelector('[data-nc-filter="'+filter+'"]');
        selected.click();
        expect(selected.getAttribute('aria-pressed')).toBe('true');
        expect(doc.querySelectorAll('[data-nc-category]:not([hidden])')).toHaveLength(count);
        doc.querySelector('[data-nc-filter="todos"]').click();
        expect(doc.querySelectorAll('[data-nc-category]:not([hidden])')).toHaveLength(3);
      });
    }
  });
  it('switches the botanical drink and electric bike selections locally',async()=>{
    for(const id of ['brisa-botanical','eixo-eletrico']){
      await withPreview(id,'index.html',doc=>{
        expect(doc.querySelector('[data-pop-view="0"]').hidden).toBe(false);
        doc.querySelector('[data-pop-choice="1"]').click();
        expect(doc.querySelector('[data-pop-choice="1"]').getAttribute('aria-pressed')).toBe('true');
        expect(doc.querySelector('[data-pop-view="0"]').hidden).toBe(true);
        expect(doc.querySelector('[data-pop-view="1"]').hidden).toBe(false);
        expect(doc.querySelectorAll('[data-pop-view]:not([hidden])')).toHaveLength(1);
        expect(doc.querySelector('form')).toBeNull();
      });
    }
  });
  it('filters the pet shop showcase by category and resets to all items', async () => {
    await withPreview('bicho-bom','index.html',(doc)=>{
      const visible=()=>Array.from(doc.querySelectorAll('[data-category]')).filter((el:any)=>!el.hidden);
      expect(visible()).toHaveLength(3);
      doc.querySelector('[data-set-filter="passear"]').click();
      expect(visible()).toHaveLength(1);
      expect(doc.querySelector('[data-filter="passear"]').getAttribute('aria-pressed')).toBe('true');
      doc.querySelector('[data-filter="todos"]').click();
      expect(visible()).toHaveLength(3);
    });
  });
  it('filters school programmes, electronics and vehicle categories without network calls', async () => {
    for(const [id,category] of [['fala-mundo','infantil'],['loop-tech','notebook'],['via-motors','suv']]) {
      await withPreview(id,'index.html',(doc)=>{
        const visible=()=>Array.from(doc.querySelectorAll('[data-category]')).filter((el:any)=>!el.hidden);
        expect(visible()).toHaveLength(3);
        doc.querySelector('[data-filter="'+category+'"]').click();
        expect(visible()).toHaveLength(1);
        expect((visible()[0] as HTMLElement).dataset.category).toBe(category);
        doc.querySelector('[data-filter="todos"]').click();
        expect(visible()).toHaveLength(3);
      });
    }
  });
  it('filters both new burger menus, and recalculates a purely arithmetic finance goal',async()=>{
    for(const id of ['brasa-smash','noir-burger']){
      await withPreview(id,'index.html',(doc)=>{
        const visible=()=>Array.from(doc.querySelectorAll('[data-category]')).filter((el:any)=>!el.hidden);
        expect(visible()).toHaveLength(4);
        doc.querySelector('[data-filter="combo"]').click();
        expect(visible()).toHaveLength(1);
        doc.querySelector('[data-filter="todos"]').click();
        expect(visible()).toHaveLength(4);
      });
    }
    await withPreview('clareza-financeira','index.html',(doc,w)=>{
      const result=doc.querySelector('#monthly');
      doc.querySelector('#goal').value='14000';
      doc.querySelector('#goal').dispatchEvent(new w.Event('input',{bubbles:true}));
      expect(result.textContent).toContain('1.000,00');
      doc.querySelector('#months').value='0';
      doc.querySelector('#months').dispatchEvent(new w.Event('input',{bubbles:true}));
      expect(result.textContent).toBe('Confira os valores');
    });
  });
  it('filters the original premium cosmetics, lodging and food catalogs', async () => {
    const cases = [['velora-skin','kit',3],['raiz-botanica','mascara',3],['refugio-alto','vila',2],['alva-botanica','cuidado',3],['grao-e-pausa','gelados',3],['forno-nobre','folhados',3]] as const;
    for (const [id, category, total] of cases) {
      await withPreview(id,'index.html',(doc)=>{
        const visible=()=>doc.querySelectorAll('[data-category]:not([hidden])');
        expect(visible()).toHaveLength(total);
        doc.querySelector(`[data-filter="${category}"]`).click();
        expect(visible()).toHaveLength(1);
        expect(visible()[0].dataset.category).toBe(category);
        doc.querySelector('[data-filter="todos"]').click();
        expect(visible()).toHaveLength(total);
      });
    }
  });
  it('filters all four food menus and switches local size details without a real checkout', async () => {
    const cases=[['sora-sushi','entradas'],['mesa-de-brasa','mar'],['roxo-vivo','copo'],['fatia-e-fogo','especiais']];
    for(const [id,category] of cases){
      await withPreview(id,'index.html',doc=>{
        const visible=()=>doc.querySelectorAll('[data-category]:not([hidden])');
        expect(visible()).toHaveLength(3);
        doc.querySelector(`[data-filter="${category}"]`).click();
        expect(visible()).toHaveLength(1);
        expect(visible()[0].dataset.category).toBe(category);
        doc.querySelector('[data-filter="todos"]').click();
        expect(visible()).toHaveLength(3);
        if(id==='roxo-vivo'||id==='fatia-e-fogo'){
          expect(doc.querySelector('[data-size-panel="peq"]').hidden).toBe(false);
          doc.querySelector('[data-size="grd"]').click();
          expect(doc.querySelector('[data-size-panel="peq"]').hidden).toBe(true);
          expect(doc.querySelector('[data-size-panel="grd"]').hidden).toBe(false);
          expect(doc.querySelector('[data-size="grd"]').getAttribute('aria-pressed')).toBe('true');
          expect(doc.querySelectorAll('[data-size-panel]:not([hidden])')).toHaveLength(1);
        }
        expect(doc.querySelector('form')).toBeNull();
      });
    }
  });
  it('switches the premium headphone, creative agency and padel selectors locally', async () => {
    const cases=[['onda-one','laranja','grafite'],['prisma-flux','identidade','interfaces'],['quadra-nove','manha','noite']];
    for(const [id,first,next] of cases){
      await withPreview(id,'index.html',doc=>{
        const visible=()=>[...doc.querySelectorAll('[data-choice-panel]:not([hidden])')].map((p:any)=>p.dataset.choicePanel);
        expect(visible().every(key=>key===first)).toBe(true);
        doc.querySelector(`[data-choice="${next}"]`).click();
        expect(visible().length).toBeGreaterThan(0);
        expect(visible().every(key=>key===next)).toBe(true);
        expect(doc.querySelector(`[data-choice="${next}"]`).getAttribute('aria-pressed')).toBe('true');
        expect(doc.querySelector(`[data-choice="${first}"]`).getAttribute('aria-pressed')).toBe('false');
        if(id==='onda-one')expect(doc.querySelector('[data-choice-panel="grafite"]:not([hidden]) img[src="img/grafite.webp"]')).not.toBeNull();
        doc.querySelector(`[data-choice="${first}"]`).click();
        expect(visible().every(key=>key===first)).toBe(true);
        expect(doc.querySelector('form')).toBeNull();
      });
    }
  });
  it('updates pricing when a payment volume slider changes', async () => {
    await withPreview('ledgerline', 'pricing.html', (doc, w) => {
      const slider = doc.querySelector('#calcCount');
      const volume = doc.querySelector('[data-volume]');
      const initial = volume.textContent;
      slider.value = slider.value === slider.max ? slider.min : slider.max;
      slider.dispatchEvent(new w.Event('input', { bubbles: true }));
      expect(volume.textContent).not.toBe(initial);
    });
  });
  it('adds wedding RSVP guests in the isolated demo', async () => {
    await withPreview('marigold', 'index.html', doc => {
      const list = doc.querySelector('#guests');
      const initial = list.children.length;
      doc.querySelector('#addGuest').click();
      expect(list.children.length).toBe(initial + 1);
    });
  });
  it('updates lesson completion without sending any data', async () => {
    await withPreview('syllabus', 'index.html', doc => {
      const done = doc.querySelector('[data-done]');
      const before = Number(done.textContent);
      doc.querySelector('[data-lesson]').click();
      expect(Number(done.textContent)).toBe(before + 1);
    });
  });
  it('updates the salary-range indicator on the jobs site', async () => {
    await withPreview('shortlist', 'index.html', (doc, w) => {
      const slider = doc.querySelector('[data-range-out]');
      const output = doc.getElementById(slider.dataset.rangeOut);
      const before = output.textContent;
      slider.value = slider.value === slider.max ? slider.min : slider.max;
      slider.dispatchEvent(new w.Event('input', { bubbles: true }));
      expect(output.textContent).not.toBe(before);
    });
  });
});

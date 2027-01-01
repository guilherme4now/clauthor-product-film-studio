import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
// @ts-expect-error jsdom is installed without its optional declaration package.
import { JSDOM } from 'jsdom';
import { VISIBLE_IMPORTED_SITE_TEMPLATES } from '@/lib/templates/imported-site-templates';
import { SITE_MODEL_FILES } from '@/lib/templates/imported-site-files';
import { getEditFields, initialSiteDraft, renderImportedSite, getSiteSections, modelPages } from '@/lib/templates/imported-site-editor';
import { matchSiteCatalog } from '@/lib/templates/site-catalog-match';

const ids=['saldo-claro','pulso-social','vetor-operacional','carta-fluxo','casa-iris','estacao-corte','ferro-cedro','norte-navalha','rito-masculino','vila-smash','crosta-quente','bora-bun','serena-botanica','nacre-estetica','atelier-da-pele','estudio-orla','amanhecer-massoterapia','refugio-dos-sentidos','patio-zen','eixo-pecas','rota-viva'] as const;
describe('Twenty-one original HTML5 site models in the existing catalog',()=>{
  it('keeps all twenty-one discoverable by name and suitable for segmented search',()=>{
    for(const id of ids) expect(matchSiteCatalog(id).templates.map(t=>t.id)).toEqual([id]);
    expect(matchSiteCatalog('barbearia').templates.map(t=>t.id)).toEqual(expect.arrayContaining(['oficio','estacao-corte','ferro-cedro','norte-navalha','rito-masculino']));
    expect(matchSiteCatalog('hamburgueria').templates.map(t=>t.id)).toEqual(expect.arrayContaining(['brasa-smash','noir-burger','vila-smash','bora-bun']));
    expect(matchSiteCatalog('frango frito').templates.map(t=>t.id)).toEqual(['crosta-quente']);
    expect(matchSiteCatalog('clínica de estética').templates.map(t=>t.id)).toEqual(expect.arrayContaining(['nacre-estetica','atelier-da-pele']));
    expect(matchSiteCatalog('spa').templates.map(t=>t.id)).toEqual(expect.arrayContaining(['amanhecer-massoterapia','refugio-dos-sentidos','patio-zen']));
    expect(matchSiteCatalog('autopeças').templates.map(t=>t.id)).toEqual(['eixo-pecas']);
    expect(matchSiteCatalog('locadora de veículos').templates.map(t=>t.id)).toEqual(['rota-viva']);
    expect(matchSiteCatalog('SaaS de pagamentos').templates.map(t=>t.id)).toContain('saldo-claro');
    expect(matchSiteCatalog('SaaS de redes sociais').templates.map(t=>t.id)).toContain('pulso-social');
    expect(matchSiteCatalog('SaaS de e-mail marketing').templates.map(t=>t.id)).toContain('carta-fluxo');
  });
  it.each(ids)('%s is local, editable, and fully allowlisted',id=>{
    const model=VISIBLE_IMPORTED_SITE_TEMPLATES.find(m=>m.id===id)!;
    const root=resolve('public/site-models',id), file=resolve(root,'index.html');
    const html=readFileSync(file,'utf8'), doc=new DOMParser().parseFromString(html,'text/html');
    expect(doc.documentElement.lang).toBe('pt-BR');
    expect(html).toContain("form-action 'none'");
    expect(html).toContain("connect-src 'none'");
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(doc.querySelectorAll('form')).toHaveLength(0);
    for(const node of doc.querySelectorAll('[src],[href]')){
      const value=node.getAttribute('src')||node.getAttribute('href')||'';
      if(value.startsWith('#')) expect(doc.getElementById(value.slice(1))).not.toBeNull();
      else {expect(value).not.toMatch(/^(https?:|\/\/)/i);expect(existsSync(resolve(dirname(file),value))).toBe(true);}
    }
    expect(modelPages(id)).toEqual(['index.html']);
    expect(getSiteSections(html).length).toBeGreaterThanOrEqual(4);
    const fields=getEditFields(html);
    expect(fields.filter(f=>f.heading)).toHaveLength(1);
    expect(fields.filter(f=>f.kind==='image').length).toBeGreaterThan(0);
    const draft=initialSiteDraft({scope:'test',name:'Nova Empresa',color:'#395f7d'});
    draft.pages['index.html']={[fields.find(f=>f.heading)!.key]:'Novo título'};
    const updated=renderImportedSite(html,model,'index.html',draft);
    expect(updated).toContain('Nova Empresa');
    expect(updated).toContain('Novo título');
    expect(updated).toContain('--brand:#395f7d');
    expect(SITE_MODEL_FILES[id]).toEqual(expect.arrayContaining(['index.html','CREDITS.txt','assets/css/style.css','assets/js/preview.bundle.js',...readdirSync(resolve(root,'img')).map(p=>'img/'+p)]));
    for(const path of SITE_MODEL_FILES[id]) expect(existsSync(resolve(root,path))).toBe(true);
    expect(SITE_MODEL_FILES._vendor).toContain('original-studio-sites.css');
  });
});


it.each(['eixo-pecas','rota-viva'])('%s filters its own illustrative catalog locally',id=>{
  const root=resolve('public/site-models',id);
  const dom=new JSDOM(readFileSync(resolve(root,'index.html'),'utf8'),{runScripts:'outside-only'});
  try{
    dom.window.eval(readFileSync(resolve(root,'assets/js/preview.bundle.js'),'utf8'));
    dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
    const doc=dom.window.document;
    const visible=()=>doc.querySelectorAll('[data-category]:not([hidden])').length;
    const count=visible();
    expect(count).toBeGreaterThan(1);
    const filter=doc.querySelector<HTMLButtonElement>('[data-filter="cat-1"]')!;
    filter.click();
    expect(filter.getAttribute('aria-pressed')).toBe('true');
    expect(visible()).toBe(1);
    doc.querySelector<HTMLButtonElement>('[data-filter="all"]')!.click();
    expect(visible()).toBe(count);
  }finally{dom.window.close();}
});

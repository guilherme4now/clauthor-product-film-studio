import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { VISIBLE_IMPORTED_SITE_TEMPLATES } from '@/lib/templates/imported-site-templates';
import { SITE_MODEL_FILES } from '@/lib/templates/imported-site-files';
import { getEditFields, initialSiteDraft, renderImportedSite } from '@/lib/templates/imported-site-editor';

describe('original premium HTML5 models', () => {
  const models=VISIBLE_IMPORTED_SITE_TEMPLATES.filter(t=>'premium' in t);
  it('lists four new active designs without restoring retired models',()=>{
    expect(models.map(m=>m.id)).toEqual(['colegio-horizonte','casa-levante','casa-milpa','clinica-essencial']);
  });
  it.each(models)('ships editable content and compatible local resources for $name',model=>{
    const root=resolve('public/site-models',model.id);
    const page=resolve(root,'index.html');
    const html=readFileSync(page,'utf8');
    const doc=new DOMParser().parseFromString(html,'text/html');
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("form-action 'none'");
    expect(doc.body.textContent).toContain('Demonstração');
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
    expect(doc.querySelector('meta[name="viewport"]')).not.toBeNull();
    for(const node of doc.querySelectorAll('[href],[src]')){
      const href=node.getAttribute('href')||node.getAttribute('src')||'';
      if(href.startsWith('#')) expect(doc.getElementById(href.slice(1))).not.toBeNull();
      else {
        expect(href).not.toMatch(/^(https?:|\/\/)/i);
        expect(existsSync(resolve(dirname(page),href))).toBe(true);
      }
    }
    for(const file of SITE_MODEL_FILES[model.id]){
      expect(existsSync(resolve(root,file))).toBe(true);
      if(file.endsWith('.webp')) expect(statSync(resolve(root,file)).size).toBeLessThan(300_000);
    }
    expect(getEditFields(html).filter(f=>f.kind==='image').length).toBeGreaterThan(0);
    expect(getEditFields(html).filter(f=>f.heading)).toHaveLength(1);
    const rendered=renderImportedSite(html,model,'index.html',initialSiteDraft({scope:'test',name:'Minha marca',color:'#334455'}));
    expect(rendered).toContain('Minha marca');
    expect(rendered).toContain('--brand:#334455');
  });
});

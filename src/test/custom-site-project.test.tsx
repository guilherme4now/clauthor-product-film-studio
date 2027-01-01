import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { ImportedSiteGallery } from '@/components/templates/imported-site-gallery';
import { chooseCustomSiteTemplate, createCustomSiteProject, customSiteTemplate, customDraftScope, listCustomSiteProjects, readCustomSiteProject, seedCustomSiteDraft } from '@/lib/templates/custom-site-project';
import { getEditFields, readSiteDraft, renderImportedSite } from '@/lib/templates/imported-site-editor';
import { importedPublishSchema } from '@/lib/templates/imported-site-publication';
import { VISIBLE_IMPORTED_SITE_TEMPLATES } from '@/lib/templates/imported-site-templates';
import { SITE_MODEL_FILES } from '@/lib/templates/imported-site-files';

vi.mock('@/components/templates/imported-site-editor',()=>({ImportedSiteEditor:({template,brand,startAi,personalizationBrief}:{template:{id:string};brand?:{scope:string;name:string};startAi?:boolean;personalizationBrief?:string})=><div data-testid="custom-editor">{template.id} · {brand?.scope} · {startAi?'Preparar IA':''} · {personalizationBrief}</div>}));
const mockFiles=()=>vi.stubGlobal('fetch',vi.fn(async (url:string)=>{
  try{return new Response(readFileSync('public'+url),{status:200});}
  catch{return new Response('missing',{status:404});}
}));
afterEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();vi.unstubAllGlobals();window.history.replaceState({},'','/');});

describe('custom HTML site creation',()=>{
  it.each([
    ['SaaS para restaurante','personalizado-software'],
    ['empresa de inspeção de turbinas eólicas','personalizado-servicos'],
    ['loja de produtos artesanais','personalizado-produtos'],
  ])('chooses a neutral editable layout for %s',(brief,id)=>{
    const template=chooseCustomSiteTemplate(brief);
    expect(template.id).toBe(id);
    expect(VISIBLE_IMPORTED_SITE_TEMPLATES.some(t=>String(t.id)===id)).toBe(false);
    const root=resolve('public/site-models',id);
    const page=resolve(root,'index.html'),html=readFileSync(page,'utf8');
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain("form-action 'none'");
    expect(html).toContain('Demonstração');
    for(const path of SITE_MODEL_FILES[id])expect(existsSync(resolve(root,path))).toBe(true);
    const draft=seedCustomSiteDraft(brief,{scope:'test',name:'Minha empresa',color:'#334455'},getEditFields(html));
    const output=new DOMParser().parseFromString(renderImportedSite(html,template,'index.html',draft),'text/html');
    expect(output.querySelector('h1')?.textContent?.toLowerCase()).toContain(brief.toLowerCase());
    expect(output.title).toBe('Minha empresa');
    expect(output.querySelector('[data-cl-preview-only]')).toBeNull();
    expect(output.querySelector('img[src$="custom-image-placeholder.webp"]')).not.toBeNull();
    for(const node of output.querySelectorAll('[src],[href]')){
      const url=node.getAttribute('src')||node.getAttribute('href')||'';
      if(url.startsWith('#'))expect(output.getElementById(url.slice(1))).not.toBeNull();
      else expect(url).not.toMatch(/^(https?:|\/\/)/i);
    }
    expect(importedPublishSchema.safeParse({templateId:id,draft}).success).toBe(true);
  });
  it('creates separate saved sites even when both use the same structure',async()=>{
    mockFiles();
    const first=await createCustomSiteProject('SaaS para restaurantes');
    const second=await createCustomSiteProject('SaaS para clínicas');
    expect(first.id).not.toBe(second.id);
    expect(first.templateId).toBe(second.templateId);
    expect(listCustomSiteProjects()).toHaveLength(2);
    const a=readSiteDraft(first.templateId,{scope:customDraftScope(first.id),name:first.name});
    const b=readSiteDraft(second.templateId,{scope:customDraftScope(second.id),name:second.name});
    expect(JSON.stringify(a.pages)).toContain('restaurantes');
    expect(JSON.stringify(b.pages)).toContain('clínicas');
    expect(readCustomSiteProject(first.id)?.brief).toBe(first.brief);
    expect(listCustomSiteProjects('other-brand')).toHaveLength(0);
  });
  it('renders user-supplied brief as literal text without executable HTML',()=>{
    const template=customSiteTemplate('personalizado-servicos')!;
    const html=readFileSync('public/site-models/'+template.id+'/index.html','utf8');
    const brief='Serviço <img src=x onerror=alert(1)>';
    const output=new DOMParser().parseFromString(renderImportedSite(html,template,'index.html',seedCustomSiteDraft(brief,undefined,getEditFields(html))),'text/html');
    expect(output.querySelector('h1')?.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(output.querySelector('[onerror]')).toBeNull();
  });
  it('offers the custom action for an unknown business and opens a saved draft in one click',async()=>{
    mockFiles();
    render(<ImportedSiteGallery inChat searchRequest={{id:1,query:'inspeção de turbinas eólicas'}}/>);
    expect(screen.getAllByRole('button',{name:'Criar site personalizado'})).toHaveLength(1);
    fireEvent.click(screen.getByRole('button',{name:'Criar site personalizado'}));
    const editor=await screen.findByTestId('custom-editor');
    expect(editor.textContent).toContain('personalizado-servicos');
    expect(editor.textContent).toContain('inspeção de turbinas eólicas');
    expect(listCustomSiteProjects()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button',{name:'Modelos'}));
    expect(screen.getByText('Meus rascunhos personalizados (1)')).toBeTruthy();
  });
  it('lets a beginner describe a business without searching the catalog first',async()=>{
    mockFiles();
    render(<ImportedSiteGallery inChat/>);
    fireEvent.click(screen.getByRole('button',{name:'Criar site personalizado'}));
    fireEvent.change(screen.getByLabelText('Como é o site que você quer?'),{target:{value:'Empresa de inspeção de turbinas eólicas'}});
    fireEvent.click(screen.getByRole('button',{name:/Continuar para o editor/}));
    expect((await screen.findByTestId('custom-editor')).textContent).toContain('personalizado-servicos');
    expect(listCustomSiteProjects()).toHaveLength(1);
  });
  it('offers SaaS model, optional AI editing and custom creation without generating on search',async()=>{
    mockFiles();
    render(<ImportedSiteGallery inChat searchRequest={{id:1,query:'SaaS para restaurantes'}}/>);
    expect(screen.getByTitle('Miniatura de Dado Faro')).toBeTruthy();
    expect(screen.queryByTitle('Miniatura de Casa Levante')).toBeNull();
    expect(screen.getByRole('button',{name:'Criar site personalizado'})).toBeTruthy();
    expect(listCustomSiteProjects()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button',{name:'Personalizar com IA Dado Faro'}));
    expect((await screen.findByTestId('custom-editor')).textContent).toContain('Preparar IA');
  });
  it('restores the exact custom project after authentication redirect, not another draft',async()=>{
    mockFiles();
    const project=await createCustomSiteProject('SaaS para clientes');
    await createCustomSiteProject('SaaS para hospitais');
    window.history.replaceState({},'','/templates?modelo='+project.templateId+'&projeto='+project.id+'&etapa=ia');
    render(<ImportedSiteGallery pageHeading/>);
    const editor=await screen.findByTestId('custom-editor');
    expect(editor.textContent).toContain(customDraftScope(project.id));
    expect(editor.textContent).toContain('SaaS para clientes');
    expect(editor.textContent).toContain('Preparar IA');
  });
});

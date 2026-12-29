import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { ImportedSiteEditor } from '@/components/templates/imported-site-editor';
import { createCustomSiteProject, customDraftScope, customSiteTemplate } from '@/lib/templates/custom-site-project';
import { getEditFields, readSiteDraft } from '@/lib/templates/imported-site-editor';

const mock=vi.hoisted(()=>({session:vi.fn(),propose:vi.fn()}));
vi.mock('@/lib/supabase',()=>({supabase:{auth:{getSession:mock.session}}}));
vi.mock('@/lib/templates/site-chat-edit.functions',()=>({proposeSiteTextEdits:mock.propose}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
const setup=async()=>{
  vi.stubGlobal('fetch',vi.fn(async (url:string)=>{
    try{return new Response(readFileSync('public'+url),{status:200});}
    catch{return new Response('missing',{status:404});}
  }));
  const project=await createCustomSiteProject('SaaS para restaurantes');
  const template=customSiteTemplate(project.templateId)!;
  const brand={scope:customDraftScope(project.id),name:project.name};
  render(<ImportedSiteEditor template={template} brand={brand} personalizationBrief={project.brief} customProjectId={project.id} startAi/>);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Baixar site'})).not.toBeDisabled());
  return {project,template,brand};
};
afterEach(()=>{cleanup();localStorage.clear();vi.clearAllMocks();vi.unstubAllGlobals();});
describe('optional AI in custom-site editor',()=>{
  it('never calls the paid AI function for a guest and preserves the project login route',async()=>{
    mock.session.mockResolvedValue({data:{session:null}});
    const {project}=await setup();
    expect(mock.propose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Gerar proposta'}));
    const link=await screen.findByRole('link',{name:'Entrar para usar IA'});
    expect(link.getAttribute('href')).toContain('projeto='+project.id);
    expect(mock.propose).not.toHaveBeenCalled();
  });
  it('only requests the proposal upon confirmation and only applies after explicit review',async()=>{
    mock.session.mockResolvedValue({data:{session:{user:{id:'test'}}}});
    const {project,template,brand}=await setup();
    const html=readFileSync('public/site-models/'+template.id+'/index.html','utf8');
    const key=getEditFields(html).find(f=>f.heading)!.key;
    mock.propose.mockResolvedValue({ok:true,changes:[{key,value:'Gestão de restaurantes'}]});
    expect(mock.propose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Gerar proposta'}));
    await screen.findByRole('button',{name:'Aplicar alterações'});
    expect(mock.propose).toHaveBeenCalledTimes(1);
    expect(readSiteDraft(template.id,brand).pages['index.html'][key]).toContain('SaaS para restaurantes');
    fireEvent.click(screen.getByRole('button',{name:'Aplicar alterações'}));
    await waitFor(()=>expect(readSiteDraft(template.id,brand).pages['index.html'][key]).toBe('Gestão de restaurantes'));
  });
});

import { useCallback, useRef, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { CreationWorkspaceWindow, CreationWorkspaceCommand } from '@/components/space/creation-workspace-window';
import { ImportedSiteEditor } from '@/components/templates/imported-site-editor';
import { IMPORTED_SITE_TEMPLATES } from '@/lib/templates/imported-site-templates';
import { getEditFields, readSiteDraft } from '@/lib/templates/imported-site-editor';
import { parseSiteChatCommand, type SiteChatEditRequest } from '@/lib/templates/site-chat-edit';

vi.mock('@/lib/templates/site-chat-edit.functions',()=>({proposeSiteTextEdits:vi.fn()}));
const model=IMPORTED_SITE_TEMPLATES.find(t=>t.id==='dado-faro')!;
const source=readFileSync('public/site-models/dado-faro/index.html','utf8');
const parse=(html:string)=>new DOMParser().parseFromString(html,'text/html');
const preview=()=>parse(screen.getByTitle('Prévia personalizada Dado Faro').getAttribute('srcdoc')!);
afterEach(()=>{cleanup();localStorage.clear();vi.restoreAllMocks();vi.unstubAllGlobals();});
function Workspace(){
  const [value,setValue]=useState(''),[reply,setReply]=useState(''),[request,setRequest]=useState<SiteChatEditRequest>();
  const sequence=useRef(0);
  const onReply=useCallback((id:number,message:string)=>{setReply(message);setRequest(r=>r?.id===id?undefined:r);},[]);
  return <CreationWorkspaceWindow title="Site" site minimized={false} onClose={()=>{}} onMinimize={()=>{}}
    footer={<CreationWorkspaceCommand value={value} onChange={setValue} placeholder="Edite seu site" reply={reply} busy={!!request} compact onSend={()=>{const command=parseSiteChatCommand(value);if(command){setReply('');setRequest({id:++sequence.current,command});setValue('');}}}/>}>
    <ImportedSiteEditor template={model} autoSave externalComposer editRequest={request} onEditReply={onReply}/>
  </CreationWorkspaceWindow>;
}
const submit=(text:string)=>{
  fireEvent.change(screen.getByRole('textbox',{name:'Comando para o estúdio'}),{target:{value:text}});
  fireEvent.click(screen.getByRole('button',{name:'Enviar comando ao estúdio'}));
};
it('edits the real Dado Faro template from the workspace chat and restores preview space',async()=>{
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(readFileSync('public'+url,'utf8'))));
  render(<Workspace/>);
  await screen.findByTitle('Prévia personalizada Dado Faro',undefined,{timeout:5000});
  const grid=document.querySelector('.site-chat-editor-grid');
  expect(screen.getByRole('dialog',{name:'Site'})).toHaveAttribute('data-maximized','true');
  expect(grid).toHaveAttribute('data-focus-preview','true');
  fireEvent.click(screen.getByRole('button',{name:'Abrir ferramentas de edição'}));
  expect(grid).toHaveAttribute('data-focus-preview','false');
  fireEvent.click(screen.getByRole('button',{name:'Fechar ferramentas e ampliar prévia'}));
  expect(grid).toHaveAttribute('data-focus-preview','true');
  submit('quero que você mude a cor para azul');
  await waitFor(()=>expect(screen.getByText(/Cor principal atualizada/)).toBeInTheDocument(),{timeout:5000});
  expect(screen.getByTitle('Prévia personalizada Dado Faro').getAttribute('srcdoc')).toContain('--brand:#2563eb');
  expect(readSiteDraft(model.id).color).toBe('#2563eb');
  submit('mude o título para Dados inteligentes para empresas');
  await waitFor(()=>expect(preview().querySelector('h1')?.textContent?.trim()).toBe('Dados inteligentes para empresas'),{timeout:5000});
  expect(grid).toHaveAttribute('data-focus-preview','true');
  submit('ocultar seção de Serviços');
  await waitFor(()=>expect(preview().querySelector('#colecao')?.hasAttribute('hidden')).toBe(true),{timeout:5000});
  submit('desfazer');
  await waitFor(()=>expect(preview().querySelector('#colecao')?.hasAttribute('hidden')).toBe(false),{timeout:5000});
  submit('adicionar bloco de depoimentos');
  await waitFor(()=>expect(preview().body.textContent).toContain('depoimentos'),{timeout:5000});
  expect(grid).toHaveAttribute('data-focus-preview','false');
  submit('trocar imagem 2');
  const second=getEditFields(source).filter(f=>f.kind==='image')[1];
  await waitFor(()=>expect(document.querySelector('[data-editor-field="'+second.key+'"]')?.className).toContain('border-[#e5484d]'),{timeout:5000});
  const selected=document.querySelector('[data-editor-field="'+second.key+'"]') as HTMLElement;
  const input=within(selected).getByLabelText('Trocar imagem '+second.label);
  expect(within(selected).getByRole('button',{name:'Editar aparência'})).toHaveAttribute('aria-expanded','false');
  expect(grid).toHaveAttribute('data-focus-preview','false');
  expect(screen.getByText(/Imagem selecionada/)).toBeInTheDocument();
  const replacement='data:image/jpeg;base64,'+'a'.repeat(100);
  vi.stubGlobal('createImageBitmap',vi.fn(async()=>({width:1000,height:600,close:vi.fn()})));
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({fillStyle:'',fillRect:vi.fn(),drawImage:vi.fn()} as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue(replacement);
  fireEvent.change(input,{target:{files:[new File([new Uint8Array(1000)],'novo.jpg',{type:'image/jpeg'})]}});
  await waitFor(()=>expect(readSiteDraft(model.id).pages['index.html']?.[second.key]).toBe(replacement),{timeout:5000});
  await waitFor(()=>expect(preview().querySelector('img[src="'+replacement+'"]')).not.toBeNull(),{timeout:5000});
  submit('melhore os textos');
  await screen.findByRole('button',{name:'Gerar proposta'}, {timeout:5000});
  expect(grid).toHaveAttribute('data-focus-preview','false');
},30000);

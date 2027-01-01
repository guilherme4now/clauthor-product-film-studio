import { describe, expect, it } from 'vitest';
import { applySiteChatCommand, parseSiteChatCommand, validateSiteTextChanges } from './site-chat-edit';
import { initialSiteDraft, type EditField } from './imported-site-editor';

const fields:EditField[]=[{kind:'text',key:'t0',label:'h1',heading:true,value:'Olá, mundo'},{kind:'text',key:'t1',label:'p',value:'Descrição'},{kind:'image',key:'i0',label:'foto',value:'hero.webp'}];
describe('site commands',()=>{
  it('parses deliberate local edits without intercepting ordinary chat',()=>{
    expect(parseSiteChatCommand('Coloca meu logo')).toEqual({kind:'logo'});
    expect(parseSiteChatCommand('Troca a imagem')).toEqual({kind:'image',target:''});
    expect(parseSiteChatCommand('Como colocar meu logo?')).toBeNull();
    expect(parseSiteChatCommand('Mude a cor do site para azul')).toEqual({kind:'value',field:'color',value:'azul'});
    expect(parseSiteChatCommand('Nome: Barbearia Horizonte')).toEqual({kind:'value',field:'name',value:'Barbearia Horizonte'});
    expect(parseSiteChatCommand('Troque o texto “Descrição” por “Nossa história”')).toEqual({kind:'replace',from:'Descrição',value:'Nossa história'});
    expect(parseSiteChatCommand('IA: melhore os títulos')).toEqual({kind:'ai',instruction:'melhore os títulos'});
    expect(parseSiteChatCommand('Desfazer')).toEqual({kind:'undo'});
    expect(parseSiteChatCommand('Como mudar a cor para azul?')).toBeNull();
    expect(parseSiteChatCommand('Quanto custa um site?')).toBeNull();
  });
  it('only applies validated values to the existing draft',()=>{
    const initial=initialSiteDraft();
    const good=applySiteChatCommand({kind:'value',field:'color',value:'dourado'},initial,'index.html',fields);
    expect(good.ok&&good.draft.color).toBe('#b8860b');
    expect(initial.color).toBe('');
    expect(applySiteChatCommand({kind:'value',field:'color',value:'red;url(evil)'},initial,'index.html',fields).ok).toBe(false);
    expect(applySiteChatCommand({kind:'value',field:'instagram',value:'javascript:alert(1)'},initial,'index.html',fields).ok).toBe(false);
    expect(applySiteChatCommand({kind:'value',field:'whatsapp',value:'+55 (11) 98888-7777'},initial,'index.html',fields)).toMatchObject({ok:true,draft:{whatsapp:'5511988887777'}});
    expect(applySiteChatCommand({kind:'value',field:'font',value:'Georgia'},initial,'index.html',fields)).toMatchObject({ok:true,draft:{font:'Georgia'}});
  });
  it('edits a unique current-page text only; avoids ambiguous/split headings',()=>{
    const initial=initialSiteDraft();
    expect(applySiteChatCommand({kind:'title',value:'Novo título'},initial,'index.html',fields)).toMatchObject({ok:true,draft:{pages:{'index.html':{t0:'Novo título'}}}});
    expect(applySiteChatCommand({kind:'title',value:'Novo título'},initial,'index.html',[...fields,{kind:'text',key:'t2',label:'span',heading:true,value:'Parte 2'}]).ok).toBe(false);
    expect(applySiteChatCommand({kind:'replace',from:'Descrição',value:'Texto novo'},initial,'menu.html',fields)).toMatchObject({ok:true,draft:{pages:{'menu.html':{t1:'Texto novo'}}}});
    expect(applySiteChatCommand({kind:'replace',from:'inexistente',value:'Texto novo'},initial,'menu.html',fields).ok).toBe(false);
  });
  it('rejects invented, duplicate, image and non-whitelisted AI fields atomically',()=>{
    expect(validateSiteTextChanges([{key:'t0',value:'Um título'}],fields)).toEqual([{key:'t0',value:'Um título'}]);
    for (const input of [[{key:'i0',value:'imagem'}],[{key:'t100',value:'inexistente'}],[{key:'t0',value:'A'},{key:'t0',value:'B'}],[{key:'t0',value:'A',publish:true}],[{key:'t0',value:'x'.repeat(401)}]]) expect(validateSiteTextChanges(input,fields)).toBeNull();
  });
});

import { SITE_FONTS, siteContactLinks, orderedSiteSections, type EditField, type SiteDraft, type SiteSection } from './imported-site-editor';

import {siteElementStyleSchema,type SiteElementStyle} from './site-visual-settings';
import { createCustomSiteBlock, type CustomBlockPreset } from './custom-site-block';

export type SiteChatCommand =
  | { kind: 'value'; field: 'name' | 'color' | 'font' | 'whatsapp' | 'instagram' | 'facebook'; value: string }
  | { kind: 'title'; value: string }
  | { kind: 'replace'; from: string; value: string }
  | { kind: 'undo' }
  | { kind: 'ai'; instruction: string; translate?: boolean }
  | { kind: 'image'; target: string }
  | { kind: 'logo' }
  | { kind: 'add-block'; title: string; preset: CustomBlockPreset }
  | { kind: 'style'; target:'title'|'section'; name?:string; property:'background'|'color'|'size'|'padding'|'align'; value:string }
  | { kind: 'section'; action: 'hide'|'show'|'up'|'down'; target: string };
export type SiteChatEditRequest = { id: number; command: SiteChatCommand };
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const unquote = (s: string) => s.trim().replace(/^["“](.*)["”]$/s, '$1').trim();
const colors: Record<string,string> = { vermelho:'#e5484d', azul:'#2563eb', 'azul marinho':'#172554', verde:'#15803d', preto:'#171717', branco:'#ffffff', dourado:'#b8860b', roxo:'#7c3aed', rosa:'#db2777', laranja:'#ea580c', cinza:'#64748b', original:'' };

/** Only intentional edits, never a question or a generic chat message. */
export function parseSiteChatCommand(message: string): SiteChatCommand | null {
  const text = message.trim().replace(/^(?:por favor[, ]+|(?:eu )?quero (?:que (?:voc[eê] )?)?)/i,'').replace(/[.!]$/,'').trim().replace(/[, ]+por favor$/i,'').trim();
  if(text.endsWith('?'))return null;
  if (/^(?:(?:traduza|traduzir|traduz|coloque|colocar|mude|mudar|deixe|deixar|passe|passar)\s+(?:(?:todo )?(?:o site|os textos|a página|a pagina)\s+)?(?:para|em|pra)\s+portugu[eê]s(?: do Brasil)?|portugu[eê]s(?: do Brasil)?)$/i.test(text))
    return {kind:'ai',translate:true,instruction:'Traduza os textos para português do Brasil. Mantenha nomes próprios e fatos. Não converta valores nem invente preços; identifique valores estrangeiros como exemplos a revisar.'};
  // Exact, reversible appearance commands; never send visual requests to the text generator.
  const visual=text.match(/^(?:mude|mudar|altere|alterar|defina|definir|coloque|colocar)\s+(?:o |a )?(fundo|cor|tamanho|espaçamento|espacamento)\s+(?:do |da )(t[ií]tulo(?: principal)?|se[cç][aã]o(?: de)?(?: .+?))\s+(?:para|pra)\s+(.+)$/i);
  if(visual&&!text.endsWith('?')){
    const target=normalize(visual[2]).startsWith('titulo')?'title':'section';
    const prop=normalize(visual[1]);
    const property=prop==='fundo'?'background':prop==='cor'?'color':prop==='tamanho'?'size':'padding';
    return {kind:'style',target,name:target==='section'?visual[2].replace(/^se[cç][aã]o(?: de)?\s+/i,''):undefined,property,value:unquote(visual[3])};
  }
  if(/^(?:centralize|centralizar) (?:o )?t[ií]tulo(?: principal)?$/i.test(text))return {kind:'style',target:'title',property:'align',value:'center'};
  if (/^(?:coloque|coloca|colocar|use|usar|envie|enviar|suba|subir|troque|troca|trocar|mude|muda|mudar|adicione|adicionar)\s+(?:(?:o|a|meu|minha|um|uma)\s+)?(?:logo|logotipo)(?:\s+(?:da marca|da empresa|salvo|no site))?$/i.test(text)) return {kind:'logo'};
  const image=text.match(/^(?:troque|troca|trocar|mude|muda|mudar|substitua|substituir|alterar|altere|envie|enviar|suba|subir|coloque|coloca|colocar)\s+(?:a |uma )?(?:imagem|foto)(?:\s+(?:(?:d[oa]|de)\s+)?(.+))?$/i);
  if(image)return {kind:'image',target:image[1]?.trim()||''};
  const section=text.match(/^(oculte|ocultar|esconda|esconder|remova|remover|mostre|mostrar|exiba|exibir|suba|subir|desça|descer)\s+(?:(?:o|a)\s+)?(?:bloco|se[cç][aã]o)(?:\s+(?:d[eoao]))?\s+(.+)$/i);
  if(section){const verb=normalize(section[1]);return {kind:'section',action:/^(ocult|escond|remov)/.test(verb)?'hide':/^(mostr|exib)/.test(verb)?'show':/^(sub)/.test(verb)?'up':'down',target:unquote(section[2])};}
  const block=text.match(/^(?:adicione|adicionar|crie|criar|insira|inserir|coloque|colocar)\s+(?:um |uma )?(?:bloco|se[cç][aã]o)(?:\s+(?:d[eoao]|com))?\s+(.+)$/i);
  if(block){const title=unquote(block[1]).slice(0,120);return {kind:'add-block',title,preset:/perguntas|faq/i.test(title)?'faq':/servi[cç]os|benef[ií]cios|destaques/i.test(title)?'cards':'text'};}
  const makeColor=text.match(/^(?:(?:deixe|deixa|deixar|pinte|pintar|faça|fazer|mude|muda|mudar|troque|trocar|coloque|colocar)\s+)?(?:(?:o )?site\s+|(?:a )?cor(?: principal)?\s+)(?:de |em |para |pra )?(.+)$/i)
    ?? text.match(/^(?:mude|muda|mudar|troque|trocar|deixe|deixar|coloque|colocar)\s+(?:para|pra|em)\s+(.+)$/i);
  if(makeColor&&(Object.hasOwn(colors,normalize(makeColor[1]))||/^#[0-9a-f]{6}$/i.test(makeColor[1])))return {kind:'value',field:'color',value:makeColor[1]};
  if(text.endsWith('?'))return null;
  if (/^(?:desfazer|desfaça|desfaca)(?: (?:a )?(?:última|ultima) (?:alteração|alteracao))?[.!]?$/i.test(text)) return {kind:'undo'};
  const ai = text.match(/^(?:ia|editar com ia|reescrever com ia)\s*:\s*(.+)$/is);
  if (ai) return {kind:'ai',instruction:ai[1].trim().slice(0,1200)};
  const replaced = text.match(/^(?:troque|trocar|substitua|substituir|mude|alterar|altere)\s+(?:o\s+)?texto\s+["“](.+?)["”]\s+por\s+(.+)$/is);
  if (replaced) return {kind:'replace',from:replaced[1].trim(),value:unquote(replaced[2])};
  const match = text.match(/^(?:(?:mude|muda|mudar|troque|troca|trocar|altere|altera|alterar|defina|definir|coloque|coloca|colocar|use|usar|adicione|adicionar|atualize|atualizar|deixe|deixa|deixar|renomeie|renomear)\s+)?(?:(?:o|a|meu|minha)\s+)?(nome(?: da marca| do site)?|cor(?: principal| do site| da marca)?|fonte|tipografia|whatsapp|instagram|facebook|t[ií]tulo(?: principal| do site)?)\s*(?:para|pra|por|ser[aá]|é|:|=)\s*(.+)$/is);
  if (!match) {
    if(/^(?:melhore|melhorar|reescreva|reescrever|adapte|adaptar|simplifique|simplificar|traduza|traduzir)\s+(?:o |a |os |as )?(?:texto|textos|t[ií]tulo|t[ií]tulos|descri[cç][aã]o|descri[cç][oõ]es|conte[uú]do|site|p[aá]gina)\b/i.test(text))return {kind:'ai',instruction:text.slice(0,1200)};
    return null;
  }
  const field = normalize(match[1]), value = unquote(match[2]);
  if (field.startsWith('titulo')) return {kind:'title',value};
  return {kind:'value',field:field.startsWith('nome')?'name':field.startsWith('cor')?'color':field==='fonte'||field==='tipografia'?'font':field as 'whatsapp'|'instagram'|'facebook',value};
}

function mainHeadingFields(fields:EditField[]) {
  const titles=fields.filter(f=>f.kind==='text'&&!f.readOnly&&(f.heading??f.label==='h1'));
  // Text fragments inside the same H1 are one title, not several headings.
  return titles.length>1&&(titles[0].headingGroup===undefined||!titles.every(f=>f.headingGroup===titles[0].headingGroup))?[]:titles;
}
function matchesSection(section:SiteSection,target:string) {
  return section.key===target||normalize(section.label)===target||section.aliases?.some(alias=>normalize(alias)===target);
}

export type SiteEditResult = {ok:true;draft:SiteDraft;message:string} | {ok:false;message:string};
export function applySiteChatCommand(command: Exclude<SiteChatCommand,{kind:'undo'|'ai'|'image'|'logo'}>, draft: SiteDraft, page: string, fields: EditField[], nativeSections:SiteSection[]=[],freeLayout=false): SiteEditResult {
  if(freeLayout&&(command.kind==='title'||command.kind==='section')){
    const blocks=[...(draft.extraSections?.[page]??[])];
    if(command.kind==='title'){
      const index=blocks.findIndex(b=>b.enabled);
      if(index<0||!command.value.trim()||command.value.length>800)return {ok:false,message:'Informe um título válido e adicione ao menos um bloco.'};
      blocks[index]={...blocks[index],title:command.value.trim()};
    }else{
      const target=normalize(command.target),matches=blocks.filter(b=>normalize(b.title)===target||normalize(b.label)===target||b.id===target);
      if(matches.length!==1)return {ok:false,message:'Informe o nome exato de um bloco na página atual.'};
      const index=blocks.indexOf(matches[0]);
      if(command.action==='hide'||command.action==='show')blocks[index]={...blocks[index],enabled:command.action==='show'};
      else {const to=index+(command.action==='up'?-1:1);if(!blocks[to])return {ok:false,message:'O bloco já está no limite da página.'};[blocks[index],blocks[to]]=[blocks[to],blocks[index]];}
    }
    return {ok:true,draft:{...draft,extraSections:{...draft.extraSections,[page]:blocks}},message:'Bloco atualizado. Confira a prévia; você pode desfazer.'};
  }
  if(command.kind==='style'){
    const {target,property}=command;
    if(target==='title'&&!['color','size','align'].includes(property)||target==='section'&&!['background','color','padding'].includes(property))return {ok:false,message:'Essa opção não se aplica ao elemento escolhido.'};
    const name=normalize(command.name??'');
    const matches=target==='title'?mainHeadingFields(fields):nativeSections.filter(s=>matchesSection(s,name));
    if(!matches.length||(target==='section'&&matches.length!==1))return {ok:false,message:'Escolha um elemento único na prévia ou informe o nome exato da seção.'};
    const input=normalize(command.value);
    const value=property==='color'||property==='background'?(colors[input]??input):property==='size'||property==='padding'?(/^\d{1,3}(?: px|px)?$/.test(input)?parseInt(input):NaN):input;
    const next={...draft.visual?.[page]};
    for(const {key} of matches){
      const patch=siteElementStyleSchema.safeParse({...next[key],[property]:value});
      if(!patch.success)return {ok:false,message:'Valor de aparência inválido. Confira as opções no editor.'};
      const style:SiteElementStyle=patch.data;next[key]=style;
    }
    return {ok:true,draft:{...draft,visual:{...draft.visual,[page]:next}},message:'Aparência alterada. Confira a prévia; você pode desfazer.'};
  }
  if(command.kind==='section'){
    const sections=orderedSiteSections(nativeSections,draft.sections?.[page]);
    const target=normalize(command.target);
    const exact=sections.filter(s=>matchesSection(s,target));
    const matches=exact.length?exact:sections.filter(s=>normalize(s.label).includes(target));
    if(matches.length!==1)return {ok:false,message:'Escolha o nome exato de uma seção da página na aba Blocos.'};
    const index=sections.indexOf(matches[0]);
    if(command.action==='hide'||command.action==='show')sections[index]={...sections[index],hidden:command.action==='hide'};
    else {
      const to=index+(command.action==='up'?-1:1);
      if(!sections[to]||sections[to].group!==sections[index].group)return {ok:false,message:'Essa seção só pode ser movida entre seções vizinhas do mesmo grupo.'};
      [sections[index],sections[to]]=[sections[to],sections[index]];
    }
    return {ok:true,draft:{...draft,sections:{...draft.sections,[page]:sections.map(({key,hidden})=>({key,hidden}))}},message:'Seção atualizada. Confira a prévia; você pode desfazer.'};
  }
  if(command.kind==='add-block'){
    const blocks=draft.extraSections?.[page]??[];
    if(blocks.length>=20)return {ok:false,message:'A página já chegou ao limite de 20 blocos personalizados.'};
    const block={...createCustomSiteBlock(command.preset),title:command.title,label:command.title,...(freeLayout?{design:{layout:command.preset==='cards'?'cards' as const:command.preset==='faq'?'faq' as const:'center' as const,tone:'light' as const},ctaLabel:''}:{})};
    return {ok:true,draft:{...draft,extraSections:{...draft.extraSections,[page]:[...blocks,block]}},message:'Bloco adicionado. Abra Blocos para preencher os textos e ajustar a posição.'};
  }
  if (command.kind === 'value') {
    const {field} = command;
    let value = command.value.trim();
    if (!value) return {ok:false,message:'Informe o novo valor.'};
    if (field==='color') {
      const name=normalize(value);
      const candidate = Object.hasOwn(colors,name) ? colors[name] : /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
      if (candidate===null) return {ok:false,message:'Use uma cor conhecida (azul, vermelho, dourado…) ou um código hexadecimal, como #2563eb.'};
      value=candidate;
    }
    if (field==='font') {
      const candidate=SITE_FONTS.find(f=>normalize(f)===normalize(value));
      if (!candidate) return {ok:false,message:'Escolha uma fonte disponível: '+SITE_FONTS.join(', ')+'.'};
      value=candidate;
    }
    if (field==='name' && value.length>120) return {ok:false,message:'Use um nome de até 120 caracteres.'};
    if (field==='whatsapp') value=value.replace(/[\s()+.-]/g,'');
    if ((field==='instagram'||field==='facebook') && /^@[a-z0-9._]+$/i.test(value)) value='https://'+field+'.com/'+value.slice(1);
    if (field==='whatsapp'||field==='instagram'||field==='facebook') {
      const label=field==='whatsapp'?'WhatsApp':field==='instagram'?'Instagram':'Facebook';
      if (value.length>(field==='whatsapp'?25:200) || (field==='whatsapp'&&!/^\d{10,15}$/.test(value)) || !siteContactLinks({...draft,[field]:value}).some(c=>c.label===label)) return {ok:false,message:'Confira o contato: use DDI e DDD no WhatsApp ou uma URL HTTPS da rede social.'};
    }
    return {ok:true,draft:{...draft,[field]:value},message:field==='color'?'Cor principal atualizada. As fotos e ilustrações mantêm suas cores originais.':'Alteração aplicada ao rascunho. Confira a prévia; você pode desfazer.'};
  }
  if (!command.value.trim() || command.value.length>4000) return {ok:false,message:'Informe um texto de até 4.000 caracteres.'};
  const matches = command.kind==='title'?mainHeadingFields(fields):fields.filter(f=>f.kind==='text' && !f.readOnly && normalize(draft.pages[page]?.[f.key]??f.value)===normalize(command.from));
  if (!matches.length||(command.kind!=='title'&&matches.length!==1)) return {ok:false,message:matches.length?'Encontrei mais de um trecho. Selecione o elemento exato na prévia para editar.':'Não encontrei esse texto na página atual. Use o texto exato que aparece na prévia.'};
  const entries=Object.fromEntries(matches.map((f,i)=>[f.key,i===0?command.value:'']));
  return {ok:true,draft:{...draft,pages:{...draft.pages,[page]:{...draft.pages[page],...entries}}},message:'Texto atualizado na página atual. Confira a prévia; você pode desfazer.'};
}

export type SiteTextChange={key:string;value:string};
/** Translation batches preserve whole source texts and fit the existing gateway contract. */
export function siteTranslationBatches(fields: {key:string;label:string;value:string}[]) {
  const batches:typeof fields[]=[];
  for(const item of fields){
    const last=batches.at(-1);
    if(!last||last.length>=6||last.reduce((n,f)=>n+f.value.length,0)+item.value.length>1200)batches.push([item]);
    else last.push(item);
  }
  return batches;
}
/** Ignore all non-whitelisted data and reject inconsistent proposals atomically. */
export function validateSiteTextChanges(input:unknown, fields: {key:string}[], maxLength=400): SiteTextChange[] | null {
  if (!Array.isArray(input)||!input.length||input.length>12) return null;
  const allowed=new Set(fields.map(f=>f.key)), seen=new Set<string>();
  const result:SiteTextChange[]=[];
  for (const item of input) {
    if (!item || typeof item!=='object'||typeof item.key!=='string'||!/^t\d+$/.test(item.key)||!allowed.has(item.key)||seen.has(item.key)||typeof item.value!=='string'||!item.value.trim()||item.value.length>maxLength||Object.keys(item).some(k=>k!=='key'&&k!=='value')) return null;
    seen.add(item.key);result.push({key:item.key,value:item.value.trim()});
  }
  return result;
}

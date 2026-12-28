import { SITE_FONTS, siteContactLinks, type EditField, type SiteDraft } from './imported-site-editor';

export type SiteChatCommand =
  | { kind: 'value'; field: 'name' | 'color' | 'font' | 'whatsapp' | 'instagram' | 'facebook'; value: string }
  | { kind: 'title'; value: string }
  | { kind: 'replace'; from: string; value: string }
  | { kind: 'undo' }
  | { kind: 'ai'; instruction: string };
export type SiteChatEditRequest = { id: number; command: SiteChatCommand };
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const unquote = (s: string) => s.trim().replace(/^["“](.*)["”]$/s, '$1').trim();
const colors: Record<string,string> = { vermelho:'#e5484d', azul:'#2563eb', 'azul marinho':'#172554', verde:'#15803d', preto:'#171717', branco:'#ffffff', dourado:'#b8860b', roxo:'#7c3aed', rosa:'#db2777', laranja:'#ea580c', cinza:'#64748b', original:'' };

/** Only intentional edits, never a question or a generic chat message. */
export function parseSiteChatCommand(message: string): SiteChatCommand | null {
  const text = message.trim();
  if (/^(?:desfazer|desfaça|desfaca)(?: (?:a )?(?:última|ultima) (?:alteração|alteracao))?[.!]?$/i.test(text)) return {kind:'undo'};
  const ai = text.match(/^(?:ia|editar com ia|reescrever com ia)\s*:\s*(.+)$/is);
  if (ai) return {kind:'ai',instruction:ai[1].trim().slice(0,1200)};
  const replaced = text.match(/^(?:troque|trocar|substitua|substituir|mude|alterar|altere)\s+(?:o\s+)?texto\s+["“](.+?)["”]\s+por\s+(.+)$/is);
  if (replaced) return {kind:'replace',from:replaced[1].trim(),value:unquote(replaced[2])};
  const match = text.match(/^(?:(?:mude|muda|mudar|troque|troca|trocar|altere|altera|alterar|defina|definir|coloque|colocar|use|usar|adicione|adicionar|atualize|atualizar)\s+)?(?:(?:o|a|meu|minha)\s+)?(nome(?: da marca| do site)?|cor(?: principal| do site)?|fonte|tipografia|whatsapp|instagram|facebook|t[ií]tulo(?: principal| do site)?)\s*(?:para|por|ser[aá]|é|:|=)\s*(.+)$/is);
  if (!match) return null;
  const field = normalize(match[1]), value = unquote(match[2]);
  if (field.startsWith('titulo')) return {kind:'title',value};
  return {kind:'value',field:field.startsWith('nome')?'name':field.startsWith('cor')?'color':field==='fonte'||field==='tipografia'?'font':field as 'whatsapp'|'instagram'|'facebook',value};
}

export type SiteEditResult = {ok:true;draft:SiteDraft;message:string} | {ok:false;message:string};
export function applySiteChatCommand(command: Exclude<SiteChatCommand,{kind:'undo'|'ai'}>, draft: SiteDraft, page: string, fields: EditField[]): SiteEditResult {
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
    return {ok:true,draft:{...draft,[field]:value},message:'Alteração aplicada ao rascunho. Confira a prévia; você pode desfazer.'};
  }
  if (!command.value.trim() || command.value.length>4000) return {ok:false,message:'Informe um texto de até 4.000 caracteres.'};
  const matches = fields.filter(f=>f.kind==='text' && (command.kind==='title' ? (f.heading ?? f.label==='h1') : normalize(draft.pages[page]?.[f.key]??f.value)===normalize(command.from)));
  if (matches.length!==1) return {ok:false,message:matches.length?'Encontrei mais de um trecho. Selecione o elemento exato na prévia para editar.':'Não encontrei esse texto na página atual. Use o texto exato que aparece na prévia.'};
  const key=matches[0].key;
  return {ok:true,draft:{...draft,pages:{...draft.pages,[page]:{...draft.pages[page],[key]:command.value}}},message:'Texto atualizado na página atual. Confira a prévia; você pode desfazer.'};
}

export type SiteTextChange={key:string;value:string};
/** Ignore all non-whitelisted data and reject inconsistent proposals atomically. */
export function validateSiteTextChanges(input:unknown, fields: {key:string}[]): SiteTextChange[] | null {
  if (!Array.isArray(input)||!input.length||input.length>12) return null;
  const allowed=new Set(fields.map(f=>f.key)), seen=new Set<string>();
  const result:SiteTextChange[]=[];
  for (const item of input) {
    if (!item || typeof item!=='object'||typeof item.key!=='string'||!/^t\d+$/.test(item.key)||!allowed.has(item.key)||seen.has(item.key)||typeof item.value!=='string'||!item.value.trim()||item.value.length>400||Object.keys(item).some(k=>k!=='key'&&k!=='value')) return null;
    seen.add(item.key);result.push({key:item.key,value:item.value.trim()});
  }
  return result;
}

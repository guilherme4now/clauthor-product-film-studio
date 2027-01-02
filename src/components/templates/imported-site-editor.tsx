import { AddSiteBlock } from '@/components/brand-launch/add-site-block';
import { WebsiteBlockEditor } from '@/components/brand-launch/website-block-editor';
import { customSiteBlockSchema,type CustomSiteBlock } from '@/lib/templates/custom-site-block';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
const ImportedSitePublishPanel=lazy(()=>import('./imported-site-publish-panel').then(m=>({default:m.ImportedSitePublishPanel})));
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, ImagePlus, Loader2, Monitor, Save, Smartphone, Undo2, Redo2, Plus, Maximize2, Minimize2, Globe2, PanelLeft, X } from 'lucide-react';
import { buildImportedSiteZip, fetchModelFile, getEditFields, getSiteSections, orderedSiteSections, initialSiteDraft, modelPages, readSiteDraft, renderImportedSite, SITE_FONTS, siteContactLinks, siteDraftKey, sitePageSource, duplicateSitePage, removeAddedSitePage, type SiteDraft, type SiteEditorBrand } from '@/lib/templates/imported-site-editor';
import type { ImportedSiteTemplate } from '@/lib/templates/imported-site-templates';
import { useServerFn } from '@tanstack/react-start';
import { proposeSiteTextEdits } from '@/lib/templates/site-chat-edit.functions';
import { applySiteChatCommand, parseSiteChatCommand, siteTranslationBatches, validateSiteTextChanges, type SiteChatEditRequest, type SiteTextChange } from '@/lib/templates/site-chat-edit';
import { seedCustomSiteDraft } from '@/lib/templates/custom-site-project';
import { prepareSiteImage } from '@/lib/templates/site-image-upload';
import { SiteElementControls } from './site-element-controls';
import { useSiteDraftHistory } from '@/lib/templates/site-draft-history';
import { BRAND_PROJECT_MEDIA_LABELS, type BrandProjectMediaSlot } from '@/lib/branding/brand-project-media';
import type { SiteElementStyle } from '@/lib/templates/site-visual-settings';
import { downloadZipArchive } from '@/lib/studio/zip-export';

const field='w-full min-w-0 rounded-lg border border-white/15 bg-[#17171a] px-3 py-2 text-sm text-white placeholder:text-zinc-500';
const secondary='inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs text-white hover:bg-white/10 disabled:opacity-50';
const pageLabel=(page:string)=>page==='index.html'?'Início':({pricing:'Preços',menu:'Cardápio',about:'Sobre',contact:'Contato',services:'Serviços',room:'Quarto',shop:'Loja',product:'Produto'}[page.replace('.html','')]??page.replace('.html','').replace(/-/g,' '));
const tabs=[['brand','Identidade'],['text','Textos'],['image','Imagens'],['blocks','Blocos'],['pages','Páginas e SEO'],['contact','Contato'],['publish','Publicar']] as const;
type Tab=typeof tabs[number][0];

export function ImportedSiteEditor({ template, brand, ownerId, cloudScope='account', initialCloudDraft, adaptationTarget, personalizationBrief, customProjectId, startAi=false, startPublish = false, autoSave = false, externalComposer = false, editRequest, onEditReply }: { template: ImportedSiteTemplate; brand?: SiteEditorBrand; ownerId?:string;cloudScope?:string;initialCloudDraft?:SiteDraft; adaptationTarget?: string; personalizationBrief?:string; customProjectId?:string; startAi?:boolean; startPublish?: boolean; autoSave?: boolean; externalComposer?: boolean; editRequest?: SiteChatEditRequest; onEditReply?: (id: number, message: string) => void }) {
  const brief=personalizationBrief||adaptationTarget;
  const allowAi=true; // Every model can propose text edits, even without a chat briefing.
  const shouldSave=true; // All entry points autosave edits; untouched previews never write.
  const instructionForBrief=(value:string)=>'Adapte os textos desta página para o seguinte negócio: '+value.slice(0,300)+'. Preserve a estrutura. Remova textos incompatíveis. Escreva uma proposta clara, específica e em português. Não invente dados, preços, produtos, recursos, contatos, depoimentos ou garantias; indique informações a confirmar.';
  const {draft,setDraft,canUndo,canRedo,undo,redo}=useSiteDraftHistory(()=>initialCloudDraft??readSiteDraft(template.id,brand));
  const freeLayout=template.id==='personalizado-livre';
  const openedDraft=useRef(draft);
  const persistedDraft = useRef<SiteDraft|undefined>(initialCloudDraft?undefined:draft);
  const [cloudBusy,setCloudBusy]=useState(false);
  const [saveStatus,setSaveStatus]=useState<'initial'|'saved'|'error'>('initial');
  const cloudLock=useRef(false);
  const [cloudFeedback,setCloudFeedback]=useState('');
  const [page,setPage]=useState('index.html');
  const [newPageName,setNewPageName]=useState('');
  const [sectionId,setSectionId]=useState('');
  const [focusPreview,setFocusPreview]=useState(externalComposer&&!startAi&&!startPublish);
  const [draggedSection,setDraggedSection]=useState('');
  const [blockId,setBlockId]=useState('');
  const [blockInstruction,setBlockInstruction]=useState<{id:number;text:string;block:string}|null>(null);
  const [html,setHtml]=useState('');
  const [preview,setPreview]=useState('');
  const loadedPage=useRef('');
  const previewSource=useRef('');
  const previewHtml=useRef('');
  const [tab,setTab]=useState<Tab>(startPublish?'publish':freeLayout?'blocks':'brand');
  const [publishOpened,setPublishOpened]=useState(startPublish);
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState('');
  const [appearanceKey,setAppearanceKey]=useState('');
  const [mobile,setMobile]=useState(false);
  const [navigating,setNavigating]=useState(false);
  const [error,setError]=useState('');
  const [loadFailed,setLoadFailed]=useState(false);
  const [uploading,setUploading]=useState('');
  const uploadLock=useRef(false);
  const [uploadError,setUploadError]=useState('');
  const [notice,setNotice]=useState('');
  const [download,setDownload]=useState('');
  const [retry,setRetry]=useState(0);
  const iframe=useRef<HTMLIFrameElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const scroll=useRef<Record<string,number>>({});
  const visiblePage=useRef(page);
  const previewReady=useRef(false);
  const fields=useMemo(()=>{try{return html?getEditFields(html):[];}catch{return [];}},[html]);
  const pages=modelPages(template.id,draft);
  const currentSource=sitePageSource(template.id,page,draft);
  const labelForPage=(path:string)=>draft.addedPages?.find(p=>p.path===path)?.label??pageLabel(path);
  const updateVisual=(id:string,patch:Partial<SiteElementStyle>)=>setDraft(current=>{
    const settings={...current.visual?.[page]?.[id],...patch};
    const clean=Object.fromEntries(Object.entries(settings).filter(([,v])=>v!==undefined));
    return {...current,visual:{...current.visual,[page]:{...current.visual?.[page],[id]:clean}}};
  });
  const resetVisual=(id:string)=>setDraft(current=>{const elements={...current.visual?.[page]};delete elements[id];return {...current,visual:{...current.visual,[page]:elements}};});
  const appearance=(id:string,kind:'text'|'image'|'section')=><SiteElementControls kind={kind} value={draft.visual?.[page]?.[id]??{}} onChange={patch=>updateVisual(id,patch)} onReset={()=>resetVisual(id)}/>;
  useEffect(()=>{if(!currentSource)setPage('index.html');},[currentSource]);
  const addPage=()=>{
    const result=duplicateSitePage(template.id,draft,page,newPageName);
    if(!result)return;
    if(JSON.stringify(result.draft).length>2_950_000){setError('O site atingiu o limite de dados. Reduza imagens antes de duplicar esta página.');return;}
    setDraft(result.draft);setPage(result.page);setNewPageName('');setNotice('Página criada a partir do modelo selecionado. Personalize o conteúdo.');
  };
  const nativeSections=useMemo(()=>{try{return html?getSiteSections(html):[];}catch{return [];}},[html]);
  const sectionItems=orderedSiteSections(nativeSections,draft.sections?.[page]);
  const updateSections=(next:typeof sectionItems)=>setDraft(current=>({...current,sections:{...current.sections,[page]:next.map(({key,hidden})=>({key,hidden}))}}));
  const moveSection=(index:number,delta:number)=>{const next=[...sectionItems],target=index+delta;if(!next[target]||next[index].group!==next[target].group)return;[next[index],next[target]]=[next[target],next[index]];updateSections(next);};
  const dropSection=(target:string)=>{
    const from=sectionItems.findIndex(s=>s.key===draggedSection),to=sectionItems.findIndex(s=>s.key===target);
    setDraggedSection('');
    if(from<0||to<0||from===to||sectionItems[from].group!==sectionItems[to].group)return;
    const next=[...sectionItems];const [moved]=next.splice(from,1);next.splice(to,0,moved);updateSections(next);
  };
  const pageBlocks=draft.extraSections?.[page]??[];
  const selectedBlock=pageBlocks.find(b=>b.id===blockId);
  const setPageBlocks=(blocks:CustomSiteBlock[])=>setDraft(current=>({...current,extraSections:{...current.extraSections,[page]:blocks}}));
  const moveBlock=(delta:number)=>{const i=pageBlocks.findIndex(b=>b.id===blockId),target=i+delta;if(i<0||target<0||target>=pageBlocks.length)return;const next=[...pageBlocks];[next[i],next[target]]=[next[target],next[i]];setPageBlocks(next);};
  const key=siteDraftKey(template.id,brand?.scope);
  const [mobilePane,setMobilePane]=useState<'edit'|'preview'>(startPublish||startAi?'edit':'preview');
  const [chatNotice,setChatNotice]=useState('');
  const externalNotice=useRef('');
  const pendingPreviewReply=useRef<{id:number;before:SiteDraft;draft:SiteDraft;page:string;message:string}|null>(null);
  const [chatHistory,setChatHistory]=useState<Array<{before:SiteDraft;after:SiteDraft}>>([]);
  const [aiInstruction,setAiInstruction]=useState(()=>startAi&&brief?instructionForBrief(brief):'');
  const [aiPage,setAiPage]=useState(startAi?'index.html':'');
  const [aiTarget,setAiTarget]=useState<string|null>(null);
  const [aiPrompt,setAiPrompt]=useState('');
  const [aiNeedsLogin,setAiNeedsLogin]=useState(false);
  const [aiBusy,setAiBusy]=useState(false);
  const [aiExpanded,setAiExpanded]=useState(false);
  const [translation,setTranslation]=useState(false);
  const translationFields=fields.filter(f=>f.kind==='text'&&!f.readOnly).map(f=>({key:f.key,label:f.label.slice(0,40),value:draft.pages[page]?.[f.key]??f.value})).filter(f=>f.value.trim());
  const translationBatches=siteTranslationBatches(translationFields.filter(f=>f.value.length<=800));
  const translationSkipped=translationFields.filter(f=>f.value.length>800).length;
  const alreadyPortuguese=!!html&&/<html\b[^>]*\blang=["']pt(?:-BR)?["']/i.test(html)&&!Object.keys(draft.pages[page]??{}).some(key=>key.startsWith('t'));
  const prepareTranslation=()=>{setFocusPreview(false);if(alreadyPortuguese){setChatNotice('Este modelo já está em português do Brasil. Clique nos textos para personalizá-los.');setTab('text');setMobilePane('edit');return;}setTab('text');setAiExpanded(true);setAiTarget(null);setTranslation(true);setAiNeedsLogin(false);setAiInstruction('Traduza os textos desta página para português do Brasil, sem inventar preços, fatos, avaliações ou contatos. Preserve nomes próprios e valores originais.');setAiPage(page);setProposal(null);setMobilePane('edit');};
  const aiLock=useRef(false);
  const [proposal,setProposal]=useState<{base:SiteDraft;page:string;changes:SiteTextChange[]}|null>(null);
  const propose=useServerFn(proposeSiteTextEdits);
  const handledEdit=useRef(0);
  const [editorCommand,setEditorCommand]=useState('');
  const localCommandId=useRef(-1);
  const latest=useRef({draft,page});
  latest.current={draft,page};
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const commitChatDraft=(next:SiteDraft)=>{
    const before=latest.current.draft;
    setChatHistory(history=>[...history.slice(-9),{before,after:next}]);
    setDraft(next);setChatNotice('Alteração aplicada. Confira a prévia.');setMobilePane('preview');if(externalComposer)setFocusPreview(true);
    setProposal(null);setAiInstruction('');setTranslation(false);
  };
  const undoChat=()=>{
    const last=chatHistory.at(-1);
    if (!last || last.after!==draft) return 'Não há uma edição do chat para desfazer sem afetar alterações feitas depois.';
    // Reuse the exact previous snapshot; manual changes are never overwritten.
    setDraft(last.before);setChatHistory(h=>h.slice(0,-1));setProposal(null);
    setChatNotice('Última edição do chat desfeita.');setMobilePane('preview');if(externalComposer)setFocusPreview(true);
    return 'Última edição do chat desfeita.';
  };
  const runEditorCommand=(request:SiteChatEditRequest,notifyParent=false):boolean=>{
    const command=request.command;
    if (command.kind!=='undo'&&(!html||loadedPage.current!==template.id+'/'+page)&&!loadFailed) return false;
    let message:string;
    let changedDraft:SiteDraft|undefined;
    if(loadFailed&&command.kind!=='undo')message='A página não carregou. Clique em Tentar novamente antes de editar.';
    else if (command.kind==='undo') {
      if(chatHistory.at(-1)?.after===draft){changedDraft=chatHistory.at(-1)!.before;message=undoChat();}
      else message=undoChat();
      if(externalComposer)setFocusPreview(true);
    }
    else if(command.kind==='logo'){
      setTab('brand');setMobilePane('edit');setFocusPreview(false);
      message='Abra Enviar logo na aba Identidade para escolher seu arquivo. Se você estiver editando uma marca, também poderá usar o logo salvo.';
    }
    else if(freeLayout&&command.kind==='image'){
      const chosen=pageBlocks.find(b=>b.id===blockId)||pageBlocks.find(b=>b.design?.image)||pageBlocks[0];
      if(chosen){setBlockId(chosen.id);setTab('blocks');setMobilePane('edit');setFocusPreview(false);message='Escolha a imagem do bloco e salve a seção para conferir a prévia.';}
      else message='Adicione um bloco antes de inserir sua imagem.';
    }
    else if(freeLayout&&command.kind==='ai'){
      const chosen=pageBlocks.find(b=>b.id===blockId)||pageBlocks.find(b=>b.enabled);
      if(command.translate)message='A composição foi criada em português. Você pode editar o texto de cada bloco.';
      else if(chosen){setBlockId(chosen.id);setBlockInstruction({id:request.id,text:command.instruction,block:chosen.id});setTab('blocks');setMobilePane('edit');setFocusPreview(false);message='Preparei a sugestão para o bloco '+chosen.title+'. Revise e confirme em Melhorar esta seção com IA.';}
      else message='Adicione um bloco para editar seus textos com IA.';
    }
    else if(command.kind==='image'){
      const images=fields.filter(f=>f.kind==='image');
      const norm=(value:string)=>value.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
      const target=norm(command.target);
      const matching=target?images.filter(f=>norm(f.label+' '+f.value).includes(target)):images;
      const position=/^(?:numero\s*)?(\d+)$/.exec(target);
      const chosen=!target?images.find(f=>f.key===selected)??(images.length===1?images[0]:undefined)
        :/^(principal|banner|hero|primeira|inicial)$/.test(target)?images[0]
        :position?images[Number(position[1])-1]:matching.length===1?matching[0]:undefined;
      setTab('image');setQuery('');setSelected(chosen?.key??'');setAppearanceKey('');setMobilePane('edit');setFocusPreview(false);
      message=images.length?(chosen?'Imagem selecionada. Clique em Trocar imagem para enviar a foto.':'Escolha a imagem na prévia ou na lista e clique em Trocar imagem.'):'Esta página não tem imagens editáveis. Selecione outra página.';
    }
    else if (command.kind==='ai') {
      if (!html||!fields.some(f=>f.kind==='text')) message='A página não está pronta para a edição com IA. Tente novamente.';
      else if (aiLock.current) message='Aguarde a proposta de IA atual antes de iniciar outra.';
      else if(command.translate){prepareTranslation();message=alreadyPortuguese?'O modelo já está em português do Brasil. Você pode personalizar os textos.':'Preparei a tradução da página atual. Confira o consumo estimado e confirme; você poderá revisar antes de aplicar.';}
      else {setTab('text');setFocusPreview(false);setAiExpanded(true);setTranslation(false);setAiTarget(null);setAiInstruction(command.instruction);setAiPage(page);setProposal(null);setMobilePane('edit');message='Preparei o pedido. Confirme no editor para gerar uma proposta de texto com IA; nada será aplicado sem sua revisão.';}
    } else {
      const result=applySiteChatCommand(command,draft,page,fields,nativeSections,freeLayout);
      if (result.ok) {
        changedDraft=result.draft;
        commitChatDraft(result.draft);
        if(externalComposer)setFocusPreview(true);
        if(command.kind==='title'||(command.kind==='value'&&['name','color'].includes(command.field)))scroll.current[page]=0;
        if(command.kind==='add-block'){
          setTab('blocks');setBlockId(result.draft.extraSections?.[page]?.at(-1)?.id??'');setMobilePane('edit');setFocusPreview(false);scroll.current[page]=Number.MAX_SAFE_INTEGER;
        }
      }
      message=result.message;
    }
    setChatNotice(message);
    if(notifyParent){
      externalNotice.current=message;
      if(changedDraft)pendingPreviewReply.current={id:request.id,before:draft,draft:changedDraft,page,message};
      else onEditReply?.(request.id,message);
    }
    return true;
  };
  useEffect(()=>{
    if (!autoSave||!editRequest||handledEdit.current===editRequest.id) return;
    if(runEditorCommand(editRequest,true))handledEdit.current=editRequest.id;
  },[autoSave,editRequest,html,loadFailed,draft,page,fields,onEditReply]);
  const submitEditorCommand=()=>{
    const command=parseSiteChatCommand(editorCommand);
    if(!command){setChatNotice('Experimente “mude a cor para azul”, “troque a imagem”, “coloque meu logo” ou “IA: melhore o título”.');return;}
    if(!runEditorCommand({id:localCommandId.current--,command})){setChatNotice('Aguarde a página carregar e tente novamente.');return;}
    setEditorCommand('');
  };

  useEffect(()=>{
    if ((aiInstruction||proposal)&&panel.current) panel.current.scrollTop=0;
  },[aiInstruction,proposal]);
  const generateProposal=async()=>{
    if (aiLock.current||!aiInstruction||!html) return;
    if (aiPage!==page) {setAiInstruction('');setChatNotice('A página mudou. Envie novamente seu pedido de IA para a página atual.');return;}
    const base=draft, targetPage=page;
    let budget=3600;
    const candidates=fields.filter(f=>f.kind==='text'&&!f.readOnly&&(!aiTarget||f.key===aiTarget)).slice(0,40).flatMap(f=>{
      if (budget<=0) return [];
      const value=(base.pages[page]?.[f.key]??f.value).slice(0,Math.min(160,budget));budget-=value.length;
      return [{key:f.key,label:f.label.slice(0,40),value}];
    });
    if (translation ? !translationBatches.length : !candidates.length) return;
    if(translation&&translationSkipped){setChatNotice('Alguns textos são longos demais para tradução automática. Edite-os separadamente antes de traduzir a página.');return;}
    aiLock.current=true;setAiBusy(true);setChatNotice('');setProposal(null);setAiNeedsLogin(false);
    try {
      if (personalizationBrief||customProjectId||translation) {
        const {supabase}=await import('@/lib/supabase');
        const {data}=await supabase.auth.getSession();
        if(!mounted.current)return;
        if(!data.session){setAiNeedsLogin(true);setChatNotice('Entre na sua conta antes de gerar a proposta de IA. Nenhum crédito foi consumido.');return;}
      }
      const changes:SiteTextChange[]=[];
      const batches=translation?translationBatches:[candidates];
      for(const batch of batches){
        if(!mounted.current||latest.current.draft!==base||latest.current.page!==targetPage){if(mounted.current)setChatNotice('O rascunho mudou. Nenhuma proposta foi aplicada.');return;}
        const result=await propose({data:{instruction:aiInstruction,brand:(draft.name||template.name).slice(0,120),fields:batch,...(translation?{translation:true}:{})}});
        if(!mounted.current)return;
        if(latest.current.draft!==base||latest.current.page!==targetPage){setChatNotice('O rascunho mudou durante a geração. Nenhuma proposta foi aplicada.');return;}
        if(!result.ok){setChatNotice(result.error+(changes.length?' Os lotes anteriores foram processados, mas nenhuma mudança foi aplicada.':''));return;}
        const validated=validateSiteTextChanges(result.changes,batch,translation?1200:400);
        if(!validated||(translation&&validated.length!==batch.length)){setChatNotice('A proposta ficou incompleta. Nenhuma mudança foi aplicada.');return;}
        changes.push(...validated);
      }
      setProposal({base,page:targetPage,changes});setAiInstruction('');
      setChatNotice('Revise os novos textos antes de aplicar.');
    } catch {
      if (mounted.current) setChatNotice('Não foi possível gerar a proposta. Confira sua conexão e tente novamente.');
    } finally {
      aiLock.current=false;if(mounted.current)setAiBusy(false);
    }
  };
  const applyProposal=()=>{
    if (!proposal||proposal.base!==draft||proposal.page!==page) {setProposal(null);setChatNotice('O rascunho mudou. Gere uma nova proposta.');return;}
    const entries=Object.fromEntries(proposal.changes.map(c=>[c.key,c.value]));
    commitChatDraft({...draft,pages:{...draft.pages,[page]:{...draft.pages[page],...entries}},...(translation?{translatedPages:[...new Set([...(draft.translatedPages??[]),page])]}:{})});
  };


  useEffect(()=>{
    let active=true;
    loadedPage.current='';previewSource.current='';previewHtml.current='';setLoadFailed(false);
    setHtml('');setPreview('');setError('');setUploadError('');setSelected('');setAppearanceKey('');setSectionId('');setBlockId('');setProposal(null);if(!startAi||page!=='index.html'){setAiInstruction('');setTranslation(false);}
    if(!currentSource)return;
    fetchModelFile(template.id,currentSource).then(r=>r.text()).then(raw=>{
      if(!active)return;
      getEditFields(raw);loadedPage.current=template.id+'/'+page;setHtml(raw);
    }).catch(e=>{if(active){setLoadFailed(true);setError(e instanceof Error?e.message:'Não foi possível carregar a página.');}});
    return()=>{active=false;};
  },[template.id,page,currentSource,retry]);
  useEffect(()=>{
    const source=template.id+'/'+page;
    const pending=pendingPreviewReply.current;
    if(pending&&(pending.page!==page||(pending.draft!==draft&&pending.before!==draft))){
      pendingPreviewReply.current=null;
      onEditReply?.(pending.id,'O rascunho ou a página mudou durante a atualização. Confira a prévia atual.');
    }
    if(!html||loadedPage.current!==source)return;
    const finish=(message:string)=>{
      const current=pendingPreviewReply.current;
      if(!current||current.draft!==draft||current.page!==page)return;
      pendingPreviewReply.current=null;
      onEditReply?.(current.id,message);
    };
    const render=()=>{
      try {
        const next=renderImportedSite(html,template,page,draft,window.location.origin);
        if(previewHtml.current!==next){previewReady.current=false;previewHtml.current=next;setPreview(next);}
        previewSource.current=source;
        const current=pendingPreviewReply.current;
        if(current)finish(current.message);
      }
      catch {setError('Não foi possível atualizar a prévia.');finish('O rascunho foi alterado, mas a prévia não carregou. Tente novamente antes de publicar.');}
    };
    if(previewSource.current!==source){render();return;}
    const timer=window.setTimeout(render,250);
    return()=>window.clearTimeout(timer);
  },[html,template,page,draft,onEditReply]);

  useEffect(()=>{
    const onMessage=(event:MessageEvent)=>{
      if(event.source!==iframe.current?.contentWindow || event.origin!=='null')return;
      const message=event.data;
      if(message?.type==='cl-site-scroll' && previewReady.current && typeof message.y==='number' && Number.isFinite(message.y)){scroll.current[visiblePage.current]=Math.max(0,message.y);return;}
      if(message?.type==='cl-site-page' && pages.includes(message.page)){setPage(message.page);return;}
      if(message?.type==='cl-site-section'&&nativeSections.some(s=>s.key===message.key)){setTab('blocks');setSectionId(message.key);setBlockId('');setMobilePane('edit');setFocusPreview(false);return;}
      if(message?.type==='cl-site-block'&&pageBlocks.some(b=>b.id===message.key)){setTab('blocks');setBlockId(message.key);setSectionId('');setMobilePane('edit');setFocusPreview(false);return;}
      if(message?.type==='cl-site-edit'){
        const item=fields.find(f=>f.key===message.key);
        if(item){setTab(item.kind);setQuery('');setSelected(item.key);setAppearanceKey('');setMobilePane('edit');setAiExpanded(false);setFocusPreview(false);}
      }
    };
    window.addEventListener('message',onMessage);
    return()=>window.removeEventListener('message',onMessage);
  },[fields,pages,nativeSections,pageBlocks]);
  useEffect(()=>{iframe.current?.contentWindow?.postMessage({type:'cl-site-mode',navigation:navigating},'*');},[navigating]);
  useEffect(()=>{
    if(!selected)return;
    const item=panel.current?.querySelector<HTMLElement>('[data-editor-field="'+selected+'"]');
    if (item&&panel.current) {
      const a=item.getBoundingClientRect(), b=panel.current.getBoundingClientRect();
      if (a.top<b.top+52||a.bottom>b.bottom) panel.current.scrollTop+=a.top-b.top-60;
      if(tab==='text')item.querySelector<HTMLTextAreaElement>('textarea:not([readonly])')?.focus({preventScroll:true});
    }
  },[selected,tab,query]);
  const change=(k:'name'|'color'|'font'|'logo'|'whatsapp'|'instagram'|'facebook',v:string)=>{
    setDraft(d=>({...d,[k]:v}));setNotice('');setChatNotice('');
  };
  const edit=(key:string,value:string)=>{
    setDraft(d=>({...d,pages:{...d.pages,[page]:{...d.pages[page],[key]:value}}}));setNotice('');setChatNotice('');
  };
  const resetField=(key:string)=>{
    setDraft(d=>{const entries={...d.pages[page]};delete entries[key];return {...d,pages:{...d.pages,[page]:entries}};});setNotice('');setChatNotice('');
  };
  const upload=async(file:File|(()=>Promise<File>)|undefined,target:string)=>{
    if(!file||uploadLock.current)return;
    const targetPage=page;
    uploadLock.current=true;setUploading(target);setUploadError('');setChatNotice('');
    try{
      const snapshot=latest.current.draft;
      const old=target==='logo'?snapshot.logo:snapshot.pages[targetPage]?.[target]??'';
      const limit=Math.min(550_000,2_850_000-JSON.stringify(snapshot).length+old.length);
      const resolved=typeof file==='function'?await file():file;
      if(!mounted.current)return;
      const image=await prepareSiteImage(resolved,limit,target==='logo');
      if(!mounted.current)return;
      const current=latest.current.draft;
      if(target!=='logo'&&!modelPages(template.id,current).includes(targetPage))throw new Error('A página foi excluída durante o upload. Escolha outra imagem.');
      const next=target==='logo'?{...current,logo:image}:{...current,pages:{...current.pages,[targetPage]:{...current.pages[targetPage],[target]:image}}};
      if(JSON.stringify(next).length>2_950_000)throw new Error('O rascunho atingiu o limite de imagens. Remova uma antes de tentar novamente.');
      setDraft(next);
      setNotice('Imagem preparada e atualizada no rascunho.');
    }catch(e){if(mounted.current)setUploadError(e instanceof Error?e.message:'Não foi possível abrir a foto.');}
    finally{uploadLock.current=false;if(mounted.current)setUploading('');}
  };
  const getBrandFile=async(slot:BrandProjectMediaSlot)=>{
    if(!ownerId||cloudScope==='account')throw new Error('Selecione uma marca para reutilizar os arquivos.');
    const {readBrandProjectImageFn}=await import('@/lib/branding/brand-project-media.functions');
    const data=await readBrandProjectImageFn({data:{owner:ownerId,projectId:cloudScope,slot}});
    const match=/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if(!match)throw new Error('Não foi possível acessar a foto da marca.');
    return new File([Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0))],slot+(match[1]==='image/png'?'.png':'.jpg'),{type:match[1]});
  };
  const useBrandImage=(slot:BrandProjectMediaSlot,target:string)=>{
    if(!ownerId||cloudScope==='account')return;
    void upload(()=>getBrandFile(slot),target);
  };
  const brandAssetsAvailable=!!ownerId&&cloudScope!=='account';
  const save=()=>{
    try{localStorage.setItem(key,JSON.stringify(draft));persistedDraft.current=draft;setSaveStatus('saved');setNotice('Rascunho salvo neste navegador.');setError('');return true;}
    catch{setSaveStatus('error');setError('Não há espaço para salvar neste navegador. Baixe o ZIP para preservar o trabalho.');return false;}
  };
  // Users may switch tools or refresh; preserve actual edits in every entry point, not untouched previews.
  useEffect(()=>{
    if (!shouldSave || persistedDraft.current === draft) return;
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      persistedDraft.current = draft;
      setSaveStatus('saved');
      setNotice('Rascunho salvo neste navegador.');
    } catch {
      setSaveStatus('error');
      setError('Não há espaço para salvar neste navegador. Baixe o ZIP para preservar o trabalho.');
    }
  }, [shouldSave, draft, key]);
  const saveCloud=async()=>{
    if(!ownerId||cloudLock.current)return;
    cloudLock.current=true;setCloudBusy(true);setCloudFeedback('');
    const snapshot=latest.current.draft;
    try{
      const {saveSiteDraftVersion}=await import('@/lib/templates/site-draft-vault.functions');
      const result=await saveSiteDraftVersion({data:{owner:ownerId,scope:cloudScope,record:{templateId:template.id,draft:snapshot as import('@/lib/templates/site-draft-vault').SiteDraftVaultRecord['draft'],...(customProjectId?{customProject:{id:customProjectId,brief:brief||snapshot.name||template.name}}:{})}}});
      if(mounted.current)setCloudFeedback('Versão guardada na nuvem às '+new Date(result.version.savedAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.'+(latest.current.draft!==snapshot?' Existem edições locais mais recentes.':''));
    }catch(e){if(mounted.current){setCloudFeedback('');setError(e instanceof Error?e.message:'Não foi possível salvar na nuvem.');}}
    finally{cloudLock.current=false;if(mounted.current)setCloudBusy(false);}
  };
  const reset=()=>{
    if((customProjectId&&!freeLayout&&!fields.length)||!window.confirm('Restaurar o modelo? As edições atuais serão substituídas.'))return;
    setChatNotice('');setPage('index.html');setDraft(freeLayout?openedDraft.current:customProjectId&&brief&&fields.length?seedCustomSiteDraft(brief,brand,fields):initialSiteDraft(brand));setNotice(shouldSave?'Modelo restaurado.':'Modelo restaurado. Salve para substituir o rascunho anterior.');setError('');setProposal(null);setAiInstruction('');
  };
  const exportSite=async()=>{
    setError('');setDownload('Preparando arquivos…');
    try{
      const entries=await buildImportedSiteZip(template,draft,(done,total)=>setDownload(`Preparando ${done}/${total} arquivos…`));
      downloadZipArchive(entries,template.id+'-personalizado.zip');
      setNotice('ZIP pronto. Extraia todos os arquivos na sua hospedagem.');
    }catch(e){setError(e instanceof Error?e.message:'Erro ao baixar o site. Tente novamente.');}
    finally{setDownload('');}
  };

  return <div className={autoSave ? "site-chat-editor flex min-h-0 flex-1 flex-col overflow-hidden" : "flex min-h-0 flex-1 flex-col overflow-hidden"} data-external-composer={externalComposer}>
    <div className="site-chat-editor-toolbar flex flex-wrap items-center gap-2 border-b border-white/10 p-3">
      <select aria-label="Página do site" className={field+' max-w-[180px]'} value={page} onChange={e=>setPage(e.target.value)}>
        {pages.map(p=><option key={p} value={p}>{labelForPage(p)}</option>)}
      </select>
      <button type="button" className={secondary} onClick={()=>{setTab('pages');setMobilePane('edit');setFocusPreview(false);}} title="Gerenciar páginas"><Plus size={15}/> Páginas</button>
      <div role="group" aria-label="Interação com o site" className="flex gap-1 rounded-lg bg-white/5 p-0.5">
        <button type="button" className={secondary+(!navigating?' bg-white !text-black':'')} aria-label="Editar na prévia" aria-pressed={!navigating} onClick={()=>{setNavigating(false);setMobilePane('preview');if(externalComposer)setFocusPreview(true);}} title="Clique nos elementos para editá-los">Editar</button>
        <button type="button" className={secondary+(navigating?' bg-white !text-black':'')} aria-label="Navegar no site" aria-pressed={navigating} onClick={()=>{setNavigating(true);setMobilePane('preview');if(externalComposer)setFocusPreview(true);}} title="Teste a navegação sem alterar o site">Navegar</button>
      </div>
      <div className="site-chat-device-controls flex gap-1">
        <button aria-label="Prévia desktop" aria-pressed={!mobile} className={secondary+(!mobile?' bg-white/15':'')} onClick={()=>setMobile(false)}><Monitor size={15}/></button>
        <button aria-label="Prévia celular" aria-pressed={mobile} className={secondary+(mobile?' bg-white/15':'')} onClick={()=>setMobile(true)}><Smartphone size={15}/></button>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {externalComposer&&<span className={'site-compact-save-status text-xs '+(saveStatus==='error'?'text-red-300':saveStatus==='saved'?'text-emerald-300':'text-zinc-400')} aria-live="polite">{saveStatus==='saved'?'Salvo localmente':saveStatus==='error'?'Falha ao salvar':'Rascunho local'}</span>}
        <button type="button" className={secondary} disabled={!canUndo} aria-label="Desfazer última alteração" title="Desfazer última alteração" onClick={()=>{undo();setProposal(null);setNotice('Última alteração desfeita.');setChatNotice('');}}><Undo2 size={15}/></button>
        <button type="button" className={secondary} disabled={!canRedo} aria-label="Refazer alteração" title="Refazer alteração" onClick={()=>{redo();setProposal(null);setNotice('Alteração refeita.');setChatNotice('');}}><Redo2 size={15}/></button>
        <button type="button" className={secondary+' site-inspector-toggle '+(externalComposer?'':'hidden md:inline-flex')} title={focusPreview?'Abrir ferramentas de edição':'Ampliar prévia'} aria-label={focusPreview?'Abrir ferramentas de edição':'Ampliar prévia'} aria-expanded={!focusPreview} onClick={()=>{setMobilePane(focusPreview?'edit':'preview');setFocusPreview(v=>!v);}}>{focusPreview?<PanelLeft size={15}/>:<Maximize2 size={15}/>}<span>{focusPreview?'Ferramentas':'Ampliar prévia'}</span></button>
        <details className="relative">
          <summary className={secondary+' cursor-pointer list-none min-h-9'}>Mais opções</summary>
          <div className="absolute right-0 z-30 mt-2 flex min-w-48 flex-col gap-1 rounded-xl border border-white/15 bg-[#17171a] p-2 shadow-xl">
        {<button type="button" className={secondary} disabled={!chatHistory.length||chatHistory.at(-1)?.after!==draft} aria-label="Desfazer edição do chat" title="Desfazer apenas a última edição do chat" onClick={()=>setChatNotice(undoChat())}><Undo2 size={15}/><span>Desfazer chat</span></button>}
        <button type="button" className={secondary} onClick={save} aria-label="Salvar rascunho"><Save size={15}/><span>Salvar rascunho</span></button>
        {ownerId&&<button type="button" disabled={cloudBusy} className={secondary} onClick={()=>void saveCloud()}>{cloudBusy?'Salvando na nuvem…':'Salvar na nuvem'}</button>}
        <button type="button" disabled={!!download||!html||!!uploading} className={secondary} onClick={exportSite} aria-label={download||"Baixar site"} title="Baixar site">{download?<Loader2 size={15} className="animate-spin"/>:<Download size={15}/>} <span>{download||'Baixar site'}</span></button>
          </div>
        </details>
        <button type="button" className="site-publish-primary inline-flex items-center justify-center gap-2 rounded-lg bg-[#d82b43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#bf2439] disabled:cursor-not-allowed disabled:opacity-50" aria-label="Publicar site" disabled={!!uploading} onClick={()=>{setTab('publish');setPublishOpened(true);setMobilePane('edit');setFocusPreview(false);}}><Globe2 size={15}/> Publicar site</button>
      </div>
    </div>
    {!externalComposer&&<div className="site-editor-save-strip flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#141417] px-3 py-2 text-xs">
      <span className="text-zinc-300">{navigating?'Modo de navegação: teste os links do modelo.':'Modo de edição: clique em um texto, foto ou seção do site.'}</span>
      <span className={saveStatus==='error'?'text-red-300':saveStatus==='saved'?'text-emerald-300':'text-zinc-400'}>{saveStatus==='saved'?'Salvo neste dispositivo':saveStatus==='error'?'Falha ao salvar · baixe o ZIP':'Salvamento automático local'}</span>
    </div>}
    {uploading&&<p role="status" className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-xs text-zinc-300"><Loader2 size={14} className="animate-spin motion-reduce:animate-none"/> Preparando imagem… Aguarde para publicar ou baixar o site.</p>}
    {uploadError&&<div role="alert" className="flex items-center justify-between gap-2 bg-red-950/50 px-3 py-2 text-xs text-red-200"><span>{uploadError}</span><button type="button" className="min-h-9 shrink-0 rounded-lg px-2 hover:bg-white/10" onClick={()=>setUploadError('')}>Fechar aviso</button></div>}
    {cloudFeedback&&<p role="status" className="px-3 py-2 text-xs text-emerald-300">{cloudFeedback}</p>}
    {<div className={"site-chat-mobile-panes flex gap-1 border-b border-white/10 px-2 py-1 md:!hidden "+(externalComposer?"!hidden":"")} role="group" aria-label="Modo do editor">
      <button type="button" className={'min-h-11 flex-1 rounded-lg text-sm font-semibold '+(mobilePane==='edit'?'bg-white text-black':'text-zinc-300')} aria-pressed={mobilePane==='edit'} onClick={()=>{setMobilePane('edit');setFocusPreview(false);if(!aiInstruction&&!proposal)setChatNotice('');}}>Editar</button>
      <button type="button" className={'min-h-11 flex-1 rounded-lg text-sm font-semibold '+(mobilePane==='preview'?'bg-white text-black':'text-zinc-300')} aria-pressed={mobilePane==='preview'} onClick={()=>setMobilePane('preview')}>Prévia</button>
    </div>}
    {(error||(allowAi&&chatNotice&&(!externalComposer||chatNotice!==externalNotice.current))||(notice&&(!externalComposer||notice!=='Rascunho salvo neste navegador.')))&&<div role={error?'alert':'status'} className={'site-chat-feedback px-3 py-2 text-xs '+(error?'bg-red-500/10 text-red-200':allowAi&&chatNotice?'text-zinc-300':'bg-emerald-500/10 text-emerald-200')}>{error||(allowAi&&chatNotice&&(!externalComposer||chatNotice!==externalNotice.current)?chatNotice:notice)}{!error&&allowAi&&chatNotice&&notice==='Rascunho salvo neste navegador.'&&<span className="ml-1 text-emerald-300">· Salvo neste navegador</span>}</div>}
    <div className={`grid min-h-0 flex-1 grid-rows-1 overflow-hidden ${focusPreview?'md:grid-cols-1':'md:grid-cols-[minmax(245px,27%)_minmax(0,1fr)] xl:grid-cols-[minmax(270px,23%)_minmax(0,1fr)]'} site-chat-editor-grid`} data-mobile-pane={mobilePane} data-focus-preview={focusPreview} data-preview-device={mobile?'mobile':'desktop'}>
      <div ref={panel} role="region" aria-label="Ferramentas do site" className={`site-chat-controls order-2 min-h-0 overflow-y-auto border-t border-white/10 p-3 md:order-1 md:border-r md:border-t-0 ${mobilePane==='preview'?'max-md:hidden':''} ${focusPreview?'md:hidden':''}`}>
        {externalComposer&&<div className="site-inspector-heading"><strong>Ferramentas</strong><button type="button" aria-label="Fechar ferramentas e ampliar prévia" title="Voltar à prévia" onClick={()=>{setFocusPreview(true);setMobilePane('preview');}}><X size={17}/></button></div>}
        {!externalComposer && <form aria-label="Assistente do site" className="mb-3 space-y-2 rounded-xl border border-white/15 bg-[#19191c] p-3" onSubmit={e=>{e.preventDefault();submitEditorCommand();}}>
          <label htmlFor="site-editor-command" className="block text-sm font-semibold">Assistente do site</label>
          <textarea id="site-editor-command" rows={2} maxLength={1200} value={editorCommand} onChange={e=>setEditorCommand(e.target.value)} className={field} placeholder="Ex.: mude a cor para azul"/>
          <div className="flex flex-wrap gap-1">
            {[['Trocar logo','coloque meu logo'],['Trocar foto','troque a imagem'],['Português','traduza para português']].map(([label,command])=><button key={label} type="button" className="rounded-md border border-white/15 px-2 py-1.5 text-xs text-zinc-300 hover:bg-white/10" onClick={()=>setEditorCommand(command)}>{label}</button>)}
          </div>
          <button type="submit" disabled={!editorCommand.trim()||aiBusy} className="min-h-10 w-full rounded-lg bg-white px-3 text-xs font-semibold text-black disabled:opacity-40">Aplicar pedido</button>
        </form>}
        <div role="group" aria-label="Ferramentas de edição" className="mb-3 grid grid-cols-2 gap-1.5 border-b border-white/10 bg-[#101012] pb-3">
          {(freeLayout?tabs.filter(([id])=>id!=='text'&&id!=='image'):tabs).map(([id,label])=><button type="button" key={id} disabled={id==='publish'&&!!uploading} onClick={()=>{setTab(id);setNavigating(false);setFocusPreview(false);if(id==='publish')setPublishOpened(true);setSelected('');setAppearanceKey('');setQuery('');}} aria-pressed={tab===id} className={'rounded-md px-2.5 py-2 text-xs disabled:opacity-50 disabled:cursor-not-allowed '+(tab===id?'bg-white text-black':'bg-white/5 text-zinc-300 hover:bg-white/10')}>{label}</button>)}
        </div>
        {tab==='text'&&!aiInstruction&&!proposal&&<div className="mb-3 flex flex-wrap gap-2"><button className={secondary+' flex-1'} type="button" onClick={()=>setAiExpanded(v=>!v)}>{aiExpanded?'Fechar IA':'Editar com IA'}</button><button className={secondary+' flex-1'} type="button" disabled={!html||aiBusy} onClick={prepareTranslation}>{alreadyPortuguese?'Modelo em português':'Traduzir para português'}</button></div>}
        {tab==='text'&&aiExpanded&&!aiInstruction&&!proposal&&<section className="mb-3 space-y-2 rounded-xl border border-white/15 bg-white/[0.04] p-3" aria-label="Assistente de edição do site">
          <p className="text-sm font-semibold">Editar textos com IA</p>
          <p className="text-xs text-zinc-400">Escolha um texto na prévia para editar só ele, ou peça uma melhoria nos textos da página. A estrutura não será alterada.</p>
          <label className="block space-y-1 text-xs text-zinc-300"><span>O que deseja mudar?</span><textarea rows={2} maxLength={1200} className={field} value={aiPrompt} onChange={e=>setAiPrompt(e.target.value)} placeholder="Ex.: deixe o título mais direto e acolhedor"/></label>
          <button type="button" disabled={!html||aiBusy||!aiPrompt.trim()} className={secondary+' min-h-11 w-full'} onClick={()=>{setTranslation(false);setAiNeedsLogin(false);setAiTarget(fields.some(f=>f.kind==='text'&&f.key===selected)?selected:null);setAiInstruction(aiPrompt.trim());setAiPage(page);setAiPrompt('');}}>Preparar sugestão {fields.some(f=>f.kind==='text'&&f.key===selected)?'deste texto':'da página'}</button>
        </section>}
        {allowAi&&aiInstruction&&<section aria-label="Confirmar proposta de IA" className="mb-3 space-y-2 rounded-xl border border-white/20 p-3">
          <p className="text-sm font-semibold">Gerar sugestão de textos</p><p className="text-xs text-zinc-300 break-words">{aiInstruction}</p>
          <p className="text-xs text-zinc-400">{translation?<>Tradução de {translationFields.length} textos editáveis em {translationBatches.length} lotes (reserva de até {(2400*translationBatches.length).toLocaleString('pt-BR')} tokens de chat, consumo conforme uso). Elementos dinâmicos, códigos e outras páginas não são traduzidos automaticamente. {translationSkipped>0&&'Há textos longos que precisam ser editados separadamente.'}</>:<>Reserva até 2.400 tokens de chat, com consumo conforme uso. {aiTarget?'Somente o texto selecionado':'Até 40 trechos'} de {pageLabel(aiPage)} {aiTarget?'será enviado':'serão enviados'} à IA.</>} Nada será aplicado automaticamente.</p>
          {aiNeedsLogin&&<a className={secondary+' min-h-11'} href={'/login?modelo='+encodeURIComponent(template.id)+(customProjectId?'&projeto='+encodeURIComponent(customProjectId):'')+'&etapa=ia'} onClick={e=>{if(!save()){e.preventDefault();return;}try{sessionStorage.setItem('clauthor:site-ai-brief:'+template.id,brief||'');}catch{/* draft remains saved */}}}>Entrar para usar IA</a>}
          <div className="flex flex-wrap gap-2"><button type="button" disabled={aiBusy||aiNeedsLogin||(translation&&(!translationBatches.length||translationSkipped>0))} onClick={generateProposal} className="rounded-lg bg-[#b91f36] px-3 py-2 text-sm font-semibold disabled:opacity-50">{aiBusy?'Gerando…':'Gerar proposta'}</button><button type="button" disabled={aiBusy} onClick={()=>setAiInstruction('')} className={secondary}>Cancelar</button></div>
        </section>}
        {brief && !freeLayout && <div className="mb-3 space-y-2 rounded-xl border border-white/15 p-3 text-xs text-zinc-300">
          <p className="font-semibold text-white">{customProjectId?'Seu site personalizado':'Personalize para seu negócio'}</p>
          <p className="break-words">{brief}</p><p>{customProjectId?'Estrutura criada a partir da sua descrição. Edite os textos, nome e imagens; publique apenas após revisar.':'Revise o conteúdo e as imagens antes de publicar.'}</p>
          {allowAi && !aiInstruction && !proposal && <button type="button" disabled={aiBusy || !html} onClick={()=>{setTranslation(false);setAiNeedsLogin(false);setAiTarget(null);setAiInstruction(instructionForBrief(brief));setAiPage(page);setMobilePane('edit');setProposal(null);}} className="min-h-11 w-full rounded-lg border border-white/20 px-3 font-semibold text-white hover:bg-white/10">Preparar textos com IA (opcional)</button>}
        </div>}
        {allowAi&&proposal&&<section aria-label="Revisar alterações de IA" className="mb-3 space-y-3 rounded-xl border border-white/20 p-3">
          <p className="text-sm font-semibold">Revisar proposta</p>
          {proposal.changes.map(c=><div key={c.key} className="break-words border-b border-white/10 pb-2 text-xs"><p className="text-zinc-400 line-through">{proposal.base.pages[proposal.page]?.[c.key]??fields.find(f=>f.key===c.key)?.value}</p><p className="mt-1 text-white">{c.value}</p></div>)}
          <div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg bg-[#b91f36] px-3 py-2 text-sm font-semibold" onClick={applyProposal}>Aplicar alterações</button><button type="button" className={secondary} onClick={()=>setProposal(null)}>Descartar</button></div>
        </section>}
        {tab==='blocks'&&<div className="space-y-3">
          {sectionItems.length>0&&<section className="space-y-2"><h3 className="text-sm font-semibold">Seções do modelo</h3><p className="text-xs text-zinc-400">Clique para editar o fundo e o espaçamento. Arraste pelo nome ou use as setas para reorganizar seções vizinhas.</p>{sectionItems.map((item,i)=><div key={item.key} className={'flex items-center gap-1 rounded-lg border p-2 '+(draggedSection===item.key?'border-blue-400 opacity-70':'border-white/10')} onDragOver={e=>{if(draggedSection&&sectionItems.find(x=>x.key===draggedSection)?.group===item.group)e.preventDefault();}} onDrop={e=>{e.preventDefault();dropSection(item.key);}}><button type="button" draggable onDragStart={e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',item.key);setDraggedSection(item.key);}} onDragEnd={()=>setDraggedSection('')} aria-pressed={sectionId===item.key} className="min-w-0 flex-1 break-words text-left text-xs underline-offset-2 hover:underline" onClick={()=>{setSectionId(sectionId===item.key?'':item.key);setBlockId('');}}>{item.label}{item.hidden?' · Oculta':''}</button><button type="button" className={secondary} disabled={sectionItems[i-1]?.group!==item.group} onClick={()=>moveSection(i,-1)} aria-label={'Subir '+item.label}><ArrowUp size={14}/></button><button type="button" className={secondary} disabled={sectionItems[i+1]?.group!==item.group} onClick={()=>moveSection(i,1)} aria-label={'Descer '+item.label}><ArrowDown size={14}/></button><button type="button" className={secondary} onClick={()=>updateSections(sectionItems.map(x=>x.key===item.key?{...x,hidden:!x.hidden}:x))} aria-label={(item.hidden?'Mostrar ':'Ocultar ')+item.label}>{item.hidden?<EyeOff size={14}/>:<Eye size={14}/>}</button></div>)}<button className={secondary} onClick={()=>setDraft(current=>({...current,sections:{...current.sections,[page]:[]}}))}>Restaurar ordem e visibilidade</button>{sectionId&&sectionItems.some(x=>x.key===sectionId)&&appearance(sectionId,'section')}</section>}
          <div><h3 className="text-sm font-semibold">{freeLayout?"Edite seu site":"Blocos personalizados"}</h3><p className="text-xs text-zinc-400">{freeLayout?"Clique em um bloco na prévia ou escolha na lista abaixo. Edite textos, imagens e composição; depois salve a seção.":"Adicione novas seções à página atual, antes do rodapé. Edite manualmente ou peça sugestões de IA."}</p></div>
          <AddSiteBlock disabled={pageBlocks.length>=20} onAdd={block=>{setPageBlocks([...pageBlocks,freeLayout?{...block,design:{layout:'center',tone:'light'},ctaLabel:''}:block]);setBlockId(block.id);setSectionId('');}}/>
          {pageBlocks.length>0&&<label className="block text-xs text-white/70">Bloco da página<select className={field} value={blockId} onChange={e=>{setBlockId(e.target.value);setSectionId('');}}><option value="">Selecionar bloco</option>{pageBlocks.map(b=><option key={b.id} value={b.id}>{b.title||b.label}{b.enabled?'':' · Oculto'}</option>)}</select></label>}
          {selectedBlock&&<>
            <div className="flex flex-wrap gap-2"><button type="button" className={secondary} disabled={pageBlocks.indexOf(selectedBlock)===0} onClick={()=>moveBlock(-1)}>↑ Subir</button><button type="button" className={secondary} disabled={pageBlocks.indexOf(selectedBlock)===pageBlocks.length-1} onClick={()=>moveBlock(1)}>↓ Descer</button><button type="button" className={secondary+' text-red-300'} onClick={()=>{if(window.confirm('Excluir este bloco?')){setPageBlocks(pageBlocks.filter(b=>b.id!==selectedBlock.id));setBlockId('');}}}>Excluir bloco</button></div>
            <WebsiteBlockEditor key={page+':'+selectedBlock.id+':'+JSON.stringify(selectedBlock)} block={selectedBlock} brandImages={brandAssetsAvailable?(['product','location','logo'] as const).map(slot=>({label:BRAND_PROJECT_MEDIA_LABELS[slot],load:()=>getBrandFile(slot)})):undefined} requestedInstruction={blockInstruction?.block===selectedBlock.id?blockInstruction:undefined} imageBudget={Math.min(450_000,2_900_000-JSON.stringify(draft).length+(selectedBlock.design?.image?.length??0))} brandName={draft.name||template.name} busy={false} onSave={async b=>{const parsed=customSiteBlockSchema.parse(b);const next=pageBlocks.map(x=>x.id===parsed.id?parsed:x);if(JSON.stringify({...draft,extraSections:{...draft.extraSections,[page]:next}}).length>2_950_000)throw new Error('O site atingiu o limite de dados. Remova outra imagem antes de salvar.');setPageBlocks(next);setNotice('Bloco atualizado. Confira a prévia.');}} onClose={()=>setBlockId('')}/>
          </>}
        </div>}
        {tab==='brand'&&<div className="space-y-4">
          <label className="block space-y-1 text-xs text-zinc-300"><span>Nome da marca</span><input className={field} maxLength={120} value={draft.name} placeholder={template.name} onChange={e=>change('name',e.target.value)}/></label>
          <div className="space-y-1 text-xs text-zinc-300"><label className="flex items-center justify-between gap-2">Cor principal<input type="color" value={draft.color||'#e5484d'} onChange={e=>change('color',e.target.value)} className="h-9 w-16 cursor-pointer rounded-lg bg-transparent"/></label><button onClick={()=>change('color','')} className={secondary}>Cor original</button>{draft.color&&<span className="ml-2">{draft.color}</span>}<div className="flex flex-wrap gap-2">{['#2563eb','#15803d','#e5484d','#7c3aed','#ea580c','#171717','#b8860b'].map(color=><button type="button" key={color} aria-label={'Usar cor '+color} aria-pressed={draft.color===color} onClick={()=>change('color',color)} className={'rounded-full border '+(draft.color===color?'ring-2 ring-white ring-offset-2 ring-offset-[#101012]':'border-white/20')} style={{background:color,width:35,minHeight:35}}/>)}</div></div>
          <label className="block space-y-1 text-xs text-zinc-300"><span>Tipografia</span><select className={field} value={draft.font} onChange={e=>change('font',e.target.value)}>{SITE_FONTS.map(f=><option key={f}>{f}</option>)}</select></label>
          <div className="space-y-2">
            <span className="block text-xs text-zinc-300">Logo</span>
            {draft.logo&&<img src={draft.logo} alt="Logo atual" className="h-14 max-w-full rounded-lg bg-zinc-700/50 object-contain p-2"/>}
            <label className={secondary+' cursor-pointer'}><ImagePlus size={14}/> Enviar logo<input type="file" className="sr-only" accept="image/*" disabled={!!uploading} onChange={e=>{const file=e.target.files?.[0];e.target.value='';void upload(file,'logo');}}/></label>
            {brandAssetsAvailable&&<button type="button" disabled={!!uploading} className={secondary+' ml-2'} onClick={()=>useBrandImage('logo','logo')}>Usar logo salvo da marca</button>}{uploading==='logo'&&<p role="status" className="text-xs">Preparando logo…</p>}{draft.logo&&<button className={secondary+' ml-2'} onClick={()=>change('logo','')}>Remover</button>}
          </div>
          <button className={secondary} disabled={!!uploading||!!customProjectId&&!html} onClick={reset}>{freeLayout?'Restaurar versão aberta':customProjectId?'Restaurar rascunho inicial':'Restaurar modelo'}</button>
        </div>}
        {(tab==='text'||tab==='image')&&<div className="space-y-3">
          <p className="text-xs text-zinc-400">{tab==='image'?'Clique na foto da prévia ou escolha abaixo. Fotos de até 20 MB são compactadas automaticamente.':'Clique no texto da prévia ou procure abaixo. As alterações aparecem automaticamente.'}</p>
          {tab==='image'&&!fields.some(f=>f.kind==='image')&&<p className="text-xs text-zinc-400">Nenhuma imagem editável nesta página. Escolha outra página.</p>}
          <input type="search" className={field} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tab==='text'?'Buscar texto…':'Buscar imagem…'} aria-label="Buscar elemento"/>
          {fields.filter(f=>f.kind===tab&&(f.label+' '+f.value+' '+(draft.pages[page]?.[f.key]||'')).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(b.key===selected)-Number(a.key===selected)).map(f=>{
            const edited=draft.pages[page]?.[f.key];
            return <div key={f.key} data-editor-field={f.key} className={'rounded-xl border p-2 '+(selected===f.key?'border-[#e5484d]':'border-white/10')}>
              {f.kind==='text'?<label className="block space-y-1"><span className="block truncate text-[11px] text-zinc-400">{f.readOnly?'Conteúdo calculado pelo modelo':f.value}</span><textarea aria-label={'Editar '+f.value.slice(0,80)} rows={Math.min(4,Math.max(1,Math.ceil(f.value.length/35)))} maxLength={4000} className={field+' resize-y'} readOnly={f.readOnly} value={edited??f.value} onChange={e=>edit(f.key,e.target.value)}/></label>:
                <div className="flex items-center gap-2"><img src={edited||(f.value.startsWith('data:')?f.value:'/site-models/'+template.id+'/'+f.value)} alt={f.label} className="h-20 w-24 rounded object-cover"/><label className="min-w-0 flex-1 cursor-pointer text-xs text-zinc-300"><span className="block truncate">{f.label}</span><span className="mt-1 inline-flex min-h-11 items-center rounded-md bg-white px-3 py-2 font-semibold text-black">{uploading===f.key?'Preparando…':'Trocar imagem'}</span><input type="file" aria-label={'Trocar imagem '+f.label} className="sr-only" accept="image/*" disabled={!!uploading} onChange={e=>{const file=e.target.files?.[0];e.target.value='';void upload(file,f.key);}}/></label></div>}
              {!f.readOnly&&<button type="button" aria-expanded={appearanceKey===f.key} onClick={()=>{setSelected(f.key);setAppearanceKey(appearanceKey===f.key?'':f.key);setAiExpanded(false);}} className="mt-2 rounded-md border border-white/15 px-2 py-1.5 text-xs text-zinc-200">{appearanceKey===f.key?'Fechar aparência':'Editar aparência'}</button>}
              {!f.readOnly&&selected===f.key&&<>
                {f.kind==='image'&&brandAssetsAvailable&&<div className="mt-2 space-y-2"><p className="text-xs text-zinc-400">Usar arquivo da minha marca</p><div className="flex flex-wrap gap-1">{(['product','location','logo'] as const).map(slot=><button key={slot} type="button" disabled={!!uploading} className={secondary} onClick={()=>useBrandImage(slot,f.key)}>{BRAND_PROJECT_MEDIA_LABELS[slot]}</button>)}</div></div>}
                {appearanceKey===f.key&&appearance(f.key,f.kind)}
              </>}
              {edited!==undefined&&<button className="mt-1 text-[11px] text-zinc-400 underline" onClick={()=>resetField(f.key)}>Restaurar original</button>}
            </div>;
          })}
        </div>}
        {tab==='pages'&&<div className="space-y-4">
          <section className="space-y-2"><h3 className="text-sm font-semibold">Páginas do site</h3>
            {pages.map(p=><div key={p} className={'flex items-center gap-2 rounded-lg border p-2 '+(p===page?'border-white/50':'border-white/10')}><button type="button" className="min-w-0 flex-1 text-left text-sm" aria-current={p===page?'page':undefined} onClick={()=>setPage(p)}>{labelForPage(p)}</button>{draft.addedPages?.some(x=>x.path===p)&&<button type="button" className={secondary+' text-red-300'} onClick={()=>{if(window.confirm('Excluir esta página?')){setDraft(d=>removeAddedSitePage(d,p));if(p===page)setPage('index.html');}}}>Excluir</button>}</div>)}
            <label className="block space-y-1 text-xs text-zinc-300">Nome da nova página<input className={field} maxLength={60} value={newPageName} onChange={e=>setNewPageName(e.target.value)} placeholder="Ex.: Nossos serviços"/></label>
            <button type="button" className={secondary+' min-h-11 w-full'} disabled={!newPageName.trim()||!currentSource||(draft.addedPages?.length??0)>=12} onClick={addPage}><Plus size={15}/> Duplicar página atual</button>
            <p className="text-xs text-zinc-400">Cria uma cópia independente de {labelForPage(page)} e adiciona um link ao menu Mais páginas. As páginas originais do modelo são preservadas.</p>
          </section>
          <section className="space-y-2 border-t border-white/10 pt-3"><h3 className="text-sm font-semibold">Google e compartilhamento · {labelForPage(page)}</h3>
            <label className="block space-y-1 text-xs text-zinc-300">Título da página ({draft.seo?.[page]?.title.length??0}/70)<input className={field} maxLength={70} value={draft.seo?.[page]?.title??''} placeholder={draft.name||template.name} onChange={e=>{const title=e.target.value;setDraft(d=>({...d,seo:{...d.seo,[page]:{description:d.seo?.[page]?.description??'',title}}}));}}/></label>
            <label className="block space-y-1 text-xs text-zinc-300">Descrição ({draft.seo?.[page]?.description.length??0}/160)<textarea className={field} rows={3} maxLength={160} value={draft.seo?.[page]?.description??''} placeholder="Explique em poucas palavras o que sua empresa oferece." onChange={e=>{const description=e.target.value;setDraft(d=>({...d,seo:{...d.seo,[page]:{title:d.seo?.[page]?.title??'',description}}}));}}/></label>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3"><p className="text-xs text-zinc-400">Prévia do resultado de busca</p><p className="mt-1 text-sm font-semibold text-blue-300 break-words">{draft.seo?.[page]?.title||draft.name||template.name}</p><p className="mt-1 break-words text-xs text-zinc-300">{draft.seo?.[page]?.description||'Adicione uma descrição para esta página.'}</p></div>
          </section>
        </div>}
        {tab==='contact'&&<div className="space-y-3">
          <p className="text-xs text-zinc-400">Adiciona links de contato em todas as páginas do site. Use o número com código do país e URLs completas.</p>
          {([['whatsapp','WhatsApp','5511999999999'],['instagram','Instagram','https://instagram.com/suamarca'],['facebook','Facebook','https://facebook.com/suamarca']] as const).map(([k,label,placeholder])=><label key={k} className="block space-y-1 text-xs text-zinc-300"><span>{label}</span><input className={field} type={k==='whatsapp'?'tel':'url'} maxLength={k==='whatsapp'?25:200} value={draft[k]} placeholder={placeholder} onChange={e=>change(k,e.target.value)}/>{draft[k]&&!siteContactLinks(draft).some(c=>c.label===label)&&<span className="text-amber-300">Confira o contato.</span>}</label>)}
          <label className="block space-y-1 text-xs text-zinc-300">Mensagem inicial do WhatsApp<textarea className={field} rows={2} maxLength={200} value={draft.whatsappMessage??''} placeholder="Olá! Gostaria de saber mais sobre os serviços." onChange={e=>{const whatsappMessage=e.target.value;setDraft(d=>({...d,whatsappMessage}));}}/></label>
          <label className="flex min-h-11 items-center gap-2 rounded-lg border border-white/15 p-2 text-xs"><input type="checkbox" checked={draft.whatsappButton??false} onChange={e=>{const whatsappButton=e.target.checked;setDraft(d=>({...d,whatsappButton}));}}/> Mostrar botão fixo de WhatsApp</label>
          <p className="text-xs text-zinc-400">Formulários, carrinho e pagamentos dos modelos são demonstrativos. Para funcionar, precisam de integração.</p>
        </div>}
        {publishOpened&&<div hidden={tab!=='publish'}><Suspense fallback={<p className="text-xs text-zinc-400">Carregando publicação…</p>}><ImportedSitePublishPanel template={template} customProjectId={customProjectId} draft={draft} onDraftChange={setDraft} onSaveDraft={save} onExport={()=>void exportSite()} exporting={!!download}/></Suspense></div>}
        <p className="mt-5 text-[11px] text-zinc-500">{ownerId?'O rascunho local e as versões salvas na nuvem são independentes.':'Rascunho local.'} O ZIP inclui todas as páginas, imagens, scripts e licenças.</p>
      </div>
      <div className={`site-chat-preview order-1 flex min-h-0 justify-center overflow-hidden bg-[#060608] p-2 md:order-2 ${mobilePane==='edit'?'max-md:hidden':''}`}>
        {preview?<iframe ref={iframe} title={'Prévia personalizada '+template.name} srcDoc={preview} onLoad={()=>{visiblePage.current=page;iframe.current?.contentWindow?.postMessage({type:'cl-site-restore',y:scroll.current[page]||0,key:selected,navigation:navigating},'*');previewReady.current=true;}} sandbox="allow-scripts" referrerPolicy="no-referrer" className="h-full max-w-full rounded-lg border-0 bg-white" style={{width:mobile?'390px':'100%'}}/>:
          <div className="m-auto text-center text-sm text-zinc-400">{error?<button className={secondary} onClick={()=>setRetry(r=>r+1)}>Tentar novamente</button>:<><Loader2 className="mx-auto mb-2 animate-spin" size={18}/>Carregando página…</>}</div>}
      </div>
    </div>
  </div>;
}

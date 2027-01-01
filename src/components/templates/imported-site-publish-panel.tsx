import { BASIC_SITE_HOSTING } from '@/lib/billing/site-hosting-offer';
import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Copy, Download, ExternalLink, Globe, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLiveAddons } from '@/lib/billing/use-live-addons';
import { startMercadoPagoPurchase, checkMercadoPagoPurchase } from '@/lib/billing/mp-store.functions';
import { getImportedPublishAccessFn, publishImportedSiteFn, loadImportedSiteFn, prepareImportedDomainFn, verifyImportedDomainFn, unpublishImportedSiteFn } from '@/lib/templates/imported-site-publication.functions';
import { importedSiteHref, SITE_CNAME_TARGET, SITE_DNS_TXT_PREFIX, siteDraftSchema, importedPublishSchema, type ImportedSiteDomain } from '@/lib/templates/imported-site-publication';
import type { manageHostingerSiteFn } from '@/lib/templates/hostinger-site.functions';
import type { SiteDraft } from '@/lib/templates/imported-site-editor';
import type { ImportedSiteTemplate } from '@/lib/templates/imported-site-templates';

const input='w-full rounded-lg border border-white/15 bg-[#17171a] px-3 py-2 text-sm text-white';
const secondary='inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs text-white hover:bg-white/10 disabled:opacity-50';
const primary='inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#e5484d] px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50';
type SiteSummary={runId:string;subdomain:string;brandName:string;published:boolean};
type Payment={paymentId:string;pixCopyPaste?:string;qrCodeBase64?:string};
type Access='active'|'purchase_required'|'review';

export function ImportedSitePublishPanel({template,draft,onDraftChange,onSaveDraft,customProjectId,onExport,exporting}:{template:ImportedSiteTemplate;customProjectId?:string;draft:SiteDraft;onDraftChange:(draft:SiteDraft)=>void;onSaveDraft:()=>boolean;onExport?:()=>void;exporting?:boolean}) {
  const callAccess=useServerFn(getImportedPublishAccessFn);
  const callPublish=useServerFn(publishImportedSiteFn);
  const callLoad=useServerFn(loadImportedSiteFn);
  const callPrepare=useServerFn(prepareImportedDomainFn);
  const callVerify=useServerFn(verifyImportedDomainFn);
  const callUnpublish=useServerFn(unpublishImportedSiteFn);
  const startPayment=useServerFn(startMercadoPagoPurchase);
  const checkPayment=useServerFn(checkMercadoPagoPurchase);
  const {getAddon,paymentConfig}=useLiveAddons();
  const addon=getAddon(BASIC_SITE_HOSTING.id);
  const activeUser=useRef<string|null|undefined>(undefined);
  const [user,setUser]=useState<string|null|undefined>(undefined);
  const [access,setAccess]=useState<Access|null>(null);
  const [hostingType,setHostingType]=useState<'legacy'|'basic'|null>(null);
  const [sites,setSites]=useState<SiteSummary[]>([]);
  const [current,setCurrent]=useState<SiteSummary|null>(null);
  const [domain,setDomain]=useState<ImportedSiteDomain|undefined>();
  const [hostname,setHostname]=useState('');
  const [hostinger,setHostinger]=useState<Awaited<ReturnType<typeof manageHostingerSiteFn>>|null>(null);
  const [hostingerConfirmed,setHostingerConfirmed]=useState(false);
  useEffect(()=>{setHostinger(null);setHostingerConfirmed(false);},[current?.runId,current?.published,user]);

  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [payment,setPayment]=useState<Payment|null>(null);
  const [checkout,setCheckout]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [copied,setCopied]=useState('');
  const currency=BASIC_SITE_HOSTING.priceBrl.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

  useEffect(()=>{
    let mounted=true;
    void supabase.auth.getSession().then(({data})=>{if(mounted){activeUser.current=data.session?.user.id??null;setUser(activeUser.current);}}).catch(()=>{if(mounted){activeUser.current=null;setUser(null);}});
    const {data:listener}=supabase.auth.onAuthStateChange((_e,session)=>{if(mounted){activeUser.current=session?.user.id??null;setUser(activeUser.current);}});
    return()=>{mounted=false;listener.subscription.unsubscribe();};
  },[]);
  const pendingKey=user?'clauthor:site-publish-payment:'+user:'';
  const refresh=async()=>{
    setBusy('Verificando acesso…');setError('');
    try{const res=await callAccess({data:{templateId:template.id}});if(activeUser.current!==user)return;setAccess(res.access);setHostingType(res.hostingType??null);setSites(res.sites);if(res.access==='active'){setPayment(null);setCheckout('');if(pendingKey)sessionStorage.removeItem(pendingKey);}}
    catch(e){setError(e instanceof Error?e.message:'Não foi possível verificar seu acesso.');}
    finally{setBusy('');}
  };
  useEffect(()=>{
    setCurrent(null);setDomain(undefined);setHostname('');setAccess(null);setHostingType(null);setSites([]);setPayment(null);setCheckout('');setConfirmed(false);
    if(!user)return;
    try{const p=JSON.parse(sessionStorage.getItem(pendingKey)||'null');if(p&&typeof p.paymentId==='string'&&/^\d+$/.test(p.paymentId))setPayment(p);else if(p&&typeof p.checkout==='string'){try{const url=new URL(p.checkout);if(url.protocol==='https:'&&/(^|\.)mercadopago\.com(?:\.br)?$/.test(url.hostname))setCheckout(url.href);}catch{/* invalid saved checkout */}}}catch{/* no saved payment */}
    void refresh();
    // Re-evaluate upon account changes, never reuse a different user's entitlement.
  },[user,template.id]);

  const run=async(label:string,fn:()=>Promise<void>)=>{
    setBusy(label);setError('');setMessage('');
    try{await fn();}catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir. Tente novamente.');}
    finally{setBusy('');}
  };
  const copy=async(value:string,label:string)=>{
    try{await navigator.clipboard.writeText(value);setCopied(label);window.setTimeout(()=>setCopied(''),1800);}
    catch{setError('Não foi possível copiar. Selecione o valor e copie manualmente.');}
  };
  const start=(method:'pix'|'checkout')=>run('Preparando Mercado Pago…',async()=>{
    if(access!=='purchase_required'||payment||checkout)throw new Error('Confira o pagamento existente antes de iniciar outro.');
    importedPublishSchema.parse({templateId:template.id,draft:{...draft,name:draft.name.trim()||template.name}});
    if(!onSaveDraft())throw new Error('Salve seu trabalho antes de iniciar o pagamento.');
    const res=await startPayment({data:{item:{kind:'ecosystem_addon',packId:BASIC_SITE_HOSTING.id},method,returnOrigin:window.location.origin}});
    if(!res.ok)throw new Error(res.message);
    if(res.mode==='redirect'){setCheckout(res.url);try{sessionStorage.setItem(pendingKey,JSON.stringify({checkout:res.url}));}catch{/* current tab retains the link */}setMessage('Abra o checkout em outra aba. Após pagar, volte aqui e verifique a liberação.');}
    else{const p={paymentId:res.paymentId,pixCopyPaste:res.pixCopyPaste,qrCodeBase64:res.qrCodeBase64};setPayment(p);try{sessionStorage.setItem(pendingKey,JSON.stringify(p));}catch{/* current session still has payment */}}
  });
  const confirm=()=>run('Conferindo pagamento…',async()=>{
    if(payment){
      const status=await checkPayment({data:{paymentId:payment.paymentId}});
      if(status.status==='failed'){setPayment(null);sessionStorage.removeItem(pendingKey);setMessage('O pagamento não foi concluído. Você pode iniciar outro.');return;}
      if(status.status==='review'){setMessage('Pagamento em conferência. Não pague novamente.');return;}
      if(status.status!=='paid'){setMessage('Ainda não recebemos a confirmação do Mercado Pago. Tente novamente em instantes.');return;}
    }
    const res=await callAccess({data:{templateId:template.id}});
    setAccess(res.access);setHostingType(res.hostingType??null);setSites(res.sites);
    if(res.access==='active'){setPayment(null);setCheckout('');sessionStorage.removeItem(pendingKey);setMessage('Publicação liberada para sua conta.');}
    else setMessage('Aguardando a confirmação da publicação. Não pague novamente.');
  });
  const publish=()=>run('Publicando…',async()=>{
    if(!confirmed)throw new Error('Revise o conteúdo do site antes de publicar.');
    let published:Awaited<ReturnType<typeof callPublish>>;
    try { published=await callPublish({data:{templateId:template.id,runId:current?.runId,draft:siteDraftSchema.parse({...draft,name:draft.name.trim()||template.name})}}); } catch(e) { try {const latest=await callAccess({data:{templateId:template.id}});setSites(latest.sites);} catch {/* preserve existing draft */} throw e; }
    setCurrent(published);setDomain(published.domain);setHostname(published.domain?.hostname||'');setSites(old=>[published,...old.filter(s=>s.runId!==published.runId)]);
    setHostinger(null);setHostingerConfirmed(false);setMessage('Site publicado. Seu link está abaixo.');
  });
  const load=(id:string)=>run('Carregando site…',async()=>{
    const site=await callLoad({data:{runId:id}});
    if(site.templateId!==template.id)throw new Error('O site pertence a outro modelo.');
    setCurrent({runId:id,subdomain:site.subdomain,brandName:site.draft.name,published:site.published});onDraftChange(site.draft);setDomain(site.domain);setHostname(site.domain?.hostname||'');setConfirmed(false);
  });
  const unpublish=()=>run('Retirando site do ar…',async()=>{
    if(!current||!window.confirm('Retirar o endereço do Clauthor do ar? O rascunho continuará salvo. Uma publicação externa (Hostinger) deve ser retirada diretamente na hospedagem.'))return;
    await callUnpublish({data:{runId:current.runId}});
    setCurrent({...current,published:false});setSites(old=>old.map(s=>s.runId===current.runId?{...s,published:false}:s));setConfirmed(false);
    setMessage('Site retirado do ar. Você pode publicá-lo novamente.');
  });
  const prepare=(target=hostname)=>run('Preparando domínio…',async()=>{
    if(!current)return;
    const result=await callPrepare({data:{runId:current.runId,hostname:target}});setDomain(result);setHostname(result.hostname);
  });
  const verify=()=>run('Consultando DNS…',async()=>{
    if(!current)return;
    const result=await callVerify({data:{runId:current.runId}});setDomain(result.domain);
    setMessage(result.domain.dnsVerified?'TXT e CNAME encontrados. Falta ativar o roteamento e certificado HTTPS na hospedagem.':`Propriedade: ${result.ownershipVerified?'confirmada':'pendente'}. CNAME: ${result.cnameVerified?'encontrado':'pendente'}.`);
  });
  const hostingerAction=(action:'status'|'deploy'|'ssl')=>run(action==='deploy'?'Enviando versão para a Hostinger…':action==='ssl'?'Solicitando HTTPS…':'Consultando Hostinger e DNS…',async()=>{
    if(!current)return;
    const expectedUser=user;
    const {manageHostingerSiteFn}=await import('@/lib/templates/hostinger-site.functions');
    const result=await manageHostingerSiteFn({data:{runId:current.runId,action,confirmed:action==='ssl'||action==='status'||hostingerConfirmed}});
    if(activeUser.current!==expectedUser)return;
    setHostinger(result);
    if(action==='deploy'){setHostingerConfirmed(false);setMessage('A Hostinger recebeu a publicação. Atualize a situação para acompanhar o resultado.');}
  });
  const loginHref='/login?modelo='+encodeURIComponent(template.id)+(customProjectId?'&projeto='+encodeURIComponent(customProjectId):'');
  return <div className="space-y-3 text-xs text-zinc-300">
    <h3 className="text-base font-semibold text-white">Coloque seu site no ar</h3>
    <ol aria-label="Etapas de publicação" className="grid gap-2 rounded-xl border border-white/15 bg-white/[0.035] p-3">
      {[
        ['Revisar o site',confirmed||current?.published?'Revisão confirmada':'Confira textos, imagens e links antes de continuar.'],
        ['Ativar hospedagem',access==='active'?'Acesso liberado':access==='review'?'Pagamento em conferência':'Confira a oferta e as formas de pagamento abaixo.'],
        ['Publicar',current?.published?'Link do Clauthor publicado':'Publique após a revisão e liberação da hospedagem.'],
        ['Conectar domínio (opcional)',domain?.dnsVerified?'DNS verificado; confirme HTTPS e roteamento.':'Registre seu domínio separadamente e confira as instruções disponíveis.'],
      ].map(([label,description],index)=><li key={label} className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-white">{index+1}</span><div><p className="font-semibold text-white">{label}</p><p className="text-zinc-400">{description}</p></div></li>)}
    </ol>
    <div className="divide-y divide-white/10 rounded-xl border border-white/10 px-3">
      <div className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold text-white">Criação do site</p><p className="text-zinc-400">Edite e baixe o HTML</p></div><span className="font-semibold text-emerald-300">Grátis</span></div>
      <div className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold text-white">Hospedagem</p><p className="text-zinc-400">Endereço do Clauthor · 30 dias</p></div><span className="whitespace-nowrap font-semibold text-white">R$ 10,00</span></div>
      <div className="space-y-2 py-3"><p className="font-semibold text-white">Domínio próprio (opcional)</p><p className="text-zinc-400">Registro separado, em seu nome. A conexão depende de uma hospedagem configurada e da verificação de DNS e HTTPS.</p><a className={secondary+' min-h-11 w-full'} href="https://registro.br/" target="_blank" rel="noopener noreferrer">Consultar ou registrar .com.br <ExternalLink size={13}/></a></div>
    </div>
    {user===undefined?<p>Verificando sua conta…</p>:user===null?<><p>Entre ou crie sua conta para publicar. Seu modelo continuará editável.</p><a href={loginHref} onClick={e=>{if(!onSaveDraft()){e.preventDefault();setError('Salve ou baixe seu trabalho antes de entrar.');}}} className={primary}>Entrar para publicar</a></>:<>
      {access===null&&<button className={secondary} disabled={!!busy} onClick={()=>void refresh()}>Verificar acesso</button>}
      {access==='review'&&<div className="rounded-lg bg-amber-500/10 p-3 text-amber-200">Seu pagamento precisa de conferência. Não faça uma nova cobrança. <button className="mt-2 underline" onClick={()=>void refresh()}>Atualizar situação</button></div>}
      {access!=='review'&&(access==='purchase_required'||payment||checkout)&&<div className="space-y-3 rounded-xl border border-white/10 p-3">
        <div><strong className="text-lg text-white">{currency}{addon?.billingCycle==='monthly' ? <span className="text-xs font-normal text-zinc-400">/mês</span> : null}</strong><p>Hospedagem de um site por 30 dias no endereço do Clauthor. Renovação manual, sem CRM, créditos de IA ou registro de domínio.</p></div>
        {payment?<div className="space-y-2">
          {payment.qrCodeBase64&&<img className="mx-auto w-40 rounded-lg bg-white p-2" alt="QR Code Pix" src={'data:image/png;base64,'+payment.qrCodeBase64}/>}
          {payment.pixCopyPaste&&<button className={secondary+' w-full'} onClick={()=>void copy(payment.pixCopyPaste!,'pix')}><Copy size={13}/>{copied==='pix'?'Copiado':'Copiar código Pix'}</button>}
          <button className={primary} disabled={!!busy} onClick={()=>void confirm()}>Verificar pagamento Pix</button>
        </div>:checkout?<><a href={checkout} target="_blank" rel="noopener noreferrer" className={primary}>Abrir checkout Mercado Pago <ExternalLink size={14}/></a><button className={secondary+' w-full'} disabled={!!busy} onClick={()=>void confirm()}>Já paguei · verificar</button></>:<>
          {!addon?.active?<p>Hospedagem de R$ 10 em homologação. Você pode continuar editando seu site gratuitamente.</p>:<>
            {paymentConfig.pixEnabled&&addon.allowedMethods.includes('pix')&&<button className={primary} disabled={!!busy} onClick={()=>void start('pix')}>Pagar com Pix</button>}
            {paymentConfig.cardEnabled&&addon.allowedMethods.includes('card')&&<button className={secondary+' w-full'} disabled={!!busy} onClick={()=>void start('checkout')}>Pagar com cartão</button>}
            <button className={secondary+' w-full'} disabled={!!busy} onClick={()=>void confirm()}>Já tenho publicação · verificar</button>
          </>}
        </>}
      </div>}
      {!!sites.length&&<label className="block space-y-1"><span>Meus sites neste modelo</span><select className={input} value={current?.runId||''} disabled={!!busy} onChange={e=>{if(e.target.value)void load(e.target.value);else{setCurrent(null);setDomain(undefined);setHostname('');setConfirmed(false);}}}><option value="">Novo site</option>{sites.map(s=><option key={s.runId} value={s.runId}>{s.brandName}</option>)}</select></label>}
      {access==='active'&&<div className="space-y-2">
        <p className="text-emerald-300">Publicação liberada na sua conta.</p>
        <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>Revisei os conteúdos. Sei que formulários, carrinho e pagamentos do modelo são demonstrativos.</span></label>
        <button className={primary} disabled={!!busy||!confirmed} onClick={()=>void publish()}><Globe size={15}/>{current?.published?'Atualizar site publicado':'Publicar agora'}</button>
      </div>}
      {current&&!current.published&&<p className="text-zinc-400">Site fora do ar. Publique novamente para reativar o link.</p>}
      {current?.published&&<div className="space-y-3 rounded-xl border border-white/10 p-3">
        <a className={secondary+' w-full'} href={importedSiteHref(current.subdomain)} target="_blank" rel="noopener noreferrer">Abrir meu site <ExternalLink size={13}/></a>
        <button className={secondary+' w-full'} onClick={()=>void copy(window.location.origin+importedSiteHref(current.subdomain),'site')}><Copy size={13}/>{copied==='site'?'Copiado':'Copiar link'}</button>
        <button className={secondary+' w-full'} disabled={!!busy} onClick={()=>void unpublish()}>Retirar site do ar</button>
        {template.id==='personalizado-livre'&&hostingType==='legacy'&&<section aria-label="Publicação integrada na Hostinger" className="space-y-3 rounded-xl border border-white/15 p-3">
          <h4 className="text-sm font-semibold text-white">Publicar na Hostinger</h4>
          <p>Envie a última versão publicada do Clauthor a uma hospedagem dedicada, previamente vinculada à sua conta.</p>
          <button type="button" className={secondary+' min-h-11 w-full'} disabled={!!busy} onClick={()=>void hostingerAction('status')}>{hostinger?'Atualizar situação':'Verificar integração'}</button>
          {hostinger&&!hostinger.configured&&<p className="text-amber-200">Integração ainda não configurada para este projeto. Você pode baixar o ZIP ou solicitar a vinculação de uma hospedagem própria ao administrador.</p>}
          {hostinger?.configured&&<>
            <p className="font-medium text-white break-all">{hostinger.hostname}</p>
            {domain?.hostname!==hostinger.hostname?<button type="button" disabled={!!busy} className={secondary+' min-h-11 w-full'} onClick={()=>void prepare(hostinger.hostname)}>Preparar domínio da Hostinger</button>:<>
              <div className="space-y-1 rounded-lg bg-white/5 p-3 break-all"><p className="font-medium text-white">1. Propriedade do domínio (TXT)</p><p>{SITE_DNS_TXT_PREFIX+domain.hostname}</p><p className="font-mono">{domain.token}</p><button type="button" className={secondary} onClick={()=>void copy(domain.token,'hostinger-txt')}>{copied==='hostinger-txt'?'Copiado':'Copiar TXT'}</button><p>{hostinger.ownership?'Propriedade confirmada':'Aguardando verificação do TXT'}</p></div>
              <div className="space-y-1 rounded-lg bg-white/5 p-3 break-all"><p className="font-medium text-white">2. Apontamento do site (A)</p><p>{hostinger.hostname} → {hostinger.ipv4}</p><p>Configure no provedor DNS onde registrou seu domínio. Não altere registros de e-mail. Aguarde a propagação.</p><button type="button" className={secondary} onClick={()=>void copy(hostinger.ipv4,'hostinger-a')}>{copied==='hostinger-a'?'Copiado':'Copiar IP'}</button><p>{hostinger.pointed?'Apontamento encontrado':'Apontamento pendente'}</p></div>
            </>}
            <div className="space-y-2 rounded-lg bg-white/5 p-3">
              <p className="font-medium text-white">3. Publicação e HTTPS</p>
              <p>{hostinger.release?({queued:'Publicação na fila',running:'Publicação em andamento',succeeded:'Publicação confirmada pela Hostinger',failed:'Falha na publicação'})[hostinger.release.status]:'Nenhuma publicação enviada'}</p>
              {!!hostinger.release&&hostinger.release.version!==hostinger.siteVersion&&<p className="text-amber-200">Há uma versão mais recente no Clauthor.</p>}
              <label className="flex items-start gap-2"><input type="checkbox" checked={hostingerConfirmed} onChange={e=>setHostingerConfirmed(e.target.checked)}/><span>Confirmo o destino {hostinger.hostname}. O envio substitui os arquivos atuais da hospedagem dedicada.</span></label>
              <button type="button" className={primary} disabled={!!busy||!hostingerConfirmed||!hostinger.ownership||['queued','running'].includes(hostinger.release?.status||'')||hostinger.release?.status==='succeeded'&&hostinger.release.version===hostinger.siteVersion} onClick={()=>void hostingerAction('deploy')}>Enviar site para a Hostinger</button>
              <p>HTTPS: {hostinger.ssl==='active'?'certificado ativo segundo Hostinger':hostinger.ssl==='installing'||hostinger.ssl==='waiting_for_retry'?'em instalação':hostinger.ssl==='failed'?'falha na instalação':'pendente'}</p>
              <button type="button" className={secondary+' min-h-11 w-full'} disabled={!!busy||!hostinger.ownership||!hostinger.pointed||hostinger.release?.status!=='succeeded'||['active','installing','waiting_for_retry'].includes(hostinger.ssl||'')} onClick={()=>void hostingerAction('ssl')}>Solicitar certificado HTTPS</button>
              {hostinger.release?.status==='succeeded'&&hostinger.ownership&&hostinger.pointed&&hostinger.ssl==='active'&&<a href={'https://'+hostinger.hostname} target="_blank" rel="noopener noreferrer" className={secondary+' min-h-11 w-full'}>Abrir endereço e conferir a publicação <ExternalLink size={13}/></a>}
            </div>
            <p className="text-xs text-zinc-400">A confirmação DNS usa uma consulta pública, não garante propagação mundial. O certificado informado pela hospedagem não substitui o teste de abertura do endereço.</p>
          </>}
        </section>}
        {hostingType!=='basic'&&!hostinger?.configured&&<><h4 className="text-sm font-semibold text-white">Domínio próprio</h4>
        <p>Prepare o DNS sem alterar o endereço do seu site atual.</p>
        <label className="block space-y-1"><span>Seu domínio (ex.: www.suamarca.com.br)</span><input className={input} value={hostname} onChange={e=>setHostname(e.target.value)} placeholder="www.suamarca.com.br"/></label>
        <button disabled={!!busy||!hostname.trim()||access!=='active'} className={secondary+' w-full'} onClick={()=>void prepare()}>Preparar DNS</button>
        {domain&&<div className="space-y-2 text-xs">
          <p className="text-white font-medium">TXT de propriedade</p><p className="break-all">{SITE_DNS_TXT_PREFIX+domain.hostname}</p>
          <button className={secondary} onClick={()=>void copy(SITE_DNS_TXT_PREFIX+domain.hostname,'host')}>{copied==='host'?'Copiado':'Copiar nome TXT'}</button>
          <p className="break-all font-mono">{domain.token}</p><button className={secondary} onClick={()=>void copy(domain.token,'txt')}>{copied==='txt'?'Copiado':'Copiar valor TXT'}</button>
          <p className="text-white font-medium">CNAME planejado: {SITE_CNAME_TARGET}</p>
          <p className="text-amber-200">Aguarde a habilitação da hospedagem e do HTTPS antes de alterar o CNAME. O domínio próprio ainda não está ativo.</p>
          <button className={secondary+' w-full'} disabled={!!busy||access!=='active'} onClick={()=>void verify()}>Verificar DNS</button>
          {domain.dnsVerified&&<p className="text-emerald-200">DNS confirmado. HTTPS e roteamento pendentes.</p>}
        </div>}
      </>}
      </div>}
    </>}
    {onExport&&<section aria-label="Hospedar fora do Clauthor" className="space-y-3 rounded-xl border border-white/15 p-4">
      <h3 className="text-sm font-semibold text-white">Publicar na sua hospedagem</h3>
      <p>Baixe seu site HTML5 para Hostinger ou outro provedor. A hospedagem e o domínio são contratados separadamente; formulários e pagamentos integrados exigem configuração.</p>
      <button type="button" onClick={onExport} disabled={exporting} className={secondary+' min-h-11 w-full'}><Download size={15}/>{exporting?'Preparando arquivos…':'Baixar ZIP do site'}</button>
      <details><summary className="cursor-pointer font-medium text-white">Como publicar na Hostinger</summary><ol className="mt-2 list-decimal space-y-1 pl-5"><li>Abra o Gerenciador de Arquivos do hPanel.</li><li>Envie e extraia o ZIP na pasta public_html do domínio.</li><li>Conecte o domínio seguindo os registros DNS fornecidos pela Hostinger.</li><li>Verifique o site e o certificado HTTPS.</li></ol></details>
    </section>}
    {busy&&<p role="status" className="flex items-center gap-2"><Loader2 className="animate-spin" size={14}/>{busy}</p>}
    {error&&<p role="alert" className="rounded-lg bg-red-500/10 p-2 text-red-200">{error}</p>}
    {message&&<p role="status" className="rounded-lg bg-white/5 p-2">{message}</p>}
  </div>;
}

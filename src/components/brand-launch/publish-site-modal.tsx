import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useServerFn } from '@tanstack/react-start';
import { Check, CheckCircle2, Copy, CreditCard, Globe, Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { checkMercadoPagoPurchase, startMercadoPagoPurchase } from '@/lib/billing/mp-store.functions';
import { useLiveAddons } from '@/lib/billing/use-live-addons';
import { getNativeHostingAccessFn, prepareNativeDomainFn, verifyNativeDomainFn } from '@/lib/brand-launch/brand-launch.functions';
import { BASIC_SITE_HOSTING } from '@/lib/billing/site-hosting-offer';
import { SITE_CNAME_TARGET, SITE_DNS_TXT_PREFIX, type ImportedSiteDomain } from '@/lib/templates/imported-site-publication';
import type { WebsiteProject } from '@/lib/brand-launch/website';

type Props = {
  open: boolean;
  runId:string;
  onClose: () => void;
  website: WebsiteProject;
  onConfirmPublish: (opts: { subdomain: string; customDomain: string }) => Promise<void>;
};

const CNAME_TARGET = SITE_CNAME_TARGET;

/**
 * Apple HIG Publish & Custom Domain Modal (rendered through document.body portal per AGENTS.md).
 * Combines the public /site/:slug address, a planned custom domain DNS check
 * verification, and live Admin-priced Mercado Pago Pix / Cartão checkout.
 */
export function PublishSiteModal({ open, runId, onClose, website, onConfirmPublish }: Props) {
  const startMp = useServerFn(startMercadoPagoPurchase);
  const checkMp = useServerFn(checkMercadoPagoPurchase);
  const prepareDns=useServerFn(prepareNativeDomainFn);
  const verifyDns = useServerFn(verifyNativeDomainFn);
  const { getAddon, paymentConfig } = useLiveAddons();

  const readAccess=useServerFn(getNativeHostingAccessFn);
  const [hostingMode,setHostingMode]=useState<'basic'|'crm'>('basic');
  const [access,setAccess]=useState<Awaited<ReturnType<typeof readAccess>>|null>(null);
  const packId=hostingMode==='basic'?BASIC_SITE_HOSTING.id:'site-publish-49';
  const siteAddon=getAddon(packId);
  const sitePriceBrl=hostingMode==='basic'?BASIC_SITE_HOSTING.priceBrl:siteAddon?.priceBrl??49;
  const sitePriceFormatted = sitePriceBrl.toFixed(2).replace('.', ',');
  const allowPix = paymentConfig.pixEnabled && (siteAddon?.allowedMethods.includes('pix') ?? true);
  const allowCard = paymentConfig.cardEnabled && (siteAddon?.allowedMethods.includes('card') ?? true);

  const [domainMode, setDomainMode] = useState<'subdomain' | 'custom'>(
    website.customDomain ? 'custom' : 'subdomain',
  );
  const [subdomain, setSubdomain] = useState(website.subdomain);
  const [customDomain, setCustomDomain] = useState(website.domainProof?.hostname||website.customDomain || '');
  const [dnsStatus, setDnsStatus] = useState<{ verified: boolean; message: string } | null>(null);
  const [proof,setProof]=useState<ImportedSiteDomain|undefined>(website.domainProof);
  const [dnsBusy, setDnsBusy] = useState(false);

  const [pixBusy, setPixBusy] = useState(false);
  const [pixData, setPixData] = useState<{
    paymentId: string;
    pixCopyPaste?: string;
    qrCodeBase64?: string;
    amountBrl: number;
  } | null>(null);
  const paid=access?.crm==='active'||access?.basic==='active';
  const canCheckout=!!access&&access[hostingMode]==='purchase_required'&&access.crm!=='review'&&access.basic!=='review'&&!!siteAddon?.active&&(hostingMode==='crm'||access.basicCheckoutEnabled);
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');

  useEffect(()=>{
    if(!open)return;
    let alive=true;
    void readAccess().then(value=>{if(alive){setAccess(value);if(value.crm==='active')setHostingMode('crm');}}).catch(()=>{if(alive)setError('Não foi possível consultar a hospedagem. Não faça outro pagamento.');});
    return ()=>{alive=false;};
  },[open,readAccess]);
  useEffect(()=>{
    if(!pixData?.paymentId||paid)return;
    let alive=true;let checking=false;
    const timer=setInterval(async()=>{
      if(checking)return;checking=true;
      try{
        const res=await checkMp({data:{paymentId:pixData.paymentId}});
        if(res.status==='paid'){
          const next=await readAccess();
          if(alive)setAccess(next);
        }
      }catch{}finally{checking=false;}
    },4500);
    return()=>{alive=false;clearInterval(timer);};
  },[checkMp,readAccess,paid,pixData?.paymentId]);

  if (!open || typeof document === 'undefined') return null;

  const handleCopy = (value: string, label: string) => {
    void navigator.clipboard?.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(''), 2000);
  };

  const handleVerifyDns = async () => {
    if (!customDomain.trim()) return;
    setDnsBusy(true);
    setError('');
    try {
      if(proof?.hostname!==customDomain.trim().toLowerCase()){
        const domain=await prepareDns({data:{id:runId,hostname:customDomain.trim()}});
        setProof(domain);setCustomDomain(domain.hostname);
        setDnsStatus({verified:false,message:'Código de propriedade preparado. A ativação de hospedagem externa e HTTPS continua pendente.'});
      }else{
        const res=await verifyDns({data:{id:runId}});
        setProof(res.domain);
        setDnsStatus({verified:res.domain.dnsVerified,message:res.domain.dnsVerified?'Propriedade e CNAME confirmados. HTTPS e roteamento ainda não ativos.':`Propriedade: ${res.ownershipVerified?'confirmada':'pendente'} · CNAME: ${res.cnameVerified?'confirmado':'pendente'}.`});
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao verificar DNS.');
    } finally {
      setDnsBusy(false);
    }
  };

  const handleStartCheckout = async (method: 'pix' | 'checkout') => {
    if(!canCheckout||paid)return;
    setPixBusy(true);
    setError('');
    try {
      const res = await startMp({
        data: {
          item: { kind: 'ecosystem_addon', packId },
          method,
          returnOrigin: window.location.origin,
        },
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      if (res.mode === 'redirect') {
        window.location.href = res.url;
        return;
      }
      setPixData({
        paymentId: res.paymentId,
        pixCopyPaste: res.pixCopyPaste,
        qrCodeBase64: res.qrCodeBase64,
        amountBrl: res.amountBrl,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível iniciar o pagamento no Mercado Pago.');
    } finally {
      setPixBusy(false);
    }
  };

  const handleDirectPublish = async () => {
    if(!paid)return;
    setPixBusy(true);
    setError('');
    try {
      await onConfirmPublish({
        subdomain: subdomain.trim() || website.subdomain,
        customDomain: domainMode === 'custom' ? customDomain.trim() : '',
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao publicar site.');
    } finally {
      setPixBusy(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Publicar site e configurar domínio"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[28px] bg-[#111114] p-6 text-white ring-1 ring-white/[0.12] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium tracking-wide text-white/45">Publicação &amp; Domínio</p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-[-0.02em]">
              Colocar {website.brandName} no ar
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-white/70 hover:bg-white/[0.12] hover:text-white"
          >
            <X size={15} />
          </button>
        </div>

        {/* Apple Segmented Control: Subdomínio vs Domínio Próprio */}
        <div className="mt-4 inline-flex w-full rounded-full bg-white/[0.05] p-1 text-xs ring-1 ring-white/[0.08]">
          <button
            type="button"
            onClick={() => setDomainMode('subdomain')}
            className={`flex-1 rounded-full py-1.5 font-medium transition ${
              domainMode === 'subdomain' ? 'bg-white text-[#0A0A0C]' : 'text-white/65 hover:text-white'
            }`}
          >
            Endereço Clauthor
          </button>
          <button
            type="button"
            onClick={() => setDomainMode('custom')}
            className={`flex-1 rounded-full py-1.5 font-medium transition ${
              domainMode === 'custom' ? 'bg-white text-[#0A0A0C]' : 'text-white/65 hover:text-white'
            }`}
          >
            Domínio próprio · em preparação
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {domainMode === 'subdomain' ? (
            <div className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
              <label className="mb-1.5 block text-[11px] font-medium text-white/60" htmlFor="pub-sub">
                Endereço do seu site
              </label>
              <div className="flex items-center rounded-xl bg-black/40 px-3 py-2 ring-1 ring-white/[0.1]">
                <span className="shrink-0 text-xs text-white/65">clauthor.com/site/</span>
                <input
                  id="pub-sub"
                  value={subdomain}
                  onChange={(e) => setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  className="min-w-0 flex-1 bg-transparent font-mono text-sm text-white focus:outline-none"
                />
              </div>
              <p className="mt-2 text-[11px] text-white/45">
                Após a publicação, link disponível em <code className="text-white/75">/site/{subdomain || website.subdomain}</code>.
              </p>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/[0.08]">
              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-white/60" htmlFor="pub-custom">
                  Domínio já registrado (opcional)
                </label>
                <div className="flex gap-2">
                  <input
                    id="pub-custom"
                    value={customDomain}
                    onChange={(e) => { setCustomDomain(e.target.value); setDnsStatus(null); setProof(undefined); }}
                    placeholder="www.suamarca.com.br"
                    className="min-w-0 flex-1 rounded-xl bg-black/40 px-3 py-2 font-mono text-xs text-white ring-1 ring-white/[0.1] placeholder:text-white/30 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={dnsBusy || !customDomain.trim()}
                    onClick={() => void handleVerifyDns()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/[0.08] px-3 py-2 text-xs font-medium text-white ring-1 ring-white/12 hover:bg-white/15 disabled:opacity-40"
                  >
                    {dnsBusy ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                    {proof?'Verificar DNS':'Preparar DNS'}
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-black/40 p-3 text-[11px] ring-1 ring-white/[0.07]">
                <p className="mb-2 text-xs text-white/70">Ainda não tem um domínio? <a href="https://registro.br" target="_blank" rel="noopener noreferrer" className="underline">Consulte e registre no Registro.br</a>. A contratação é externa.</p>
                {proof&&<div className="mb-3 space-y-1 rounded-lg border border-white/10 p-2"><p>Registro TXT de propriedade (não altera o tráfego atual):</p><code className="block break-all">{SITE_DNS_TXT_PREFIX+proof.hostname}</code><code className="block break-all">{proof.token}</code><button type="button" className="min-h-10 underline" onClick={()=>handleCopy(proof.token,'txt')}>{copied==='txt'?'Copiado':'Copiar valor TXT'}</button></div>}
                <p className="font-semibold text-white/80">Destino de DNS previsto (aguarde a habilitação da hospedagem antes de alterar):</p>
                <div className="mt-2 flex items-center justify-between gap-2 font-mono text-white/70">
                  <span>Tipo: <strong className="text-white">CNAME</strong></span>
                  <span>Destino: <strong className="text-emerald-300">{CNAME_TARGET}</strong></span>
                  <button
                    type="button"
                    onClick={() => handleCopy(CNAME_TARGET, 'cname')}
                    className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white"
                  >
                    {copied === 'cname' ? <Check size={10} /> : <Copy size={10} />}
                    {copied === 'cname' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
                <p className="mt-1.5 text-[10.5px] text-white/45">
                  Não altere seu DNS agora. A consulta verifica apenas o CNAME; a ativação do domínio e do certificado HTTPS ainda depende da infraestrutura.
                </p>
              </div>

              {dnsStatus && (
                <p
                  className={`rounded-xl px-3 py-2 text-[11px] ring-1 ${
                    dnsStatus.verified
                      ? 'bg-emerald-500/12 text-emerald-200 ring-emerald-400/25'
                      : 'bg-amber-500/10 text-amber-200 ring-amber-400/20'
                  }`}
                >
                  {dnsStatus.message}
                </p>
              )}
            </div>
          )}

          {!paid&&!pixData&&<div className="grid grid-cols-2 gap-2" role="group" aria-label="Hospedagem">
            <button type="button" disabled={pixBusy} aria-pressed={hostingMode==='basic'} onClick={()=>setHostingMode('basic')} className="rounded-xl border border-white/20 p-3 text-left text-xs aria-pressed:border-emerald-400">Hospedagem básica<br/><strong>R$ 10 / 30 dias</strong></button>
            <button type="button" disabled={pixBusy} aria-pressed={hostingMode==='crm'} onClick={()=>setHostingMode('crm')} className="rounded-xl border border-white/20 p-3 text-left text-xs aria-pressed:border-emerald-400">Site + CRM<br/><strong>R$ {getAddon('site-publish-49')?.priceBrl??49} / mês</strong></button>
          </div>}
          {/* Plan summary: dynamic Admin price */}
          <div className="rounded-2xl bg-gradient-to-b from-white/[0.06] to-white/[0.02] p-4 ring-1 ring-white/[0.1]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <strong className="block text-sm font-semibold text-white">
                  {hostingMode==='basic'?'Hospedagem básica':'Plano Publicar Site + CRM'}
                </strong>
                <p className="text-[11.5px] text-white/55">
                  {hostingMode==='basic'?BASIC_SITE_HOSTING.description:'Site no endereço Clauthor e CRM. Registro e ativação de domínio próprio não incluídos nesta etapa.'}
                </p>
              </div>
              <div className="text-right">
                <strong className="text-lg font-semibold text-white">R$ {sitePriceBrl}</strong>
                <span className="block text-[10px] text-white/45">{hostingMode==='basic'?'/30 dias':'/mês'} · Mercado Pago</span>
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-200 ring-1 ring-red-400/25">
              {error}
            </p>
          )}

          {paid ? (
            <div className="space-y-3 rounded-2xl bg-emerald-500/12 p-4 text-center ring-1 ring-emerald-400/30">
              <CheckCircle2 size={24} className="mx-auto text-emerald-400" />
              <p className="text-sm font-semibold text-emerald-200">Publicação liberada!</p>
              <button
                type="button"
                disabled={pixBusy}
                onClick={() => void handleDirectPublish()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#0A0A0C]"
              >
                <Globe size={13} /> Publicar no endereço Clauthor
              </button>
            </div>
          ) : pixData ? (
            <div className="space-y-3 rounded-2xl bg-black/40 p-4 text-center ring-1 ring-emerald-400/25">
              <p className="text-xs font-medium text-emerald-200">
                Escaneie o QR Code ou copie o Pix — a publicação fica disponível após a confirmação
              </p>
              {pixData.qrCodeBase64 && (
                <img
                  src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                  alt={`QR Code Pix R$ ${sitePriceBrl}`}
                  className="mx-auto h-44 w-44 rounded-2xl bg-white p-2"
                />
              )}
              {pixData.pixCopyPaste && (
                <button
                  type="button"
                  onClick={() => handleCopy(pixData.pixCopyPaste!, 'pix')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-[#0A0A0C]"
                >
                  {copied === 'pix' ? <Check size={13} /> : <Copy size={13} />}
                  {copied === 'pix' ? 'Pix copiado!' : `Copiar código Pix (R$ ${sitePriceFormatted})`}
                </button>
              )}
            </div>
          ) : !canCheckout ? (
            <p role="status" className="rounded-xl bg-white/5 p-3 text-xs text-white/70">{!access?'Consultando hospedagem…':access.crm==='review'||access.basic==='review'?'Pagamento em conferência. Não efetue outro pagamento.':'Esta oferta está em homologação ou temporariamente indisponível. A edição continua gratuita.'}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {allowPix && (
                <button
                  type="button"
                  disabled={pixBusy}
                  onClick={() => void handleStartCheckout('pix')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0A0A0C] transition hover:bg-white/92 active:scale-[0.98] disabled:opacity-45"
                >
                  {pixBusy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                  Pagar R$ {sitePriceBrl} no Pix (Mercado Pago)
                </button>
              )}
              {allowCard && (
                <button
                  type="button"
                  disabled={pixBusy}
                  onClick={() => void handleStartCheckout('checkout')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#009ee3]/15 px-5 py-2.5 text-xs font-semibold text-sky-200 ring-1 ring-[#009ee3]/35 transition hover:bg-[#009ee3]/25 disabled:opacity-45"
                >
                  <CreditCard size={14} />
                  Pagar R$ {sitePriceBrl} no Cartão (Mercado Pago)
                </button>
              )}

            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

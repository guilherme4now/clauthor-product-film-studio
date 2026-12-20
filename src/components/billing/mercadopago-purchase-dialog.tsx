import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Check, Copy, CreditCard, LoaderCircle, QrCode, Repeat } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { checkMercadoPagoPurchase, startMercadoPagoPurchase, getMercadoPagoStoreQuote } from '@/lib/billing/mp-store.functions';
import type { MpStoreItem } from '@/lib/billing/mp-store-catalog';

export type MpPurchaseRequest = { item: MpStoreItem; title: string; amountBrl: number; onStripe?: () => void };

type Method = 'pix' | 'checkout' | 'subscription';

export function MercadoPagoPurchaseDialog({
  request,
  onClose,
  onPaid,
}: {
  request: MpPurchaseRequest | null;
  onClose: () => void;
  onPaid: (title: string) => void;
}) {
  const start = useServerFn(startMercadoPagoPurchase);
  const fetchQuote = useServerFn(getMercadoPagoStoreQuote);
  const [quote, setQuote] = useState<{key:string;amountBrl:number} | null>(null);
  const check = useServerFn(checkMercadoPagoPurchase);
  const [busy, setBusy] = useState<Method | 'check' | null>(null);
  const [error, setError] = useState('');
  const [pix, setPix] = useState<{ paymentId: string; code?: string; image?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState(false);
  const requestIds = useRef(new Map<string, string>());
  const pendingPix = useRef(new Map<string, {paymentId:string;code?:string;image?:string}>());
  const inFlight = useRef(false);
  const paidIds = useRef(new Set<string>());
  const itemKey = request ? JSON.stringify(request.item) : '';
  const validQuote = quote?.key === itemKey ? quote : null;

  useEffect(() => {
    if (!request) {
      setPix(null);
      setError('');
      setPending(false);
    } else {
      setPix(pendingPix.current.get(itemKey) ?? null);
    }
  }, [itemKey]);

  useEffect(() => {
    let active = true;
    setQuote(null);
    if (request) void fetchQuote({ data: request.item }).then(res => {
      if (active && res.ok) setQuote({key:itemKey,amountBrl:res.amountBrl});
      else if (active && !res.ok) setError(res.message);
    }).catch(() => { if (active) setError('Não foi possível consultar o preço. Reabra a compra antes de pagar.'); });
    return () => { active = false; };
  }, [itemKey, fetchQuote]);

  useEffect(() => {
    if (!pix?.code || pix.image) return;
    let alive = true;
    void import('qrcode').then((m) =>
      m.default.toDataURL(pix.code!, { width: 260, margin: 1 }).then((url) => alive && setPix((p) => (p ? { ...p, image: url } : p))),
    );
    return () => {
      alive = false;
    };
  }, [pix]);

  const verify = async (manual: boolean) => {
    if (!pix) return;
    if (manual) setBusy('check');
    const res = await check({ data: { paymentId: pix.paymentId } }).catch(() => ({ status: 'error' as const, title: '' }));
    if (manual) setBusy(null);
    if (res.status === 'paid' && !paidIds.current.has(pix.paymentId)) {
      paidIds.current.add(pix.paymentId);
      pendingPix.current.delete(itemKey);
      requestIds.current.delete(itemKey+':pix');
      window.dispatchEvent(new CustomEvent('clauthor:credits-updated'));
      onPaid(request?.title ?? res.title);
      onClose();
    } else if (res.status === 'failed') {
      pendingPix.current.delete(itemKey);
      requestIds.current.delete(itemKey+':pix');
      setPix(null);
      setError('Pagamento não aprovado. Você pode tentar novamente.');
    } else if (res.status === 'review') {
      setError('Pagamento necessita conciliação. Não pague novamente; fale com o suporte.');
    } else if (manual) setPending(true);
  };

  useEffect(() => {
    if (!pix) return;
    const t = window.setInterval(() => void verify(false), 5000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pix?.paymentId]);

  const go = async (method: Method) => {
    if (!request || !validQuote || inFlight.current || pix) return;
    inFlight.current = true;
    const key = itemKey+':'+method;
    const requestId = requestIds.current.get(key) ?? crypto.randomUUID();
    requestIds.current.set(key,requestId);
    setBusy(method);
    setError('');
    const res = await start({
      data: { item: request.item, method, returnOrigin: window.location.origin, requestId, expectedPriceCents: Math.round(validQuote.amountBrl * 100) },
    }).catch(() => ({ ok: false as const, message: 'Não foi possível conectar ao Mercado Pago.' }));
    setBusy(null);
    inFlight.current = false;
    if (!res.ok) {
      setError(res.message);
      return;
    }
    if (res.mode === 'redirect') {
      window.location.href = res.url;
      return;
    }
    const next = {paymentId:res.paymentId,code:res.pixCopyPaste,image:res.qrCodeBase64 && !res.pixCopyPaste ? `data:image/png;base64,${res.qrCodeBase64}` : undefined};
    pendingPix.current.set(itemKey,next);
    setPix(next);
  };

  const isPlan = request?.item.kind === 'plan';
  const btn = 'flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left text-sm text-white transition hover:border-red-500/60 hover:bg-white/10 disabled:opacity-50';

  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="z-[1000] max-w-md border-white/10 !bg-[#0b0b0d] text-white shadow-2xl">
        <DialogHeader>
          <DialogTitle>{request?.title}</DialogTitle>
          <DialogDescription className="text-white/70">
            {pix ? 'Cobrança Pix já criada' : validQuote ? `R$ ${validQuote.amountBrl.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'Consultando valor atualizado…'}
            {isPlan ? (request?.item.kind === 'plan' && request.item.interval === 'year' ? ' por ano' : ' por mês') : ''} · Mercado Pago
          </DialogDescription>
        </DialogHeader>

        {pix ? (
          <div className="flex flex-col items-center gap-3">
            {pix.image ? (
              <img src={pix.image} alt="QR Code Pix" className="h-56 w-56 rounded-lg bg-white p-2" />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center"><LoaderCircle className="animate-spin" /></div>
            )}
            {pix.code && (
              <button
                type="button"
                className={btn}
                onClick={() => {
                  void navigator.clipboard.writeText(pix.code!);
                  setCopied(true);
                }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span className="min-w-0 truncate">{copied ? 'Código copiado' : 'Copiar código Pix'}</span>
              </button>
            )}
            <p className="text-center text-xs text-white/70">Pague no app do seu banco. A liberação é automática assim que o pagamento for aprovado.</p>
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm w-full" disabled={busy === 'check'} onClick={() => void verify(true)}>
              {busy === 'check' ? <LoaderCircle size={14} className="animate-spin" /> : null} Já paguei
            </button>
            {pending && <p className="text-xs text-white/70">Ainda não recebemos a confirmação. Tente de novo em alguns segundos.</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button type="button" className={btn} disabled={!validQuote || busy !== null} onClick={() => void go('pix')}>
              {busy === 'pix' ? <LoaderCircle size={18} className="animate-spin" /> : <QrCode size={18} />}
              <span><strong className="block">Pagar com Pix</strong><span className="text-xs text-white/70">QR Code na hora, liberação automática{isPlan ? ' · vale 1 período' : ''}</span></span>
            </button>
            {isPlan && (
              <button type="button" className={btn} disabled={!validQuote || busy !== null} onClick={() => void go('subscription')}>
                {busy === 'subscription' ? <LoaderCircle size={18} className="animate-spin" /> : <Repeat size={18} />}
                <span><strong className="block">Assinatura no cartão</strong><span className="text-xs text-white/70">Renovação automática no Mercado Pago</span></span>
              </button>
            )}
            <button type="button" className={btn} disabled={!validQuote || busy !== null} onClick={() => void go('checkout')}>
              {busy === 'checkout' ? <LoaderCircle size={18} className="animate-spin" /> : <CreditCard size={18} />}
              <span><strong className="block">Cartão ou Pix no Mercado Pago</strong><span className="text-xs text-white/70">Página segura do Mercado Pago</span></span>
            </button>

          </div>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

/** On the account page, confirms a purchase when the buyer comes back from Mercado Pago. */
export function useMercadoPagoReturn(onResult: (r: { type: 'success' | 'error'; text: string }) => void) {
  const check = useServerFn(checkMercadoPagoPurchase);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mp') !== 'return') return;
    const paymentId = params.get('payment_id') || params.get('collection_id') || undefined;
    const preapprovalId = params.get('preapproval_id') || undefined;
    const clean = () => {
      ['mp', 'payment_id', 'collection_id', 'preapproval_id', 'status', 'collection_status', 'external_reference', 'payment_type', 'merchant_order_id', 'preference_id', 'site_id', 'processing_mode', 'merchant_account_id'].forEach((k) => params.delete(k));
      const q = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
    };
    if (!paymentId && !preapprovalId) return clean();
    void check({ data: { paymentId: paymentId && /^\d+$/.test(paymentId) ? paymentId : undefined, preapprovalId } }).then((res) => {
      clean();
      if (res.status === 'paid') { window.dispatchEvent(new CustomEvent('clauthor:credits-updated')); onResult({ type: 'success', text: `Pagamento confirmado: ${res.title}. Já está liberado na sua conta.` }); }
      else if (res.status === 'pending') onResult({ type: 'success', text: 'Pagamento em análise no Mercado Pago. A liberação é automática quando for aprovado.' });
      else onResult({ type: 'error', text: 'Não conseguimos confirmar os créditos agora. Se você pagou, não faça outro pagamento; consulte seu saldo ou fale com o suporte.' });
    }).catch(() => onResult({type:'error',text:'Falha ao sincronizar pagamento. Não pague novamente; atualize seu saldo.'}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}


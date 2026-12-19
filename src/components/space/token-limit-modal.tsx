
import { useEffect, useState } from 'react';
import Link from '@/lib/next-compat/link';
import { Zap, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export function TokenLimitGate() {
  const [exhausted, setExhausted] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const checkBalance = async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return;
      const { data, error } = await supabase
        .from('company_profiles')
        .select('tokens_used, tokens_limit, tokens_reserved')
        .eq('id', session.session.user.id)
        .maybeSingle();
      if (cancelled || error || !data) return;
      const row = data as { tokens_used: number; tokens_limit: number; tokens_reserved?: number };
      const effectiveUsed = Number(row.tokens_used ?? 0) + Number(row.tokens_reserved ?? 0);
      setExhausted(row.tokens_limit > 0 && effectiveUsed >= row.tokens_limit);
    };
    void checkBalance();
    const onCreditsUpdated = () => {
      setDismissed(false);
      void checkBalance();
    };
    window.addEventListener('clauthor:credits-updated', onCreditsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('clauthor:credits-updated', onCreditsUpdated);
    };
  }, []);

  useEffect(() => {
    if (!exhausted || dismissed) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDismissed(true); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [exhausted, dismissed]);

  if (!exhausted || dismissed) return null;

  const close = () => setDismissed(true);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="token-limit-title"
      onClick={close}
      style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'hsl(0 0% 0% / 0.6)', backdropFilter: 'blur(4px)' }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 420, padding: 32, borderRadius: 20, background: '#0b0b0c', border: '1px solid #27272a', color: '#fafafa', boxShadow: '0 24px 64px hsl(0 0% 0% / 0.5)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'hsl(0 85% 55% / 0.14)', color: '#f87171' }}>
            <Zap size={20} />
          </span>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar"
            style={{ width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a1a1aa', border: '1px solid #27272a', background: 'transparent', cursor: 'pointer' }}
          >
            <X size={16} />
          </button>
        </div>
        <h2 id="token-limit-title" style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-.02em', lineHeight: 1.2, color: '#fafafa' }}>Suas palavras processadas acabaram</h2>
        <p style={{ marginTop: 12, fontSize: 14, lineHeight: 1.6, color: '#a1a1aa' }}>
          Você usou todo o limite do seu plano. Para continuar gerando respostas com os agentes, escolha um plano com mais palavras processadas.
        </p>
        <div style={{ marginTop: 28, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link href="/space?view=account" onClick={close} className="ds-btn ds-btn-primary" style={{ flex: 1, justifyContent: 'center' }}>Comprar tokens</Link>
          <Link href="/space?view=account&tab=plans" onClick={close} className="ds-btn ds-btn-secondary" style={{ flex: 1, justifyContent: 'center' }}>Ver planos</Link>
        </div>
      </div>
    </div>
  );
}

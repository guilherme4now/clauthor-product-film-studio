import { useEffect, useState } from 'react';
import { Check, Copy, Gift, MessageCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { generateReferralCode } from '@/lib/admin/growth-engine';

export function ViralReferralCard({ compact = false }: { compact?: boolean }) {
  const [refCode, setRefCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!active || !data.user) return;
      const name =
        (data.user.user_metadata?.full_name as string | undefined) ||
        data.user.email ||
        'CLAUTHOR';
      setRefCode(generateReferralCode(data.user.id, name));
    });
    return () => {
      active = false;
    };
  }, []);

  if (!refCode) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://clauthor.com';
  const shareUrl = `${origin}/login?ref=${encodeURIComponent(refCode)}`;
  const waText = encodeURIComponent(
    `Olha as fotos de estúdio que eu acabei de criar em segundos com IA! Crie sua conta pelo meu link e ganhe bônus: ${shareUrl}`,
  );

  return (
    <div
      style={{
        border: '1px solid rgba(255, 255, 255, 0.08)',
        background: 'rgba(255, 255, 255, 0.02)',
        borderRadius: 14,
        padding: compact ? '12px 14px' : '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#f4f4f5' }}>
          <Gift size={13} color="#a1a1aa" /> Indique amigos e ganhe bônus
        </span>
        <code style={{ fontSize: 10.5, color: '#a1a1aa', fontWeight: 600, letterSpacing: '0.06em' }}>{refCode}</code>
      </div>
      <p style={{ margin: 0, fontSize: 11.5, color: '#8e8e97', lineHeight: 1.45 }}>
        Cada amigo que assinar pelo seu link libera <strong style={{ color: '#f4f4f5' }}>+100.000 tokens</strong> na sua conta.
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
        <button
          type="button"
          className="ds-btn ds-btn-secondary ds-btn-sm"
          onClick={() => {
            void navigator.clipboard?.writeText(shareUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2200);
          }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? 'Link copiado' : 'Copiar link'}
        </button>
        <a
          href={`https://wa.me/?text=${waText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="ds-btn ds-btn-secondary ds-btn-sm"
          style={{ textDecoration: 'none' }}
        >
          <MessageCircle size={12} /> Enviar no WhatsApp
        </a>
      </div>
    </div>
  );
}

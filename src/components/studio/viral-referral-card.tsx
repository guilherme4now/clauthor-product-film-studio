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
        border: '1px solid rgba(56, 189, 248, 0.28)',
        background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.08), rgba(16, 185, 129, 0.04))',
        borderRadius: 14,
        padding: compact ? '10px 12px' : '12px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text)' }}>
          <Gift size={13} color="#38BDF8" /> Indique amigos e ganhe fotos grátis
        </span>
        <code style={{ fontSize: 11, color: '#38BDF8', fontWeight: 700 }}>{refCode}</code>
      </div>
      <p style={{ margin: 0, fontSize: 11.5, color: 'var(--text-2)', lineHeight: 1.45 }}>
        Compartilhe seu link exclusivo. Cada amigo que assinar libera <strong>+100.000 tokens bônus</strong> na sua conta.
      </p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
          {copied ? 'Link copiado!' : 'Copiar meu link'}
        </button>
        <a
          href={`https://wa.me/?text=${waText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="ds-btn ds-btn-primary ds-btn-sm"
          style={{ textDecoration: 'none' }}
        >
          <MessageCircle size={12} /> Enviar no WhatsApp
        </a>
      </div>
    </div>
  );
}

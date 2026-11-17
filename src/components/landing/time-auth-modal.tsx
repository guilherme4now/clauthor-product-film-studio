
import { FormEvent, useEffect, useState } from 'react';
import { ArrowRight, Mail, MessageCircle, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { normalizeWhatsappDigits, whatsappPseudoEmail } from '@/lib/whatsapp-auth';

interface Props {
  onClose: () => void;
  onAuthenticated: () => void;
}

type AuthMethod = 'whatsapp' | 'email';

export function TimeAuthModal({ onClose, onAuthenticated }: Props) {
  const [method, setMethod] = useState<AuthMethod>('whatsapp');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const normalizedDigits = method === 'whatsapp' ? normalizeWhatsappDigits(identifier) : null;
    if (method === 'whatsapp' && !normalizedDigits) {
      setError('Digite um número de celular com DDD (11 dígitos).');
      setSaving(false);
      return;
    }
    const credentials = method === 'whatsapp' && normalizedDigits
      ? { email: whatsappPseudoEmail(normalizedDigits), password }
      : { email: identifier.trim(), password };
    const { error: signInError } = await supabase.auth.signInWithPassword(credentials);
    if (signInError) {
      setError('Não conseguimos entrar com esses dados. Confira e tente novamente.');
      setSaving(false);
      return;
    }
    onAuthenticated();
  };

  return (
    <div className="time-modal-overlay" onClick={onClose}>
      <div className="time-modal-panel time-auth-modal" onClick={(event) => event.stopPropagation()}>
        <button className="time-modal-close" onClick={onClose} aria-label="Fechar">
          <X size={18} />
        </button>
        <div className="time-modal-header">
          <span className="time-modal-icon" style={{ color: '#00d4b8' }}><MessageCircle size={24} /></span>
          <div>
            <span className="time-modal-label">CONTINUE DE ONDE PAROU</span>
            <h2>Entre para usar este time de agentes</h2>
            <p>WhatsApp é o caminho mais rápido. O e-mail continua disponível.</p>
          </div>
        </div>
        <div className="time-auth-tabs">
          <button type="button" className={method === 'whatsapp' ? 'is-active' : ''} onClick={() => { setMethod('whatsapp'); setIdentifier(''); setError(''); }}>
            <MessageCircle size={15} /> WhatsApp
          </button>
          <button type="button" className={method === 'email' ? 'is-active' : ''} onClick={() => { setMethod('email'); setIdentifier(''); setError(''); }}>
            <Mail size={15} /> E-mail
          </button>
        </div>
        <form className="time-auth-form" onSubmit={signIn}>
          <label>
            {method === 'whatsapp' ? 'Número do WhatsApp' : 'E-mail'}
            <input
              type={method === 'email' ? 'email' : 'tel'}
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder={method === 'whatsapp' ? '(11) 99999-9999' : 'voce@empresa.com'}
              required
              autoFocus
            />
          </label>
          <label>
            Senha
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Sua senha" minLength={6} required />
          </label>
          {error && <p className="auth-error">{error}</p>}
          <button className="btn-primary time-auth-submit" type="submit" disabled={saving}>
            {saving ? 'Entrando...' : 'Entrar e continuar'} <ArrowRight size={15} />
          </button>
        </form>
        <a className="time-auth-create" href="/login">Ainda não tenho conta. Criar meu espaço completo <ArrowRight size={14} /></a>
      </div>
    </div>
  );
}


import { invokeFunction } from '@/lib/backend/invoke';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, LoaderCircle, LogOut, MessageCircle, QrCode, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type ReplyMode = 'self' | 'allowlist' | 'everyone';
type Connection = { instanceName: string; status: 'disconnected' | 'connecting' | 'connected' | 'error'; phoneNumber?: string | null; replyMode?: ReplyMode; allowedNumbers?: string[] };

const REPLY_OPTIONS: { value: ReplyMode; label: string; hint: string }[] = [
  { value: 'self', label: 'Só eu', hint: 'Os agentes respondem só na conversa com você mesmo no WhatsApp.' },
  { value: 'allowlist', label: 'Números autorizados', hint: 'Os agentes respondem só os números que você listar.' },
  { value: 'everyone', label: 'Qualquer pessoa', hint: 'Os agentes respondem todo mundo que mandar mensagem (menos grupos).' },
];

type Props = { userId: string; onClose: () => void; onStateChange: (status: 'connected' | 'disconnected') => void };

function qrImageSource(value: string) {
  return value.startsWith('data:image/') ? value : `data:image/png;base64,${value}`;
}

type WelcomeState = { status: 'sent' | 'already_sent' | 'pending' | 'skipped' | 'failed'; error?: string } | null | undefined;

function welcomeFeedback(welcome: WelcomeState): string {
  if (welcome?.status === 'sent') return 'WhatsApp conectado. A saudação com seu serviço contratado foi enviada na conversa com você mesmo.';
  if (welcome?.status === 'already_sent') return 'WhatsApp conectado. A saudação automática já foi enviada anteriormente.';
  if (welcome?.status === 'pending') return 'WhatsApp conectado. A saudação automática está sendo enviada.';
  if (welcome?.status === 'skipped') return 'WhatsApp conectado. A saudação será enviada assim que o número for identificado.';
  if (welcome?.status === 'failed') return `WhatsApp conectado, mas a saudação não foi enviada. ${welcome.error ?? 'Ela será tentada novamente na próxima atualização.'}`;
  return 'WhatsApp conectado.';
}

export function WhatsAppConnectionPanel({ userId, onClose, onStateChange }: Props) {
  const defaultInstance = useMemo(() => `clauthor_user_${userId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}`, [userId]);
  const [instanceName, setInstanceName] = useState(defaultInstance);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [replyMode, setReplyMode] = useState<ReplyMode>('self');
  const [numbersText, setNumbersText] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');

  const call = useCallback(async (action: 'connect' | 'status' | 'disconnect' | 'settings', extra: Record<string, unknown> = {}) => {
    const { data, error: invokeError } = await invokeFunction('manage-whatsapp', {
      body: { action, instanceName: instanceName.trim(), ...extra },
    });
    if (invokeError) throw new Error(invokeError.message || 'Não foi possível falar com o servidor.');
    if (data?.error) throw new Error(data.error);
    return data as { connection: Connection; qrCode?: string | null; welcome?: { status: 'sent' | 'already_sent' | 'pending' | 'skipped' | 'failed'; error?: string } | null };
  }, [instanceName]);

  const refreshStatus = useCallback(async () => {
    try {
      const data = await call('status');
      setConnection(data.connection);
      if (data.connection.status === 'connected') {
        onStateChange('connected');
        setMessage(welcomeFeedback(data.welcome));
      }
    } catch {
      // Enquanto a função ainda não estiver publicada, não transformar o polling em erro visual.
    }
  }, [call, onStateChange]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await call('status');
        if (!active) return;
        setConnection(data.connection);
        if (data.connection.status === 'connected') onStateChange('connected');
      } catch {
        // Primeira abertura sem conexão é um estado normal.
      }
    })();
    return () => { active = false; };
  }, [call, onStateChange]);

  useEffect(() => {
    if (!connection) return;
    if (connection.replyMode) setReplyMode(connection.replyMode);
    if (connection.allowedNumbers) setNumbersText(connection.allowedNumbers.join('\n'));
  }, [connection?.replyMode, connection?.allowedNumbers?.join(',')]);

  const saveSettings = async () => {
    setSavingSettings(true); setSettingsMessage(''); setError('');
    try {
      const allowedNumbers = numbersText.split(/[\n,;]+/).map((n) => n.trim()).filter(Boolean);
      const data = await call('settings', { replyMode, allowedNumbers });
      setConnection(data.connection);
      setSettingsMessage('Preferência salva.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSavingSettings(false);
    }
  };

  useEffect(() => {
    if (!connection || connection.status === 'connected' || connection.status === 'disconnected') return;
    const timer = window.setInterval(refreshStatus, 4000);
    return () => window.clearInterval(timer);
  }, [connection, refreshStatus]);

  const connect = async () => {
    setLoading(true); setError(''); setMessage(''); setQrCode(null);
    try {
      const data = await call('connect');
      setConnection(data.connection);
      setQrCode(data.qrCode ?? null);
      if (data.connection.status === 'connected') {
        onStateChange('connected');
        setMessage(welcomeFeedback(data.welcome));
      } else {
        setMessage('Aponte a câmera do WhatsApp para o QR Code.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível iniciar a conexão.');
      setConnection({ instanceName, status: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const disconnect = async () => {
    setLoading(true); setError('');
    try {
      const data = await call('disconnect');
      setConnection(data.connection); setQrCode(null); setMessage('WhatsApp desconectado.'); onStateChange('disconnected');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível desconectar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ms-overlay" role="dialog" aria-modal="true" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="ms-modal" style={{ maxWidth: 500 }}>
        <button className="ms-modal-close" aria-label="Fechar" onClick={onClose}><X size={18} /></button>
        <div className="ms-modal-icon"><MessageCircle size={28} /></div>
        <h2>Conectar seu WhatsApp</h2>
        <p>Esta conexão pertence somente à sua conta do ClAuthor. Depois de conectar, as mensagens serão encaminhadas para os agentes desta conta.</p>
        <div className="ms-modal-note"><ShieldCheck size={14} /> O token da Evolution fica no backend e não é exposto ao usuário.</div>

        <label style={{ display: 'grid', gap: 6, textAlign: 'left', marginTop: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>Nome da sua instância</span>
          <input className="ds-input" value={instanceName} onChange={(event) => setInstanceName(event.target.value)} disabled={loading || connection?.status === 'connected'} placeholder="clauthor_user_123" />
          <span style={{ fontSize: 11, color: 'var(--text-3)' }}>Use letras, números, hífen ou sublinhado. O nome precisa ser exclusivo.</span>
        </label>

        {connection?.status === 'connected' ? (
          <div style={{ marginTop: 18, padding: 16, borderRadius: 12, background: 'rgba(57,230,160,.08)', border: '1px solid rgba(57,230,160,.25)', textAlign: 'center' }}>
            <CheckCircle2 size={30} color="var(--success)" />
            <strong style={{ display: 'block', marginTop: 8 }}>WhatsApp conectado</strong>
            <span style={{ display: 'block', marginTop: 4, color: 'var(--text-2)', fontSize: 12 }}>{connection.phoneNumber ? `Número: ${connection.phoneNumber}` : `Instância: ${connection.instanceName}`}</span>
            <span style={{ display: 'block', marginTop: 8, color: 'var(--text-2)', fontSize: 12 }}>Para falar com os agentes, abra no WhatsApp a conversa com você mesmo e mande, por exemplo: “Crie uma imagem do meu produto em clima de Natal”.</span>
          </div>
        ) : qrCode ? (
          <div style={{ marginTop: 18, textAlign: 'center' }}>
            <div style={{ display: 'inline-flex', padding: 14, background: '#fff', borderRadius: 14 }}><img src={qrImageSource(qrCode)} alt="QR Code para conectar o WhatsApp" width={260} height={260} style={{ display: 'block' }} /></div>
            <p style={{ fontSize: 12, color: 'var(--text-2)', margin: '12px 0 0' }}><QrCode size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} /> Abra o WhatsApp → Aparelhos conectados → Conectar aparelho.</p>
          </div>
        ) : connection?.status === 'connecting' ? (
          <div style={{ marginTop: 18, padding: 22, textAlign: 'center', borderRadius: 12, background: 'var(--surface-2)' }}><LoaderCircle size={25} className="ms-spinner" /><p style={{ margin: '10px 0 0', fontSize: 13 }}>Aguardando o QR Code da Evolution...</p></div>
        ) : null}

        {connection && connection.status !== 'disconnected' && (
          <fieldset style={{ marginTop: 16, border: '1px solid var(--border)', borderRadius: 12, padding: 14, textAlign: 'left' }}>
            <legend style={{ fontSize: 12, fontWeight: 600, padding: '0 6px' }}>Quem os agentes respondem</legend>
            <div style={{ display: 'grid', gap: 8 }}>
              {REPLY_OPTIONS.map((option) => (
                <label key={option.value} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
                  <input type="radio" name="reply-mode" value={option.value} checked={replyMode === option.value} onChange={() => setReplyMode(option.value)} style={{ marginTop: 3 }} />
                  <span><strong style={{ fontSize: 13 }}>{option.label}</strong><span style={{ display: 'block', fontSize: 11, color: 'var(--text-3)' }}>{option.hint}</span></span>
                </label>
              ))}
            </div>
            {replyMode === 'allowlist' && (
              <label style={{ display: 'grid', gap: 6, marginTop: 10 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Números autorizados (um por linha, com DDI e DDD)</span>
                <textarea className="ds-input" rows={3} value={numbersText} onChange={(event) => setNumbersText(event.target.value)} placeholder="5511999998888" />
              </label>
            )}
            <button className="ds-btn ds-btn-ghost" type="button" onClick={saveSettings} disabled={savingSettings} style={{ marginTop: 10 }}>{savingSettings ? 'Salvando...' : 'Salvar preferência'}</button>
            {settingsMessage && <span style={{ marginLeft: 10, fontSize: 12, color: 'var(--success)' }}>{settingsMessage}</span>}
          </fieldset>
        )}

        {message && <p className="auth-success" style={{ marginTop: 12 }}>{message}</p>}
        {error && <div className="ms-chat-error" style={{ marginTop: 12 }}>{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
          {connection?.status === 'connected' ? (
            <button className="ms-hire-btn" type="button" onClick={disconnect} disabled={loading}><LogOut size={14} /> {loading ? 'Desconectando...' : 'Desconectar'}</button>
          ) : (
            <button className="ms-hire-btn" type="button" onClick={connect} disabled={loading || !instanceName.trim()}>{loading ? <LoaderCircle size={15} className="ms-spinner" /> : qrCode ? <RefreshCw size={14} /> : <QrCode size={14} />} {loading ? 'Conectando...' : qrCode ? 'Gerar novo QR Code' : 'Conectar e gerar QR Code'}</button>
          )}
          <button className="ds-btn ds-btn-ghost" type="button" onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

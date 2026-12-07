import { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

import { getPostizChannels, schedulePostizPost } from '@/lib/social/postiz.functions';
import {
  DEFAULT_POSTIZ_API_URL,
  formatPostizProviderLabel,
  type PostizChannel,
} from '@/lib/social/postiz-types';

const STORAGE_KEY_API_KEY = 'clauthor_postiz_user_key';
const STORAGE_KEY_API_URL = 'clauthor_postiz_user_url';

export interface PostizScheduleModalProps {
  open: boolean;
  onClose: () => void;
  imageUrl: string;
  title: string;
  initialCaption: string;
  filename?: string;
}

function defaultScheduleLocalValue(): string {
  const target = new Date(Date.now() + 2 * 60 * 60 * 1000);
  target.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

function readLocalCredential(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function PostizScheduleModal({
  open,
  onClose,
  imageUrl,
  title,
  initialCaption,
  filename,
}: PostizScheduleModalProps) {
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [source, setSource] = useState<'admin' | 'user' | 'none'>('none');
  const [channels, setChannels] = useState<PostizChannel[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [caption, setCaption] = useState(initialCaption);
  const [mode, setMode] = useState<'schedule' | 'now'>('schedule');
  const [scheduledAt, setScheduledAt] = useState<string>(defaultScheduleLocalValue);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Per-user private Postiz credentials (stored only in this browser, isolated from other users)
  const [userApiKey, setUserApiKey] = useState<string>(() => readLocalCredential(STORAGE_KEY_API_KEY));
  const [userApiUrl, setUserApiUrl] = useState<string>(() => readLocalCredential(STORAGE_KEY_API_URL));

  useEffect(() => {
    if (!open) return;
    setCaption(initialCaption);
    setErrorMsg(null);
    setSuccessMsg(null);
    setScheduledAt(defaultScheduleLocalValue());
  }, [open, initialCaption]);

  const loadChannels = async (overrideKey?: string, overrideUrl?: string) => {
    setLoading(true);
    setErrorMsg(null);
    const keyToUse = (overrideKey ?? userApiKey).trim();
    const urlToUse = (overrideUrl ?? userApiUrl).trim();
    try {
      const res = await getPostizChannels({
        data: {
          userApiKey: keyToUse || undefined,
          userApiUrl: urlToUse || undefined,
        },
      });
      setConfigured(res.configured);
      setIsAdmin(Boolean(res.isAdmin));
      setSource(res.source ?? 'none');
      setChannels(res.channels);
      if (res.channels.length > 0) {
        setSelectedIds((prev) =>
          prev.length > 0 && prev.every((id) => res.channels.some((c) => c.id === id))
            ? prev
            : [res.channels[0].id],
        );
      } else {
        setSelectedIds([]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível consultar o Postiz.';
      setErrorMsg(msg);
      setConfigured(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadChannels();
    }
  }, [open]);

  const selectedChannels = useMemo(
    () => channels.filter((ch) => selectedIds.includes(ch.id)),
    [channels, selectedIds],
  );

  if (!open) return null;

  const handleSaveUserKey = () => {
    const cleanKey = userApiKey.trim();
    const cleanUrl = userApiUrl.trim();
    if (!cleanKey) {
      setErrorMsg('Cole sua POSTIZ_API_KEY antes de conectar.');
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY_API_KEY, cleanKey);
      if (cleanUrl) {
        window.localStorage.setItem(STORAGE_KEY_API_URL, cleanUrl);
      } else {
        window.localStorage.removeItem(STORAGE_KEY_API_URL);
      }
    } catch {
      // ignore storage errors
    }
    void loadChannels(cleanKey, cleanUrl);
  };

  const handleDisconnectUserKey = () => {
    setUserApiKey('');
    setUserApiUrl('');
    try {
      window.localStorage.removeItem(STORAGE_KEY_API_KEY);
      window.localStorage.removeItem(STORAGE_KEY_API_URL);
    } catch {
      // ignore
    }
    void loadChannels('', '');
  };

  const toggleChannel = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async () => {
    if (selectedChannels.length === 0) {
      setErrorMsg('Selecione pelo menos 1 rede social conectada.');
      return;
    }
    if (!caption.trim()) {
      setErrorMsg('Escreva uma legenda antes de publicar ou agendar.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const isoDate =
        mode === 'schedule' ? new Date(scheduledAt).toISOString() : undefined;

      const res = await schedulePostizPost({
        data: {
          channels: selectedChannels.map((ch) => ({
            id: ch.id,
            identifier: ch.identifier,
          })),
          caption: caption.trim(),
          mode,
          scheduledAt: isoDate,
          mediaUrl: imageUrl,
          filename: filename || 'clauthor-art.png',
          userApiKey: userApiKey.trim() || undefined,
          userApiUrl: userApiUrl.trim() || undefined,
        },
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar para o Postiz.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Agendar ou publicar com Postiz"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: 'rgba(5, 7, 14, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 560,
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: 20,
          border: '1px solid rgba(255,255,255,0.12)',
          background: 'linear-gradient(180deg, #131624 0%, #0c0e18 100%)',
          color: '#f8fafc',
          padding: 22,
          boxShadow: '0 24px 64px rgba(0,0,0,0.55)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#a78bfa', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <CalendarClock size={13} /> Postiz · Publicação & Agendamento + MCP
            </div>
            <h3 style={{ margin: '4px 0 0', fontSize: 18, fontWeight: 700, color: '#ffffff' }}>
              Publicar ou agendar nas redes sociais
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'rgba(226,232,240,0.72)' }}>
              Instagram, TikTok, LinkedIn, YouTube, X, Threads e Pinterest — 100% privado na sua conta Postiz.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#e2e8f0',
              borderRadius: 10,
              width: 32,
              height: 32,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Art preview strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: 10,
            borderRadius: 14,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <img
            src={imageUrl}
            alt={title}
            style={{
              width: 56,
              height: 56,
              borderRadius: 10,
              objectFit: 'cover',
              flexShrink: 0,
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {title}
            </div>
            <div style={{ fontSize: 11, color: 'rgba(226,232,240,0.68)', marginTop: 2 }}>
              0 créditos no Clauthor · Envio direto para a sua conta Postiz (Cloud ou Docker Open-Source).
            </div>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '28px 12px', textAlign: 'center', color: 'rgba(226,232,240,0.75)', fontSize: 13 }}>
            <LoaderCircle size={20} className="ms-spinner" style={{ margin: '0 auto 8px', display: 'block' }} />
            Consultando canais conectados no Postiz...
          </div>
        ) : configured === false ? (
          <div
            style={{
              borderRadius: 14,
              border: '1px solid rgba(167, 139, 250, 0.28)',
              background: 'rgba(139, 92, 246, 0.08)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, color: '#ddd6fe' }}>
              <Sparkles size={16} /> Conecte sua conta Postiz (Cloud ou Docker grátis)
            </div>
            <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.55, color: 'rgba(241,245,249,0.88)', display: 'flex', flexDirection: 'column', gap: 5 }}>
              <li>
                Crie sua conta em <strong>postiz.com</strong> ou rode o <strong>Postiz Open-Source no Docker</strong> (grátis).
              </li>
              <li>
                Conecte suas redes sociais lá dentro e copie sua chave em <strong>Settings → Developers → Public API</strong>.
              </li>
              <li>
                Cole sua chave abaixo — ela fica salva só no seu navegador e nunca é compartilhada com outros usuários.
              </li>
            </ol>

            {/* Per-user key input */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                type="password"
                value={userApiKey}
                onChange={(e) => setUserApiKey(e.target.value)}
                placeholder="Cole sua POSTIZ_API_KEY aqui"
                style={{
                  width: '100%',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.16)',
                  background: 'rgba(0,0,0,0.28)',
                  color: '#fff',
                  padding: '9px 12px',
                  fontSize: 12.5,
                }}
              />
              <input
                type="url"
                value={userApiUrl}
                onChange={(e) => setUserApiUrl(e.target.value)}
                placeholder={`URL opcional (padrão: ${DEFAULT_POSTIZ_API_URL})`}
                style={{
                  width: '100%',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(0,0,0,0.22)',
                  color: '#e2e8f0',
                  padding: '8px 12px',
                  fontSize: 12,
                }}
              />
            </div>

            {errorMsg && (
              <div style={{ fontSize: 12, color: '#fca5a5', background: 'rgba(239,68,68,0.12)', padding: '8px 10px', borderRadius: 10 }}>
                {errorMsg}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
              <button
                type="button"
                onClick={handleSaveUserKey}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 14px',
                  borderRadius: 10,
                  background: '#7c3aed',
                  border: 'none',
                  color: '#fff',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <KeyRound size={14} /> Conectar meu Postiz
              </button>
              {isAdmin && (
                <a
                  href="/admin"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '9px 14px',
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.14)',
                    color: '#e2e8f0',
                    fontSize: 12.5,
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  <Settings2 size={14} /> Admin → APIs
                </a>
              )}
              <a
                href="https://docs.postiz.com/public-api"
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'transparent',
                  border: '1px solid rgba(255,255,255,0.14)',
                  color: '#cbd5e1',
                  fontSize: 12.5,
                  textDecoration: 'none',
                }}
              >
                <ExternalLink size={13} /> Docs & MCP
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* Connection badge + disconnect */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 11.5, color: 'rgba(203,213,225,0.8)' }}>
              <span>
                Conectado via: <strong>{source === 'user' ? 'Sua chave privada Postiz' : 'Chave Admin Clauthor'}</strong>
              </span>
              {source === 'user' && (
                <button
                  type="button"
                  onClick={handleDisconnectUserKey}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#fca5a5',
                    fontSize: 11.5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={11} /> Trocar chave
                </button>
              )}
            </div>

            {/* Channels selector */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#cbd5e1', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  1. Escolha os canais ({selectedIds.length} selecionado{selectedIds.length === 1 ? '' : 's'})
                </label>
                <button
                  type="button"
                  onClick={() => void loadChannels()}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#a78bfa',
                    fontSize: 11.5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <RefreshCw size={11} /> Atualizar canais
                </button>
              </div>

              {channels.length === 0 ? (
                <div style={{ fontSize: 12.5, color: '#fde68a', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.28)', borderRadius: 12, padding: 12 }}>
                  Seu Postiz está conectado, mas ainda não há redes sociais vinculadas lá dentro. Acesse o painel do Postiz, conecte seu Instagram/TikTok/LinkedIn e clique em <strong>Atualizar canais</strong>.
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {channels.map((ch) => {
                    const active = selectedIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleChannel(ch.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '7px 12px',
                          borderRadius: 12,
                          border: active ? '1px solid #8b5cf6' : '1px solid rgba(255,255,255,0.12)',
                          background: active ? 'rgba(139,92,246,0.2)' : 'rgba(255,255,255,0.04)',
                          color: '#fff',
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {ch.picture && (
                          <img
                            src={ch.picture}
                            alt=""
                            style={{ width: 20, height: 20, borderRadius: '50%', objectFit: 'cover' }}
                          />
                        )}
                        <span>{ch.name}</span>
                        <span style={{ fontSize: 10.5, color: 'rgba(226,232,240,0.68)', fontWeight: 500 }}>
                          · {formatPostizProviderLabel(ch.identifier)}
                        </span>
                        {active && <Check size={13} color="#c4b5fd" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Caption */}
            <div>
              <label
                htmlFor="postiz-caption-input"
                style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#cbd5e1', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}
              >
                2. Legenda da publicação
              </label>
              <textarea
                id="postiz-caption-input"
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Escreva a legenda e hashtags do seu post..."
                style={{
                  width: '100%',
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: 'rgba(255,255,255,0.04)',
                  color: '#f8fafc',
                  padding: '10px 12px',
                  fontSize: 13,
                  lineHeight: 1.5,
                  resize: 'vertical',
                }}
              />
            </div>

            {/* Mode + Schedule time */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#cbd5e1', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                3. Quando publicar?
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setMode('schedule')}
                  style={{
                    flex: 1,
                    minWidth: 160,
                    padding: '9px 12px',
                    borderRadius: 11,
                    border: mode === 'schedule' ? '1px solid #8b5cf6' : '1px solid rgba(255,255,255,0.12)',
                    background: mode === 'schedule' ? 'rgba(139,92,246,0.2)' : 'rgba(255,255,255,0.04)',
                    color: '#fff',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <CalendarClock size={14} /> Agendar data/hora
                </button>
                <button
                  type="button"
                  onClick={() => setMode('now')}
                  style={{
                    flex: 1,
                    minWidth: 160,
                    padding: '9px 12px',
                    borderRadius: 11,
                    border: mode === 'now' ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.12)',
                    background: mode === 'now' ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.04)',
                    color: '#fff',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <Send size={14} /> Publicar agora
                </button>
              </div>

              {mode === 'schedule' && (
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  style={{
                    width: '100%',
                    borderRadius: 11,
                    border: '1px solid rgba(255,255,255,0.14)',
                    background: 'rgba(255,255,255,0.05)',
                    color: '#f8fafc',
                    padding: '9px 12px',
                    fontSize: 13,
                  }}
                />
              )}
            </div>

            {errorMsg && (
              <div style={{ fontSize: 12.5, color: '#fca5a5', background: 'rgba(239,68,68,0.14)', border: '1px solid rgba(239,68,68,0.28)', borderRadius: 11, padding: '9px 12px' }}>
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div style={{ fontSize: 12.5, color: '#6ee7b7', background: 'rgba(16,185,129,0.14)', border: '1px solid rgba(16,185,129,0.32)', borderRadius: 11, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Footer actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '10px 16px',
                  borderRadius: 11,
                  border: '1px solid rgba(255,255,255,0.14)',
                  background: 'transparent',
                  color: '#cbd5e1',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Fechar
              </button>
              <button
                type="button"
                disabled={submitting || channels.length === 0 || selectedIds.length === 0}
                onClick={() => void handleSubmit()}
                style={{
                  padding: '10px 18px',
                  borderRadius: 11,
                  border: 'none',
                  background: mode === 'now' ? '#10b981' : '#7c3aed',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: submitting || channels.length === 0 ? 'not-allowed' : 'pointer',
                  opacity: submitting || channels.length === 0 ? 0.6 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                }}
              >
                {submitting ? (
                  <LoaderCircle size={15} className="ms-spinner" />
                ) : mode === 'now' ? (
                  <Send size={14} />
                ) : (
                  <CalendarClock size={14} />
                )}
                {submitting
                  ? 'Enviando...'
                  : mode === 'now'
                    ? 'Publicar agora'
                    : 'Confirmar agendamento'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

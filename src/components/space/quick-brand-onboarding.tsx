import { useEffect, useState } from 'react';
import { ArrowRight, Check, Film, Layers, Sparkles, X } from 'lucide-react';
import { moduleVisible, type ModuleVisibility } from '@/lib/space/module-visibility';
import { loadGlobalBrandKit, saveGlobalBrandKit } from '@/lib/brand-kit-store';

const ONBOARDING_DONE_KEY = 'clauthor_onboarding_v1_done';
export const DEFAULT_NICHE_KEY = 'clauthor_default_niche_v1';
export const ALBUM_READY_RETENTION_EVENT = 'clauthor:album-ready-retention';

const NICHES = [
  'Estética & Beleza',
  'Moda & Loja',
  'Gastronomia',
  'Saúde & Fitness',
  'Imobiliária',
  'Serviços & Consultoria',
  'Tecnologia / Startup',
  'Pet & Família',
] as const;

const COLORS = ['#E5484D', '#e11d48', '#f97316', '#eab308', '#10b981', '#3b82f6', '#8b5cf6', '#fafafa'] as const;

export function QuickBrandOnboarding({
  userId,
  moduleVisibility,
  externalOpen = false,
  onExternalClose,
  onSaved,
  onNavigateFeature,
}: {
  userId?: string;
  moduleVisibility?: ModuleVisibility;
  externalOpen?: boolean;
  onExternalClose?: () => void;
  onSaved?: (niche: string, handle: string) => void;
  onNavigateFeature?: (target: 'reels' | 'creatives' | 'home') => void;
}) {
  const [retentionOpen, setRetentionOpen] = useState(false);
  const [niche, setNiche] = useState('');
  const [handle, setHandle] = useState('');
  const [color, setColor] = useState<string>('#E5484D');
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const open = externalOpen || retentionOpen;

  // Hydrate saved brand kit on mount — NEVER auto-open on entry so album creation has zero friction
  useEffect(() => {
    try {
      const existing = loadGlobalBrandKit();
      const savedNiche = existing.niche || localStorage.getItem(DEFAULT_NICHE_KEY) || '';
      if (savedNiche) setNiche(savedNiche);
      if (existing.handle && existing.handle !== '@suamarca') setHandle(existing.handle);
      if (existing.primaryColor) setColor(existing.primaryColor);
    } catch {
      /* ignore */
    }
  }, []);

  // Open gently ONLY after the user finishes generating their album (high-dopamine retention moment)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let delayTimer: number | null = null;
    const onAlbumReady = () => {
      try {
        const done = localStorage.getItem(ONBOARDING_DONE_KEY);
        const existing = loadGlobalBrandKit();
        const savedNiche = existing.niche || localStorage.getItem(DEFAULT_NICHE_KEY) || '';
        if (done === 'true' || existing.brandName || savedNiche) return;
        delayTimer = window.setTimeout(() => {
          setSavedSuccess(false);
          setRetentionOpen(true);
        }, 3500);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener(ALBUM_READY_RETENTION_EVENT, onAlbumReady);
    return () => {
      window.removeEventListener(ALBUM_READY_RETENTION_EVENT, onAlbumReady);
      if (delayTimer) window.clearTimeout(delayTimer);
    };
  }, []);

  if (!open) return null;

  const closeAll = () => {
    try {
      localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
    } catch {
      /* ignore */
    }
    setRetentionOpen(false);
    setSavedSuccess(false);
    onExternalClose?.();
  };

  const handleComplete = async () => {
    setSaving(true);
    const cleanNiche = niche.trim() || 'Negócios';
    const cleanHandle = handle.trim()
      ? handle.trim().startsWith('@')
        ? handle.trim()
        : `@${handle.trim()}`
      : '@suamarca';
    const cleanBrand = handle.trim().replace(/^@/, '') || cleanNiche;
    try {
      localStorage.setItem(DEFAULT_NICHE_KEY, cleanNiche);
      localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
    } catch {
      /* ignore */
    }
    await saveGlobalBrandKit(
      {
        brandName: cleanBrand,
        handle: cleanHandle,
        niche: cleanNiche,
        primaryColor: color,
        defaultCta: '',
        logoDataUrl: loadGlobalBrandKit().logoDataUrl,
      },
      userId,
    );
    onSaved?.(cleanNiche, cleanHandle);
    setSaving(false);
    if (onNavigateFeature && !externalOpen) {
      setSavedSuccess(true);
    } else {
      setRetentionOpen(false);
      onExternalClose?.();
    }
  };

  const jumpTo = (target: 'reels' | 'creatives' | 'home') => {
    setRetentionOpen(false);
    setSavedSuccess(false);
    onExternalClose?.();
    onNavigateFeature?.(target);
  };

  return (
    <div
      className="qbo-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Personalizar sua marca no Clauthor"
      onClick={closeAll}
    >
      <div className="qbo-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="qbo-close" aria-label="Fechar" onClick={closeAll}>
          <X size={15} />
        </button>

        {savedSuccess ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, textAlign: 'center', padding: '8px 0' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, margin: '0 auto', padding: '4px 12px', borderRadius: 999, background: 'rgba(16,185,129,0.14)', color: '#34d399', fontSize: 11, fontWeight: 700 }}>
              <Check size={13} /> Marca salva com sucesso!
            </div>
            <div className="qbo-header" style={{ marginBottom: 0 }}>
              <h3>O que você quer criar agora com a sua marca?</h3>
              <p>Seu @, segmento e cor principal já estão aplicados em todo o Clauthor.</p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8, textAlign: 'left' }}>
              {(!moduleVisibility || moduleVisible(moduleVisibility, 'reels')) && (<button
                type="button"
                className="btn-primary"
                style={{ justifyContent: 'space-between', padding: '12px 14px', width: '100%' }}
                onClick={() => jumpTo('reels')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Film size={15} /> Criar Reels prontos com minha marca
                </span>
                <ArrowRight size={14} />
              </button>)}
              {(!moduleVisibility || moduleVisible(moduleVisibility, 'creatives')) && (<button
                type="button"
                className="btn-ghost"
                style={{ justifyContent: 'space-between', padding: '12px 14px', width: '100%', border: '1px solid rgba(255,255,255,0.12)' }}
                onClick={() => jumpTo('creatives')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Layers size={15} /> Criar Carrossel editorial
                </span>
                <ArrowRight size={14} />
              </button>)}
              <button
                type="button"
                className="btn-ghost"
                style={{ justifyContent: 'space-between', padding: '12px 14px', width: '100%', border: '1px solid rgba(255,255,255,0.12)' }}
                onClick={() => jumpTo('home')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={15} /> Falar com meu Time de Agentes IA
                </span>
                <ArrowRight size={14} />
              </button>
            </div>
            <button type="button" className="btn-ghost" onClick={closeAll} style={{ margin: '0 auto', fontSize: 12 }}>
              Continuar vendo meu álbum
            </button>
          </div>
        ) : (
          <>
            <div className="qbo-header">
              <span className="qbo-kicker">
                {externalOpen ? 'IDENTIDADE DA MARCA' : 'SEU ÁLBUM FICOU PRONTO · DESBLOQUEIE MAIS'}
              </span>
              <h3>
                {externalOpen
                  ? 'Atualizar marca e segmento'
                  : 'Transforme suas fotos em Reels, Carrosséis e Anúncios com a sua marca'}
              </h3>
              <p>
                {externalOpen
                  ? 'Fica salvo para todos os agentes, Reels e Carrosséis. Você pode trocar quando quiser.'
                  : 'Leva 10 segundos: salve sua marca agora para criar vídeos, carrosséis e campanhas prontas sem configurar nada de novo.'}
              </p>
            </div>

            {!externalOpen && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: 8,
                  marginBottom: 14,
                }}
              >
                <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 11 }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                    <Film size={12} /> Reels IA
                  </strong>
                  <span style={{ opacity: 0.7 }}>Roteiros + assinatura</span>
                </div>
                <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 11 }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                    <Layers size={12} /> Carrosséis
                  </strong>
                  <span style={{ opacity: 0.7 }}>Na sua paleta</span>
                </div>
                <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 11 }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                    <Sparkles size={12} /> Agentes IA
                  </strong>
                  <span style={{ opacity: 0.7 }}>No tom da marca</span>
                </div>
              </div>
            )}

            <div className="qbo-section">
              <span className="qbo-label">Qual é o seu segmento?</span>
              <div className="qbo-chips">
                {NICHES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`qbo-chip${niche === item ? ' is-active' : ''}`}
                    onClick={() => setNiche(item)}
                  >
                    {niche === item && <Check size={11} />}
                    <span>{item}</span>
                  </button>
                ))}
              </div>
              <input
                type="text"
                className="qbo-input"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="Ou digite qualquer outro segmento..."
              />
            </div>

            <div className="qbo-row-2">
              <div className="qbo-section">
                <span className="qbo-label">Sua marca (@instagram)</span>
                <input
                  type="text"
                  className="qbo-input"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="@suamarca"
                />
              </div>
              <div className="qbo-section">
                <span className="qbo-label">Cor principal</span>
                <div className="qbo-swatches">
                  {COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Cor ${hex}`}
                      className={`cl-swatch${color === hex ? ' is-active' : ''}`}
                      style={{ background: hex }}
                      onClick={() => setColor(hex)}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="qbo-actions">
              <button type="button" className="btn-ghost" onClick={closeAll}>
                Deixar para depois
              </button>
              <button type="button" className="btn-primary qbo-submit" onClick={handleComplete} disabled={saving}>
                {saving ? 'Salvando…' : <>Salvar minha marca <ArrowRight size={14} /></>}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

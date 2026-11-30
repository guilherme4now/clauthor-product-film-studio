import { useEffect, useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import { loadGlobalBrandKit, saveGlobalBrandKit } from '@/lib/brand-kit-store';

const ONBOARDING_DONE_KEY = 'clauthor_onboarding_v1_done';
export const DEFAULT_NICHE_KEY = 'clauthor_default_niche_v1';

const NICHES = [
  'Tecnologia / Startup',
  'Financeiro',
  'Comércio / Lojista',
  'Contabilidade',
  'Estética & Beleza',
  'Imobiliária',
  'Advocacia',
  'Saúde & Fitness',
] as const;

const COLORS = ['#ff1a3a', '#e11d48', '#f97316', '#eab308', '#10b981', '#3b82f6', '#8b5cf6', '#fafafa'] as const;

export function QuickBrandOnboarding({
  userId,
  externalOpen = false,
  onExternalClose,
  onSaved,
}: {
  userId?: string;
  externalOpen?: boolean;
  onExternalClose?: () => void;
  onSaved?: (niche: string, handle: string) => void;
}) {
  const [autoOpen, setAutoOpen] = useState(false);
  const [niche, setNiche] = useState('');
  const [handle, setHandle] = useState('');
  const [color, setColor] = useState<string>('#ff1a3a');
  const [saving, setSaving] = useState(false);

  const open = externalOpen || autoOpen;

  useEffect(() => {
    try {
      const existing = loadGlobalBrandKit();
      const savedNiche = existing.niche || localStorage.getItem(DEFAULT_NICHE_KEY) || '';
      if (savedNiche) setNiche(savedNiche);
      if (existing.handle && existing.handle !== '@suamarca') setHandle(existing.handle);
      if (existing.primaryColor) setColor(existing.primaryColor);

      const done = localStorage.getItem(ONBOARDING_DONE_KEY);
      if (done === 'true') return;
      if (existing.brandName || savedNiche) {
        localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
        return;
      }
      const timer = window.setTimeout(() => setAutoOpen(true), 500);
      return () => window.clearTimeout(timer);
    } catch {
      return undefined;
    }
  }, []);

  if (!open) return null;

  const closeAll = () => {
    try {
      localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
    } catch {
      /* ignore */
    }
    setAutoOpen(false);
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
        defaultCta: 'Saiba mais',
        logoDataUrl: loadGlobalBrandKit().logoDataUrl,
      },
      userId,
    );
    onSaved?.(cleanNiche, cleanHandle);
    setSaving(false);
    setAutoOpen(false);
    onExternalClose?.();
  };

  return (
    <div className="qbo-overlay" role="dialog" aria-modal="true" aria-label="Configurar segmento e marca" onClick={closeAll}>
      <div className="qbo-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="qbo-close" aria-label="Fechar" onClick={closeAll}>
          <X size={15} />
        </button>

        <div className="qbo-header">
          <span className="qbo-kicker">PERFIL DA EMPRESA</span>
          <h3>{externalOpen ? 'Trocar segmento ou marca' : 'Personalize seu workspace'}</h3>
          <p>Fica salvo para todos os agentes, Reels e Carrosséis. Você pode trocar quando quiser.</p>
        </div>

        <div className="qbo-section">
          <span className="qbo-label">Segmento</span>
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
            <span className="qbo-label">Marca (@instagram)</span>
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
            Agora não
          </button>
          <button type="button" className="btn-primary qbo-submit" onClick={handleComplete} disabled={saving}>
            {saving ? 'Salvando…' : <>Salvar perfil <ArrowRight size={14} /></>}
          </button>
        </div>
      </div>
    </div>
  );
}

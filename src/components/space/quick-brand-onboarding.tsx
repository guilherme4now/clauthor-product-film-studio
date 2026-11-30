import { useEffect, useState } from 'react';
import { ArrowRight, Check, Palette, X, Zap } from 'lucide-react';
import { loadGlobalBrandKit, saveGlobalBrandKit } from '@/lib/brand-kit-store';

const ONBOARDING_DONE_KEY = 'clauthor_onboarding_v1_done';
export const DEFAULT_NICHE_KEY = 'clauthor_default_niche_v1';

const NICHES = [
  'Contabilidade',
  'Estética & Beleza',
  'Moda & E-commerce',
  'Imobiliária',
  'Advocacia',
  'Saúde & Fitness',
  'Restaurante & Food',
  'Infoprodutos',
] as const;

const COLORS = ['#ff1a3a', '#e11d48', '#f97316', '#eab308', '#10b981', '#3b82f6', '#8b5cf6', '#fafafa'] as const;

export function QuickBrandOnboarding({ userId }: { userId?: string }) {
  const [open, setOpen] = useState(false);
  const [niche, setNiche] = useState('');
  const [handle, setHandle] = useState('');
  const [color, setColor] = useState<string>('#ff1a3a');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      const done = localStorage.getItem(ONBOARDING_DONE_KEY);
      if (done === 'true') return;
      const existing = loadGlobalBrandKit();
      if (existing.brandName || (existing.handle && existing.handle !== '@suamarca')) {
        localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
        return;
      }
      const timer = window.setTimeout(() => setOpen(true), 600);
      return () => window.clearTimeout(timer);
    } catch {
      return undefined;
    }
  }, []);

  if (!open) return null;

  const handleDismiss = () => {
    try {
      localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
    } catch {
      /* ignore */
    }
    setOpen(false);
  };

  const handleComplete = async () => {
    setSaving(true);
    const cleanHandle = handle.trim()
      ? handle.trim().startsWith('@')
        ? handle.trim()
        : `@${handle.trim()}`
      : '@suamarca';
    const cleanBrand = handle.trim().replace(/^@/, '') || niche.trim() || 'Minha Marca';
    try {
      if (niche.trim()) localStorage.setItem(DEFAULT_NICHE_KEY, niche.trim());
      localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
    } catch {
      /* ignore */
    }
    await saveGlobalBrandKit(
      {
        brandName: cleanBrand,
        handle: cleanHandle,
        primaryColor: color,
        defaultCta: 'Saiba mais',
        logoDataUrl: null,
      },
      userId,
    );
    setSaving(false);
    setOpen(false);
  };

  return (
    <div className="qbo-overlay" role="dialog" aria-modal="true" aria-label="Personalize seu Clauthor em 20 segundos">
      <div className="qbo-card">
        <button type="button" className="qbo-close" aria-label="Pular onboarding" onClick={handleDismiss}>
          <X size={16} />
        </button>

        <span className="cps-kicker"><Zap size={11} style={{ display: 'inline', marginRight: 4 }} /> CONFIGURAÇÃO RÁPIDA · 20 SEGUNDOS</span>
        <h3>Personalize seu Clauthor uma única vez</h3>
        <p>Seus Reels, Carrosséis, Frases, Artes e o Piloto Automático já nascem com a identidade do seu negócio.</p>

        <div className="qbo-section">
          <span className="qbo-label">1 · Qual é o seu segmento?</span>
          <div className="qbo-chips">
            {NICHES.map((item) => (
              <button
                key={item}
                type="button"
                className={`cps-theme-pill${niche === item ? ' is-active' : ''}`}
                onClick={() => setNiche(item)}
              >
                {niche === item && <Check size={11} />} {item}
              </button>
            ))}
          </div>
          <input
            type="text"
            className="cps-input"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            placeholder="Ou digite seu segmento (ex.: Clínica Odontológica)..."
          />
        </div>

        <div className="qbo-section">
          <span className="qbo-label">2 · Qual o @ da sua marca no Instagram/TikTok?</span>
          <input
            type="text"
            className="cps-input"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            placeholder="Ex.: @suamarca"
          />
        </div>

        <div className="qbo-section">
          <span className="qbo-label"><Palette size={12} style={{ display: 'inline', marginRight: 5 }} /> 3 · Cor principal da marca</span>
          <div className="cl-swatches">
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

        <div className="qbo-actions">
          <button type="button" className="btn-ghost" onClick={handleDismiss}>
            Pular por agora
          </button>
          <button type="button" className="btn-primary" onClick={handleComplete} disabled={saving}>
            {saving ? 'Salvando…' : <>Personalizar meu Clauthor <ArrowRight size={14} /></>}
          </button>
        </div>
      </div>
    </div>
  );
}

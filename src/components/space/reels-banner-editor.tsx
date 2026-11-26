import { AlignCenter, AlignLeft, AlignRight, RotateCcw, Type, X } from 'lucide-react';
import {
  defaultBanner,
  type ReelsBannerAnimation,
  type ReelsBannerConfig,
} from '@/lib/reels/reels-types';

const FONTS = ['Sora', 'Inter', 'Georgia', 'Arial'];
const ANIMATIONS: Array<{ id: ReelsBannerAnimation; label: string }> = [
  { id: 'none', label: 'Sem' },
  { id: 'fade', label: 'Fade' },
  { id: 'slide-up', label: 'Subir' },
  { id: 'zoom', label: 'Zoom' },
];

export function ReelsBannerEditor({
  banner,
  onChange,
  onClose,
}: {
  banner: ReelsBannerConfig;
  onChange: (next: ReelsBannerConfig) => void;
  onClose?: () => void;
}) {
  const patch = (partial: Partial<ReelsBannerConfig>) => onChange({ ...banner, ...partial });

  return (
    <div className="reels-banner-editor" role="region" aria-label="Editor da faixa de texto">
      <div className="reels-banner-editor-head">
        <div className="reels-banner-editor-title">
          <Type size={14} />
          <strong>Faixa de texto no vídeo</strong>
        </div>
        <div className="reels-banner-editor-head-actions">
          <label className="reels-banner-toggle">
            <input
              type="checkbox"
              checked={banner.enabled}
              onChange={(e) => patch({ enabled: e.target.checked })}
            />
            <span>{banner.enabled ? 'Visível' : 'Oculta'}</span>
          </label>
          <button
            type="button"
            className="reels-banner-icon-btn"
            title="Restaurar padrão"
            onClick={() => onChange(defaultBanner())}
          >
            <RotateCcw size={13} />
          </button>
          {onClose && (
            <button
              type="button"
              className="reels-banner-icon-btn"
              aria-label="Fechar editor da faixa"
              onClick={onClose}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="reels-banner-editor-grid">
        <label className="is-full">
          <span>Texto da faixa</span>
          <input
            className="ds-input"
            value={banner.text}
            onChange={(e) => patch({ text: e.target.value, enabled: true })}
            placeholder="Ex.: VOCÊ PRECISA CONHECER ESSA NOVIDADE"
          />
        </label>

        <label>
          <span>Fonte</span>
          <select
            className="ds-select"
            value={banner.fontFamily}
            onChange={(e) => patch({ fontFamily: e.target.value })}
          >
            {FONTS.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Animação</span>
          <select
            className="ds-select"
            value={banner.animation}
            onChange={(e) => patch({ animation: e.target.value as ReelsBannerAnimation })}
          >
            {ANIMATIONS.map((anim) => (
              <option key={anim.id} value={anim.id}>
                {anim.label}
              </option>
            ))}
          </select>
        </label>

        <div className="reels-banner-colors">
          <label>
            <span>Texto</span>
            <input
              type="color"
              value={banner.textColor}
              onChange={(e) => patch({ textColor: e.target.value })}
            />
          </label>
          <label>
            <span>Fundo</span>
            <input
              type="color"
              value={banner.backgroundColor}
              onChange={(e) => patch({ backgroundColor: e.target.value })}
            />
          </label>
          <label>
            <span>Borda</span>
            <input
              type="color"
              value={banner.borderColor}
              onChange={(e) => patch({ borderColor: e.target.value })}
            />
          </label>
        </div>

        <div className="reels-banner-align">
          <span>Alinhamento</span>
          <div>
            {(
              [
                { id: 'left', icon: AlignLeft, label: 'Esquerda' },
                { id: 'center', icon: AlignCenter, label: 'Centro' },
                { id: 'right', icon: AlignRight, label: 'Direita' },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={banner.align === opt.id ? 'is-active' : ''}
                  aria-label={opt.label}
                  onClick={() => patch({ align: opt.id })}
                >
                  <Icon size={13} />
                </button>
              );
            })}
          </div>
        </div>

        <label>
          <span>Tamanho ({banner.fontSize}px)</span>
          <input
            type="range"
            min={14}
            max={38}
            value={banner.fontSize}
            onChange={(e) => patch({ fontSize: Number(e.target.value) })}
          />
        </label>

        <label>
          <span>Transparência ({banner.backgroundOpacity}%)</span>
          <input
            type="range"
            min={0}
            max={100}
            value={banner.backgroundOpacity}
            onChange={(e) => patch({ backgroundOpacity: Number(e.target.value) })}
          />
        </label>

        <label>
          <span>Posição vertical ({banner.verticalPosition}%)</span>
          <input
            type="range"
            min={12}
            max={88}
            value={banner.verticalPosition}
            onChange={(e) => patch({ verticalPosition: Number(e.target.value) })}
          />
        </label>

        <label>
          <span>Largura ({banner.widthPercent}%)</span>
          <input
            type="range"
            min={50}
            max={100}
            value={banner.widthPercent}
            onChange={(e) => patch({ widthPercent: Number(e.target.value) })}
          />
        </label>

        <label>
          <span>Altura ({banner.height}px)</span>
          <input
            type="range"
            min={36}
            max={96}
            value={banner.height}
            onChange={(e) => patch({ height: Number(e.target.value) })}
          />
        </label>

        <label>
          <span>Arredondamento ({banner.borderRadius}px)</span>
          <input
            type="range"
            min={0}
            max={28}
            value={banner.borderRadius}
            onChange={(e) => patch({ borderRadius: Number(e.target.value) })}
          />
        </label>

        <label>
          <span>Borda ({banner.borderWidth}px)</span>
          <input
            type="range"
            min={0}
            max={4}
            value={banner.borderWidth}
            onChange={(e) => patch({ borderWidth: Number(e.target.value) })}
          />
        </label>

        <label>
          <span>Início (s)</span>
          <input
            className="ds-input"
            type="number"
            min={0}
            max={180}
            value={banner.startTime}
            onChange={(e) => patch({ startTime: Math.max(0, Number(e.target.value)) })}
          />
        </label>

        <label>
          <span>Fim (0 = todo)</span>
          <input
            className="ds-input"
            type="number"
            min={0}
            max={180}
            value={banner.endTime}
            onChange={(e) => patch({ endTime: Math.max(0, Number(e.target.value)) })}
          />
        </label>
      </div>
    </div>
  );
}

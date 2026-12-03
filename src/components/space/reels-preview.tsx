import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Eye, EyeOff, Image as ImageIcon, Pause, Pencil, Play, ShieldCheck } from 'lucide-react';
import {
  ASPECT_RATIO_PRESETS,
  isVideo,
  type ReelsAspectRatio,
  type ReelsBrandKit,
  type ReelsMediaRef,
  type ReelsProject,
} from '@/lib/reels/reels-types';

function hexToRgba(hex: string, opacityPercent: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(12, 12, 15, ${opacityPercent / 100})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, opacityPercent / 100))})`;
}

function Media({
  media,
  url,
  className,
  objectPosition,
  placeholderTitle,
  placeholderSub,
  videoRef,
  onTimeUpdate,
  onLoadedMetadata,
  onPlayStateChange,
}: {
  media?: ReelsMediaRef;
  url?: string;
  className: string;
  objectPosition: string;
  placeholderTitle?: string;
  placeholderSub?: string;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  onTimeUpdate?: (time: number) => void;
  onLoadedMetadata?: (meta: { duration: number; width: number; height: number }) => void;
  onPlayStateChange?: (playing: boolean) => void;
}) {
  if (!media || !url) {
    return (
      <div className={`reels-media-empty ${className}`}>
        <span className="reels-media-empty-icon">
          <ImageIcon size={16} />
        </span>
        <strong>{placeholderTitle || 'Mídia 1'}</strong>
        <span>{placeholderSub || 'Envie foto ou vídeo'}</span>
      </div>
    );
  }
  if (isVideo(media.mimeType)) {
    return (
      <video
        ref={videoRef}
        className={className}
        src={url}
        playsInline
        preload="metadata"
        style={{ objectPosition }}
        onTimeUpdate={(e) => onTimeUpdate?.(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) =>
          onLoadedMetadata?.({
            duration: e.currentTarget.duration || 0,
            width: e.currentTarget.videoWidth || 0,
            height: e.currentTarget.videoHeight || 0,
          })
        }
        onPlay={() => onPlayStateChange?.(true)}
        onPause={() => onPlayStateChange?.(false)}
        onEnded={() => onPlayStateChange?.(false)}
      />
    );
  }
  return <img className={className} src={url} alt={media.name} style={{ objectPosition }} />;
}

export function ReelsPreview({
  project,
  brand,
  primaryUrl,
  secondaryUrl,
  tertiaryUrl,
  signatureUrl,
  logoUrl,
  interactive = true,
  bannerSelected = false,
  onSelectBanner,
  onMediaMetadata,
}: {
  project: ReelsProject;
  brand: ReelsBrandKit | null;
  primaryUrl?: string;
  secondaryUrl?: string;
  tertiaryUrl?: string;
  signatureUrl?: string | null;
  logoUrl?: string | null;
  interactive?: boolean;
  bannerSelected?: boolean;
  onSelectBanner?: () => void;
  onMediaMetadata?: (meta: { duration: number; width: number; height: number }) => void;
}) {
  const { design } = project;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const secondaryVideoRef = useRef<HTMLVideoElement | null>(null);
  const tertiaryVideoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(project.duration_seconds || 15);
  const [showSafeGuides, setShowSafeGuides] = useState(false);

  const ratio: ReelsAspectRatio = design.aspectRatio ?? '9:16';
  const preset = ASPECT_RATIO_PRESETS.find((p) => p.id === ratio) ?? ASPECT_RATIO_PRESETS[0];
  const objectPosition = `${design.focusX ?? 50}% ${design.focusY ?? 50}%`;
  const isPrimaryVideo = isVideo(project.media.primary?.mimeType);
  const isSecondaryVideo = isVideo(project.media.secondary?.mimeType);
  const isHorizontalSplit = design.layout === 'split-horizontal';
  const isVerticalSplit = design.layout === 'split-vertical';
  const isDuality = isHorizontalSplit || isVerticalSplit;
  const dualityStyle = design.dualityStyle ?? 'editorial';
  const dualityGap = design.dualityGap ?? 4;
  const dualitySplit = Math.max(30, Math.min(70, design.dualitySplit ?? 50));

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(design.trimStart || 0);
  }, [primaryUrl, secondaryUrl, design.trimStart]);

  const syncedVideos = () =>
    [videoRef.current, secondaryVideoRef.current, tertiaryVideoRef.current].filter(
      (v): v is HTMLVideoElement => Boolean(v),
    );

  const togglePlay = () => {
    const vids = syncedVideos();
    if (vids.length === 0) return;
    const master = vids[0];
    if (master.paused) {
      for (const v of vids) {
        if (design.trimStart > 0 && v.currentTime < design.trimStart) {
          v.currentTime = design.trimStart;
        }
        if (v !== master) v.muted = true;
        void v.play().catch(() => {});
      }
      setPlaying(true);
    } else {
      for (const v of vids) v.pause();
      setPlaying(false);
    }
  };

  const handleScrub = (nextTime: number) => {
    setCurrentTime(nextTime);
    for (const v of syncedVideos()) {
      v.currentTime = Math.min(nextTime, v.duration || nextTime);
    }
  };

  const banner = design.banner;
  const bannerVisible = Boolean(
    banner?.enabled &&
      banner.text.trim() &&
      (!isPrimaryVideo ||
        !playing ||
        (currentTime >= (banner.startTime || 0) &&
          (!banner.endTime || banner.endTime <= 0 || currentTime <= banner.endTime))),
  );

  const signatureLabel = brand?.signature_text || brand?.instagram_handle || brand?.brand_name;
  const signatureStyle: CSSProperties = {
    fontSize: `${Math.max(10, design.signatureSize * 0.68)}px`,
    opacity: design.signatureOpacity / 100,
    ...Object.fromEntries([
      [design.signaturePosition.startsWith('top') ? 'top' : 'bottom', `${Math.max(10, design.signatureMargin / 3.2)}px`],
      [design.signaturePosition.endsWith('right') ? 'right' : 'left', `${Math.max(10, design.signatureMargin / 3.2)}px`],
    ]),
  };

  const aspectCss = ratio.replace(':', ' / ');
  const topTag = design.dualityTopLabel?.trim() ?? '';
  const bottomTag = design.dualityBottomLabel?.trim() ?? '';

  return (
    <div className="reels-preview-wrap">
      <div className={`reels-phone-bezel ratio-${ratio.replace(':', '-')}`}>
        {ratio === '9:16' && <span className="reels-phone-island" aria-hidden="true" />}

        <div
          className={`reels-preview-frame layout-${design.layout} duality-${dualityStyle} ratio-${ratio.replace(':', '-')}`}
          style={
            {
              '--reels-accent': design.primaryColor,
              '--reels-text': design.textColor,
              '--duality-gap': `${dualityGap}px`,
              '--duality-split': `${dualitySplit}%`,
              fontFamily: design.fontFamily,
              aspectRatio: aspectCss,
            } as CSSProperties
          }
        >
          <div className="reels-preview-ratio">
            <Play size={9} fill="currentColor" /> {ratio}
            {design.exportResolution === '1080p' ? ' · FHD' : ''}
          </div>

          <div className="reels-preview-primary">
            <Media
              media={project.media.primary}
              url={primaryUrl}
              className="reels-media"
              objectPosition={objectPosition}
              placeholderTitle={
                isHorizontalSplit ? 'Tela Superior' : isVerticalSplit ? 'Tela Esquerda' : 'Mídia Principal'
              }
              placeholderSub={isDuality ? 'Vídeo ou foto 1' : 'Suba seu vídeo 9:16'}
              videoRef={videoRef}
              onTimeUpdate={(t) => {
                setCurrentTime(t);
                const trimEnd = design.trimEnd && design.trimEnd > 0 ? design.trimEnd : 0;
                if (trimEnd > 0 && t >= trimEnd) {
                  for (const v of syncedVideos()) {
                    v.pause();
                    v.currentTime = design.trimStart || 0;
                  }
                  setPlaying(false);
                }
              }}
              onLoadedMetadata={(meta) => {
                if (meta.duration > 0) setMediaDuration(meta.duration);
                onMediaMetadata?.(meta);
              }}
              onPlayStateChange={setPlaying}
            />
            {isDuality && topTag && (
              <span className={`reels-duality-tag is-pane-a is-style-${dualityStyle}`}>{topTag}</span>
            )}
          </div>

          {design.layout !== 'single' && (
            <div
              className="reels-preview-secondary"
              style={
                design.layout === 'picture-in-picture'
                  ? {
                      width: `${design.secondarySize}%`,
                      opacity: design.secondaryOpacity / 100,
                      borderRadius: `${design.borderRadius / 3.2}px`,
                      borderColor: design.primaryColor,
                    }
                  : { opacity: design.secondaryOpacity / 100 }
              }
            >
              <Media
                media={project.media.secondary}
                url={secondaryUrl}
                className="reels-media"
                objectPosition={objectPosition}
                videoRef={secondaryVideoRef}
                placeholderTitle={
                  isHorizontalSplit
                    ? 'Tela Inferior'
                    : isVerticalSplit
                      ? 'Tela Direita'
                      : design.layout === 'split-triple'
                        ? 'Tela do Meio'
                        : 'Janela PiP'
                }
                placeholderSub="Vídeo ou foto 2"
              />
              {isDuality && bottomTag && (
                <span className={`reels-duality-tag is-pane-b is-style-${dualityStyle}`}>{bottomTag}</span>
              )}
            </div>
          )}

          {design.layout === 'split-triple' && (
            <div className="reels-preview-tertiary" style={{ opacity: design.secondaryOpacity / 100 }}>
              <Media
                media={project.media.tertiary}
                url={tertiaryUrl}
                className="reels-media"
                objectPosition={objectPosition}
                videoRef={tertiaryVideoRef}
                placeholderTitle="Tela Inferior"
                placeholderSub="Vídeo ou foto 3"
              />
            </div>
          )}

          {/* Crisp architectural seam divider for Duality */}
          {isDuality && (
            <div
              className={`reels-duality-seam ${isVerticalSplit ? 'is-vertical' : 'is-horizontal'} is-style-${dualityStyle}`}
              aria-hidden="true"
            />
          )}

          <div className="reels-preview-shade" />

          {/* Interactive Editable Center / Horizontal Banner */}
          {bannerVisible && banner && (
            <button
              type="button"
              onClick={() => interactive && onSelectBanner?.()}
              className={`reels-banner-overlay is-style-${dualityStyle} is-anim-${banner.animation} ${bannerSelected ? 'is-selected' : ''}`}
              style={{
                top: `${banner.verticalPosition}%`,
                width: `${banner.widthPercent}%`,
                minHeight: `${Math.round(banner.height * 0.62)}px`,
                backgroundColor: hexToRgba(banner.backgroundColor, banner.backgroundOpacity),
                color: banner.textColor,
                fontFamily: banner.fontFamily,
                fontSize: `${Math.max(11, Math.round(banner.fontSize * 0.62))}px`,
                textAlign: banner.align,
                justifyContent:
                  banner.align === 'left'
                    ? 'flex-start'
                    : banner.align === 'right'
                      ? 'flex-end'
                      : 'center',
                borderRadius: `${Math.round(banner.borderRadius * 0.72)}px`,
                border:
                  banner.borderWidth > 0
                    ? `${banner.borderWidth}px solid ${hexToRgba(banner.borderColor, dualityStyle === 'glass' ? 35 : 85)}`
                    : '0',
              }}
              title={interactive ? 'Clique para editar esta faixa de texto' : undefined}
            >
              <span>{banner.text}</span>
              {interactive && (
                <span className="reels-banner-edit-badge" aria-hidden="true">
                  <Pencil size={9} />
                </span>
              )}
            </button>
          )}

          {design.hook && (
            <div
              className={`reels-overlay-text reels-hook ${isDuality ? 'is-duality-clean' : ''}`}
              style={{ color: design.textColor }}
            >
              {design.hook}
            </div>
          )}
          {design.showCaptions && (design.captionText || design.middleText) && (
            <div
              className={`reels-overlay-text reels-caption ${isDuality ? 'is-duality-clean' : ''}`}
              style={{ color: design.textColor }}
            >
              {design.captionText || design.middleText}
            </div>
          )}
          {design.cta && (
            <div
              className="reels-overlay-text reels-cta"
              style={{ color: design.textColor, borderColor: design.primaryColor }}
            >
              {design.cta}
            </div>
          )}
          {design.signatureEnabled && logoUrl && (
            <div
              className={`reels-logo ${design.signaturePosition}`}
              style={{ opacity: design.signatureOpacity / 100 }}
            >
              <img src={logoUrl} alt="Logo da marca" />
            </div>
          )}
          {design.signatureEnabled && (signatureUrl || signatureLabel) && (
            <div className={`reels-signature ${design.signaturePosition}`} style={signatureStyle}>
              {signatureUrl ? (
                <img src={signatureUrl} alt="Assinatura da marca" />
              ) : (
                <span style={{ color: design.textColor }}>{signatureLabel}</span>
              )}
            </div>
          )}
          {showSafeGuides && <div className="reels-safe-area is-visible" aria-hidden="true" />}
        </div>
      </div>

      {/* Compact Video Playback & Scrub Bar when any video is loaded */}
      {interactive && ((isPrimaryVideo && primaryUrl) || (isSecondaryVideo && secondaryUrl)) && (
        <div className="reels-player-controls">
          <button
            type="button"
            className="reels-player-play"
            onClick={togglePlay}
            aria-label={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'}
          >
            {playing ? <Pause size={12} /> : <Play size={12} fill="currentColor" />}
          </button>
          <input
            type="range"
            className="reels-player-scrub"
            min={0}
            max={Math.max(1, mediaDuration)}
            step={0.1}
            value={Math.min(currentTime, Math.max(1, mediaDuration))}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Linha do tempo do vídeo"
          />
          <span className="reels-player-time">
            {currentTime.toFixed(1)}s / {mediaDuration.toFixed(1)}s
          </span>
        </div>
      )}

      <div className="reels-preview-caption">
        <span>
          <ShieldCheck size={11} /> {ratio} · {preset.width}×{preset.height}
        </span>
        {interactive && (
          <button
            type="button"
            className="reels-safe-toggle"
            onClick={() => setShowSafeGuides((v) => !v)}
            title="Mostrar ou ocultar área segura do Instagram"
          >
            {showSafeGuides ? <EyeOff size={11} /> : <Eye size={11} />}
            {showSafeGuides ? 'Ocultar guia' : 'Área segura'}
          </button>
        )}
      </div>
    </div>
  );
}

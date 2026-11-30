import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Image as ImageIcon, Pause, Pencil, Play, ShieldCheck } from 'lucide-react';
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
  if (clean.length !== 6) return `rgba(9, 9, 11, ${opacityPercent / 100})`;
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
  videoRef,
  onTimeUpdate,
  onLoadedMetadata,
  onPlayStateChange,
}: {
  media?: ReelsMediaRef;
  url?: string;
  className: string;
  objectPosition: string;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  onTimeUpdate?: (time: number) => void;
  onLoadedMetadata?: (meta: { duration: number; width: number; height: number }) => void;
  onPlayStateChange?: (playing: boolean) => void;
}) {
  if (!media || !url) {
    return (
      <div className={`reels-media-empty ${className}`}>
        <ImageIcon size={22} />
        <span>Envie uma mídia</span>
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
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(project.duration_seconds || 15);

  const ratio: ReelsAspectRatio = design.aspectRatio ?? '9:16';
  const preset = ASPECT_RATIO_PRESETS.find((p) => p.id === ratio) ?? ASPECT_RATIO_PRESETS[0];
  const objectPosition = `${design.focusX ?? 50}% ${design.focusY ?? 50}%`;
  const isPrimaryVideo = isVideo(project.media.primary?.mimeType);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(design.trimStart || 0);
  }, [primaryUrl, design.trimStart]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      if (design.trimStart > 0 && vid.currentTime < design.trimStart) {
        vid.currentTime = design.trimStart;
      }
      void vid.play();
    } else {
      vid.pause();
    }
  };

  const handleScrub = (nextTime: number) => {
    const vid = videoRef.current;
    setCurrentTime(nextTime);
    if (vid) vid.currentTime = nextTime;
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
    fontSize: `${Math.max(10, design.signatureSize * 0.72)}px`,
    opacity: design.signatureOpacity / 100,
    ...Object.fromEntries([
      [design.signaturePosition.startsWith('top') ? 'top' : 'bottom', `${design.signatureMargin / 3.6}px`],
      [design.signaturePosition.endsWith('right') ? 'right' : 'left', `${design.signatureMargin / 3.6}px`],
    ]),
  };

  const aspectCss = ratio.replace(':', ' / ');

  return (
    <div className="reels-preview-wrap">
      <div
        className={`reels-preview-frame layout-${design.layout} ratio-${ratio.replace(':', '-')}`}
        style={
          {
            '--reels-accent': design.primaryColor,
            '--reels-text': design.textColor,
            fontFamily: design.fontFamily,
            aspectRatio: aspectCss,
          } as CSSProperties
        }
      >
        <div className="reels-preview-ratio">
          <Play size={10} fill="currentColor" /> {ratio}
        </div>
        <div className="reels-preview-primary">
          <Media
            media={project.media.primary}
            url={primaryUrl}
            className="reels-media"
            objectPosition={objectPosition}
            videoRef={videoRef}
            onTimeUpdate={(t) => {
              setCurrentTime(t);
              const trimEnd = design.trimEnd && design.trimEnd > 0 ? design.trimEnd : 0;
              if (trimEnd > 0 && t >= trimEnd && videoRef.current) {
                videoRef.current.pause();
                videoRef.current.currentTime = design.trimStart || 0;
              }
            }}
            onLoadedMetadata={(meta) => {
              if (meta.duration > 0) setMediaDuration(meta.duration);
              onMediaMetadata?.(meta);
            }}
            onPlayStateChange={setPlaying}
          />
        </div>
        {design.layout !== 'single' && (
          <div
            className="reels-preview-secondary"
            style={
              design.layout === 'picture-in-picture'
                ? {
                    width: `${design.secondarySize}%`,
                    opacity: design.secondaryOpacity / 100,
                    borderRadius: `${design.borderRadius / 3.6}px`,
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
            />
          </div>
        )}
        {design.layout === 'split-triple' && (
          <div className="reels-preview-tertiary" style={{ opacity: design.secondaryOpacity / 100 }}>
            <Media
              media={project.media.tertiary}
              url={tertiaryUrl}
              className="reels-media"
              objectPosition={objectPosition}
            />
          </div>
        )}
        <div className="reels-preview-shade" />

        {/* Interactive Editable Horizontal Banner */}
        {bannerVisible && banner && (
          <button
            type="button"
            onClick={() => interactive && onSelectBanner?.()}
            className={`reels-banner-overlay is-anim-${banner.animation} ${bannerSelected ? 'is-selected' : ''}`}
            style={{
              top: `${banner.verticalPosition}%`,
              width: `${banner.widthPercent}%`,
              minHeight: `${Math.round(banner.height * 0.65)}px`,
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
              borderRadius: `${Math.round(banner.borderRadius * 0.7)}px`,
              border:
                banner.borderWidth > 0
                  ? `${banner.borderWidth}px solid ${banner.borderColor}`
                  : '0',
            }}
            title={interactive ? 'Clique para editar esta faixa de texto' : undefined}
          >
            <span>{banner.text}</span>
            {interactive && (
              <span className="reels-banner-edit-badge" aria-hidden="true">
                <Pencil size={10} />
              </span>
            )}
          </button>
        )}

        {design.hook && (
          <div className="reels-overlay-text reels-hook" style={{ color: design.textColor }}>
            {design.hook}
          </div>
        )}
        {design.showCaptions && (design.captionText || design.middleText) && (
          <div className="reels-overlay-text reels-caption" style={{ color: design.textColor }}>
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
        <div className="reels-safe-area" aria-hidden="true" />
      </div>

      {/* Compact Video Playback & Scrub Bar when video is loaded */}
      {interactive && isPrimaryVideo && primaryUrl && (
        <div className="reels-player-controls">
          <button
            type="button"
            className="reels-player-play"
            onClick={togglePlay}
            aria-label={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'}
          >
            {playing ? <Pause size={13} /> : <Play size={13} fill="currentColor" />}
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
        <ShieldCheck size={12} /> Área segura · {ratio} ({preset.width} × {preset.height})
      </div>
    </div>
  );
}

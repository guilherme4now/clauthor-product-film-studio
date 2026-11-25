import { Image as ImageIcon, Play, ShieldCheck } from 'lucide-react';
import type { ReelsBrandKit, ReelsMediaRef, ReelsProject } from '@/lib/reels/reels-types';
import { isVideo } from '@/lib/reels/reels-types';

function Media({ media, url, className, controls = false }: { media?: ReelsMediaRef; url?: string; className: string; controls?: boolean }) {
  if (!media || !url) return <div className={`reels-media-empty ${className}`}><ImageIcon size={22} /><span>Envie uma mídia</span></div>;
  if (isVideo(media.mimeType)) return <video className={className} src={url} controls={controls} playsInline preload="metadata" />;
  return <img className={className} src={url} alt={media.name} />;
}

export function ReelsPreview({
  project,
  brand,
  primaryUrl,
  secondaryUrl,
  signatureUrl,
  logoUrl,
  interactive = true,
}: {
  project: ReelsProject;
  brand: ReelsBrandKit | null;
  primaryUrl?: string;
  secondaryUrl?: string;
  signatureUrl?: string | null;
  logoUrl?: string | null;
  interactive?: boolean;
}) {
  const { design } = project;
  const signatureLabel = brand?.signature_text || brand?.instagram_handle || brand?.brand_name;
  const signatureStyle = {
    fontSize: `${Math.max(10, design.signatureSize * 0.72)}px`,
    opacity: design.signatureOpacity / 100,
    ...Object.fromEntries([
      [design.signaturePosition.startsWith('top') ? 'top' : 'bottom', `${design.signatureMargin / 3.6}px`],
      [design.signaturePosition.endsWith('right') ? 'right' : 'left', `${design.signatureMargin / 3.6}px`],
    ]),
  };
  return (
    <div className="reels-preview-wrap">
      <div className={`reels-preview-frame layout-${design.layout}`} style={{ '--reels-accent': design.primaryColor, '--reels-text': design.textColor, fontFamily: design.fontFamily } as React.CSSProperties}>
        <div className="reels-preview-ratio"><Play size={10} fill="currentColor" /> 9:16</div>
        <div className="reels-preview-primary"><Media media={project.media.primary} url={primaryUrl} className="reels-media" controls={interactive} /></div>
        {design.layout !== 'single' && (
          <div
            className="reels-preview-secondary"
            style={design.layout === 'picture-in-picture' ? { width: `${design.secondarySize}%`, opacity: design.secondaryOpacity / 100, borderRadius: `${design.borderRadius / 3.6}px`, borderColor: design.primaryColor } : { opacity: design.secondaryOpacity / 100 }}
          >
            <Media media={project.media.secondary} url={secondaryUrl} className="reels-media" />
          </div>
        )}
        <div className="reels-preview-shade" />
        {design.hook && <div className="reels-overlay-text reels-hook" style={{ color: design.textColor }}>{design.hook}</div>}
        {design.showCaptions && (design.captionText || design.middleText) && <div className="reels-overlay-text reels-caption" style={{ color: design.textColor }}>{design.captionText || design.middleText}</div>}
        {design.cta && <div className="reels-overlay-text reels-cta" style={{ color: design.textColor, borderColor: design.primaryColor }}>{design.cta}</div>}
        {design.signatureEnabled && logoUrl && (
          <div className={`reels-logo ${design.signaturePosition}`} style={{ opacity: design.signatureOpacity / 100 }}>
            <img src={logoUrl} alt="Logo da marca" />
          </div>
        )}
        {design.signatureEnabled && (signatureUrl || signatureLabel) && (
          <div className={`reels-signature ${design.signaturePosition}`} style={signatureStyle}>
            {signatureUrl ? <img src={signatureUrl} alt="Assinatura da marca" /> : <span style={{ color: design.textColor }}>{signatureLabel}</span>}
          </div>
        )}
        <div className="reels-safe-area" aria-hidden="true" />
      </div>
      <div className="reels-preview-caption"><ShieldCheck size={12} /> Área segura visível apenas na edição · Exportação em 720 × 1280</div>
    </div>
  );
}

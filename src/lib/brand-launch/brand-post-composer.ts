import type { BrandPostBriefItem } from './brand-posts-15';
import type { StudioOutputFormat } from '@/lib/studio/format-export';

export type PostOverlayStyle = 'editorial-bottom' | 'bold-top' | 'luxury-frame' | 'card-glass';

export interface ComposeBrandPostInput {
  imageUrl: string;
  post: BrandPostBriefItem;
  brandName: string;
  brandLogoUrl?: string;
  slogan?: string;
  primaryColor?: string;
  accentColor?: string;
  format: StudioOutputFormat;
}

const FORMAT_DIMENSIONS: Record<StudioOutputFormat, { width: number; height: number }> = {
  'feed-4-5': { width: 1080, height: 1350 },
  'feed-1-1': { width: 1080, height: 1080 },
  stories: { width: 1080, height: 1920 },
  reels: { width: 1080, height: 1920 },
};

const OVERLAY_ROTATION: PostOverlayStyle[] = [
  'editorial-bottom',
  'luxury-frame',
  'bold-top',
  'card-glass',
];

export function pickOverlayStyleForPost(postIndex: number): PostOverlayStyle {
  return OVERLAY_ROTATION[(Math.max(1, postIndex) - 1) % OVERLAY_ROTATION.length];
}

function safeHex(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Composites crisp agency-grade typography, brand accent palette, pillar badge,
 * and brand signature cleanly over a Nano Banana 2K photograph using HTML5 Canvas.
 * Falls back gracefully to the original imageUrl in headless/non-canvas environments.
 */
export async function composeAgencyBrandPost(input: ComposeBrandPostInput): Promise<string> {
  if (typeof document === 'undefined') return input.imageUrl;

  try {
    const { width, height } = FORMAT_DIMENSIONS[input.format] ?? FORMAT_DIMENSIONS['feed-4-5'];
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return input.imageUrl;

    const img = await loadImage(input.imageUrl);

    // Cover-crop background photograph
    const imgRatio = img.width / img.height;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;
    if (imgRatio > canvasRatio) {
      drawH = height;
      drawW = height * imgRatio;
      offsetX = (width - drawW) / 2;
    } else {
      drawW = width;
      drawH = width / imgRatio;
      offsetY = (height - drawH) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    const accent = safeHex(input.accentColor || input.primaryColor, '#E5484D');
    const style = pickOverlayStyleForPost(input.post.index);
    const pad = Math.round(width * 0.068);
    const contentW = width - pad * 2;
    const isTop = style === 'bold-top';

    // Editorial directional gradient scrim so text is ALWAYS ultra-legible
    const grad = isTop
      ? ctx.createLinearGradient(0, 0, 0, height * 0.62)
      : ctx.createLinearGradient(0, height * 0.34, 0, height);
    if (isTop) {
      grad.addColorStop(0, 'rgba(8, 9, 13, 0.88)');
      grad.addColorStop(0.58, 'rgba(8, 9, 13, 0.48)');
      grad.addColorStop(1, 'rgba(8, 9, 13, 0)');
    } else {
      grad.addColorStop(0, 'rgba(8, 9, 13, 0)');
      grad.addColorStop(0.45, 'rgba(8, 9, 13, 0.56)');
      grad.addColorStop(1, 'rgba(8, 9, 13, 0.92)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Optional luxury thin architectural border
    if (style === 'luxury-frame') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, pad * 0.55, pad * 0.55, width - pad * 1.1, height - pad * 1.1, 24);
      ctx.stroke();
    }

    // Top brand header bar (brand mark + post number)
    const headerY = isTop ? height - pad - 34 : pad;
    ctx.save();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(pad + 8, headerY + 12, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.font = '700 26px Inter, system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    let logoApplied = false;
    if (input.brandLogoUrl) {
      try {
        const logo = await loadImage(input.brandLogoUrl);
        const scale = Math.min(150 / logo.width, 54 / logo.height);
        const logoW = logo.width * scale;
        const logoH = logo.height * scale;
        if (logoW > 0 && logoH > 0) {
          ctx.fillStyle = '#FFFFFF';
          drawRoundedRect(ctx, pad, headerY - 13, 166, 64, 10);
          ctx.fill();
          ctx.drawImage(logo, pad + (166 - logoW) / 2, headerY - 13 + (64 - logoH) / 2, logoW, logoH);
          logoApplied = true;
        }
      } catch { /* Keep the readable brand signature if the logo cannot load. */ }
    }

    if (!logoApplied) { ctx.fillStyle = '#FFFFFF'; ctx.fillText(input.brandName.toUpperCase().slice(0, 28), pad + 26, headerY + 12, contentW * 0.55); }
    const pillText = input.post.pillar.toUpperCase();
    ctx.font = '700 20px Inter, system-ui, -apple-system, sans-serif';
    const pillW = ctx.measureText(pillText).width + 36;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    drawRoundedRect(ctx, width - pad - pillW, headerY - 6, pillW, 38, 19);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(pillText, width - pad - pillW / 2, headerY + 13);
    ctx.restore();

    // Headline + Subtitle block
    const headlineSize = input.format === 'stories' || input.format === 'reels' ? 66 : 58;
    ctx.font = `800 ${headlineSize}px Inter, system-ui, -apple-system, sans-serif`;
    const headlineLines = wrapText(ctx, input.post.headline, contentW - (style === 'card-glass' ? 64 : 0), 3);
    const lineH = Math.round(headlineSize * 1.12);
    const subText = (input.slogan || input.post.title).slice(0, 72);
    const blockHeight = headlineLines.length * lineH + 92;

    const blockY = isTop
      ? pad + 32
      : height - pad - blockHeight - (input.format === 'stories' || input.format === 'reels' ? 90 : 12);

    if (style === 'card-glass') {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 11, 16, 0.72)';
      drawRoundedRect(ctx, pad - 12, blockY - 24, contentW + 24, blockHeight + 36, 28);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    const textX = style === 'card-glass' ? pad + 20 : pad;

    // Accent bar
    ctx.fillStyle = accent;
    drawRoundedRect(ctx, textX, blockY, 72, 7, 4);
    ctx.fill();

    // Headline lines
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${headlineSize}px Inter, system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    headlineLines.forEach((line, i) => {
      ctx.fillText(line, textX, blockY + 22 + i * lineH);
    });

    // Subline
    const subY = blockY + 28 + headlineLines.length * lineH;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.font = '500 28px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(subText, textX, subY);

    return canvas.toDataURL('image/png');
  } catch {
    return input.imageUrl;
  }
}

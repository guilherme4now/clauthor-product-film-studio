/**
 * 100% Free Browser-Native Christmas Animated Reel Generator (R$ 0,00 API cost).
 * Renders a 9:16 HD (720×1280 @ 30fps) cinematic video with smooth Ken Burns camera motion,
 * 3-layer parallax falling snow, pulsing golden bokeh sparkles, and smooth crossfade transitions.
 */

export type FreeChristmasReelOptions = {
  imageUrls: string[];
  effect?: 'snow-gold' | 'gold-bokeh' | 'snow-only';
  secondsPerPhoto?: number;
  titleOverlay?: string;
  onProgress?: (percent: number) => void;
};

export type FreeChristmasReelResult = {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  durationSeconds: number;
};

type SnowFlake = {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
  alpha: number;
};

type GoldSpark = {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  maxAlpha: number;
};

async function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar uma das fotos para a animação.'));
    img.src = src;
  });
}

function drawCoverKenBurns(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  progress: number,
  variant: number,
  alpha: number,
) {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const canvasRatio = canvasW / canvasH;

  let baseW = canvasW;
  let baseH = canvasH;
  if (imgRatio > canvasRatio) {
    baseH = canvasH;
    baseW = canvasH * imgRatio;
  } else {
    baseW = canvasW;
    baseH = canvasW / imgRatio;
  }

  // Smooth ease-in-out Ken Burns motion
  const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
  const zoomIn = variant % 2 === 0;
  const scale = zoomIn ? 1.0 + eased * 0.1 : 1.1 - eased * 0.1;
  const panDir = variant % 3 === 0 ? 1 : variant % 3 === 1 ? -1 : 0;
  const panX = panDir * (eased - 0.5) * 28;
  const panY = (zoomIn ? -1 : 1) * (eased - 0.5) * 18;

  const drawW = baseW * scale;
  const drawH = baseH * scale;
  const dx = (canvasW - drawW) / 2 + panX;
  const dy = (canvasH - drawH) / 2 + panY;

  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function pickSupportedRecorderMime(): { mimeType: string; extension: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Seu navegador não suporta gravação de vídeo nativa. Tente no Chrome, Edge ou Safari atualizado.');
  }
  const candidates: Array<{ mimeType: string; extension: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', extension: 'webm' };
}

export async function renderFreeChristmasReel(
  options: FreeChristmasReelOptions,
): Promise<FreeChristmasReelResult> {
  const urls = options.imageUrls.filter(Boolean).slice(0, 15);
  if (urls.length === 0) {
    throw new Error('Nenhuma foto pronta para animar.');
  }

  const images = await Promise.all(urls.map(loadHtmlImage));
  const width = 720;
  const height = 1280;
  const fps = 30;
  const isSingle = images.length === 1;
  const secondsPerPhoto = options.secondsPerPhoto ?? (isSingle ? 5.5 : 2.5);
  const transitionSec = isSingle ? 0 : 0.45;
  const totalSeconds = isSingle
    ? secondsPerPhoto
    : Math.max(4, images.length * secondsPerPhoto - (images.length - 1) * transitionSec);
  const totalFrames = Math.round(totalSeconds * fps);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.');

  const effect = options.effect ?? 'snow-gold';
  const showSnow = effect === 'snow-gold' || effect === 'snow-only';
  const showGold = effect === 'snow-gold' || effect === 'gold-bokeh';

  const flakes: SnowFlake[] = Array.from({ length: 68 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 1.5 + Math.random() * 4.2,
    speedY: 1.1 + Math.random() * 2.6,
    driftX: 0.4 + Math.random() * 1.1,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.35 + Math.random() * 0.55,
  }));

  const sparks: GoldSpark[] = Array.from({ length: 28 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    r: 8 + Math.random() * 26,
    phase: Math.random() * Math.PI * 2,
    speed: 0.04 + Math.random() * 0.06,
    maxAlpha: 0.12 + Math.random() * 0.22,
  }));

  const { mimeType, extension } = pickSupportedRecorderMime();
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Falha ao finalizar a gravação do vídeo.'));
  });

  recorder.start(200);

  const stepSec = secondsPerPhoto - transitionSec;
  const frameIntervalMs = 1000 / fps;

  for (let frame = 0; frame <= totalFrames; frame++) {
    const t = frame / fps;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    if (isSingle) {
      drawCoverKenBurns(ctx, images[0], width, height, Math.min(1, t / secondsPerPhoto), 0, 1);
    } else {
      const rawIdx = Math.min(images.length - 1, Math.floor(t / stepSec));
      const localT = t - rawIdx * stepSec;
      const slideProgress = Math.min(1, localT / secondsPerPhoto);
      drawCoverKenBurns(ctx, images[rawIdx], width, height, slideProgress, rawIdx, 1);

      // Smooth crossfade to next photo at end of slide
      if (rawIdx + 1 < images.length && localT > stepSec - transitionSec) {
        const fadeProgress = Math.max(0, Math.min(1, (localT - (stepSec - transitionSec)) / transitionSec));
        drawCoverKenBurns(ctx, images[rawIdx + 1], width, height, fadeProgress * 0.18, rawIdx + 1, fadeProgress);
      }
    }

    // Subtle warm cinematic vignette
    const vig = ctx.createRadialGradient(width / 2, height / 2, width * 0.35, width / 2, height / 2, height * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(10,4,6,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Golden pulsing bokeh sparkles
    if (showGold) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const s of sparks) {
        const pulse = (Math.sin(frame * s.speed + s.phase) + 1) * 0.5;
        const a = pulse * s.maxAlpha;
        if (a <= 0.01) continue;
        const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
        grad.addColorStop(0, `rgba(255, 232, 163, ${a})`);
        grad.addColorStop(0.55, `rgba(245, 185, 86, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(245, 185, 86, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Parallax falling snow
    if (showSnow) {
      ctx.save();
      for (const f of flakes) {
        f.y += f.speedY;
        f.x += Math.sin(frame * 0.03 + f.phase) * f.driftX;
        if (f.y > height + 10) {
          f.y = -10;
          f.x = Math.random() * width;
        }
        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;
        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle optional holiday title at bottom
    if (options.titleOverlay?.trim()) {
      ctx.save();
      const gradBottom = ctx.createLinearGradient(0, height - 180, 0, height);
      gradBottom.addColorStop(0, 'rgba(0,0,0,0)');
      gradBottom.addColorStop(1, 'rgba(0,0,0,0.62)');
      ctx.fillStyle = gradBottom;
      ctx.fillRect(0, height - 180, width, 180);
      ctx.font = '600 32px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.textAlign = 'center';
      ctx.fillText(options.titleOverlay.trim(), width / 2, height - 56);
      ctx.restore();
    }

    if (frame % 3 === 0) {
      options.onProgress?.(Math.min(99, Math.round((frame / totalFrames) * 100)));
    }
    await new Promise((r) => setTimeout(r, frameIntervalMs));
  }

  recorder.stop();
  await stopped;
  options.onProgress?.(100);

  const finalMime = mimeType || 'video/webm';
  const blob = new Blob(chunks, { type: finalMime });
  const url = URL.createObjectURL(blob);

  return {
    blob,
    url,
    mimeType: finalMime,
    extension,
    durationSeconds: Math.round(totalSeconds),
  };
}

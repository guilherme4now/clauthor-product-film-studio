import {
  ASPECT_RATIO_PRESETS,
  type ReelsAspectRatio,
  type ReelsBrandKit,
  type ReelsDesign,
  type ReelsMediaRef,
  type ReelsProject,
} from './reels-types';

type ResolvedMedia = ReelsMediaRef & { url: string };
type Drawable = HTMLImageElement | HTMLVideoElement;

export type ReelsExportResult = { blob: Blob; coverBlob: Blob; mimeType: string; extension: string; width: number; height: number };

function exportDimensions(design: ReelsDesign): { width: number; height: number } {
  const ratio: ReelsAspectRatio = design.aspectRatio ?? '9:16';
  const preset = ASPECT_RATIO_PRESETS.find((p) => p.id === ratio) ?? ASPECT_RATIO_PRESETS[0];
  const scale = design.exportResolution === '1080p' && ratio === '9:16' ? 1.5 : 1;
  return { width: Math.round(preset.width * scale), height: Math.round(preset.height * scale) };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível carregar uma imagem para a exportação.'));
    image.src = url;
  });
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.playsInline = true;
    video.muted = false;
    video.onloadeddata = () => resolve(video);
    video.onerror = () => reject(new Error('Não foi possível carregar um vídeo para a exportação.'));
    video.src = url;
    video.load();
  });
}

function drawCover(
  context: CanvasRenderingContext2D,
  source: Drawable,
  x: number,
  y: number,
  width: number,
  height: number,
  opacity = 1,
  focusX = 50,
  focusY = 50,
) {
  const sourceWidth = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const sourceHeight = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!sourceWidth || !sourceHeight) return;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  const sx = Math.max(0, Math.min(sourceWidth - cropWidth, (sourceWidth - cropWidth) * (focusX / 100)));
  const sy = Math.max(0, Math.min(sourceHeight - cropHeight, (sourceHeight - cropHeight) * (focusY / 100)));
  context.save();
  context.globalAlpha = opacity;
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();
  context.drawImage(source, sx, sy, cropWidth, cropHeight, x, y, width, height);
  context.restore();
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) { lines.push(line); line = word; }
      else line = candidate;
    }
    if (line) lines.push(line);
  }
  return lines.slice(0, 6);
}

function drawTextBlock(context: CanvasRenderingContext2D, text: string, y: number, design: ReelsDesign, size: number, canvasWidth: number, align: CanvasTextAlign = 'center') {
  if (!text.trim()) return;
  context.save();
  context.font = `700 ${size}px ${design.fontFamily}, sans-serif`;
  context.textAlign = align;
  context.textBaseline = 'middle';
  const maxWidth = canvasWidth - 96;
  const lines = wrapText(context, text, maxWidth);
  const lineHeight = size * 1.18;
  const blockHeight = lines.length * lineHeight + 28;
  const textWidth = Math.min(maxWidth, Math.max(...lines.map((line) => context.measureText(line).width), 0));
  const boxX = align === 'center' ? (canvasWidth - textWidth) / 2 - 20 : 28;
  context.fillStyle = 'rgba(0,0,0,.58)';
  context.beginPath();
  context.roundRect(boxX, y - 14, textWidth + 40, blockHeight, 18);
  context.fill();
  context.fillStyle = design.textColor;
  lines.forEach((line, index) => context.fillText(line, align === 'center' ? canvasWidth / 2 : 48, y + 14 + index * lineHeight));
  context.restore();
}

function drawBanner(
  context: CanvasRenderingContext2D,
  design: ReelsDesign,
  canvasWidth: number,
  canvasHeight: number,
  elapsed: number,
) {
  const banner = design.banner;
  if (!banner?.enabled || !banner.text.trim()) return;
  const inStart = elapsed >= (banner.startTime || 0);
  const inEnd = !banner.endTime || banner.endTime <= 0 || elapsed <= banner.endTime;
  if (!inStart || !inEnd) return;

  const boxWidth = canvasWidth * (banner.widthPercent / 100);
  const boxX = (canvasWidth - boxWidth) / 2;
  const scaleFactor = canvasWidth / 360;
  const fontSize = Math.max(18, Math.round(banner.fontSize * scaleFactor * 0.72));
  const minBoxHeight = Math.max(48, Math.round(banner.height * scaleFactor * 0.72));

  context.save();
  context.font = `700 ${fontSize}px ${banner.fontFamily}, sans-serif`;
  const maxTextWidth = Math.max(120, boxWidth - 48);
  const lines = wrapText(context, banner.text.trim(), maxTextWidth);
  const lineHeight = Math.round(fontSize * 1.24);
  const padY = Math.round(fontSize * 0.65);
  const boxHeight = Math.max(minBoxHeight, lines.length * lineHeight + padY * 2);
  const centerY = (canvasHeight * banner.verticalPosition) / 100;
  const boxY = Math.max(16, Math.min(canvasHeight - boxHeight - 16, centerY - boxHeight / 2));

  if (banner.animation === 'fade') {
    const fadeProgress = Math.min(1, Math.max(0.15, (elapsed - (banner.startTime || 0)) / 0.35));
    context.globalAlpha = fadeProgress;
  }
  context.save();
  context.globalAlpha *= banner.backgroundOpacity / 100;
  context.shadowColor = 'rgba(0,0,0,0.42)';
  context.shadowBlur = 18;
  context.shadowOffsetY = 6;
  context.fillStyle = banner.backgroundColor;
  context.beginPath();
  context.roundRect(boxX, boxY, boxWidth, boxHeight, banner.borderRadius);
  context.fill();
  context.restore();

  if (banner.borderWidth > 0) {
    context.strokeStyle = banner.borderColor;
    context.lineWidth = banner.borderWidth;
    context.beginPath();
    context.roundRect(boxX, boxY, boxWidth, boxHeight, banner.borderRadius);
    context.stroke();
  }

  context.font = `700 ${fontSize}px ${banner.fontFamily}, sans-serif`;
  context.fillStyle = banner.textColor;
  context.textBaseline = 'middle';
  context.textAlign = banner.align;
  const textX =
    banner.align === 'left'
      ? boxX + 24
      : banner.align === 'right'
        ? boxX + boxWidth - 24
        : canvasWidth / 2;
  const totalTextHeight = lines.length * lineHeight;
  const firstLineY = boxY + (boxHeight - totalTextHeight) / 2 + lineHeight / 2;
  lines.forEach((line, idx) => {
    context.fillText(line, textX, firstLineY + idx * lineHeight);
  });
  context.restore();
}

/** Shares an exported Reels video natively on iOS/Android (WhatsApp, Instagram) or falls back to download. */
export async function shareReelsVideoBlob(
  blob: Blob,
  filename: string,
  title: string,
): Promise<'shared' | 'downloaded'> {
  const mime = blob.type || 'video/webm';
  const file = new File([blob], filename, { type: mime });
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title,
      text: `${title} · criado no Clauthor Estúdio`,
      files: [file],
    });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

function signaturePosition(design: ReelsDesign, canvasWidth: number, canvasHeight: number): { x: number; y: number; align: CanvasTextAlign } {
  const margin = design.signatureMargin;
  return {
    x: design.signaturePosition.endsWith('right') ? canvasWidth - margin : margin,
    y: design.signaturePosition.startsWith('top') ? margin + 20 : canvasHeight - margin,
    align: design.signaturePosition.endsWith('right') ? 'right' : 'left',
  };
}

function drawDualityCornerTag(
  context: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  style: ReelsDesign['dualityStyle'] = 'editorial',
) {
  if (!label.trim()) return;
  context.save();
  context.font = '700 20px Sora, sans-serif';
  const text = label.trim().toUpperCase();
  const metrics = context.measureText(text);
  const padX = 16;
  const boxW = metrics.width + padX * 2;
  const boxH = 38;
  context.fillStyle = style === 'minimal' ? 'rgba(255,255,255,0.92)' : style === 'crimson' ? 'rgba(225,29,72,0.9)' : 'rgba(12,12,15,0.72)';
  context.beginPath();
  context.roundRect(x, y, boxW, boxH, 999);
  context.fill();
  context.strokeStyle = style === 'minimal' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.22)';
  context.lineWidth = 1.5;
  context.stroke();
  context.fillStyle = style === 'minimal' ? '#09090b' : '#ffffff';
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillText(text, x + padX, y + boxH / 2 + 1);
  context.restore();
}

function drawFrame(
  canvas: HTMLCanvasElement,
  design: ReelsDesign,
  primary: Drawable,
  secondary: Drawable | null,
  brand: ReelsBrandKit | null,
  signatureImage: HTMLImageElement | null,
  logoImage: HTMLImageElement | null,
  elapsed = 0,
  tertiary: Drawable | null = null,
) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const canvasWidth = canvas.width;
  const canvasHeight = canvas.height;
  const focusX = design.focusX ?? 50;
  const focusY = design.focusY ?? 50;
  const dualityGap = Math.max(0, (design.dualityGap ?? 4) * (canvasWidth / 360));
  const dualitySplitRatio = Math.max(0.3, Math.min(0.7, (design.dualitySplit ?? 50) / 100));
  const dualityStyle = design.dualityStyle ?? 'editorial';
  context.clearRect(0, 0, canvasWidth, canvasHeight);
  context.fillStyle = '#09090b';
  context.fillRect(0, 0, canvasWidth, canvasHeight);
  if (design.layout === 'split-triple') {
    const sliceHeight = (canvasHeight - dualityGap * 2) / 3;
    drawCover(context, primary, 0, 0, canvasWidth, sliceHeight, 1, focusX, focusY);
    if (secondary) drawCover(context, secondary, 0, sliceHeight + dualityGap, canvasWidth, sliceHeight, design.secondaryOpacity / 100, focusX, focusY);
    if (tertiary) drawCover(context, tertiary, 0, (sliceHeight + dualityGap) * 2, canvasWidth, sliceHeight, design.secondaryOpacity / 100, focusX, focusY);
  } else if (design.layout === 'split-vertical' && secondary) {
    const availW = canvasWidth - dualityGap;
    const leftW = Math.round(availW * dualitySplitRatio);
    const rightW = availW - leftW;
    drawCover(context, primary, 0, 0, leftW, canvasHeight, 1, focusX, focusY);
    drawCover(context, secondary, leftW + dualityGap, 0, rightW, canvasHeight, design.secondaryOpacity / 100, focusX, focusY);
    if (dualityGap > 0) {
      context.fillStyle = dualityStyle === 'crimson' ? '#e11d48' : dualityStyle === 'minimal' ? 'rgba(255,255,255,0.6)' : '#09090b';
      context.fillRect(leftW, 0, dualityGap, canvasHeight);
    }
    drawDualityCornerTag(context, design.dualityTopLabel ?? '', 28, 110, dualityStyle);
    drawDualityCornerTag(context, design.dualityBottomLabel ?? '', leftW + dualityGap + 24, 110, dualityStyle);
  } else if (design.layout === 'split-horizontal' && secondary) {
    const availH = canvasHeight - dualityGap;
    const topH = Math.round(availH * dualitySplitRatio);
    const bottomH = availH - topH;
    drawCover(context, primary, 0, 0, canvasWidth, topH, 1, focusX, focusY);
    drawCover(context, secondary, 0, topH + dualityGap, canvasWidth, bottomH, design.secondaryOpacity / 100, focusX, focusY);
    if (dualityGap > 0) {
      context.fillStyle = dualityStyle === 'crimson' ? '#e11d48' : dualityStyle === 'minimal' ? 'rgba(255,255,255,0.65)' : '#09090b';
      context.fillRect(0, topH, canvasWidth, dualityGap);
    }
    drawDualityCornerTag(context, design.dualityTopLabel ?? '', 34, 108, dualityStyle);
    drawDualityCornerTag(context, design.dualityBottomLabel ?? '', 34, topH + dualityGap + 28, dualityStyle);
  } else {
    drawCover(context, primary, 0, 0, canvasWidth, canvasHeight, 1, focusX, focusY);
    if (design.layout === 'picture-in-picture' && secondary) {
      const width = canvasWidth * design.secondarySize / 100;
      const height = width * 1.25;
      const x = canvasWidth - width - 38;
      const y = canvasHeight * 0.38;
      context.save();
      context.beginPath();
      context.roundRect(x, y, width, height, design.borderRadius);
      context.clip();
      drawCover(context, secondary, x, y, width, height, design.secondaryOpacity / 100, focusX, focusY);
      context.restore();
      context.strokeStyle = design.primaryColor;
      context.lineWidth = 4;
      context.beginPath();
      context.roundRect(x, y, width, height, design.borderRadius);
      context.stroke();
    }
  }
  const gradient = context.createLinearGradient(0, 0, 0, canvasHeight);
  gradient.addColorStop(0, 'rgba(0,0,0,.28)');
  gradient.addColorStop(0.45, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,.48)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvasWidth, canvasHeight);
  drawBanner(context, design, canvasWidth, canvasHeight, elapsed);
  drawTextBlock(context, design.hook, 70, design, 44, canvasWidth);
  if (design.showCaptions) drawTextBlock(context, design.captionText || design.middleText, canvasHeight * 0.72, design, 30, canvasWidth);
  drawTextBlock(context, design.cta, canvasHeight - 196, design, 32, canvasWidth);

  if (logoImage) {
    const width = Math.min(150, canvasWidth * 0.2);
    const height = Math.min(84, logoImage.naturalHeight * (width / logoImage.naturalWidth));
    context.save();
    context.globalAlpha = Math.min(1, design.signatureOpacity / 100);
    context.drawImage(logoImage, design.signaturePosition.endsWith('right') ? design.signatureMargin : canvasWidth - design.signatureMargin - width, design.signaturePosition.startsWith('top') ? canvasHeight - design.signatureMargin - height : design.signatureMargin, width, height);
    context.restore();
  }

  if (design.signatureEnabled && brand) {
    const position = signaturePosition(design, canvasWidth, canvasHeight);
    context.save();
    context.globalAlpha = design.signatureOpacity / 100;
    const label = brand.signature_text || brand.instagram_handle || brand.brand_name;
    if (signatureImage) {
      const width = canvasWidth * design.signatureSize / 100;
      const height = Math.min(120, signatureImage.naturalHeight * (width / signatureImage.naturalWidth));
      const x = position.align === 'right' ? position.x - width : position.x;
      context.drawImage(signatureImage, x, position.y - height, width, height);
    } else if (label) {
      context.font = `700 ${Math.max(20, design.signatureSize * 1.5)}px ${design.fontFamily}, sans-serif`;
      context.textAlign = position.align;
      context.textBaseline = 'bottom';
      context.fillStyle = design.textColor;
      context.shadowColor = 'rgba(0,0,0,.75)';
      context.shadowBlur = 8;
      context.fillText(label, position.x, position.y);
    }
    context.restore();
  }
}

function recorderMimeType(): { mimeType: string; extension: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate.mimeType)) ?? { mimeType: '', extension: 'webm' };
}

/** Browser-native 9:16 renderer: cuts, composites two media, draws texts and signature, and records a real video file. */
export async function renderReelsExport(
  project: ReelsProject,
  primaryMedia: ResolvedMedia,
  secondaryMedia: ResolvedMedia | null,
  brand: ReelsBrandKit | null,
  signatureUrl: string | null,
  onProgress: (percent: number) => void,
  logoUrl: string | null = null,
  tertiaryMedia: ResolvedMedia | null = null,
): Promise<ReelsExportResult> {
  if (typeof MediaRecorder === 'undefined') throw new Error('Este navegador não permite exportar o Reel. Tente pelo Chrome atualizado.');
  const primary = primaryMedia.mimeType.startsWith('video/') ? await loadVideo(primaryMedia.url) : await loadImage(primaryMedia.url);
  const secondary = secondaryMedia
    ? secondaryMedia.mimeType.startsWith('video/') ? await loadVideo(secondaryMedia.url) : await loadImage(secondaryMedia.url)
    : null;
  const tertiary = tertiaryMedia
    ? tertiaryMedia.mimeType.startsWith('video/') ? await loadVideo(tertiaryMedia.url) : await loadImage(tertiaryMedia.url)
    : null;
  const signatureImage = signatureUrl ? await loadImage(signatureUrl) : null;
  const logoImage = logoUrl ? await loadImage(logoUrl) : null;
  const { width, height } = exportDimensions(project.design);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  drawFrame(canvas, project.design, primary, secondary, brand, signatureImage, logoImage, 0, tertiary);
  const coverBlob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Não foi possível criar a capa.')), 'image/png'));
  const stream = canvas.captureStream(30);
  const videos = [primary, secondary, tertiary].filter((item): item is HTMLVideoElement => item instanceof HTMLVideoElement);
  for (const video of videos) {
    const capturable = video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream };
    const mediaStream = capturable.captureStream?.() ?? capturable.mozCaptureStream?.();
    mediaStream?.getAudioTracks().forEach((track) => stream.addTrack(track));
  }
  const selectedMime = recorderMimeType();
  const videoBitsPerSecond = width * height >= 1_900_000 ? 9_000_000 : 5_000_000;
  const recorder = new MediaRecorder(stream, {
    ...(selectedMime.mimeType ? { mimeType: selectedMime.mimeType } : {}),
    videoBitsPerSecond,
    audioBitsPerSecond: 128_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('A exportação foi interrompida. Tente novamente.'));
  });
  const duration = Math.max(1, Math.min(180, project.duration_seconds));
  for (const video of videos) {
    video.currentTime = Math.min(project.design.trimStart, Math.max(0, video.duration - 0.1));
    await video.play();
  }
  const startedAt = performance.now();
  recorder.start(250);
  await new Promise<void>((resolve) => {
    const tick = (now: number) => {
      const elapsed = (now - startedAt) / 1000;
      drawFrame(canvas, project.design, primary, secondary, brand, signatureImage, logoImage, elapsed, tertiary);
      onProgress(Math.min(99, Math.round(elapsed / duration * 100)));
      if (elapsed >= duration) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  await stopped;
  videos.forEach((video) => video.pause());
  stream.getTracks().forEach((track) => track.stop());
  onProgress(100);
  const mimeType = recorder.mimeType || selectedMime.mimeType || 'video/webm';
  return { blob: new Blob(chunks, { type: mimeType }), coverBlob, mimeType, extension: mimeType.includes('mp4') ? 'mp4' : 'webm', width, height };
}

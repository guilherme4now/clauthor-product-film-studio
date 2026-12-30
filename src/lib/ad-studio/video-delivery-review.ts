export type VideoMetadata = { width: number; height: number; duration: number };
export type VideoCheck = { label: string; status: 'pass' | 'attention' | 'unavailable'; detail: string };
export type VideoSample = { time: number; darkFraction: number };
export type VideoInspection = { metadata: VideoMetadata; samples: VideoSample[] };

export function reviewVideoMetadata(metadata: VideoMetadata, expectedSeconds: number, expectedRatio?: number): VideoCheck[] {
  const { width, height, duration } = metadata;
  const dimensionsValid = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
  const durationValid = Number.isFinite(duration) && duration > 0;
  return [
    { label: 'Duração', status: !durationValid ? 'unavailable' : Math.abs(duration - expectedSeconds) <= 0.5 ? 'pass' : 'attention',
      detail: durationValid ? `${duration.toFixed(1)}s · esperado ${expectedSeconds}s` : 'Não identificada' },
    { label: 'Resolução', status: !dimensionsValid ? 'unavailable' : Math.min(width, height) >= 720 ? 'pass' : 'attention',
      detail: dimensionsValid ? `${width} × ${height} px` : 'Não identificada' },
    ...(expectedRatio ? [{ label: 'Formato', status: (!dimensionsValid ? 'unavailable' : Math.abs(width / height - expectedRatio) / expectedRatio <= 0.035 ? 'pass' : 'attention') as VideoCheck['status'],
      detail: 'Comparação com a proporção solicitada' }] : []),
  ];
}

/** Fraction of sampled pixels near black. A dark image may be intentional; this is not a creative grade. */
export function darkPixelFraction(rgba: Uint8ClampedArray): number {
  let dark = 0, total = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    if (0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]! < 28) dark++;
    total++;
  }
  return total ? dark / total : 0;
}

export function reviewVideoSamples(samples: VideoSample[]): VideoCheck {
  if (samples.length !== 5) return { label: 'Visibilidade dos quadros', status: 'unavailable', detail: 'Não foi possível inspecionar os 5 quadros.' };
  const dark = samples.filter(sample => sample.darkFraction >= 0.9);
  return { label: 'Visibilidade dos quadros', status: dark.length ? 'attention' : 'pass',
    detail: dark.length ? `${dark.length} de 5 quadros quase pretos. Confira se a iluminação é intencional.` : 'Nenhum dos 5 quadros amostrados está quase preto.' };
}

function waitForVideoEvent(video: HTMLVideoElement, event: string, signal: AbortSignal, trigger: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new Error('Verificação interrompida')); return; }
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener(event, success);
      video.removeEventListener('error', failure);
      signal.removeEventListener('abort', failure);
    };
    const success = () => { cleanup(); resolve(); };
    const failure = () => { cleanup(); reject(new Error('Não foi possível ler o vídeo')); };
    const timer = setTimeout(failure, 7000);
    video.addEventListener(event, success, { once: true });
    video.addEventListener('error', failure, { once: true });
    signal.addEventListener('abort', failure, { once: true });
    try { trigger(); } catch { failure(); }
  });
}

/** Local, read-only probe. Never uploads media, touches credits, or changes the original player. */
export async function inspectVideoDelivery(source: string, fallback: VideoMetadata | undefined, signal: AbortSignal): Promise<VideoInspection> {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.preload = 'auto';
  video.playsInline = true;
  let metadata = fallback;
  const samples: VideoSample[] = [];
  try {
    await waitForVideoEvent(video, 'loadeddata', signal, () => { video.src = source; video.load(); });
    metadata = { width: video.videoWidth, height: video.videoHeight, duration: video.duration };
    if (!Number.isFinite(video.duration) || video.duration <= 0) return { metadata, samples };
    const canvas = document.createElement('canvas');
    canvas.width = 96; canvas.height = 96;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { metadata, samples };
    for (const fraction of [0.1, 0.3, 0.5, 0.75, 0.94]) {
      const time = video.duration * fraction;
      await waitForVideoEvent(video, 'seeked', signal, () => { video.currentTime = time; });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      samples.push({ time, darkFraction: darkPixelFraction(ctx.getImageData(0, 0, canvas.width, canvas.height).data) });
    }
  } catch {
    // Browser codec/CORS/timeouts cannot be interpreted as defects in the film.
    if (!metadata) throw new Error('Não foi possível ler os dados do vídeo neste navegador.');
  } finally {
    video.removeAttribute('src');
    video.load();
  }
  return { metadata: metadata!, samples };
}

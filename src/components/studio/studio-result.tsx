import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Bot, Check, Clapperboard, Film, ImageIcon, Pause, Play, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import {
  STUDIO_VIDEO_DURATIONS,
  VIDEO_MOTIONS,
  buildGeneratedImages,
  formatBRL,
  getTheme,
  type CampaignDraft,
  type GeneratedImage,
  type VideoMotionId,
  type VideoSelection,
} from '@/lib/studio-campaign';
import { cn } from '@/lib/utils';

const PROCESSING_STEPS = [
  { icon: Bot, label: 'Diretor de arte planejando as cenas' },
  { icon: Sparkles, label: 'Fotógrafo IA criando as imagens' },
  { icon: Wand2, label: 'Editor visual finalizando o acabamento' },
];
const STEP_MS = 1400;

const PRIMARY =
  'inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5484D] to-[#DC2626] px-7 py-4 text-base font-semibold tracking-wide text-white shadow-[0_12px_40px_-12px_rgba(229,72,77,0.9)] transition-all duration-300 hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-40';
const SECONDARY =
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/20 px-6 py-3.5 text-sm font-semibold text-white transition-colors duration-300 hover:bg-white/5';

function Watermark() {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-8 overflow-hidden p-4">
      {Array.from({ length: 12 }).map((_, i) => (
        <span key={i} className="-rotate-[24deg] text-[11px] font-bold uppercase tracking-[0.3em] text-white/40 sm:text-xs">
          Prévia
        </span>
      ))}
    </div>
  );
}

const MOTION_FRAMES: Record<VideoMotionId, { from: Record<string, number>; to: Record<string, number> }> = {
  zoom: { from: { scale: 1, x: 0 }, to: { scale: 1.22, x: 0 } },
  pan: { from: { scale: 1.2, x: -28 }, to: { scale: 1.2, x: 28 } },
  reveal: { from: { scale: 1.45, x: 0 }, to: { scale: 1, x: 0 } },
};

function formatClock(s: number) {
  return `0:${String(Math.floor(s)).padStart(2, '0')}`;
}

function SimulatedVideo({ image, seconds, motionId }: { image: GeneratedImage; seconds: number; motionId: VideoMotionId }) {
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [run, setRun] = useState(0);

  useEffect(() => {
    setElapsed(0);
    setPlaying(true);
    setRun((r) => r + 1);
  }, [image.id, seconds, motionId]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setElapsed((e) => {
        const next = e + 0.1;
        if (next >= seconds) {
          setRun((r) => r + 1);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, seconds]);

  const frames = MOTION_FRAMES[motionId];
  return (
    <div>
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-3xl border border-white/10 bg-[#0A0A0B]">
        <motion.img
          key={`${run}-${image.id}-${motionId}`}
          src={image.src}
          alt={`Prévia em vídeo de ${image.title}`}
          initial={frames.from}
          animate={playing ? frames.to : undefined}
          transition={{ duration: Math.max(seconds - elapsed, 0.1), ease: 'linear' }}
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
        <Watermark />
        <span className="absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">
          <Film className="h-3.5 w-3.5" aria-hidden="true" /> Vídeo simulado
        </span>
        <div className="absolute inset-x-3 bottom-3 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pausar prévia' : 'Tocar prévia'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#0A0A0B]"
          >
            {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
          </button>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
            <div className="h-full bg-[#E5484D]" style={{ width: `${(elapsed / seconds) * 100}%` }} />
          </div>
          <span className="text-xs font-medium tabular-nums text-white">
            {formatClock(elapsed)} / {formatClock(seconds)}
          </span>
        </div>
      </div>
    </div>
  );
}

type Props = {
  draft: CampaignDraft;
  onEdit: () => void;
  onUpgrade: (selection: VideoSelection) => void;
  /** When returning from checkout, reopen the chosen video without replaying the creation step. */
  initialSelection?: VideoSelection | null;
};

export function StudioResult({ draft, onEdit, onUpgrade, initialSelection = null }: Props) {
  const images = useMemo(() => buildGeneratedImages(draft), [draft]);
  const theme = getTheme(draft.themeId);
  const [processingStep, setProcessingStep] = useState(initialSelection ? PROCESSING_STEPS.length : 0);
  const processing = processingStep < PROCESSING_STEPS.length;
  const [selectedId, setSelectedId] = useState<string | null>(initialSelection?.image.id ?? (images.length === 1 ? images[0].id : null));
  const [view, setView] = useState<'images' | 'video'>(initialSelection ? 'video' : 'images');
  const [durationSeconds, setDurationSeconds] = useState<number>(initialSelection?.duration.seconds ?? STUDIO_VIDEO_DURATIONS[0].seconds);
  const [motionId, setMotionId] = useState<VideoMotionId>(initialSelection?.motion ?? 'zoom');

  useEffect(() => {
    if (!processing) return;
    const id = window.setTimeout(() => setProcessingStep((s) => s + 1), STEP_MS);
    return () => window.clearTimeout(id);
  }, [processing, processingStep]);

  const selected = images.find((img) => img.id === selectedId) ?? null;
  const duration = STUDIO_VIDEO_DURATIONS.find((d) => d.seconds === durationSeconds) ?? STUDIO_VIDEO_DURATIONS[0];

  if (processing) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-[#E5484D]/25 bg-[#111]/80 p-6 sm:p-8" role="status" aria-live="polite">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E5484D]">Agentes trabalhando</p>
        <h3 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white">Criando suas imagens…</h3>
        <ul className="mt-6 space-y-3">
          {PROCESSING_STEPS.map((s, i) => {
            const done = i < processingStep;
            const active = i === processingStep;
            return (
              <li key={s.label} className={cn('flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors', done ? 'border-[#E5484D]/40 bg-[#E5484D]/10 text-white' : active ? 'border-white/20 bg-white/[0.05] text-white' : 'border-white/10 text-zinc-500')}>
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-full', done ? 'bg-[#E5484D] text-white' : 'bg-white/10')}>
                  {done ? <Check className="h-4 w-4" aria-hidden="true" /> : <s.icon className={cn('h-4 w-4', active && 'animate-pulse')} aria-hidden="true" />}
                </span>
                {s.label}
              </li>
            );
          })}
        </ul>
        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/10">
          <motion.div className="h-full bg-[#E5484D]" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: (PROCESSING_STEPS.length * STEP_MS) / 1000, ease: 'linear' }} />
        </div>
      </div>
    );
  }

  if (view === 'video' && selected) {
    return (
      <div>
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-1.5 text-xs font-medium text-[#FCA5A5]">
            <Clapperboard className="h-4 w-4" aria-hidden="true" /> Vídeo da sua imagem
          </span>
          <h3 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white sm:text-4xl">Veja como fica o seu vídeo</h3>
          <p className="mt-3 text-sm text-zinc-300 sm:text-base">Esta é uma simulação. O vídeo de verdade é criado pelos agentes depois do upgrade.</p>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-start">
          <SimulatedVideo image={selected} seconds={duration.seconds} motionId={motionId} />

          <div className="space-y-5 rounded-3xl border border-white/10 bg-[#111]/80 p-5 sm:p-6">
            <div>
              <p className="text-sm font-semibold text-white">Duração do vídeo</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {STUDIO_VIDEO_DURATIONS.map((d) => (
                  <button
                    key={d.seconds}
                    type="button"
                    onClick={() => setDurationSeconds(d.seconds)}
                    aria-pressed={d.seconds === duration.seconds}
                    className={cn('rounded-2xl border px-3 py-3 text-center transition-all', d.seconds === duration.seconds ? 'border-[#E5484D]/60 bg-[#E5484D]/15 text-white' : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25')}
                  >
                    <span className="block text-lg font-semibold">{d.seconds}s</span>
                    <span className="block text-xs text-zinc-400">{formatBRL(d.priceCents)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Movimento da câmera</p>
              <div className="mt-3 space-y-2">
                {VIDEO_MOTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMotionId(m.id)}
                    aria-pressed={m.id === motionId}
                    className={cn('flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left transition-all', m.id === motionId ? 'border-[#E5484D]/60 bg-[#E5484D]/15' : 'border-white/10 bg-white/[0.03] hover:border-white/25')}
                  >
                    <span className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', m.id === motionId ? 'border-[#E5484D] bg-[#E5484D]' : 'border-white/30')}>
                      {m.id === motionId ? <Check className="h-3 w-3 text-white" aria-hidden="true" /> : null}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-white">{m.label}</span>
                      <span className="block text-xs text-zinc-400">{m.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm">
              <span className="text-zinc-300">Upgrade para vídeo de {duration.seconds}s</span>
              <span className="font-semibold text-white">{formatBRL(duration.priceCents)}</span>
            </div>
            <button type="button" onClick={() => onUpgrade({ image: selected, duration, motion: motionId })} className={PRIMARY}>
              <Sparkles className="h-4 w-4" aria-hidden="true" /> Fazer upgrade e criar o vídeo
            </button>
            <button type="button" onClick={() => setView('images')} className={cn(SECONDARY, 'w-full')}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Escolher outra imagem
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-1.5 text-xs font-medium text-[#FCA5A5]">
          <ImageIcon className="h-4 w-4" aria-hidden="true" /> Prévia pronta
        </span>
        <h3 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white sm:text-4xl">
          {images.length === 1 ? 'Sua imagem foi criada' : `Suas ${images.length} imagens foram criadas`}
        </h3>
        <p className="mt-3 text-sm text-zinc-300 sm:text-base">
          {theme ? `Tema ${theme.name}. ` : ''}Simulação com marca d’água. Escolha a imagem de que mais gostou para transformar em vídeo.
        </p>
      </div>

      {draft.concept ? (
        <div className="mx-auto mt-6 max-w-3xl rounded-3xl border border-[#E5484D]/25 bg-[#E5484D]/[0.07] p-4 text-center sm:p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E5484D]">Conceito · {draft.concept.conceptName}</p>
          {draft.concept.headline ? <p className="mt-2 font-[family-name:var(--font-sora)] text-lg font-semibold text-white sm:text-xl">{draft.concept.headline}</p> : null}
          {draft.concept.tagline ? <p className="mt-1 text-sm text-zinc-300">{draft.concept.tagline}</p> : null}
        </div>
      ) : null}

      <div className={cn('mt-8 grid gap-4', images.length === 1 ? 'mx-auto max-w-sm' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4')}>
        {images.map((img, index) => {
          const isSelected = img.id === selectedId;
          return (
            <button
              key={img.id}
              type="button"
              onClick={() => setSelectedId(img.id)}
              aria-pressed={isSelected}
              aria-label={`Escolher ${img.title}`}
              className={cn('group relative aspect-[4/5] overflow-hidden rounded-3xl border-2 bg-[#0A0A0B] text-left transition-all', isSelected ? 'border-[#E5484D] shadow-[0_0_40px_-10px_rgba(229,72,77,0.8)]' : 'border-white/10 hover:border-white/30')}
            >
              <img src={img.src} alt={img.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <Watermark />
              <span className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 to-transparent px-3 pb-3 pt-10 text-xs font-medium text-white">
                {draft.concept?.pieces[index]?.title ?? img.title}
                {draft.concept?.pieces[index]?.caption ? (
                  <span className="mt-1 line-clamp-2 text-[11px] font-normal leading-snug text-zinc-300">{draft.concept.pieces[index].caption}</span>
                ) : null}
              </span>
              {isSelected ? (
                <span className="absolute right-3 top-3 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-[#E5484D] text-white">
                  <Check className="h-4 w-4" aria-hidden="true" />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <AnimatePresence>
        {draft.mainRef ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 flex items-center justify-center gap-2 text-xs text-zinc-400">
            <img src={draft.mainRef.url} alt="Sua imagem de referência" className="h-8 w-8 rounded-lg object-cover" />
            Criadas a partir da sua imagem: {draft.mainRef.name}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <div className="mx-auto mt-8 flex max-w-xl flex-col gap-3 sm:flex-row-reverse">
        <button type="button" disabled={!selected} onClick={() => setView('video')} className={PRIMARY}>
          <Film className="h-4 w-4" aria-hidden="true" /> {selected ? 'Transformar em vídeo' : 'Escolha uma imagem'}
          {selected ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
        </button>
        <button type="button" onClick={onEdit} className={SECONDARY}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Editar campanha
        </button>
      </div>
    </div>
  );
}

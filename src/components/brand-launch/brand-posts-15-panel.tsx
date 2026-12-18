import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  AlertCircle,
  Check,
  Coins,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Wallet,
  X,
} from 'lucide-react';
import {
  build15BrandPostsPlan,
  type BrandPostBriefItem,
} from '@/lib/brand-launch/brand-posts-15';
import { buildMonthlyBrandCampaign, currentBrandCampaignMonth } from '@/lib/brand-launch/monthly-campaign';
import { composeAgencyBrandPost } from '@/lib/brand-launch/brand-post-composer';
import { generateBrandPostNanoBanana } from '@/lib/brand-launch/brand-posts-15.functions';
import { getStudioCreditsSummary, type StudioCreditsSummary } from '@/lib/billing/studio-credits.functions';
import { createAlbumSessionId } from '@/lib/studio/user-albums';
import { saveMyStudioAlbum } from '@/lib/studio/user-albums.functions';
import { logUserPanelActivity } from '@/lib/space/user-panel.functions';
import type { StudioOutputFormat } from '@/lib/studio/format-export';
import { dataUrlToUint8Array, downloadZipArchive, type ZipEntry } from '@/lib/studio/zip-export';

export interface BrandPosts15PanelProps {
  projectId?: string;
  brandLogoUrl?: string;
  monthly?: boolean;
  brandName: string;
  category: string;
  slogan?: string;
  positioning?: string;
  primaryColor?: string;
  accentColor?: string;
}

type PostSlotStatus = 'idle' | 'queued' | 'generating' | 'done' | 'error';

interface PostSlotState {
  post: BrandPostBriefItem;
  status: PostSlotStatus;
  imageUrl?: string;
  rawImageUrl?: string;
  error?: string;
}

const FORMAT_OPTIONS: Array<{ id: StudioOutputFormat; label: string }> = [
  { id: 'feed-4-5', label: 'Feed Instagram (4:5)' },
  { id: 'feed-1-1', label: 'Quadrado (1:1)' },
  { id: 'stories', label: 'Stories / Reels (9:16)' },
];

const PACK_CONCURRENCY = 3;

export function BrandPosts15Panel({
  projectId,
  brandLogoUrl,
  monthly = false,
  brandName,
  category,
  slogan,
  positioning,
  primaryColor,
  accentColor,
}: BrandPosts15PanelProps) {
  const runGeneratePost = useServerFn(generateBrandPostNanoBanana);
  const fetchCredits = useServerFn(getStudioCreditsSummary);
  const persistAlbum = useServerFn(saveMyStudioAlbum);
  const recordActivity = useServerFn(logUserPanelActivity);

  const [format, setFormat] = useState<StudioOutputFormat>('feed-4-5');
  const [applyAgencyDesign, setApplyAgencyDesign] = useState(true);
  const [customNote, setCustomNote] = useState('');
  const [referenceDataUrl, setReferenceDataUrl] = useState<string>('');
  const [referenceName, setReferenceName] = useState<string>('');
  const [credits, setCredits] = useState<StudioCreditsSummary | null>(null);

  const [month, setMonth] = useState(() => currentBrandCampaignMonth());
  const [edits, setEdits] = useState<Record<string, Partial<Pick<BrandPostBriefItem, 'headline' | 'caption'>>>>({});
  const plan = useMemo(() => {
      const input = {
        brandName,
        category,
        slogan,
        positioning,
        primaryColor,
        accentColor,
        customNote,
      };
      const base = monthly ? buildMonthlyBrandCampaign(input, month) : build15BrandPostsPlan(input);
      return base.map(post => ({ ...post, ...edits[post.id] }));
    }, [brandName, category, slogan, positioning, primaryColor, accentColor, customNote, monthly, month, edits]);

  const [slots, setSlots] = useState<PostSlotState[]>(() =>
    plan.map((post) => ({ post, status: 'idle' })),
  );
  const [running, setRunning] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState(() => createAlbumSessionId());

  const abortRef = useRef(false);
  const inFlightRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCredits = useCallback(async () => {
    try {
      const res = await fetchCredits();
      if (res?.ok) {
        setCredits(res);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('clauthor:credits-updated', {
              detail: { tokensLimit: res.tokensLimit, tokensUsed: res.tokensUsed },
            }),
          );
        }
      }
    } catch {
      /* ignore */
    }
  }, [fetchCredits]);

  useEffect(() => {
    void refreshCredits();
  }, [refreshCredits]);

  useEffect(() => {
    if (!startedAt) {
      setElapsedSec(0);
      return;
    }
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  // Keep idle slots synced with brand plan before generation starts
  useEffect(() => {
    setSlots((prev) => {
      if (prev.some((s) => s.status !== 'idle')) return prev;
      return plan.map((post) => ({ post, status: 'idle' }));
    });
  }, [plan]);

  const doneSlots = slots.filter((s) => s.status === 'done' && s.imageUrl);
  const failedSlots = slots.filter((s) => s.status === 'error');
  const pendingCount = slots.filter((s) => s.status === 'queued' || s.status === 'generating').length;
  const progressPct = Math.round((doneSlots.length / 15) * 100);

  const availableCredits = credits?.isAdmin ? 999 : (credits?.photosRemaining ?? 0);
  const packStarted = slots.some(slot => slot.status !== 'idle');

  const generateOneWithRetry = async (
    post: BrandPostBriefItem,
    targetFormat: StudioOutputFormat,
  ): Promise<{ ok: true; imageUrl: string; rawImageUrl: string } | { ok: false; message: string; fatal?: boolean }> => {
    for (let attempt = 0; attempt <= 2; attempt++) {
      try {
        const res = await runGeneratePost({
          data: {
            projectId,
            brandName,
            category,
            slogan,
            positioning,
            primaryColor,
            accentColor,
            customNote: customNote.trim() || undefined,
            format: targetFormat,
            post,
            referenceImageDataUrl: referenceDataUrl || undefined,
          },
        });
        if (res.ok) {
          const finalUrl = applyAgencyDesign
            ? await composeAgencyBrandPost({
                imageUrl: res.imageDataUrl,
                post,
                brandName,
                brandLogoUrl,
                slogan,
                primaryColor,
                accentColor,
                format: targetFormat,
              })
            : res.imageDataUrl;
          return { ok: true, imageUrl: finalUrl, rawImageUrl: res.imageDataUrl };
        }
        const isTransient = res.code === 'rate_limited' || res.code === 'provider_error';
        if (!isTransient || attempt === 2 || abortRef.current) {
          return {
            ok: false,
            message: res.message,
            fatal: res.code === 'quota_exceeded',
          };
        }
        await new Promise((r) => window.setTimeout(r, 1500 * (attempt + 1)));
      } catch {
        return { ok: false, message: 'Conexão interrompida. Confira os créditos e o álbum antes de tentar novamente.' };
      }
    }
    return { ok: false, message: 'Não foi possível gerar este post agora.' };
  };

  const persistGeneratedPack = async (
    targetSessionId: string,
    finalSlots: PostSlotState[],
    targetFormat: StudioOutputFormat,
  ) => {
    const completed = finalSlots.filter((s) => s.status === 'done' && s.imageUrl);
    if (completed.length === 0) return;
    try {
      await persistAlbum({
        data: {
          albumId: targetSessionId,
          title: monthly ? `15 Posts · ${brandName} · ${month}` : `15 Posts · ${brandName}`,
          productName: brandName,
          catalogAlbumId: 'brand-posts-15',
          category: 'produto',
          format: targetFormat,
          status: completed.length >= 15 ? 'completed' : 'partial',
          expectedCount: 15,
          creditsUsed: completed.length,
          referenceDataUrl: referenceDataUrl || undefined,
          images: completed.map((s) => ({
            id: s.post.id,
            sceneId: s.post.id,
            sceneTitle: `${String(s.post.index).padStart(2, '0')} · ${s.post.title}`,
            sceneSrc: s.imageUrl!,
            seasonTag: s.post.pillar,
            category: 'produto',
            format: targetFormat,
            watermarked: false,
            imageUrl: s.imageUrl!,
          })),
        },
      });
      setSavedNotice(`${completed.length} post(s) salvo(s) automaticamente em Meus Álbuns.`);
    } catch {
      /* non-blocking */
    }
  };

  const handleGenerateAll15 = async () => {
    if (inFlightRef.current) return;
    if (plan.some(post => !post.headline.trim() || !post.caption.trim())) { setErrorMsg('Preencha o título e a legenda das artes antes de gerar.'); return; }
    if (credits && !credits.isAdmin && credits.photosRemaining <= 0) {
      setErrorMsg('Você está sem créditos de foto disponíveis. Adicione créditos para gerar as 15 postagens.');
      return;
    }

    inFlightRef.current = true;
    abortRef.current = false;
    setRunning(true);
    setErrorMsg('');
    setSavedNotice('');
    setStartedAt(Date.now());

    const activeSessionId = sessionId;
    setSessionId(activeSessionId);

    const workingSlots: PostSlotState[] = plan.map((post) => {
      const existing = slots.find(slot => slot.post.id === post.id);
      return existing?.status === 'done' ? existing : { post: existing && existing.status !== 'idle' ? existing.post : post, status: 'queued' };
    });
    setSlots(workingSlots);

    let nextIdx = 0;
    const worker = async () => {
      while (!abortRef.current) {
        const idx = nextIdx++;
        if (idx >= workingSlots.length) break;
        if (workingSlots[idx].status === 'done') continue;
        const post = workingSlots[idx].post;

        workingSlots[idx] = { ...workingSlots[idx], status: 'generating', error: undefined };
        setSlots([...workingSlots]);

        const res = await generateOneWithRetry(post, format);
        if (res.ok) {
          workingSlots[idx] = { post, status: 'done', imageUrl: res.imageUrl, rawImageUrl: res.rawImageUrl };
        } else {
          workingSlots[idx] = { post, status: 'error', error: res.message };
          if (res.fatal) {
            abortRef.current = true;
            setErrorMsg(res.message);
          }
        }
        setSlots([...workingSlots]);
      }
    };

    try {
      await Promise.all(Array.from({ length: PACK_CONCURRENCY }, () => worker()));
      const completedCount = workingSlots.filter((s) => s.status === 'done').length;
      await persistGeneratedPack(activeSessionId, workingSlots, format);
      void recordActivity({
        data: {
          action: completedCount > 0 ? 'generation_completed' : 'generation_failed',
          albumId: activeSessionId,
          title: `15 Posts Nano Banana · ${brandName}`,
          description: `${completedCount} de 15 postagens geradas no Nano Banana.`,
        },
      }).catch(() => undefined);
    } finally {
      inFlightRef.current = false;
      setRunning(false);
      setStartedAt(null);
      void refreshCredits();
    }
  };

  const handleRetrySinglePost = async (slot: PostSlotState) => {
    if (inFlightRef.current || running || retryingId) return;
    inFlightRef.current = true;
    setRetryingId(slot.post.id);
    setErrorMsg('');
    setSlots((prev) =>
      prev.map((s) => (s.post.id === slot.post.id ? { ...s, status: 'generating', error: undefined } : s)),
    );

    try {
      const res = await generateOneWithRetry(slot.post, format);
      const updatedSnapshot = slots.map((s) =>
          s.post.id === slot.post.id
            ? res.ok
              ? { post: s.post, status: 'done', imageUrl: res.imageUrl, rawImageUrl: res.rawImageUrl }
              : { post: s.post, status: 'error', error: res.message }
            : s,
        );
      setSlots(updatedSnapshot);
      if (res.ok) {
        await persistGeneratedPack(sessionId, updatedSnapshot, format);
      } else {
        setErrorMsg(res.message);
      }
    } finally {
      inFlightRef.current = false;
      setRetryingId(null);
      void refreshCredits();
    }
  };

  const applyTextEdit = async (slot: PostSlotState) => {
    if (inFlightRef.current || !slot.rawImageUrl) return;
    const post = { ...slot.post, ...edits[slot.post.id] };
    if (!post.headline.trim() || !post.caption.trim()) { setErrorMsg('Preencha o título e a legenda.'); return; }
    inFlightRef.current = true;
    setRetryingId(slot.post.id);
    try {
      const imageUrl = await composeAgencyBrandPost({ imageUrl: slot.rawImageUrl, post, brandName, brandLogoUrl, slogan, primaryColor, accentColor, format });
      const snapshot = slots.map(s => s.post.id === post.id ? { ...s, post, imageUrl } : s);
      setSlots(snapshot);
      await persistGeneratedPack(sessionId, snapshot, format);
    } finally {
      inFlightRef.current = false;
      setRetryingId(null);
    }
  };

  const handleResetPack = () => {
    if (running || retryingId) return;
    setEdits({});
    setSessionId(createAlbumSessionId());
    setSlots(plan.map((post) => ({ post, status: 'idle' })));
    setErrorMsg('');
    setSavedNotice('');
  };

  const handleReferenceFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Envie uma imagem PNG, JPG ou WebP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('A imagem de referência deve ter no máximo 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReferenceDataUrl(reader.result);
        setReferenceName(file.name);
        setErrorMsg('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadAllZip = () => {
    if (doneSlots.length === 0) return;
    const entries: ZipEntry[] = doneSlots.map((s) => ({
      filename: `${String(s.post.index).padStart(2, '0')}-${s.post.id}.png`,
      data: dataUrlToUint8Array(s.imageUrl!),
    }));

    const captionsText = doneSlots
      .map(
        (s) =>
          `=== POST ${String(s.post.index).padStart(2, '0')} · ${s.post.title} (${s.post.pillar}) ===\nTítulo: ${s.post.headline}\nLegenda: ${s.post.caption}\nHashtags: ${s.post.hashtags}\n`,
      )
      .join('\n');
    entries.push({
      filename: 'legendas-15-posts.txt',
      data: new TextEncoder().encode(captionsText),
    });

    const slug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'marca';
    downloadZipArchive(entries, `clauthor-15-posts-${slug}.zip`);
    void recordActivity({
      data: {
        action: 'album_downloaded',
        albumId: sessionId,
        title: `15 Posts · ${brandName}`,
        description: `Download ZIP com ${doneSlots.length} postagens + legendas.`,
      },
    }).catch(() => undefined);
  };

  const handleCopyCaption = (post: BrandPostBriefItem) => {
    const full = `${post.headline}\n\n${post.caption}\n\n${post.hashtags}`;
    navigator.clipboard?.writeText(full).catch(() => undefined);
    setCopiedId(post.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === post.id ? null : cur));
    }, 2000);
  };

  return (
    <section
      data-testid="brand-posts-15-panel"
      className="rounded-[24px] border border-white/10 bg-white/[0.03] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FCA5A5]">
            <Sparkles size={12} aria-hidden="true" />
            <span>Pacote Completo · Nano Banana 2K</span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-white">
            {monthly ? 'Campanha mensal de 15 posts' : 'Gerar 15 Postagens Profissionais'} · {brandName}
          </h3>
          <p className="mt-0.5 text-xs text-white/60">
            {monthly ? 'Revise 15 ideias do mês sem gastar créditos. Gere quando estiver pronto; as artes usam os créditos disponíveis e ficam em Meus Álbuns.' : '15 artes com legendas prontas e salvamento automático em Meus Álbuns.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="posts15-credits-badge"
            className="inline-flex items-center gap-1.5 rounded-full border border-red-400/35 bg-red-500/10 px-3 py-1 text-xs font-bold text-white"
          >
            <Coins size={13} className="text-red-400" />
            MEUS CRÉDITOS: {credits?.isAdmin ? 'Admin' : availableCredits}
          </span>
          {!credits?.isAdmin && availableCredits < 15 && (
            <a
              href="/space?view=account&tab=tokens"
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-semibold text-white hover:bg-white/15"
            >
              <Wallet size={12} /> Adicionar créditos
            </a>
          )}
        </div>
      </div>

      {monthly && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label htmlFor="brand-campaign-month" className="text-xs text-white/70">Mês da campanha</label>
          <input id="brand-campaign-month" type="month" value={month}
            disabled={running || Boolean(retryingId) || slots.some(slot => slot.status !== 'idle')}
            onChange={e => { if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) { setEdits({}); setMonth(e.target.value); } }}
            className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-white [color-scheme:dark]" />
          {brandLogoUrl && <span className="text-xs text-emerald-200">Logo da marca selecionado</span>}
        </div>
      )}
      {/* Controls */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <span className="block text-[11px] font-medium text-white/65">Formato das 15 postagens</span>
          <div className="flex flex-wrap gap-1.5">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={running || Boolean(retryingId) || packStarted}
                onClick={() => setFormat(opt.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  format === opt.id
                    ? 'bg-white text-[#0A0A0C] font-semibold'
                    : 'bg-white/[0.05] text-white/70 ring-1 ring-white/[0.08] hover:bg-white/[0.1]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-[11px] text-white/75">
            <input
              type="checkbox"
              checked={applyAgencyDesign}
              disabled={running || Boolean(retryingId) || packStarted}
              onChange={(e) => setApplyAgencyDesign(e.target.checked)}
              className="accent-[#E5484D]"
            />
            <span>Aplicar acabamento de agência (título nítido + assinatura da marca + paleta)</span>
          </label>
        </div>

        <div className="space-y-2">
          <span className="block text-[11px] font-medium text-white/65">
            Foto de referência do produto/marca (opcional)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleReferenceFile(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={running || Boolean(retryingId) || packStarted}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-white/10"
            >
              <ImagePlus size={13} />
              {referenceName ? `Foto: ${referenceName.slice(0, 22)}` : 'Enviar foto do produto'}
            </button>
            {referenceDataUrl && (
              <button
                type="button"
                disabled={running || Boolean(retryingId) || packStarted}
                onClick={() => {
                  setReferenceDataUrl('');
                  setReferenceName('');
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/75 hover:bg-white/20"
              >
                <X size={11} /> Remover
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={customNote}
          disabled={running || Boolean(retryingId) || packStarted}
          onChange={(e) => setCustomNote(e.target.value)}
          placeholder='Instrução opcional (ex.: "tom luxuoso minimalista, foco em promoção de lançamento")'
          className="min-w-0 w-full sm:w-auto flex-1 rounded-full border border-white/12 bg-black/40 px-4 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
        />

        {running ? (
          <button
            type="button"
            onClick={() => {
              abortRef.current = true;
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-200 ring-1 ring-amber-400/35 hover:bg-amber-500/30"
          >
            <Square size={12} /> Pausar lote
          </button>
        ) : (
          <button
            type="button"
            data-testid="btn-generate-15-posts"
            onClick={() => void handleGenerateAll15()}
            disabled={Boolean(retryingId) || doneSlots.length === 15}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E5484D] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#dc3b40]"
          >
            <Sparkles size={13} />
            {doneSlots.length ? 'Gerar pendentes' : 'Gerar 15 postagens'}
          </button>
        )}

        {packStarted && !running && doneSlots.length === 0 && <button type="button" disabled={Boolean(retryingId)} onClick={handleResetPack} className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white">Novo pacote</button>}
        {doneSlots.length > 0 && !running && (
          <>
            <button
              type="button"
              data-testid="btn-download-15-posts-zip"
              onClick={handleDownloadAllZip}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-white/90"
            >
              <Download size={13} /> Baixar todas ({doneSlots.length}) .ZIP
            </button>
            <button
              type="button"
              onClick={handleResetPack}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <Plus size={13} /> Novo Pacote
            </button>
          </>
        )}
      </div>

      {/* Real-time progress bar */}
      {(running || doneSlots.length > 0 || failedSlots.length > 0) && (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/35 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <strong className="text-white">
              {running
                ? `Gerando no Nano Banana: ${doneSlots.length}/15 concluídas`
                : `Pacote: ${doneSlots.length}/15 postagens prontas`}
            </strong>
            <span className="text-white/60">
              {pendingCount > 0 ? `${pendingCount} pendente(s) · ` : ''}
              {failedSlots.length > 0 ? `${failedSlots.length} com erro (crédito devolvido) · ` : ''}
              {elapsedSec > 0 ? `Tempo: ${elapsedSec}s` : `${progressPct}%`}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {savedNotice && (
        <p className="mt-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200 ring-1 ring-emerald-400/30">
          {savedNotice}
        </p>
      )}

      {errorMsg && (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-200 ring-1 ring-red-400/30">
          <AlertCircle size={14} className="shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}

      {/* 15 Posts Grid */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {slots.map((slot) => (
          <article
            key={slot.post.id}
            data-testid={`post15-card-${slot.post.index}`}
            className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-black/35"
          >
            <div className="relative aspect-[4/5] w-full bg-white/[0.03]">
              {slot.status === 'done' && slot.imageUrl ? (
                <img
                  src={slot.imageUrl}
                  alt={slot.post.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-4 text-center">
                  {slot.status === 'generating' ? (
                    <>
                      <Loader2 size={22} className="animate-spin text-[#E5484D]" />
                      <span className="mt-2 text-xs font-semibold text-white">Gerando no Nano Banana…</span>
                    </>
                  ) : slot.status === 'queued' ? (
                    <span className="text-xs text-white/55">Na fila…</span>
                  ) : slot.status === 'error' ? (
                    <>
                      <AlertCircle size={20} className="text-amber-400" />
                      <span className="mt-2 text-[11px] text-amber-200">{slot.error || 'Falha temporária'}</span>
                      <button
                        type="button"
                        disabled={running || retryingId === slot.post.id}
                        onClick={() => void handleRetrySinglePost(slot)}
                        className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
                      >
                        <RefreshCw size={11} /> Tentar novamente
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-white/80">
                        Post {String(slot.post.index).padStart(2, '0')} · {slot.post.pillar}
                      </span>
                      <p className="mt-2 text-xs font-semibold text-white">{slot.post.title}</p>
                      <p className="mt-1 text-[11px] text-white/50">{slot.post.headline}</p>
                    </>
                  )}
                </div>
              )}

              <span className="absolute left-2.5 top-2.5 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                #{String(slot.post.index).padStart(2, '0')} · {slot.post.pillar}
              </span>
            </div>

            <div className="flex flex-1 flex-col gap-2 p-3">
              <strong className="text-xs text-white">{slot.post.title}</strong>
              {monthly && ((slot.status === 'idle' && !packStarted) || (slot.status === 'done' && slot.rawImageUrl && applyAgencyDesign)) ? (
                <details className="text-xs text-white/75">
                  <summary className="cursor-pointer py-1">Editar texto e legenda</summary>
                  <label className="mt-2 block">Título
                    <input value={edits[slot.post.id]?.headline ?? slot.post.headline} disabled={running || Boolean(retryingId)} maxLength={200} onChange={e => setEdits(prev => ({ ...prev, [slot.post.id]: { ...prev[slot.post.id], headline: e.target.value } }))} className="mt-1 w-full rounded-md bg-white/10 p-2 text-white" />
                  </label>
                  <label className="mt-2 block">Legenda
                    <textarea value={edits[slot.post.id]?.caption ?? slot.post.caption} disabled={running || Boolean(retryingId)} maxLength={1000} onChange={e => setEdits(prev => ({ ...prev, [slot.post.id]: { ...prev[slot.post.id], caption: e.target.value } }))} className="mt-1 w-full rounded-md bg-white/10 p-2 text-white" />
                  </label>
                  {slot.status === 'done' && <button type="button" disabled={running || Boolean(retryingId)} onClick={() => void applyTextEdit(slot)} className="mt-2 rounded-lg bg-white px-3 py-2 font-semibold text-black">Aplicar texto sem gerar nova foto</button>}
                </details>
              ) : <p className="line-clamp-3 text-[11px] leading-relaxed text-white/60">{slot.post.caption}</p>}

              <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyCaption(slot.post)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/10"
                >
                  {copiedId === slot.post.id ? (
                    <>
                      <Check size={11} /> Legenda copiada
                    </>
                  ) : (
                    <>
                      <Copy size={11} /> Copiar legenda
                    </>
                  )}
                </button>

                {slot.status === 'done' && slot.imageUrl && (
                  <a
                    href={slot.imageUrl}
                    download={`${String(slot.post.index).padStart(2, '0')}-${slot.post.id}.png`}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-black hover:bg-white/90"
                  >
                    <Download size={11} /> PNG
                  </a>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

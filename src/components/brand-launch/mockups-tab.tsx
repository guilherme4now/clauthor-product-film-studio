import { useState } from 'react';
import { BrandCanvasEditor } from './brand-canvas-editor';
import { createPortal } from 'react-dom';
import { useServerFn } from '@tanstack/react-start';
import {
  BookmarkCheck,
  BookmarkPlus,
  Download,
  Eye,
  Images,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import type { BrandDNA } from '@/lib/brand-launch/brand-dna';
import type { BrandRun } from '@/lib/brand-launch/domain';
import type { BrandMockup } from '@/lib/brand-launch/mockups';
import {
  generateMockupsFn,
  regenerateMockupFn,
  toggleMockupInKitFn,
} from '@/lib/brand-launch/brand-launch.functions';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d13b40] disabled:cursor-not-allowed disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50';

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function slugify(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'marca'
  );
}

async function renderMockupToBlob(mockup: BrandMockup, mime: 'image/png' | 'image/jpeg', scale = 2): Promise<Blob> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  const dataUri = mockup.aiImageUrl ?? svgToDataUri(mockup.svg);
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Não foi possível renderizar o mockup.'));
    img.src = dataUri;
  });
  const canvas = document.createElement('canvas');
  canvas.width = mockup.width * scale;
  canvas.height = mockup.height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível neste navegador.');
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, mockup.width, mockup.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.94));
  if (!blob) throw new Error('Falha ao exportar imagem.');
  return blob;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MockupsTab({
  run,
  dna,
  mockups,
  refresh,
  onError,
}: {
  run: BrandRun;
  dna: BrandDNA | null;
  mockups: BrandMockup[];
  refresh: () => Promise<void>;
  onError: (m: string) => void;
}) {
  const generateAll = useServerFn(generateMockupsFn);
  const regenOne = useServerFn(regenerateMockupFn);
  const toggleKit = useServerFn(toggleMockupInKitFn);

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<BrandMockup | null>(null);
  const [editMockup,setEditMockup]=useState<BrandMockup|null>(null);

  const brandName = dna?.name ?? 'marca';
  const kitCount = mockups.filter((m) => m.inKit).length;

  const handleGenerateAll = async () => {
    const full=mockups.filter(m=>!m.boardId).length>=8;
    if(full&&!window.confirm('Gerar novas peças substitui as versões individuais atuais. Continuar?'))return;
    setBusy('all');
    setNotice('');
    onError('');
    try {
      await generateAll({ data: { id: run.id, regenerate:full } });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao gerar mockups.');
    } finally {
      setBusy(null);
    }
  };

  const handleRegenOne = async (m: BrandMockup) => {
    setBusy(`regen-${m.id}`);
    setNotice('');
    onError('');
    try {
      await regenOne({ data: { runId: run.id, mockupId: m.id } });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao regenerar mockup.');
    } finally {
      setBusy(null);
    }
  };

  const handleToggleKit = async (m: BrandMockup) => {
    setBusy(`kit-${m.id}`);
    onError('');
    try {
      await toggleKit({ data: { runId: run.id, mockupId: m.id, inKit: !m.inKit } });
      await refresh();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao atualizar kit da marca.');
    } finally {
      setBusy(null);
    }
  };

  const handleDownload = async (m: BrandMockup, format: 'png' | 'jpg') => {
    setBusy(`dl-${format}-${m.id}`);
    onError('');
    try {
      const mime = format === 'png' ? 'image/png' : 'image/jpeg';
      const blob = await renderMockupToBlob(m, mime);
      downloadBlob(blob, `${slugify(brandName)}-mockup-${m.kind}.${format}`);
    } catch (e) {
      onError(e instanceof Error ? e.message : `Erro ao baixar ${format.toUpperCase()}.`);
    } finally {
      setBusy(null);
    }
  };

  const handleShare = async (m: BrandMockup) => {
    setBusy(`share-${m.id}`);
    setNotice('');
    onError('');
    try {
      const blob = await renderMockupToBlob(m, 'image/png');
      const file = new File([blob], `${slugify(brandName)}-${m.kind}.png`, { type: 'image/png' });
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${brandName} — ${m.label}`,
          text: `Mockup ${m.label} da marca ${brandName} (CLauthor Brand Launch).`,
          files: [file],
        });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${brandName} — Mockup ${m.label}: ${m.description}`);
        setNotice(`Resumo do mockup "${m.label}" copiado. Use Baixar PNG/JPG para enviar a imagem.`);
      }
    } catch (e) {
      if (e instanceof Error && e.name !== 'AbortError') {
        onError(e.message || 'Não foi possível compartilhar este mockup.');
      }
    } finally {
      setBusy(null);
    }
  };

  if (!dna) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Images className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-base font-semibold">Gere o Brand DNA primeiro</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          Os mockups aplicam automaticamente o nome, a logo vetorial, a paleta e a tipografia do Brand DNA.
        </p>
      </div>
    );
  }

  if (mockups.length === 0) {
    return (
      <div className={`${card} p-8 text-center`}>
        <Images className="mx-auto mb-3 text-[#E5484D]" aria-hidden="true" />
        <h2 className="text-lg font-semibold">Gerar galeria de 8 mockups de {dna.name}</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-white/65">
          Cartão de visita, fachada, celular, notebook, embalagem, camiseta, sacola e post de Instagram — todos com
          renderização vetorial controlada para manter a logo e os textos nítidos.
        </p>
        <button type="button" className={`${btnPrimary} mt-5`} disabled={busy !== null} onClick={() => void handleGenerateAll()}>
          {busy === 'all' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
          Gerar 8 mockups
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {editMockup&&<BrandCanvasEditor open onClose={()=>setEditMockup(null)} projectId={run.projectId} mockupId={editMockup.id} title={editMockup.label} brandName={brandName} brandPalette={dna.colorPalette.map(c=>c.hex)} initialBackgroundUrl={editMockup.aiImageUrl??svgToDataUri(editMockup.svg)} preserveFinishedArtwork aspectRatio={editMockup.width===editMockup.height?'1:1':'3:2'} onSaved={async()=>{await refresh();setEditMockup(null);}}/>}
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div>
          <p className="text-xs text-white/55">
            Galeria de aplicações · {mockups.length} mockups · {kitCount} no kit da marca
          </p>
          <h2 className="text-lg font-semibold">Aplicações reais de {dna.name}</h2>
        </div>
        <button type="button" className={btnGhost} disabled={busy !== null} onClick={() => void handleGenerateAll()}>
          {busy === 'all' ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
          {mockups.filter(m=>!m.boardId).length>=8?'Regenerar galeria':'Completar peças'}
        </button>
      </div>

      {notice && (
        <p className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {notice}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {mockups.map((m) => (
          <article key={m.id} className={`${card} flex flex-col gap-3 p-4 ${m.inKit ? 'ring-1 ring-[#E5484D]/60' : ''}`}>
            <button
              type="button"
              onClick={() => setPreview(m)}
              className="group relative overflow-hidden rounded-xl border border-white/10 bg-black/20 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E5484D]"
              aria-label={`Visualizar mockup ${m.label}`}
            >
              <img
                src={m.aiImageUrl ?? svgToDataUri(m.svg)}
                alt={`Mockup ${m.label} — ${brandName}`}
                className="aspect-[3/2] w-full object-contain transition duration-300 group-hover:scale-[1.02]"
              />
              {m.aiImageUrl && (
                <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-amber-500/90 px-2 py-0.5 text-[10px] font-semibold text-black">
                  <Sparkles size={10} aria-hidden="true" /> Imagem final
                </span>
              )}
              <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                <Eye size={12} aria-hidden="true" /> Visualizar
              </span>
            </button>

            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{m.label}</h3>
                <span className="text-[11px] text-white/45">Variação {(m.variant % 3) + 1}/3</span>
              </div>
              <p className="mt-0.5 text-xs text-white/55">{m.description}</p>
            </div>

            <button type="button" disabled={busy!==null} className={btnPrimary} onClick={()=>setEditMockup(m)}>Editar no Canvas</button>
            <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                className={btnGhost}
                disabled={busy !== null}
                onClick={() => void handleDownload(m, 'png')}
              >
                {busy === `dl-png-${m.id}` ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Download size={12} aria-hidden="true" />}
                PNG
              </button>
              <button
                type="button"
                className={btnGhost}
                disabled={busy !== null}
                onClick={() => void handleDownload(m, 'jpg')}
              >
                {busy === `dl-jpg-${m.id}` ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <Download size={12} aria-hidden="true" />}
                JPG
              </button>
              <button
                type="button"
                className={btnGhost}
                disabled={busy !== null||Boolean(m.boardId)}
                onClick={() => void handleRegenOne(m)}
              >
                {busy === `regen-${m.id}` ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={12} aria-hidden="true" />}
                Regenerar
              </button>
              <button
                type="button"
                className={btnGhost}
                disabled={busy !== null}
                onClick={() => void handleShare(m)}
              >
                <Share2 size={12} aria-hidden="true" /> Compartilhar
              </button>
              <button
                type="button"
                aria-pressed={m.inKit}
                disabled={busy !== null}
                onClick={() => void handleToggleKit(m)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  m.inKit
                    ? 'border-[#E5484D]/50 bg-[#E5484D]/20 text-white'
                    : 'border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/10'
                }`}
              >
                {m.inKit ? <BookmarkCheck size={12} aria-hidden="true" /> : <BookmarkPlus size={12} aria-hidden="true" />}
                {m.inKit ? 'No kit da marca' : 'Adicionar ao kit'}
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Lightbox rendered through document.body portal so nested chat layers never clip it */}
      {preview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Prévia do mockup ${preview.label}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setPreview(null)}
          >
            <div
              className="relative max-h-[90vh] w-full max-w-4xl overflow-auto rounded-2xl border border-white/15 bg-[#121216] p-4 text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold">{preview.label}</h3>
                  <p className="text-xs text-white/60">{preview.description}</p>
                </div>
                <button
                  type="button"
                  className={btnGhost}
                  aria-label="Fechar prévia"
                  onClick={() => setPreview(null)}
                >
                  <X size={14} aria-hidden="true" /> Fechar
                </button>
              </div>
              <img
                src={preview.aiImageUrl ?? svgToDataUri(preview.svg)}
                alt={`Mockup ${preview.label} — ${brandName}`}
                className="max-h-[70vh] w-full rounded-xl object-contain"
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

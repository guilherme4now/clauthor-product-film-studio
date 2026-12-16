import { useCallback, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  CheckCircle2,
  Crop,
  Grid,
  Loader2,
  MousePointer2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  REFERENCE_ASSET_TYPES,
  REFERENCE_ASSET_TYPE_LABELS,
  REFERENCE_ROLES,
  REFERENCE_ROLE_LABELS,
  type CropVisualAnalysis,
  type ReferenceAssetType,
  type ReferenceRole,
} from '@/lib/branding/reference-library';
import {
  buildGridCropCells,
  createManualCropCell,
  detectGridLayoutFromProfiles,
  inferCropAspectRatio,
  removeCropCell,
  synthesizeVisualDirectionDoc,
  updateCropCell,
  validateCollectionReadyToPublish,
  type GridCropDraftItem,
} from '@/lib/branding/reference-grid-splitter';
import {
  analyzeReferenceCropFn,
  publishReferenceCollectionFn,
} from '@/lib/branding/reference-library.functions';

const SEGMENT_SUGGESTIONS = [
  'Beleza & Estética',
  'Barbearia',
  'Gastronomia',
  'Saúde',
  'Moda',
  'Construção',
  'Imobiliário',
  'Tech & SaaS',
];

function computeAxisProfilesFromImage(img: HTMLImageElement): {
  rowProfile: number[];
  colProfile: number[];
} {
  const sampleW = Math.min(240, img.naturalWidth || 240);
  const sampleH = Math.min(320, img.naturalHeight || 320);
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { rowProfile: [], colProfile: [] };
  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

  const lum = (x: number, y: number) => {
    const i = (y * sampleW + x) * 4;
    return 0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0);
  };

  // Variance across each row/column distinguishes active post content from uniform gutter bars
  const rowProfile: number[] = [];
  for (let y = 0; y < sampleH; y++) {
    let sum = 0;
    let sumSq = 0;
    for (let x = 0; x < sampleW; x++) {
      const l = lum(x, y);
      sum += l;
      sumSq += l * l;
    }
    const mean = sum / sampleW;
    rowProfile.push(Math.max(0, sumSq / sampleW - mean * mean));
  }

  const colProfile: number[] = [];
  for (let x = 0; x < sampleW; x++) {
    let sum = 0;
    let sumSq = 0;
    for (let y = 0; y < sampleH; y++) {
      const l = lum(x, y);
      sum += l;
      sumSq += l * l;
    }
    const mean = sum / sampleH;
    colProfile.push(Math.max(0, sumSq / sampleH - mean * mean));
  }

  return { rowProfile, colProfile };
}

function renderCropPreviewDataUrl(
  img: HTMLImageElement,
  rect: { x: number; y: number; w: number; h: number },
): string {
  const sx = Math.round(rect.x * img.naturalWidth);
  const sy = Math.round(rect.y * img.naturalHeight);
  const sw = Math.max(8, Math.round(rect.w * img.naturalWidth));
  const sh = Math.max(8, Math.round(rect.h * img.naturalHeight));

  const maxSide = 640;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const dw = Math.max(16, Math.round(sw * scale));
  const dh = Math.max(16, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function ReferenceGridCropper({
  onPublished,
}: {
  onPublished?: () => void;
}) {
  const runAnalyzeCrop = useServerFn(analyzeReferenceCropFn);
  const runPublish = useServerFn(publishReferenceCollectionFn);

  const [title, setTitle] = useState('');
  const [segment, setSegment] = useState('Beleza & Estética');
  const [description, setDescription] = useState('');
  const [origin, setOrigin] = useState('clauthor_admin_grid');
  const [author, setAuthor] = useState('Clauthor Curadoria');
  const [license, setLicense] = useState('clauthor_authorized');

  const [sheetDataUrl, setSheetDataUrl] = useState<string | null>(null);
  const [sheetSize, setSheetSize] = useState<{ w: number; h: number }>({ w: 1080, h: 1440 });
  const [rows, setRows] = useState(4);
  const [cols, setCols] = useState(3);
  const [marginX, setMarginX] = useState(0);
  const [marginY, setMarginY] = useState(0);
  const [gutterX, setGutterX] = useState(0.01);
  const [gutterY, setGutterY] = useState(0.01);
  const [detectedByProfile, setDetectedByProfile] = useState<boolean | null>(null);

  const [cells, setCells] = useState<GridCropDraftItem[]>([]);
  const [manualDrawMode, setManualDrawMode] = useState(false);
  const [dragBox, setDragBox] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(null);
  const [confirmedByAdmin, setConfirmedByAdmin] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const imgRef = useRef<HTMLImageElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hydrateCellPreviews = useCallback((list: GridCropDraftItem[], img: HTMLImageElement | null) => {
    if (!img || !img.naturalWidth) return list;
    return list.map((cell) => ({
      ...cell,
      previewDataUrl: renderCropPreviewDataUrl(img, cell.rect),
    }));
  }, []);

  const handleSheetUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Envie uma imagem válida (PNG, JPG ou WebP).');
      return;
    }
    if (file.size > 12_000_000) {
      setError('A imagem da grade deve ter no máximo 12 MB.');
      return;
    }
    setError('');
    setNotice('');
    setConfirmedByAdmin(false);

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        imgRef.current = img;
        setSheetDataUrl(dataUrl);
        setSheetSize({ w: img.naturalWidth, h: img.naturalHeight });
        if (!title) {
          setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
        }

        const { rowProfile, colProfile } = computeAxisProfilesFromImage(img);
        const detected = detectGridLayoutFromProfiles({
          rowProfile,
          colProfile,
          width: img.naturalWidth,
          height: img.naturalHeight,
          defaultSegment: segment,
          defaultType: 'social_post',
        });

        setRows(detected.rows);
        setCols(detected.cols);
        setDetectedByProfile(detected.detectedByProfile);
        setCells(hydrateCellPreviews(detected.cells, img));
        setNotice(
          detected.detectedByProfile
            ? `Grade ${detected.rows}×${detected.cols} (${detected.cells.length} posts) detectada automaticamente pelos divisores da imagem.`
            : `Grade inicial sugerida: ${detected.rows}×${detected.cols} (${detected.cells.length} posts). Ajuste linhas, colunas ou recorte manualmente com o mouse se necessário.`,
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const applyManualGrid = (nextRows = rows, nextCols = cols, nextMx = marginX, nextMy = marginY, nextGx = gutterX, nextGy = gutterY) => {
    const built = buildGridCropCells({
      rows: nextRows,
      cols: nextCols,
      marginX: nextMx,
      marginY: nextMy,
      gutterX: nextGx,
      gutterY: nextGy,
      defaultSegment: segment,
      defaultType: 'social_post',
    });
    setCells(hydrateCellPreviews(built, imgRef.current));
    setConfirmedByAdmin(false);
  };

  const getRelativePoint = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = previewContainerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!manualDrawMode || !sheetDataUrl) return;
    const pt = getRelativePoint(e);
    setDragBox({ startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragBox) return;
    const pt = getRelativePoint(e);
    setDragBox((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
  };

  const handleMouseUp = () => {
    if (!dragBox) return;
    const x = Math.min(dragBox.startX, dragBox.curX);
    const y = Math.min(dragBox.startY, dragBox.curY);
    const w = Math.abs(dragBox.curX - dragBox.startX);
    const h = Math.abs(dragBox.curY - dragBox.startY);
    setDragBox(null);

    const created = createManualCropCell(
      { x, y, w, h },
      { index: cells.length + 1, segment, type: 'social_post' },
    );
    if (!created) return;
    const hydrated = imgRef.current
      ? { ...created, previewDataUrl: renderCropPreviewDataUrl(imgRef.current, created.rect) }
      : created;
    setCells((prev) => [...prev, hydrated]);
    setConfirmedByAdmin(false);
  };

  const handleAnalyzeAll = async () => {
    if (cells.length === 0) return;
    setAnalyzing(true);
    setError('');
    setNotice('');
    try {
      const updated: GridCropDraftItem[] = [];
      for (const cell of cells) {
        const ratio = inferCropAspectRatio(cell.rect, sheetSize.w, sheetSize.h);
        const res = await runAnalyzeCrop({
          data: {
            imageDataUrl: cell.previewDataUrl,
            segment: cell.segment || segment,
            aspectRatio: ratio,
            style: cell.style,
            label: cell.label,
          },
        });
        updated.push({
          ...cell,
          analysis: res.analysis,
        });
      }
      setCells(updated);
      setNotice(`Análise individual concluída para ${updated.length} recortes. Revise a síntese visual abaixo.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao analisar recortes.');
    } finally {
      setAnalyzing(false);
    }
  };

  const synthesisPreview = useMemo(() => {
    const analyzed = cells
      .map((c) => c.analysis)
      .filter((a): a is CropVisualAnalysis => Boolean(a));
    if (analyzed.length === 0) return null;
    return synthesizeVisualDirectionDoc({
      title: title || 'Coleção de Referências',
      segment: segment || 'Geral',
      analyses: analyzed,
    });
  }, [cells, title, segment]);

  const handlePublish = async () => {
    const check = validateCollectionReadyToPublish({
      title,
      segment,
      cells,
      confirmedByAdmin,
    });
    if (!check.ok) {
      setError(check.reason);
      return;
    }
    setPublishing(true);
    setError('');
    setNotice('');
    try {
      const res = await runPublish({
        data: {
          title: title.trim(),
          segment: segment.trim(),
          description: description.trim(),
          rows,
          cols,
          sheetWidth: sheetSize.w,
          sheetHeight: sheetSize.h,
          originalImageDataUrl: sheetDataUrl ?? undefined,
          confirmedByAdmin,
          origin,
          author,
          license,
          crops: cells.map((c) => ({
            id: c.id,
            label: c.label,
            rect: c.rect,
            type: c.type,
            segment: c.segment || segment,
            style: c.style || 'editorial',
            tags: c.tags,
            referenceRoles: c.referenceRoles,
            previewDataUrl: c.previewDataUrl,
            analysis: c.analysis ?? null,
          })),
        },
      });
      setNotice(
        `Coleção "${res.collection.title}" publicada com ${res.assets.length} recortes individuais aprovados e documento de direção visual salvo.`,
      );
      onPublished?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao publicar coleção.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              Importar grade multi-post (3×3, 3×4 ou arranjo livre)
            </h3>
            <p className="mt-0.5 text-xs text-white/60">
              Envie uma prancha com vários posts de referência. O Clauthor detecta linhas e colunas, separa cada post,
              preserva a original, analisa individualmente e gera a direção visual para os clientes do segmento.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleSheetUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#d13b40]"
            >
              <Upload size={14} /> Enviar imagem da grade
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-white/70">Título da coleção</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Campanha Beleza Editorial Creme & Ouro"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/70">Segmento</label>
            <input
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              list="ref-segment-list"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
            />
            <datalist id="ref-segment-list">
              {SEGMENT_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/70">Licença / Autorização</label>
            <input
              value={license}
              onChange={(e) => setLicense(e.target.value)}
              placeholder="clauthor_authorized"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/70">Origem</label>
            <input
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/70">Autor</label>
            <input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-white/70">Descrição (opcional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notas editoriais da coleção"
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          {notice}
        </p>
      )}

      {sheetDataUrl && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Full sheet preview + grid controls */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">
                Preview da imagem inteira ({sheetSize.w}×{sheetSize.h}px)
              </p>
              <button
                type="button"
                onClick={() => setManualDrawMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                  manualDrawMode
                    ? 'border-[#E5484D] bg-[#E5484D]/20 text-white'
                    : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                }`}
              >
                <MousePointer2 size={12} />
                {manualDrawMode ? 'Modo recorte com mouse ATIVO' : 'Recorte manual com mouse'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <label className="space-y-1">
                <span className="text-[11px] text-white/60">Linhas</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={rows}
                  onChange={(e) => {
                    const next = Math.max(1, Math.min(12, Number(e.target.value) || 1));
                    setRows(next);
                    applyManualGrid(next, cols);
                  }}
                  className="w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-white/60">Colunas</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={cols}
                  onChange={(e) => {
                    const next = Math.max(1, Math.min(12, Number(e.target.value) || 1));
                    setCols(next);
                    applyManualGrid(rows, next);
                  }}
                  className="w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-white/60">Margem (%)</span>
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={Math.round(marginX * 100)}
                  onChange={(e) => {
                    const m = Math.max(0, Math.min(15, Number(e.target.value) || 0)) / 100;
                    setMarginX(m);
                    setMarginY(m);
                    applyManualGrid(rows, cols, m, m, gutterX, gutterY);
                  }}
                  className="w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-white/60">Espaço (%)</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={Math.round(gutterX * 100)}
                  onChange={(e) => {
                    const g = Math.max(0, Math.min(10, Number(e.target.value) || 0)) / 100;
                    setGutterX(g);
                    setGutterY(g);
                    applyManualGrid(rows, cols, marginX, marginY, g, g);
                  }}
                  className="w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-white"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Grade 3×3 (9)', r: 3, c: 3 },
                { label: 'Grade 3×4 (12)', r: 4, c: 3 },
                { label: 'Grade 2×3 (6)', r: 3, c: 2 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setRows(preset.r);
                    setCols(preset.c);
                    applyManualGrid(preset.r, preset.c);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-white/75 hover:bg-white/10"
                >
                  <Grid size={11} /> {preset.label}
                </button>
              ))}
            </div>

            <div
              ref={previewContainerRef}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              className={`relative select-none overflow-hidden rounded-xl border border-white/15 bg-black/40 ${
                manualDrawMode ? 'cursor-crosshair' : ''
              }`}
            >
              <img src={sheetDataUrl} alt="Grade original enviada pelo admin" className="block w-full h-auto" draggable={false} />
              {cells.map((cell, i) => (
                <div
                  key={cell.id}
                  style={{
                    left: `${cell.rect.x * 100}%`,
                    top: `${cell.rect.y * 100}%`,
                    width: `${cell.rect.w * 100}%`,
                    height: `${cell.rect.h * 100}%`,
                  }}
                  className="pointer-events-none absolute border-2 border-[#E5484D]/90 bg-[#E5484D]/10"
                >
                  <span className="inline-block rounded-br bg-[#E5484D] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    #{i + 1}
                  </span>
                </div>
              ))}
              {dragBox && (
                <div
                  style={{
                    left: `${Math.min(dragBox.startX, dragBox.curX) * 100}%`,
                    top: `${Math.min(dragBox.startY, dragBox.curY) * 100}%`,
                    width: `${Math.abs(dragBox.curX - dragBox.startX) * 100}%`,
                    height: `${Math.abs(dragBox.curY - dragBox.startY) * 100}%`,
                  }}
                  className="pointer-events-none absolute border-2 border-dashed border-emerald-400 bg-emerald-400/20"
                />
              )}
            </div>
            {detectedByProfile !== null && (
              <p className="text-[11px] text-white/50">
                {detectedByProfile
                  ? 'Detecção automática por divisores aplicada.'
                  : 'Grade inicial estimada pela proporção da imagem.'}
              </p>
            )}
          </div>

          {/* Individual crops review & classification */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-white">
                  Recortes individuais ({cells.length})
                </p>
                <p className="text-[11px] text-white/55">
                  Exclua recortes incorretos, classifique cada post e rode a análise visual antes de publicar.
                </p>
              </div>
              <button
                type="button"
                disabled={analyzing || cells.length === 0}
                onClick={() => void handleAnalyzeAll()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-50"
              >
                {analyzing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                Analisar recortes com IA
              </button>
            </div>

            <div className="grid max-h-[540px] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
              {cells.map((cell, idx) => (
                <div key={cell.id} className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#E5484D]/25 px-1.5 py-0.5 text-[10px] font-bold text-red-200">
                        #{idx + 1}
                      </span>
                      <input
                        value={cell.label}
                        onChange={(e) =>
                          setCells((prev) => updateCropCell(prev, cell.id, { label: e.target.value }))
                        }
                        className="w-36 rounded border border-white/10 bg-black/30 px-2 py-0.5 text-xs text-white"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Remover ${cell.label}`}
                      onClick={() => setCells((prev) => removeCropCell(prev, cell.id))}
                      className="rounded-lg border border-white/10 p-1 text-white/60 hover:bg-red-500/20 hover:text-red-200"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  {cell.previewDataUrl && (
                    <img
                      src={cell.previewDataUrl}
                      alt={cell.label}
                      className="h-36 w-full rounded-lg border border-white/10 object-contain bg-black/40"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <select
                      value={cell.type}
                      onChange={(e) =>
                        setCells((prev) =>
                          updateCropCell(prev, cell.id, { type: e.target.value as ReferenceAssetType }),
                        )
                      }
                      className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-white"
                    >
                      {REFERENCE_ASSET_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {REFERENCE_ASSET_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                    <input
                      value={cell.style}
                      onChange={(e) =>
                        setCells((prev) => updateCropCell(prev, cell.id, { style: e.target.value }))
                      }
                      placeholder="Estilo"
                      className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-white"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {REFERENCE_ROLES.map((role) => {
                      const active = cell.referenceRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() =>
                            setCells((prev) =>
                              updateCropCell(prev, cell.id, {
                                referenceRoles: active
                                  ? cell.referenceRoles.filter((r) => r !== role)
                                  : [...cell.referenceRoles, role],
                              }),
                            )
                          }
                          className={`rounded-full border px-2 py-0.5 text-[10px] ${
                            active
                              ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                              : 'border-white/10 text-white/50 hover:bg-white/5'
                          }`}
                        >
                          {REFERENCE_ROLE_LABELS[role].replace('Referência de ', '')}
                        </button>
                      );
                    })}
                  </div>

                  {cell.analysis && (
                    <div className="rounded-lg bg-white/[0.04] p-2 text-[10.5px] text-white/75 space-y-1">
                      <div className="flex items-center gap-1">
                        {cell.analysis.palette.map((hex) => (
                          <span
                            key={hex}
                            title={hex}
                            className="h-3.5 w-3.5 rounded border border-white/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                        <span className="ml-1 text-white/55">{cell.analysis.aspectRatio} · densidade {cell.analysis.density}</span>
                      </div>
                      <p className="line-clamp-2">{cell.analysis.summary || cell.analysis.structure}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {synthesisPreview && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
                <p className="font-semibold">Síntese de Direção Visual gerada:</p>
                <p className="mt-1 leading-relaxed">{synthesisPreview.document}</p>
              </div>
            )}

            <div className="space-y-3 border-t border-white/10 pt-3">
              <label className="flex items-start gap-2 text-xs text-white/85">
                <input
                  type="checkbox"
                  checked={confirmedByAdmin}
                  onChange={(e) => setConfirmedByAdmin(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#E5484D]"
                />
                <span>
                  Confirmo como administrador que revisei os recortes individuais, excluí cortes incorretos e que esta
                  coleção tem licença/autorização adequada para orientar criações sem cópia literal.
                </span>
              </label>

              <button
                type="button"
                disabled={publishing || !confirmedByAdmin || cells.length === 0}
                onClick={() => void handlePublish()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {publishing ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <Crop size={14} /> Publicar coleção na Biblioteca da Plataforma ({cells.length} recortes)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

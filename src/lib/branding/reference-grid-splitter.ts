/**
 * Multi-Post Reference Grid Splitter & Visual Direction Synthesizer (Seção 8).
 *
 * Pure, deterministic algorithms for:
 *  - Auto-detecting rows & columns from 1D image edge/luminance gutter profiles (e.g. 3x3, 3x4)
 *  - Generating normalized crop cells with configurable margins & gutters
 *  - Manual mouse crop creation, cell updates, deletion, and admin confirmation validation
 *  - Synthesizing a non-copying Visual Direction Document from analyzed individual crops
 */

import type {
  CropRect,
  CropVisualAnalysis,
  ReferenceAssetType,
  ReferenceRole,
} from './reference-library';

export type GridCropDraftItem = {
  id: string;
  label: string;
  rect: CropRect;
  source: 'auto_grid' | 'manual_grid' | 'mouse_crop';
  type: ReferenceAssetType;
  segment: string;
  style: string;
  tags: string[];
  referenceRoles: ReferenceRole[];
  previewDataUrl?: string;
  analysis?: CropVisualAnalysis | null;
  confirmed: boolean;
};

export type GridLayoutOptions = {
  rows: number;
  cols: number;
  marginX?: number; // 0..0.2
  marginY?: number; // 0..0.2
  gutterX?: number; // 0..0.1
  gutterY?: number; // 0..0.1
  defaultSegment?: string;
  defaultType?: ReferenceAssetType;
  defaultStyle?: string;
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

/** Suggests an initial (rows, cols) grid layout based on image aspect ratio. */
export function suggestGridDimensions(width: number, height: number): { rows: number; cols: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { rows: 3, cols: 3 };
  }
  const ratio = height / width; // > 1 means vertical sheet
  if (ratio >= 1.55) return { rows: 4, cols: 3 }; // 12 posts vertical (3x4)
  if (ratio >= 1.2) return { rows: 4, cols: 3 };
  if (ratio >= 0.85) return { rows: 3, cols: 3 }; // 9 posts square (3x3)
  if (ratio >= 0.55) return { rows: 2, cols: 3 }; // 6 posts landscape
  return { rows: 2, cols: 4 };
}

/**
 * Detects uniform separator bands (gutters) in a 1D axis profile (row or column variance/energy).
 * Low-variance bands between high-variance content bands indicate grid dividers between posts.
 */
export function detectSplitsFromProfile(
  profile: readonly number[],
  opts: { minCells?: number; maxCells?: number } = {},
): Array<{ start: number; end: number }> {
  const minCells = opts.minCells ?? 1;
  const maxCells = opts.maxCells ?? 8;
  const len = profile.length;
  if (len < 12) return [{ start: 0, end: 1 }];

  let maxVal = 0;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const v = Math.max(0, profile[i] ?? 0);
    if (v > maxVal) maxVal = v;
    sum += v;
  }
  if (maxVal <= 0) return [{ start: 0, end: 1 }];

  const mean = sum / len;
  // A gutter pixel line has energy well below mean activity
  const gutterThreshold = Math.min(mean * 0.28, maxVal * 0.16);
  const minCellSize = Math.max(4, Math.floor(len / (maxCells * 1.6)));

  const segments: Array<{ startIdx: number; endIdx: number }> = [];
  let inContent = false;
  let segStart = 0;

  for (let i = 0; i < len; i++) {
    const active = (profile[i] ?? 0) > gutterThreshold;
    if (active && !inContent) {
      inContent = true;
      segStart = i;
    } else if (!active && inContent) {
      inContent = false;
      if (i - segStart >= minCellSize) {
        segments.push({ startIdx: segStart, endIdx: i });
      }
    }
  }
  if (inContent && len - segStart >= minCellSize) {
    segments.push({ startIdx: segStart, endIdx: len });
  }

  if (segments.length < minCells || segments.length > maxCells) {
    return [];
  }

  return segments.map((s) => ({
    start: Number((s.startIdx / len).toFixed(4)),
    end: Number((s.endIdx / len).toFixed(4)),
  }));
}

/**
 * Automatically detects rows & columns from 1D row and column activity profiles,
 * falling back cleanly to aspect-ratio heuristics when the sheet has no clear gutters.
 */
export function detectGridLayoutFromProfiles(input: {
  rowProfile: readonly number[];
  colProfile: readonly number[];
  width: number;
  height: number;
  defaultSegment?: string;
  defaultType?: ReferenceAssetType;
}): {
  rows: number;
  cols: number;
  detectedByProfile: boolean;
  cells: GridCropDraftItem[];
} {
  const rowBands = detectSplitsFromProfile(input.rowProfile, { minCells: 2, maxCells: 6 });
  const colBands = detectSplitsFromProfile(input.colProfile, { minCells: 2, maxCells: 6 });

  if (rowBands.length >= 2 && colBands.length >= 2) {
    const cells: GridCropDraftItem[] = [];
    let idx = 1;
    for (let r = 0; r < rowBands.length; r++) {
      for (let c = 0; c < colBands.length; c++) {
        const rb = rowBands[r]!;
        const cb = colBands[c]!;
        cells.push({
          id: `crop-${r + 1}x${c + 1}-${idx}`,
          label: `Post ${idx} (L${r + 1}·C${c + 1})`,
          rect: {
            x: clamp01(cb.start),
            y: clamp01(rb.start),
            w: clamp01(cb.end - cb.start),
            h: clamp01(rb.end - rb.start),
            row: r + 1,
            col: c + 1,
          },
          source: 'auto_grid',
          type: input.defaultType ?? 'social_post',
          segment: input.defaultSegment ?? 'Geral',
          style: 'editorial',
          tags: [],
          referenceRoles: ['composition', 'palette'],
          analysis: null,
          confirmed: false,
        });
        idx++;
      }
    }
    return {
      rows: rowBands.length,
      cols: colBands.length,
      detectedByProfile: true,
      cells,
    };
  }

  const fallback = suggestGridDimensions(input.width, input.height);
  return {
    rows: fallback.rows,
    cols: fallback.cols,
    detectedByProfile: false,
    cells: buildGridCropCells({
      rows: fallback.rows,
      cols: fallback.cols,
      defaultSegment: input.defaultSegment,
      defaultType: input.defaultType,
    }),
  };
}

/** Builds evenly spaced normalized crop cells for a rows × cols layout (e.g. 3×3 = 9, 3×4 = 12). */
export function buildGridCropCells(opts: GridLayoutOptions): GridCropDraftItem[] {
  const rows = Math.max(1, Math.min(12, Math.round(opts.rows)));
  const cols = Math.max(1, Math.min(12, Math.round(opts.cols)));
  const marginX = Math.max(0, Math.min(0.2, opts.marginX ?? 0));
  const marginY = Math.max(0, Math.min(0.2, opts.marginY ?? 0));
  const gutterX = Math.max(0, Math.min(0.1, opts.gutterX ?? 0));
  const gutterY = Math.max(0, Math.min(0.1, opts.gutterY ?? 0));

  const usableW = Math.max(0.1, 1 - marginX * 2 - gutterX * Math.max(0, cols - 1));
  const usableH = Math.max(0.1, 1 - marginY * 2 - gutterY * Math.max(0, rows - 1));
  const cellW = usableW / cols;
  const cellH = usableH / rows;

  const cells: GridCropDraftItem[] = [];
  let index = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = marginX + c * (cellW + gutterX);
      const y = marginY + r * (cellH + gutterY);
      cells.push({
        id: `crop-${r + 1}x${c + 1}-${index}`,
        label: `Post ${index} (L${r + 1}·C${c + 1})`,
        rect: {
          x: Number(clamp01(x).toFixed(4)),
          y: Number(clamp01(y).toFixed(4)),
          w: Number(clamp01(cellW).toFixed(4)),
          h: Number(clamp01(cellH).toFixed(4)),
          row: r + 1,
          col: c + 1,
        },
        source: 'manual_grid',
        type: opts.defaultType ?? 'social_post',
        segment: opts.defaultSegment ?? 'Geral',
        style: opts.defaultStyle ?? 'editorial',
        tags: [],
        referenceRoles: ['composition', 'palette'],
        analysis: null,
        confirmed: false,
      });
      index++;
    }
  }
  return cells;
}

/** Creates a validated manual mouse-drawn crop box (minimum 3% width and height). */
export function createManualCropCell(
  rect: { x: number; y: number; w: number; h: number },
  opts: {
    index: number;
    segment?: string;
    type?: ReferenceAssetType;
    style?: string;
  },
): GridCropDraftItem | null {
  const x = clamp01(rect.x);
  const y = clamp01(rect.y);
  const w = clamp01(Math.min(rect.w, 1 - x));
  const h = clamp01(Math.min(rect.h, 1 - y));
  if (w < 0.03 || h < 0.03) return null;

  return {
    id: `manual-crop-${opts.index}-${Date.now().toString(36)}`,
    label: `Recorte manual ${opts.index}`,
    rect: {
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: Number(w.toFixed(4)),
      h: Number(h.toFixed(4)),
    },
    source: 'mouse_crop',
    type: opts.type ?? 'social_post',
    segment: opts.segment ?? 'Geral',
    style: opts.style ?? 'editorial',
    tags: [],
    referenceRoles: ['composition', 'palette'],
    analysis: null,
    confirmed: false,
  };
}

export function removeCropCell(cells: readonly GridCropDraftItem[], id: string): GridCropDraftItem[] {
  return cells.filter((c) => c.id !== id);
}

export function updateCropCell(
  cells: readonly GridCropDraftItem[],
  id: string,
  patch: Partial<Omit<GridCropDraftItem, 'id'>>,
): GridCropDraftItem[] {
  return cells.map((c) => (c.id === id ? { ...c, ...patch } : c));
}

/** Enforces that an admin reviews and confirms at least one valid crop before publishing to the library. */
export function validateCollectionReadyToPublish(input: {
  title: string;
  segment: string;
  cells: readonly GridCropDraftItem[];
  confirmedByAdmin: boolean;
}): { ok: true } | { ok: false; reason: string } {
  if (input.title.trim().length < 2) {
    return { ok: false, reason: 'Informe um título para a coleção de referências.' };
  }
  if (input.segment.trim().length < 2) {
    return { ok: false, reason: 'Informe o segmento da coleção (ex.: Beleza, Barbearia, Gastronomia).' };
  }
  if (input.cells.length === 0) {
    return { ok: false, reason: 'É necessário manter ao menos 1 recorte válido antes de publicar.' };
  }
  if (!input.confirmedByAdmin) {
    return {
      ok: false,
      reason: 'Confirme explicitamente que revisou os recortes antes de publicar na biblioteca da plataforma.',
    };
  }
  return { ok: true };
}

/** Infers human-readable aspect ratio label from normalized crop dimensions and original sheet size. */
export function inferCropAspectRatio(
  rect: Pick<CropRect, 'w' | 'h'>,
  sheetWidth: number,
  sheetHeight: number,
): string {
  const pxW = rect.w * sheetWidth;
  const pxH = rect.h * sheetHeight;
  if (pxW <= 0 || pxH <= 0) return '1:1';
  const ratio = pxW / pxH;
  if (Math.abs(ratio - 1) <= 0.1) return '1:1';
  if (Math.abs(ratio - 0.8) <= 0.1) return '4:5';
  if (ratio < 0.65) return '9:16';
  if (ratio > 1.45) return '16:9';
  return `${Math.round(ratio * 10)}:${10}`;
}

/**
 * Synthesizes a structured Visual Direction Document from analyzed individual crops.
 * Always ends with the explicit non-copying creative rule.
 */
export function synthesizeVisualDirectionDoc(input: {
  title: string;
  segment: string;
  analyses: readonly CropVisualAnalysis[];
}): {
  document: string;
  attributes: {
    dominantPalette: string[];
    recurringTypography: string[];
    recurringLighting: string[];
    recurringElements: string[];
    formats: string[];
  };
} {
  const countTop = (values: string[], limit: number): string[] => {
    const map = new Map<string, number>();
    for (const raw of values) {
      const clean = raw.trim();
      if (!clean) continue;
      map.set(clean, (map.get(clean) ?? 0) + 1);
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([k]) => k);
  };

  const dominantPalette = countTop(
    input.analyses.flatMap((a) => a.palette),
    5,
  );
  const recurringTypography = countTop(
    input.analyses.map((a) => a.approximateTypography),
    3,
  );
  const recurringLighting = countTop(
    input.analyses.map((a) => a.lighting),
    2,
  );
  const recurringElements = countTop(
    input.analyses.flatMap((a) => a.recurringElements),
    6,
  );
  const formats = countTop(
    input.analyses.map((a) => a.aspectRatio),
    4,
  );
  const photoStyles = countTop(
    input.analyses.map((a) => a.photographicStyle),
    2,
  );
  const ctaStyles = countTop(
    input.analyses.map((a) => a.ctaStyle),
    2,
  );
  const structures = countTop(
    input.analyses.map((a) => a.structure),
    2,
  );

  const parts = [
    `As referências da coleção "${input.title}" (${input.segment}) apresentam linguagem visual coerente`,
    dominantPalette.length ? `com paleta predominante em ${dominantPalette.join(', ')}` : '',
    recurringLighting.length ? `iluminação ${recurringLighting[0]!.toLowerCase()}` : '',
    photoStyles.length ? `estilo fotográfico ${photoStyles[0]!.toLowerCase()}` : '',
    recurringTypography.length ? `tipografia aproximada ${recurringTypography[0]}` : '',
    structures.length ? `composição baseada em ${structures[0]!.toLowerCase()}` : '',
    recurringElements.length ? `elementos recorrentes como ${recurringElements.slice(0, 4).join(', ')}` : '',
    ctaStyles.length ? `e chamadas para ação com estilo ${ctaStyles[0]!.toLowerCase()}` : '',
  ].filter(Boolean);

  const document = `${parts.join(', ')}. Usar como direção visual, sem copiar textos, logos ou layouts específicos.`;

  return {
    document,
    attributes: {
      dominantPalette,
      recurringTypography,
      recurringLighting,
      recurringElements,
      formats,
    },
  };
}

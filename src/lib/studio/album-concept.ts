import { z } from 'zod';

/** What the customer tells the agents before they propose the album concept. */
export const BRIEF_LIMITS = {
  objective: { min: 3, max: 300 },
  audience: { min: 3, max: 300 },
  product: { min: 2, max: 200 },
} as const;

export const MAX_ALBUM_PIECES = 12;
export const MAX_HASHTAGS = 8;

export type AlbumBrief = {
  objective: string;
  audience: string;
  product: string;
};

export const EMPTY_BRIEF: AlbumBrief = { objective: '', audience: '', product: '' };

const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `Conte um pouco mais sobre ${label}.`)
    .max(max, `Use no máximo ${max} caracteres em ${label}.`);

export const albumConceptRequestSchema = z.object({
  objective: trimmed(BRIEF_LIMITS.objective.min, BRIEF_LIMITS.objective.max, 'o objetivo'),
  audience: trimmed(BRIEF_LIMITS.audience.min, BRIEF_LIMITS.audience.max, 'o público'),
  product: trimmed(BRIEF_LIMITS.product.min, BRIEF_LIMITS.product.max, 'o produto'),
  pieceCount: z.number().int().min(1).max(MAX_ALBUM_PIECES),
  context: z
    .object({
      campaignType: z.string().max(120).optional(),
      action: z.string().max(120).optional(),
      theme: z.string().max(120).optional(),
      style: z.string().max(60).optional(),
      instruction: z.string().max(600).optional(),
    })
    .default({}),
});

export type AlbumConceptRequest = z.infer<typeof albumConceptRequestSchema>;

export type AlbumPiece = { title: string; caption: string };

export type AlbumConcept = {
  conceptName: string;
  bigIdea: string;
  tone: string;
  visualDirection: string;
  headline: string;
  tagline: string;
  callToAction: string;
  hashtags: string[];
  pieces: AlbumPiece[];
};

export type AlbumConceptResult = { ok: true; concept: AlbumConcept } | { ok: false; error: string };

/** Returns the first problem with the brief, in the customer's words, or null when it can be sent. */
export function briefProblem(brief: AlbumBrief): string | null {
  const parsed = albumConceptRequestSchema.safeParse({ ...brief, pieceCount: 1 });
  if (parsed.success) return null;
  return parsed.error.issues[0]?.message ?? 'Confira os campos do briefing.';
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/**
 * Turns the model's JSON into a safe concept with exactly one text per album image,
 * so every simulated image gets its own title and caption.
 */
export function normalizeAlbumConcept(raw: unknown, pieceCount: number): AlbumConcept | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const conceptName = text(r.conceptName, 80);
  const bigIdea = text(r.bigIdea, 600);
  if (!conceptName || !bigIdea) return null;

  const count = Math.min(Math.max(1, Math.floor(pieceCount)), MAX_ALBUM_PIECES);
  const rawPieces = Array.isArray(r.pieces) ? r.pieces : [];
  const pieces: AlbumPiece[] = rawPieces
    .map((p) => {
      const piece = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
      return { title: text(piece.title, 80), caption: text(piece.caption, 400) };
    })
    .filter((p) => p.title || p.caption)
    .slice(0, count);
  while (pieces.length < count) {
    pieces.push({ title: `Imagem ${pieces.length + 1}`, caption: text(r.tagline, 400) || bigIdea });
  }

  const hashtags = (Array.isArray(r.hashtags) ? r.hashtags : [])
    .map((h) => text(h, 40).replace(/\s+/g, ''))
    .filter(Boolean)
    .map((h) => (h.startsWith('#') ? h : `#${h}`))
    .slice(0, MAX_HASHTAGS);

  return {
    conceptName,
    bigIdea,
    tone: text(r.tone, 200),
    visualDirection: text(r.visualDirection, 400),
    headline: text(r.headline, 140),
    tagline: text(r.tagline, 200),
    callToAction: text(r.callToAction, 120),
    hashtags,
    pieces,
  };
}

/** Plain-text version for the "copy texts" button. */
export function conceptToText(concept: AlbumConcept): string {
  const lines = [
    `Conceito: ${concept.conceptName}`,
    concept.bigIdea,
    '',
    concept.headline ? `Título: ${concept.headline}` : '',
    concept.tagline ? `Frase: ${concept.tagline}` : '',
    concept.callToAction ? `Chamada: ${concept.callToAction}` : '',
    '',
    ...concept.pieces.map((p, i) => `${i + 1}. ${p.title}\n${p.caption}`),
    '',
    concept.hashtags.join(' '),
  ];
  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim();
}

import { z } from 'zod';
import type { ReelsContent, ReelsCopyTone, ReelsCopyVersion, ReelsScriptVariation } from './reels-types';

const short = (min: number, max: number, label: string) => z.string().trim().min(min, `Conte um pouco mais sobre ${label}.`).max(max, `Use no máximo ${max} caracteres em ${label}.`);

export const reelsAiRequestSchema = z.object({
  brief: z.object({
    niche: short(2, 120, 'o nicho'),
    product: short(2, 240, 'o produto ou serviço'),
    audience: short(3, 300, 'o público'),
    objective: short(3, 400, 'o objetivo'),
    tone: z.string().trim().min(2).max(80),
    language: z.string().trim().min(2).max(60),
    callToAction: z.string().trim().max(160),
    deadline: z.string().trim().max(40),
    videoCount: z.number().int().min(1).max(20),
  }),
  references: z.array(z.object({
    url: z.string().url().max(1000),
    profileName: z.string().max(160),
    theme: z.string().max(200),
    hook: z.string().max(500),
    structure: z.string().max(800),
    notes: z.string().max(800),
  })).max(8).default([]),
});

export type ReelsAiRequest = z.infer<typeof reelsAiRequestSchema>;
export type ReelsAiResult = { ok: true; content: ReelsContent } | { ok: false; error: string };

const COPY_TONES: ReelsCopyTone[] = ['educativo', 'emocional', 'direto', 'comercial'];

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function strings(value: unknown, maxItems: number, maxLength: number): string[] {
  return (Array.isArray(value) ? value : []).map((item) => text(item, maxLength)).filter(Boolean).slice(0, maxItems);
}

function normalizeVariation(value: unknown, index: number): ReelsScriptVariation | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const hook = text(item.hook, 240);
  const cta = text(item.cta, 180);
  if (!hook || !cta) return null;
  return {
    name: text(item.name, 80) || `Variação ${index + 1}`,
    hook,
    onScreenText: text(item.onScreenText, 300),
    voiceover: text(item.voiceover, 1400),
    scenes: strings(item.scenes, 8, 500),
    editing: text(item.editing, 600),
    cta,
  };
}

function normalizeCopy(value: unknown, tone: ReelsCopyTone): ReelsCopyVersion | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  if (item.tone !== tone) return null;
  const caption = text(item.caption, 1200);
  if (!caption) return null;
  return {
    tone,
    title: text(item.title, 140),
    caption,
    hashtags: strings(item.hashtags, 12, 40).map((tag) => `#${tag.replace(/\s+/g, '').replace(/^#/, '')}`),
    cta: text(item.cta, 180),
    shortDescription: text(item.shortDescription, 300),
    longDescription: text(item.longDescription, 1200),
  };
}

/** Accepts only a complete result: the requested script count and all four copy tones. */
export function normalizeReelsContent(raw: unknown, expectedVariations = 3): ReelsContent | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const rawStrategy = (item.strategy && typeof item.strategy === 'object' ? item.strategy : {}) as Record<string, unknown>;
  const variationCount = Math.max(1, Math.min(20, Math.round(expectedVariations)));
  const variations = (Array.isArray(item.variations) ? item.variations : [])
    .slice(0, variationCount)
    .map(normalizeVariation)
    .filter((variation): variation is ReelsScriptVariation => Boolean(variation));
  if (variations.length !== variationCount) return null;
  const rawCopies = Array.isArray(item.copies) ? item.copies : [];
  const copies = COPY_TONES.map((tone) => {
    const copy = rawCopies.find((candidate) => candidate && typeof candidate === 'object' && (candidate as Record<string, unknown>).tone === tone);
    return normalizeCopy(copy, tone);
  }).filter((copy): copy is ReelsCopyVersion => Boolean(copy));
  if (copies.length !== 4) return null;
  const productionPlan = text(item.productionPlan, 1400);
  if (!productionPlan) return null;
  return {
    productionPlan,
    strategy: {
      hook: text(rawStrategy.hook, 300), promise: text(rawStrategy.promise, 500),
      structure: text(rawStrategy.structure, 700), duration: text(rawStrategy.duration, 100),
      rhythm: text(rawStrategy.rhythm, 300), editing: text(rawStrategy.editing, 500),
      callToAction: text(rawStrategy.callToAction, 200), audience: text(rawStrategy.audience, 400),
      performanceReasons: text(rawStrategy.performanceReasons, 700),
    },
    variations,
    copies,
  };
}

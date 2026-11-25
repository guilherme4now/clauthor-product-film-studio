import { describe, expect, it } from 'vitest';
import { normalizeReelsContent } from '@/lib/reels/reels-ai';
import { defaultDesign, EMPTY_BRIEF, emptyBrandKit, type ReelsContent, type ReelsProject } from '@/lib/reels/reels-types';
import { evaluateReelsQuality } from '@/lib/reels/reels-quality';

function validContent(): ReelsContent {
  return {
    productionPlan: 'Plano de produção',
    strategy: { hook: 'Gancho', promise: 'Promessa', structure: 'Estrutura', duration: '15s', rhythm: 'Ágil', editing: 'Cortes', callToAction: 'Chame no direct', audience: 'Motoristas', performanceReasons: 'Clareza' },
    variations: [1, 2, 3].map((index) => ({ name: `Variação ${index}`, hook: `Gancho ${index}`, onScreenText: 'Texto', voiceover: 'Fala', scenes: ['Cena 1'], editing: 'Cortes', cta: 'Chame no direct' })),
    copies: (['educativo', 'emocional', 'direto', 'comercial'] as const).map((tone) => ({ tone, title: 'Título', caption: `Legenda ${tone}`, hashtags: ['reels'], cta: 'Chame no direct', shortDescription: 'Curta', longDescription: 'Longa' })),
  };
}

function project(): ReelsProject {
  return {
    id: 'p1', user_id: 'u1', title: 'Reel', status: 'em_edicao', template_id: null,
    brief: EMPTY_BRIEF, content: validContent(), media: { primary: { path: 'u1/video.mp4', name: 'video.mp4', mimeType: 'video/mp4' } },
    design: { ...defaultDesign(), hook: 'Você já viu isso?', cta: 'Chame no direct', signatureEnabled: true },
    caption: 'Uma legenda', hashtags: ['#reels'], selected_variation: 0, duration_seconds: 15, version: 1,
    quality: {}, export_path: null, cover_path: null, export_mime_type: null, created_at: '', updated_at: '',
  };
}

describe('conteúdo do Time de Produção de Reels IA', () => {
  it('exige exatamente 3 variações de roteiro', () => {
    const raw = validContent();
    expect(normalizeReelsContent(raw)?.variations).toHaveLength(3);
    expect(normalizeReelsContent({ ...raw, variations: raw.variations.slice(0, 2) })).toBeNull();
  });

  it('exige cinco variações quando o pedido pede cinco Reels', () => {
    const raw = validContent();
    const five = [...raw.variations, ...raw.variations.slice(0, 2)].map((variation, index) => ({ ...variation, name: `Reel ${index + 1}` }));
    expect(normalizeReelsContent({ ...raw, variations: five }, 5)?.variations).toHaveLength(5);
    expect(normalizeReelsContent(raw, 5)).toBeNull();
  });

  it('exige os 4 tons de legenda e normaliza hashtags', () => {
    const raw = validContent();
    expect(normalizeReelsContent(raw)?.copies.map((copy) => copy.tone)).toEqual(['educativo', 'emocional', 'direto', 'comercial']);
    expect(normalizeReelsContent(raw)?.copies[0]?.hashtags).toEqual(['#reels']);
    expect(normalizeReelsContent({ ...raw, copies: raw.copies.slice(0, 3) })).toBeNull();
  });
});

describe('revisão de qualidade dos Reels', () => {
  it('mantém a exportação em 9:16 e aprova com observação de áudio quando completo', () => {
    const brand = { ...emptyBrandKit('u1'), signature_text: '@marca' };
    const quality = evaluateReelsQuality(project(), brand, { reviewedAt: '2026-11-23T00:00:00Z' });
    expect(quality.checks.find((check) => check.key === 'ratio')?.passed).toBe(true);
    expect(quality.classification).toBe('aprovado_com_observacao');
  });

  it('exige gancho inicial', () => {
    const value = project(); value.design.hook = '';
    const quality = evaluateReelsQuality(value, { ...emptyBrandKit('u1'), signature_text: '@marca' });
    expect(quality.checks.find((check) => check.key === 'hook')?.passed).toBe(false);
    expect(quality.classification).toBe('precisa_alteracao');
  });

  it('exige CTA', () => {
    const value = project(); value.design.cta = '';
    expect(evaluateReelsQuality(value, { ...emptyBrandKit('u1'), signature_text: '@marca' }).checks.find((check) => check.key === 'cta')?.passed).toBe(false);
  });

  it('exige assinatura aplicada', () => {
    const value = project(); value.design.signatureEnabled = false;
    expect(evaluateReelsQuality(value, { ...emptyBrandKit('u1'), signature_text: '@marca' }).checks.find((check) => check.key === 'signature')?.passed).toBe(false);
  });

  it('marca duplicidade de título e mídia', () => {
    const quality = evaluateReelsQuality(project(), { ...emptyBrandKit('u1'), signature_text: '@marca' }, { hasDuplicate: true });
    expect(quality.checks.find((check) => check.key === 'duplicate')?.passed).toBe(false);
  });
});

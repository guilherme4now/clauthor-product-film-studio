import { describe, expect, it } from 'vitest';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { buildEditable15SocialMatrix } from '@/lib/branding/social-campaign-15';
import { isDistinctPremiumSpecialty, premiumPostDirection } from '@/lib/branding/premium-social-directions';

describe('Premium Brand audit regressions', () => {
  it('keeps sushi reference art when the specialty merely repeats the segment label', () => {
    const segment = 'Sushi & Culinária Japonesa';
    const dna = normalizeBrandDNA({}, { name: 'Marca Teste', brief: 'Campanha de conteúdo editorial', segment })!;
    expect(isDistinctPremiumSpecialty(segment, dna.specialty)).toBe(false);
    const plan = buildEditable15SocialMatrix({ dna });
    expect(plan).toHaveLength(15);
    expect(plan.map(post => post.referenceAssetId)).toEqual(Array.from({length:15}, (_,i) => premiumPostDirection(segment,i+1)?.referenceId));
  });

  it('does not substitute sushi for a custom restaurant specialty; asks for finished artwork with exact text', () => {
    const dna = normalizeBrandDNA({}, { name: 'Marca Teste', brief: 'Restaurante familiar', segment: 'Restaurantes árabes', specialty: 'Árabe / libanesa' })!;
    const plan = buildEditable15SocialMatrix({ dna });
    expect(plan).toHaveLength(15);
    expect(new Set(plan.map(post => post.id)).size).toBe(15);
    expect(plan.every(post => !post.referenceAssetId && post.visualPrompt.includes('Árabe / libanesa') && post.visualPrompt.includes('FINISHED PREMIUM SOCIAL POST') && post.visualPrompt.includes(post.artText))).toBe(true);
    expect(plan.every(post => !post.artText.includes('[Inserir') && !post.caption.includes('[Insira'))).toBe(true);
    expect(isDistinctPremiumSpecialty('Sushi & Culinária Japonesa', 'Omakase autoral')).toBe(true);
  });
});

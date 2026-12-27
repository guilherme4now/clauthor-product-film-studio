import { describe, expect, it } from 'vitest';
import { BRANDING_SEGMENT_IDS, BRANDING_SEGMENT_PROFILES } from '@/lib/branding/segment-intelligence';
import { buildBusinessSpecialtyBrief, getBusinessSpecialtyOptions, resolveBusinessSpecialtySegment } from '@/lib/branding/business-specialty';
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import { normalizeBrandDNA, toStructuredBrandDnaJson } from '@/lib/brand-launch/brand-dna';
import { buildFallbackNames } from '@/lib/brand-launch/name-generator.server';
import { generateVisualIdentity } from '@/lib/brand-launch/visual-identity';
import { generateWebsiteFromBrand, exportWebsiteHtml } from '@/lib/brand-launch/website';
import { buildWebsiteAiPrompt } from '@/lib/brand-launch/website-ai.server';
import { buildEditable15SocialMatrix } from '@/lib/branding/social-campaign-15';

describe('Business specialty across Brand Studio', () => {
  it('resolves Arab, Japanese and other culinary niches without collapsing them into generic restaurant', () => {
    const options = getBusinessSpecialtyOptions('restaurante');
    expect(options).toEqual(expect.arrayContaining([
      { label: 'Árabe / libanesa', segmentId: 'restaurante-arabe' },
      { label: 'Sushi / japonesa', segmentId: 'sushi' },
      { label: 'Italiana', segmentId: 'restaurante-italiano' },
    ]));
    expect(resolveBusinessSpecialtySegment('restaurante', 'restaurante árabe contemporâneo')).toBe('restaurante-arabe');
    expect(resolveBusinessSpecialtySegment('restaurante', 'culinária libanesa')).toBe('restaurante-arabe');
    expect(resolveBusinessSpecialtySegment('restaurante', 'restaurante japonês')).toBe('sushi');
    expect(resolveBusinessSpecialtySegment('saas', 'software para restaurantes árabes')).toBe('saas');
    expect(resolveBusinessSpecialtySegment('pet', 'Veterinária')).toBe('veterinaria');
  });

  it('supports custom specialties for all segments without requiring a taxonomy match', () => {
    for (const segmentId of BRANDING_SEGMENT_IDS) {
      const brief = buildBusinessSpecialtyBrief({ segmentId, specialty: 'Especialidade autoral personalizada', description: 'Negócio de teste', differential: 'Atendimento individual', audience: 'Clientes locais' });
      expect(brief.segment).toBe(BRANDING_SEGMENT_PROFILES[segmentId].label);
      expect(brief.specialty).toBe('Especialidade autoral personalizada');
      expect(brief.differential).toBe('Atendimento individual');
      expect(brief.audience).toBe('Clientes locais');
      expect(brandBriefSchema.parse(brief)).toEqual(brief);
    }
  });

  it('classifies a specialty from the description if the user leaves the specialty field blank', () => {
    const brief = buildBusinessSpecialtyBrief({ segmentId: 'restaurante', specialty: '', description: 'Restaurante árabe com atendimento familiar' });
    expect(brief.segment).toBe('Restaurantes árabes');
    expect(brief.specialty).toBe('Restaurantes árabes');
    expect(brief.brief).toContain('atendimento familiar');
  });

  it('keeps confirmed specialty and differentiator in DNA, even if a model returns an unrelated category', () => {
    const brief = buildBusinessSpecialtyBrief({ segmentId: 'restaurante', specialty: 'Árabe / libanesa', description: 'Restaurante familiar', differential: 'Receitas de família' });
    const dna = normalizeBrandDNA({ segment: 'Cafeteria & Café Especial', visualDirection: 'Máquina de espresso', photographyStyle: 'Latte art' }, { name: 'Marca Teste', ...brief })!;
    expect(dna.segment).toBe('Restaurantes árabes');
    expect(dna.specialty).toBe('Árabe / libanesa');
    expect(dna.differential).toBe('Receitas de família');
    expect(dna.visualDirection).toContain('homus');
    expect(dna.visualDirection).not.toContain('espresso');
    expect(dna.colorPalette[0].hex).toBe(BRANDING_SEGMENT_PROFILES['restaurante-arabe'].palette.primary);
    expect(toStructuredBrandDnaJson(dna)).toMatchObject({ segment: 'Restaurantes árabes', specialty: 'Árabe / libanesa', differential: 'Receitas de família' });
  });

  it('has distinct local name suggestions and visual palettes for Arabic and sushi, without coffee fallback', () => {
    const arab = buildBusinessSpecialtyBrief({ segmentId: 'restaurante', specialty: 'Árabe / libanesa', description: '' });
    const sushi = buildBusinessSpecialtyBrief({ segmentId: 'restaurante', specialty: 'Sushi / japonesa', description: '' });
    const candidates = (brief: typeof arab) => buildFallbackNames({ brief, mode: 'more', exclude: [], count: 10 }).names.map(n => String(n.name));
    expect(candidates(arab)).toHaveLength(10);
    expect(candidates(sushi)).toHaveLength(10);
    expect(candidates(arab).filter(name => candidates(sushi).includes(name))).toHaveLength(0);
    expect(candidates(arab).join(' ')).not.toMatch(/café|torra|espresso/i);
    expect(candidates(sushi).join(' ')).not.toMatch(/café|torra|espresso/i);
    expect(BRANDING_SEGMENT_PROFILES['restaurante-arabe'].palette).not.toEqual(BRANDING_SEGMENT_PROFILES.sushi.palette);
  });

  it('carries the niche through site and 15-post art direction with no invented menu or reviews', () => {
    const brief = buildBusinessSpecialtyBrief({ segmentId: 'restaurante', specialty: 'Sushi / japonesa', description: 'Restaurante', differential: 'Atendimento familiar' });
    const dna = normalizeBrandDNA({}, { name: 'Marca Teste', ...brief })!;
    const identity = generateVisualIdentity(dna);
    const site = generateWebsiteFromBrand(dna, identity, []);
    expect(site.segment).toBe('sushi');
    expect(site.specialty).toBe('Sushi / japonesa');
    expect(site.blocks.find(b => b.kind === 'testimonials')?.enabled).toBe(false);
    expect(site.blocks.find(b => b.kind === 'products')?.items?.[0].title).toBe('Sushi / japonesa');
    expect(site.blocks.find(b => b.kind === 'differentials')?.items?.[0].description).toBe('Atendimento familiar');
    expect(site.heroImageUrl).toBeUndefined();
    expect(exportWebsiteHtml(site, identity, [])).not.toContain('Avaliação 5 estrelas');
    expect(buildWebsiteAiPrompt(site, dna)).toContain('ESPECIALIDADE CONFIRMADA');
    const matrix = buildEditable15SocialMatrix({ dna });
    expect(matrix).toHaveLength(15);
    expect(matrix.every(post => post.visualPrompt.includes('Sushi / japonesa'))).toBe(true);
    expect(matrix.every(post => !post.imageSuggestion.includes('homus'))).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import {
  SYMBOL_STYLES,
  contrastInk,
  escapeXml,
  generateVisualIdentity,
  nextSymbolStyle,
} from '@/lib/brand-launch/visual-identity';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import { generateVisualIdentityForRun } from '@/lib/brand-launch/pipeline.server';

const sampleDna = normalizeBrandDNA(
  {
    name: 'Veloce & Co',
    category: 'Moda Fitness',
    description: 'Roupas esportivas premium para treino e rotina.',
    audience: 'Mulheres de 25 a 40 anos',
    positioning: 'Elegância em movimento',
    valueProposition: 'Tecido tecnológico com caimento editorial.',
    personality: ['Forte', 'Minimalista', 'Elegante'],
    archetype: 'Herói',
    toneOfVoice: 'Confiante e direto',
    wordsToUse: ['movimento', 'ritmo'],
    wordsToAvoid: ['barato'],
    slogan: 'Força em cada linha',
    shortManifesto: 'Criada para quem treina sem abrir mão do estilo.',
    visualDirection: 'Editorial minimalista',
    colorPalette: [
      { name: 'Obsidiana', hex: '#141418', role: 'primary' },
      { name: 'Areia', hex: '#F4F1EC', role: 'secondary' },
      { name: 'Coral', hex: '#E5484D', role: 'accent' },
      { name: 'Grafite', hex: '#6E6E78', role: 'neutral' },
    ],
    typography: { headings: 'Plus Jakarta Sans', body: 'Inter', notes: 'Alto contraste.' },
    logoDirection: 'Escudo minimalista',
    photographyStyle: 'Luz natural de estúdio',
    illustrationStyle: 'Linhas geométricas finas',
    usageRules: ['Manter área de respiro ao redor da logo.'],
  },
  { name: 'Veloce & Co', brief: 'Roupas fitness' },
)!;

describe('visual identity generator (SVG)', () => {
  it('generates all 6 valid SVG logo variants and properly escapes XML entities', () => {
    const id = generateVisualIdentity(sampleDna);
    expect(id.symbolStyle).toBe('shield');
    expect(Object.keys(id.logos).sort()).toEqual([
      'horizontal',
      'icon',
      'monochrome',
      'primary',
      'secondary',
      'vertical',
    ]);
    for (const v of Object.values(id.logos)) {
      expect(v.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(v.svg).toContain('</svg>');
      expect(v.svg).not.toContain(' & ');
    }
    expect(id.logos.primary.svg).toContain('Veloce &amp; Co');
    expect(id.primaryPalette).toHaveLength(4);
    expect(id.secondaryPalette).toHaveLength(4);
    expect(id.typography.googleFontsUrl).toContain('Plus+Jakarta+Sans');
  });

  it('cycles through all symbol styles and picks accessible contrast ink', () => {
    let style: (typeof SYMBOL_STYLES)[number] = SYMBOL_STYLES[0];
    const seen = new Set<string>([style]);
    for (let i = 0; i < SYMBOL_STYLES.length; i++) {
      style = nextSymbolStyle(style);
      seen.add(style);
    }
    expect(seen.size).toBe(SYMBOL_STYLES.length);
    expect(contrastInk('#FFFFFF')).toBe('#111113');
    expect(contrastInk('#111113')).toBe('#FFFFFF');
    expect(escapeXml('<script>"a&b"</script>')).toBe('&lt;script&gt;&quot;a&amp;b&quot;&lt;/script&gt;');
  });

  it('persists visual identity in repository and requires Brand DNA first', async () => {
    const repo = createMemoryBrandRepository();
    const brief = brandBriefSchema.parse({ brief: 'Marca de roupas fitness femininas premium' });
    const { project, run } = await repo.createProjectAndRun('u1', brief);

    await expect(generateVisualIdentityForRun(repo, 'u1', run.id)).rejects.toThrow(/Brand DNA/);

    await repo.saveBrandDna('u1', project.id, sampleDna);
    const v1 = await generateVisualIdentityForRun(repo, 'u1', run.id);
    expect(v1.version).toBe(1);
    const v2 = await generateVisualIdentityForRun(repo, 'u1', run.id, { cycleStyle: true });
    expect(v2.version).toBe(2);
    expect(v2.symbolStyle).not.toBe(v1.symbolStyle);
    expect((await repo.getVisualIdentity('u2', project.id))).toBeNull();
  });
});

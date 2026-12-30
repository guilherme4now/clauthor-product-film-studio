import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/branding/brand-project-media.server', () => ({ loadBrandProjectMediaData: vi.fn(async () => ({})) }));
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { generateVisualIdentity } from '@/lib/brand-launch/visual-identity';
import { MOCKUP_KINDS, generateMockupGallery } from '@/lib/brand-launch/mockups';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import {
  generateMockupsForRun,
  regenerateSingleMockupForRun,
  toggleMockupInKitForRun,
} from '@/lib/brand-launch/pipeline.server';

const dna = normalizeBrandDNA(
  {
    name: 'Kora & Fit',
    category: 'Moda Fitness',
    description: 'Roupas esportivas femininas de alta performance.',
    slogan: 'Movimento com precisão',
    valueProposition: 'Tecido respirável com caimento sob medida.',
    colorPalette: [
      { name: 'Preto', hex: '#141418', role: 'primary' },
      { name: 'Off-white', hex: '#F5F4F0', role: 'secondary' },
      { name: 'Coral', hex: '#E5484D', role: 'accent' },
      { name: 'Cinza', hex: '#71717A', role: 'neutral' },
    ],
    typography: { headings: 'Plus Jakarta Sans', body: 'Inter', notes: 'Limpa' },
  },
  { name: 'Kora & Fit', brief: 'Roupas fitness' },
)!;

describe('brand launch mockups (Phase 4)', () => {
  it('generates all 8 deterministic SVG mockups with safe XML escaping', () => {
    const identity = generateVisualIdentity(dna);
    const gallery = generateMockupGallery(dna, identity);
    expect(gallery.map((m) => m.kind)).toEqual([...MOCKUP_KINDS]);
    expect(gallery).toHaveLength(8);
    for (const m of gallery) {
      expect(m.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(m.svg).toContain('</svg>');
      expect(m.svg).toContain('Kora &amp; Fit');
    }
  });

  it('resumes an incomplete gallery without replacing previously saved work', async () => {
    const repo = createMemoryBrandRepository();
    const { project, run } = await repo.createProjectAndRun('u1', brandBriefSchema.parse({ brief: 'Marca fitness com identidade premium' }));
    await repo.saveBrandDna('u1', project.id, dna);
    const identity = generateVisualIdentity(dna);
    await repo.saveVisualIdentity('u1', project.id, identity);
    const first = { ...generateMockupGallery(dna, identity)[0], variant: 7, inKit: true, aiImageUrl: 'https://example.test/saved.png' };
    await repo.saveMockups('u1', project.id, [first]);
    const result = await generateMockupsForRun(repo, 'u1', run.id);
    expect(result).toHaveLength(8);
    expect(result.find(m => m.kind === first.kind)).toEqual(first);
    expect(await generateMockupsForRun(repo, 'u1', run.id)).toEqual(result);
    const rebuilt = await generateMockupsForRun(repo, 'u1', run.id, { regenerate: true });
    expect(rebuilt).toHaveLength(8);
    expect(rebuilt.find(m => m.kind === first.kind)?.variant).not.toBe(7);
  });

  it('does not replace an agency board through individual mockup regeneration',async()=>{
    const repo=createMemoryBrandRepository();
    const {project,run}=await repo.createProjectAndRun('u1',brandBriefSchema.parse({brief:'Marca com identidade visual'}));
    await repo.saveBrandDna('u1',project.id,dna);
    const identity=generateVisualIdentity(dna);
    await repo.saveVisualIdentity('u1',project.id,identity);
    const board={...generateMockupGallery(dna,identity)[0]!,boardId:'board-01',aiImageUrl:'https://example.test/board.png'};
    await repo.saveMockups('u1',project.id,[board]);
    await expect(regenerateSingleMockupForRun(repo,'u1',run.id,board.id)).rejects.toThrow('prancha');
    expect(await repo.listMockups('u1',project.id)).toEqual([board]);
  });
  it('regenerates only one mockup, toggles brand kit, and isolates per user', async () => {
    const repo = createMemoryBrandRepository();
    const brief = brandBriefSchema.parse({ brief: 'Marca de roupas fitness femininas premium' });
    const { project, run } = await repo.createProjectAndRun('u1', brief);
    await repo.saveBrandDna('u1', project.id, dna);

    const gallery = await generateMockupsForRun(repo, 'u1', run.id);
    expect(gallery).toHaveLength(8);
    expect(await repo.listMockups('u2', project.id)).toEqual([]);

    const [first, second] = gallery;
    const regen = await regenerateSingleMockupForRun(repo, 'u1', run.id, first.id);
    expect(regen.id).toBe(first.id);
    expect(regen.variant).toBe(first.variant + 1);
    expect(regen.svg).not.toBe(first.svg);

    const after = await repo.listMockups('u1', project.id);
    expect(after.find((m) => m.id === second.id)?.variant).toBe(second.variant);

    const inKit = await toggleMockupInKitForRun(repo, 'u1', run.id, second.id, true);
    expect(inKit.inKit).toBe(true);
    expect((await repo.listMockups('u1', project.id)).filter((m) => m.inKit)).toHaveLength(1);
  });
});

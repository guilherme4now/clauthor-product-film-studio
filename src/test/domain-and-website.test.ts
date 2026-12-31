import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/branding/brand-project-media.server', () => ({ loadBrandProjectMediaData: vi.fn(async () => ({})) }));
import { buildCandidateDomains, isValidDomain, rdapUrlForDomain } from '@/lib/brand-launch/domain-check';
import { checkSingleDomain } from '@/lib/brand-launch/domain-check.server';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { generateVisualIdentity } from '@/lib/brand-launch/visual-identity';
import { generateMockupGallery } from '@/lib/brand-launch/mockups';
import {
  exportWebsiteHtml,
  generateWebsiteFromBrand,
  publishedSiteUrl,
  sanitizeSiteText,
  sanitizeSubdomain,
} from '@/lib/brand-launch/website';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import {
  generateWebsiteForRun,
  publishWebsiteForRun,
  updateWebsiteForRun,
} from '@/lib/brand-launch/pipeline.server';

const dna = normalizeBrandDNA(
  {
    name: 'Veloce Fit',
    category: 'Moda Fitness',
    description: 'Roupas esportivas femininas premium.',
    slogan: 'Força e leveza',
    valueProposition: 'Tecido inteligente com modelagem editorial.',
    shortManifesto: 'Criada para mulheres que treinam com propósito.',
    colorPalette: [
      { name: 'Preto', hex: '#141418', role: 'primary' },
      { name: 'Off-white', hex: '#F5F4F0', role: 'secondary' },
      { name: 'Coral', hex: '#E5484D', role: 'accent' },
      { name: 'Cinza', hex: '#71717A', role: 'neutral' },
    ],
    typography: { headings: 'Plus Jakarta Sans', body: 'Inter', notes: 'Limpa' },
  },
  { name: 'Veloce Fit', brief: 'Roupas fitness' },
)!;

describe('RDAP domain availability checker', () => {
  it('builds valid candidates and maps .br / .com to official RDAP endpoints', () => {
    expect(buildCandidateDomains('Veloce Fit', ['velocefit.com.br', 'veloce.shop'])).toEqual([
      'velocefit.com.br',
      'velocefit.com',
      'veloce.shop',
    ]);
    expect(isValidDomain('velocefit.com.br')).toBe(true);
    expect(isValidDomain('http://evil.com/path')).toBe(false);
    expect(rdapUrlForDomain('velocefit.com.br')?.source).toBe('Registro.br RDAP');
    expect(rdapUrlForDomain('velocefit.com')?.source).toBe('Verisign RDAP (.com)');
  });

  it('interprets 404 as available, 200 as registered, and network error as unknown (never fakes)', async () => {
    const fake404 = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
    const fake200 = (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
    const fakeErr = (async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;

    expect((await checkSingleDomain('velocefit.com.br', fake404)).status).toBe('available');
    expect((await checkSingleDomain('google.com.br', fake200)).status).toBe('registered');
    expect((await checkSingleDomain('velocefit.com.br', fakeErr)).status).toBe('unknown');
  });
});

describe('block-based website generator & publisher (Phase 5)', () => {
  it('builds structured blocks, sanitizes markup, and exports standalone HTML', () => {
    const id = generateVisualIdentity(dna);
    const mockups = generateMockupGallery(dna, id);
    const site = generateWebsiteFromBrand(dna, id, mockups, { theme: 'dark_luxury' });

    expect(site.blocks.map((b) => b.kind)).toEqual([
      'hero',
      'about',
      'benefits',
      'products',
      'differentials',
      'gallery',
      'testimonials',
      'faq',
      'contact',
      'footer',
    ]);
    expect(site.blocks.find(b=>b.kind==='testimonials')).toMatchObject({enabled:false,items:[]});
    expect(site.blocks.find(b=>b.kind==='contact')?.contactEmail).toEqual('');
    expect(exportWebsiteHtml({...site,conciergeEnabled:false},id)).not.toContain('id="cl-agent-wrap"');
    expect(exportWebsiteHtml({...site,published:true},id,[],{previewMode:true})).toContain('Prévia do formulário');
    const publishedHtml=exportWebsiteHtml({...site,published:true},id);
    expect(publishedHtml).toContain('if(!r.ok||!data.ok)');
    expect(publishedHtml).toContain('Seus dados continuam preenchidos');

    expect(sanitizeSiteText('<script>alert(1)</script>Olá')).toBe('alert(1) Olá');
    expect(sanitizeSubdomain('Veloce Fit!')).toBe('veloce-fit');
    expect(publishedSiteUrl('veloce-fit')).toBe('https://clauthor.com/site/veloce-fit');
    expect(publishedSiteUrl('veloce-fit','www.example.com.br')).toBe('https://clauthor.com/site/veloce-fit');

    const html = exportWebsiteHtml(site, id);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('Veloce Fit');
  });

  it('persists, updates with sanitization, and publishes website in repository', async () => {
    const repo = createMemoryBrandRepository();
    const brief = brandBriefSchema.parse({ brief: 'Marca de roupas fitness femininas premium' });
    const { project, run } = await repo.createProjectAndRun('u1', brief);
    await repo.saveBrandDna('u1', project.id, dna);

    const created = await generateWebsiteForRun(repo, 'u1', run.id);
    expect(created.published).toBe(false);

    const updated = await updateWebsiteForRun(repo, 'u1', run.id, {
      theme: 'modern_bold',
      blocks: created.blocks.map((b) => (b.kind === 'hero' ? { ...b, title: '<b>Novo Título</b>' } : b)),
    });
    expect(updated.theme).toBe('modern_bold');
    expect(updated.blocks[0].title).toBe('Novo Título');

    expect(await repo.getPublishedWebsiteBySubdomain('veloce-fit')).toBeNull();

    const published = await publishWebsiteForRun(repo, 'u1', run.id, { subdomain: 'veloce-fit' }, async()=>({kind:'crm'}));
    expect(published.published).toBe(true);
    expect(published.publishedAt).toBeTruthy();
    expect(await repo.getWebsite('u2', project.id)).toBeNull();

    const live = await repo.getPublishedWebsiteBySubdomain('veloce-fit');
    expect(live?.website.subdomain).toBe('veloce-fit');
    expect(live?.website.published).toBe(true);
    expect(live?.projectId).toBe(project.id);

    const other = await repo.createProjectAndRun('u2', brief);
    await repo.saveBrandDna('u2', other.project.id, dna);
    await generateWebsiteForRun(repo, 'u2', other.run.id);
    await expect(publishWebsiteForRun(repo, 'u2', other.run.id, { subdomain: 'veloce-fit' }, async()=>({kind:'crm'}))).rejects.toThrow('endereço já está em uso');
    expect((await repo.getPublishedWebsiteBySubdomain('veloce-fit'))?.projectId).toBe(project.id);
    expect((await repo.getWebsite('u2', other.project.id))?.published).toBe(false);
  });

  it('packages complete Brand Kit ZIP with 6 SVG logos, 8 mockups, manual HTML, website HTML5, and README', async () => {
    const { buildBrandKitZipBytes, buildBrandKitZipEntries } = await import('@/lib/brand-launch/brand-kit-zip');
    const id = generateVisualIdentity(dna);
    const mockups = generateMockupGallery(dna, id);
    const site = generateWebsiteFromBrand(dna, id, mockups, { theme: 'dark_luxury' });

    const input = { brandName: dna.name, brandDna: dna, visualIdentity: id, mockups, website: site };
    const entries = buildBrandKitZipEntries(input);
    expect(entries.length).toBe(6 + 8 + 3); // 6 logos + 8 mockups + manual + site + README
    expect(entries.some((e) => e.filename === '04-site/index.html')).toBe(true);
    expect(entries.some((e) => e.filename === 'LEIA-ME.txt')).toBe(true);

    const bytes = buildBrandKitZipBytes(input);
    expect(bytes[0]).toBe(0x50); // 'P'
    expect(bytes[1]).toBe(0x4b); // 'K'
    expect(bytes.byteLength).toBeGreaterThan(2000);
  });

  it('auto-recommends agency theme, renders hero + mockups gallery, and edits live via chat', async () => {
    const { WEBSITE_THEMES, pickRecommendedTheme } = await import('@/lib/brand-launch/website');
    const { editWebsiteViaChat } = await import('@/lib/brand-launch/website-ai.server');

    expect(WEBSITE_THEMES).toHaveLength(9);
    expect(pickRecommendedTheme({ ...dna, category: 'Hamburgueria Artesanal Smash Burger na Brasa' })).toBe('burger_grill');
    expect(pickRecommendedTheme({ ...dna, category: 'Clínica Veterinária e Petshop' })).toBe('pet_care');
    expect(pickRecommendedTheme({ ...dna, category: 'Barbearia Clássica Masculina' })).toBe('barber_club');
    expect(pickRecommendedTheme({ ...dna, category: 'Clínica de Estética e Saúde' })).toBe('clinic_clean');
    expect(pickRecommendedTheme({ ...dna, category: 'Plataforma SaaS de IA' })).toBe('tech_bento');
    expect(pickRecommendedTheme({ ...dna, category: 'Cafeteria Artesanal' })).toBe('artisan_warm');

    const id = generateVisualIdentity(dna);
    const mockups = generateMockupGallery(dna, id);
    const site = {
      ...generateWebsiteFromBrand(dna, id, mockups, { theme: 'burger_grill' }),
      heroImageUrl: 'https://example.com/nano-banana-hero.jpg',
      heroImageCredit: 'Nano Banana · Google AI Studio',
      aboutImageUrl: 'https://example.com/nano-banana-grill.jpg',
    };

    const html = exportWebsiteHtml(site, id, mockups);
    expect(html).toContain('https://example.com/nano-banana-hero.jpg');
    expect(html).toContain('https://example.com/nano-banana-grill.jpg');
    expect(html).toContain('gallery-grid');
    expect(html).toContain('marquee-track');
    expect(html).toContain('/api/public/site-chat');
    expect(html).toContain('Atendente IA · Pedidos');

    const edited = await editWebsiteViaChat(
      site,
      dna,
      'Deixa luxo escuro, cor dourado, coloca WhatsApp 11 98888-7777 e muda o título para: Alta Performance Feminina',
    );
    expect(edited.website.theme).toBe('dark_luxury');
    expect(edited.website.accentColor).toBe('#D4AF37');
    expect(edited.website.blocks.find((b) => b.kind === 'contact')?.whatsappNumber).toBe('5511988887777');
    expect(edited.website.blocks.find((b) => b.kind === 'hero')?.title).toBe('Alta Performance Feminina');
  });
});

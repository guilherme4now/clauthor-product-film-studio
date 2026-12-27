import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PREMIUM_SOCIAL_BOARDS, premiumAssetId, premiumAssetUrl, premiumCollectionId, premiumPostDirection } from '@/lib/branding/premium-social-directions';
import { BRANDING_SEGMENT_PROFILES } from '@/lib/branding/segment-intelligence';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { buildEditable15SocialMatrix } from '@/lib/branding/social-campaign-15';
import { build15BrandPostsPlan, buildBrandPostNanoBananaPrompt } from '@/lib/brand-launch/brand-posts-15';
import { listPublishedBrandingCatalogServer, createMemoryAdminBrandingAdapter, setAdminBrandingAdapterForTests } from '@/lib/branding/admin-branding-catalog.server';
import { listReferenceCollectionsServer, resolveReferenceAssetsServer, searchReferencesServer, setReferenceLibraryStoreForTests } from '@/lib/branding/reference-library.server';
import { readBrandReferenceImage, loadAdminArtReferences } from '@/lib/branding/brand-art-references.server';

const viewer = { userId: 'client-test', isAdmin: false, projectId: 'test-project' };
const brandName = 'EMPRESA FICTICIA EXCLUSIVA';
afterEach(() => { setAdminBrandingAdapterForTests(null); setReferenceLibraryStoreForTests(null); });

describe('Original premium social references', () => {
  it('contains 211 individually rendered assets, with 15 distinct editorial concepts per collection', () => {
    expect(PREMIUM_SOCIAL_BOARDS).toHaveLength(23);
    expect(new Set(PREMIUM_SOCIAL_BOARDS.map(b => b.segment)).size).toBe(20);
    const urls = new Set<string>();
    for (const board of PREMIUM_SOCIAL_BOARDS) {
      expect(board.posts).toHaveLength(15);
      expect(new Set(board.posts.map(p => p.title)).size).toBe(15);
      for (let i = 0; i < board.referenceCount; i++) {
        const url = premiumAssetUrl(board, i);
        const data = readFileSync(join(process.cwd(), 'public', url.slice(1)));
        expect(data.subarray(0, 4).toString()).toBe('RIFF');
        expect(data.subarray(8, 12).toString()).toBe('WEBP');
        expect(data.length).toBeGreaterThan(10000);
        urls.add(url);
      }
      const label = BRANDING_SEGMENT_PROFILES[board.segment].label;
      const dna = normalizeBrandDNA({brandName, segment: label}, {name:brandName, brief:'Campanha de conteúdo editorial', segment: label})!;
      const matrix = buildEditable15SocialMatrix({dna, premiumCollectionId: premiumCollectionId(board)});
      expect(matrix).toHaveLength(15);
      expect(matrix.map(p=>p.artText)).toEqual(board.posts.map(p=>p.title));
      for (const post of matrix) {
        expect(post.referenceAssetId).toBe(premiumPostDirection(label, post.index, premiumCollectionId(board))?.referenceId);
        expect(post.referencePreviewUrl).toBeTruthy();
        expect(post.subtitle).toBeTruthy();
        expect(JSON.stringify([post.artText,post.subtitle,post.caption,post.cta,post.hashtags])).not.toContain(brandName);
        expect(post.visualPrompt).toContain(post.artText);
      }
      const plan = build15BrandPostsPlan({brandName,category:label});
      expect(plan).toHaveLength(15);
      expect(plan.every(p => p.editorialSubtitle && !p.caption.includes(brandName))).toBe(true);
      expect(buildBrandPostNanoBananaPrompt(plan[0]!, {brandName,category:label},'feed-4-5',true)).toContain('ZERO text');
    }
    expect(urls.size).toBe(211);
  });
  it('keeps the nine new collections separate and preserves all 78 new individual references', () => {
    const expected = { marketplace: 9, finance: 9, 'burger-smoke': 8, 'burger-bold': 9, donuts: 9, pastry: 8, 'barber-classic': 8, 'barber-modern': 9, 'creative-agency': 9 };
    for (const [key, expectedCount] of Object.entries(expected)) {
      const board = PREMIUM_SOCIAL_BOARDS.find(b => b.key === key)!;
      expect(board.referenceCount).toBe(expectedCount);
      expect(board.posts).toHaveLength(15);
      expect(premiumPostDirection(board.segment, 1, premiumCollectionId(board))?.referenceId).toBe(premiumAssetId(board,0));
    }
    expect(PREMIUM_SOCIAL_BOARDS.filter(b => b.segment === 'barbearia')).toHaveLength(2);
    expect(PREMIUM_SOCIAL_BOARDS.filter(b => b.segment === 'hamburgueria')).toHaveLength(2);
    expect(PREMIUM_SOCIAL_BOARDS.find(b => b.key === 'donuts')?.segment).toBe('donuteria');
    expect(PREMIUM_SOCIAL_BOARDS.find(b => b.key === 'finance')?.segment).toBe('consultoria-financeira');
  });
  it('shows individual segment-specific references on both customer surfaces and loads a trusted matching image', async () => {
    setAdminBrandingAdapterForTests(createMemoryAdminBrandingAdapter());
    setReferenceLibraryStoreForTests({assets: [],collections:[],updatedAt:new Date().toISOString()});
    const board = PREMIUM_SOCIAL_BOARDS.find(b=>b.key==='logistics')!;
    const segment = BRANDING_SEGMENT_PROFILES[board.segment].label;
    const collections = await listPublishedBrandingCatalogServer({surface:'social',segment:board.segment});
    expect(collections.find(c=>c.id===premiumCollectionId(board))?.items).toHaveLength(8);
    const branding = await listPublishedBrandingCatalogServer({surface:'branding',segment:board.segment});
    expect(branding.find(c=>c.id===premiumCollectionId(board))?.items).toHaveLength(8);
    const refCollections = await listReferenceCollectionsServer(viewer,{segment});
    expect(refCollections.find(c=>c.id===premiumCollectionId(board))?.assetIds).toHaveLength(8);
    const searched = await searchReferencesServer(viewer,{segment,type:'social_post',limit:100});
    const found = searched.items.map(r=>r.asset).filter(a=>a.id.startsWith('premium-social-'));
    expect(found).toHaveLength(8);
    expect(found.every(a=>a.collectionId===premiumCollectionId(board))).toBe(true);
    const resolved = await resolveReferenceAssetsServer(viewer,[premiumAssetId(board,4)]);
    expect(resolved).toHaveLength(1);
    expect(await readBrandReferenceImage(resolved[0]!)).toMatch(/^data:image\/webp;base64,/);
    expect(await readBrandReferenceImage({previewUrl:'/brand-references/social-premium/unknown/01.webp'})).toBeUndefined();
    expect((await loadAdminArtReferences(segment,1,5))[0]?.id).toBe('admin:'+premiumAssetId(board,4));
  });
});

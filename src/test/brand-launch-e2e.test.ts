import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/branding/brand-project-media.server', () => ({ loadBrandProjectMediaData: vi.fn(async () => ({})) }));
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import {
  executeBrandRun,
  generateBrandDnaForRun,
  generateMockupsForRun,
  generateVisualIdentityForRun,
  generateWebsiteForRun,
  updateWebsiteForRun,
} from '@/lib/brand-launch/pipeline.server';
import { exportWebsiteHtml } from '@/lib/brand-launch/website';
import { buildBrandBookPdfHtml, hexToRgbAndCmyk } from '@/lib/brand-launch/brand-book-pdf';
import {
  buildMpStoreReference,
  isMpPaymentValidFor,
  parseMpStoreReference,
  resolveMpStoreItem,
} from '@/lib/billing/mp-store-catalog';
import {
  buildAuditCertificateHtml,
  buildHashChainedAudit,
  sha256Hex,
} from '@/lib/proposals/signudoc-seal';

// These repository journey tests intentionally exercise the deterministic DNA fallback,
// never the real AI gateway or paid credits.
vi.mock('@/lib/ai/ai-failover.server', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/ai/ai-failover.server')>(),
  generateChatWithFailover: vi.fn(async () => ({ ok: false })),
}));

describe('CLauthor End-to-End Platform Journey (Brand Launch → Visual Website → Brand Book PDF → Billing MP → SignuDoc)', () => {
  it('completes full brand creation, visual + chat website sync, Brand Book PDF export, MP billing and SignuDoc verification', async () => {
    const repo = createMemoryBrandRepository();
    const userId = 'e2e-founder-1';

    // 1. Create Brand Run & execute initial pipeline
    const brief = brandBriefSchema.parse({
      brief: 'Marca de roupas fitness femininas premium para mulheres de 25 a 40 anos',
      locale: 'pt-BR',
      market: 'BR',
      style: ['minimalista', 'sofisticada', 'premium'],
      checkTrademark: false,
      checkDomains: false,
      generateIdentity: true,
      generateMockups: true,
      generateWebsite: true,
    });
    const { run } = await repo.createProjectAndRun(userId, brief);

    await executeBrandRun(
      {
        repo,
        generator: {
          async positioning() {
            return { text: 'Luxo silencioso e alta performance', model: 'test-model' };
          },
          async names() {
            return {
              raw: {
                names: ['Aurelia', 'Veloura', 'Kinetta', 'Solenne', 'Nuvra'].map((name) => ({
                  name,
                  rationale: 'Original e memorável',
                  scores: { differentiation: 92, memorability: 90, segmentFit: 94 },
                })),
              },
              model: 'test-model',
            };
          },
        },
      },
      userId,
      run.id,
    );
    const names = await repo.listNames(userId, run.id);
    expect(names.length).toBeGreaterThanOrEqual(5);

    // 2. Approve first brand name -> Brand DNA -> Visual Identity -> Mockups -> Website
    const chosen = names[0]!;
    await repo.approveName(userId, run.id, chosen.id);
    const dna = await generateBrandDnaForRun({ repo }, userId, run.id);
    expect(dna.name).toBe(chosen.name);
    expect(dna.colorPalette.length).toBeGreaterThanOrEqual(3);

    const identity = await generateVisualIdentityForRun(repo, userId, run.id);
    expect(Object.keys(identity.logos)).toHaveLength(6);

    const mockups = await generateMockupsForRun(repo, userId, run.id);
    expect(mockups.length).toBeGreaterThanOrEqual(8);

    const website = await generateWebsiteForRun(repo, userId, run.id);
    expect(website.blocks.length).toBeGreaterThanOrEqual(6);

    // 3. Verify Awwwards HTML SEO (JSON-LD + meta description) & interactive click-to-edit bridge
    const interactiveHtml = exportWebsiteHtml(website, identity, mockups, {
      interactiveEdit: true,
      selectedBlockId: website.blocks[0]!.id,
    });
    expect(interactiveHtml).toContain('application/ld+json');
    expect(interactiveHtml).toContain('meta name="description"');
    expect(interactiveHtml).toContain('data-clauthor-block=');
    expect(interactiveHtml).toContain('clauthor:select-block');
    expect(interactiveHtml).toContain('cl-selected');

    // 4. Synchronized visual edit on Hero block persists cleanly
    const updatedBlocks = website.blocks.map((b) =>
      b.kind === 'hero' ? { ...b, title: 'Elegância em Movimento — Editado Visualmente' } : b,
    );
    const syncedSite = await updateWebsiteForRun(repo, userId, run.id, { blocks: updatedBlocks });
    expect(syncedSite.updatedAt).toBeTruthy();
    expect(syncedSite.blocks.find((b) => b.kind === 'hero')?.title).toBe(
      'Elegância em Movimento — Editado Visualmente',
    );

    // 5. Print-ready Brand Book PDF HTML export with CMYK/RGB/HEX specs & vector SVG logos
    const { rgb, cmyk } = hexToRgbAndCmyk('#111114');
    expect(rgb).toBe('17, 17, 20');
    expect(cmyk).toContain('%');

    const pdfHtml = buildBrandBookPdfHtml({ dna, identity, mockups, website: syncedSite });
    expect(pdfHtml).toContain('@page { size: A4;');
    expect(pdfHtml).toContain('CMYK:');
    expect(pdfHtml).toContain(dna.name);
    expect(pdfHtml).toContain('<svg');

    // 6. Official Mercado Pago Billing catalog & webhook reference integrity
    const grant = resolveMpStoreItem({ kind: 'ecosystem_addon', packId: 'site-publish-49' });
    expect(grant).not.toBeNull();
    expect(grant!.amountBrl).toBe(49);
    const ref = buildMpStoreReference(userId, grant!);
    const parsed = parseMpStoreReference(ref);
    expect(parsed).toEqual({
      userId,
      item: { kind: 'ecosystem_addon', packId: 'site-publish-49' },
    });
    expect(
      isMpPaymentValidFor({ status: 'approved', currency_id: 'BRL', payment_method_id: 'pix', transaction_amount: 49 }, grant!),
    ).toBe(true);

    // 7. SignuDoc SHA-256 hash-chained contract seal integrity
    const docHash = await sha256Hex(`Contrato de Marca ${dna.name} · v1`);
    expect(docHash).toHaveLength(64);
    const nowIso = new Date().toISOString();
    const chain = await buildHashChainedAudit([
      { timestamp: nowIso, actor: 'CLauthor Studio', event: 'Proposta criada' },
      { timestamp: nowIso, actor: 'Maria Silva', event: 'Contrato assinado digitalmente' },
    ]);
    expect(chain).toHaveLength(2);
    expect(chain[1]!.prevHash).toBe(chain[0]!.entryHash);
    const certHtml = buildAuditCertificateHtml({
      documentId: 'prop-e2e-1',
      title: `Contrato de Marca ${dna.name}`,
      clientName: 'Maria Silva',
      signerName: 'Maria Silva',
      signerEmail: 'maria@exemplo.com',
      signedAt: nowIso,
      signedHash: docHash,
      events: chain,
      verifyOrigin: 'https://clauthor.com',
    });
    expect(certHtml).toContain(docHash);
    expect(certHtml).toContain('Maria Silva');
    expect(certHtml).toContain('CLAUTHOR SIGNUDOC SEAL');
  });
});

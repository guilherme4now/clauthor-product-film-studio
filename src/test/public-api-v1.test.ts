import { describe, expect, it, vi } from 'vitest';
const hosting=vi.hoisted(()=>vi.fn(async()=>({kind:'crm' as const})));
vi.mock('@/lib/brand-launch/native-site-hosting.server',()=>({authorizeNativeSitePublication:hosting}));
vi.mock('@/lib/branding/brand-project-media.server', () => ({ loadBrandProjectMediaData: vi.fn(async () => ({})) }));
import { ApiKeyManager } from '@/lib/brand-launch/api-keys.server';
import { WebhookManager, signWebhookPayload } from '@/lib/brand-launch/webhooks.server';
import { createMemoryBrandRepository } from '@/lib/brand-launch/repository';
import { handleBrandLaunchApiV1 } from '@/lib/brand-launch/public-api.server';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import type { BrandNameGenerator } from '@/lib/brand-launch/name-generator.server';
import type { BrandDnaGenerator } from '@/lib/brand-launch/brand-dna.server';

const fakeNameGen: BrandNameGenerator = {
  async positioning() {
    return { text: 'Premium e minimalista', model: 'fake' };
  },
  async names() {
    return {
      raw: {
        names: Array.from({ length: 10 }, (_, i) => ({
          name: `Marca${i}x`,
          rationale: 'Forte e memorável',
          scores: { differentiation: 85, memorability: 88, segmentFit: 90 },
        })),
      },
      model: 'fake',
    };
  },
};

const fakeDnaGen: BrandDnaGenerator = {
  async generate({ approvedName, brief }) {
    return {
      dna: normalizeBrandDNA({ name: approvedName.name, category: 'Fitness', slogan: 'Força real' }, { name: approvedName.name, brief: brief.brief })!,
      model: 'fake',
    };
  },
};

const fakeDomainChecker = async (name: string) => [
  { domain: `${name.toLowerCase()}.com.br`, status: 'available' as const, source: 'mock-rdap', checkedAt: '2026-12-13T00:00:00Z' },
];

describe('Brand Launch Public API /api/v1 (Phase 6)', () => {
  it('serves public OpenAPI 3.1 spec with all 12 endpoints', async () => {
    const res = await handleBrandLaunchApiV1(new Request('http://localhost/api/v1/openapi.json'), 'openapi.json');
    expect(res.status).toBe(200);
    const spec = (await res.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(spec.openapi).toBe('3.1.0');
    expect(Object.keys(spec.paths)).toHaveLength(12);
  });

  it('enforces API key authentication, revocation and per-key rate limiting', async () => {
    const keys = new ApiKeyManager();
    const noAuth = await handleBrandLaunchApiV1(new Request('http://localhost/api/v1/brand-runs/abc'), 'brand-runs/abc', { keys });
    expect(noAuth.status).toBe(401);

    const { record, rawKey } = keys.createKey('u1', 'Teste', 5);
    expect(rawKey.startsWith('bl_live_')).toBe(true);

    // Exhaust 5 requests/min
    for (let i = 0; i < 5; i++) {
      expect(keys.authenticate(rawKey, 1000 + i).ok).toBe(true);
    }
    const limited = keys.authenticate(rawKey, 1010);
    expect(limited.ok).toBe(false);
    if (!limited.ok) expect(limited.status).toBe(429);

    keys.revokeKey('u1', record.id);
    const revoked = keys.authenticate(rawKey, 90_000);
    expect(revoked.ok).toBe(false);
    if (!revoked.ok) expect(revoked.status).toBe(401);
  });

  it('executes full end-to-end brand lifecycle via /api/v1 endpoints', async () => {
    const repo = createMemoryBrandRepository();
    const keys = new ApiKeyManager();
    const webhooks = new WebhookManager();
    const { rawKey } = keys.createKey('u1', 'Agência', 60);
    const deps = { repo, keys, webhooks, generator: fakeNameGen, dnaGenerator: fakeDnaGen, domainChecker: fakeDomainChecker };

    const call = (method: string, splat: string, body?: unknown) =>
      handleBrandLaunchApiV1(
        new Request(`http://localhost/api/v1/${splat}`, {
          method,
          headers: { Authorization: `Bearer ${rawKey}`, 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : undefined,
        }),
        splat,
        deps,
      );

    // 1. Create & run
    const createdRes = await call('POST', 'brand-runs', {
      brief: 'Marca de roupas fitness femininas premium',
      locale: 'pt-BR',
      market: 'BR',
      style: ['forte', 'minimalista'],
    });
    expect(createdRes.status).toBe(201);
    const created = (await createdRes.json()) as { brandId: string; run: { id: string }; names: Array<{ id: string }> };
    expect(created.names).toHaveLength(10);

    // 2. Get run
    expect((await call('GET', `brand-runs/${created.run.id}`)).status).toBe(200);

    // 3. Approve name (generates Brand DNA)
    const approveRes = await call('POST', `brand-runs/${created.run.id}/approve-name`, { nameId: created.names[0].id });
    expect(approveRes.status).toBe(200);
    const approved = (await approveRes.json()) as { brandDna: { name: string } };
    expect(approved.brandDna.name).toBe('Marca0x');

    // 4. Trademark report includes mandatory disclaimer
    const tmRes = await call('GET', `brands/${created.brandId}/trademark-report`);
    expect(tmRes.status).toBe(200);
    expect(((await tmRes.json()) as { disclaimer: string }).disclaimer).toMatch(/não substitui/);

    // 5. Identity, mockups, website, publish, assets, brand-book
    expect((await call('POST', `brands/${created.brandId}/generate-identity`, {})).status).toBe(200);
    expect((await call('POST', `brands/${created.brandId}/generate-mockups`)).status).toBe(200);
    expect((await call('POST', `brands/${created.brandId}/generate-website`, { theme: 'dark_luxury' })).status).toBe(200);
    hosting.mockRejectedValueOnce(new Error('Ative a hospedagem antes de publicar.'));
    expect((await call('POST', `brands/${created.brandId}/publish`, {subdomain:'marca-fitness'})).status).not.toBe(200);
    expect((await call('POST', `brands/${created.brandId}/publish`, { subdomain: 'marca0x' })).status).toBe(200);
    expect((await call('GET', `brands/${created.brandId}/assets`)).status).toBe(200);
    expect((await call('GET', `brands/${created.brandId}/brand-book`)).status).toBe(200);
    expect((await call('GET', `brands/${created.brandId}`)).status).toBe(200);
  });

  it('signs webhook payloads with HMAC-SHA256 and delivers to matching subscribers', async () => {
    const webhooks = new WebhookManager();
    const { signingSecret } = webhooks.create('u1', {
      url: 'https://example.com/hook',
      events: ['brand.website.published'],
    });
    const received: Array<{ sig: string | null; body: string }> = [];
    const fakeFetch = (async (_url: unknown, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      received.push({ sig: headers['X-BrandLaunch-Signature'] ?? null, body: String(init?.body ?? '') });
      return new Response('ok', { status: 200 });
    }) as unknown as typeof fetch;

    const count = await webhooks.dispatch('u1', 'brand.website.published', { brandId: 'b1' }, fakeFetch);
    expect(count).toBe(1);
    expect(received[0].sig).toBe(signWebhookPayload(received[0].body, signingSecret));
  });
});

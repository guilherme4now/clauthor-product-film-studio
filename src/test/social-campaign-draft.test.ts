import { describe, expect, it } from 'vitest';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { evaluateBrandConsistency } from '@/lib/branding/brand-consistency-checker';
import { buildEditable15SocialMatrix } from '@/lib/branding/social-campaign-15';
import { mergePendingSocialMatrix, serializeSocialCampaignDraft, socialCampaignDraftSchema, type SocialCampaignDraft } from '@/lib/branding/social-campaign-draft';
import { resolveBrandingSegmentProfile } from '@/lib/branding/segment-intelligence';

const dna = normalizeBrandDNA({}, { name: 'Aurora', brief: 'Cafeteria artesanal', segment: 'cafeteria' })!;
function draft(): SocialCampaignDraft {
  return {
    schemaVersion: 1, dnaVersion: dna.version,
    segment: resolveBrandingSegmentProfile('cafeteria').id, campaignTheme: 'Natal',
    channelPreset: 'all', artQuantity: 15, toneOfVoice: 'premium', includeHashtags: true,
    selectedCollectionId: '', businessFactsRaw: 'Café por R$ 15,00',
    items: buildEditable15SocialMatrix({ dna }), versionHistory: {},
  };
}

describe('recuperação segura do planejamento social', () => {
  it('preserva 15 posições, texto editado, aprovação e referências duráveis a versões privadas', () => {
    const state = draft();
    const first = state.items[0]!;
    first.caption = 'Legenda revisada pelo cliente';
    first.imageUrl = 'https://example.test/old-signed-token';
    first.generatedAssetId = 'asset-original';
    first.approvalStatus = 'approved';
    state.versionHistory[first.id] = [{ version: 0, imageUrl: first.imageUrl, assetId: first.generatedAssetId, at: '2026-12-27' }];
    const saved = serializeSocialCampaignDraft(state);
    const recovered = socialCampaignDraftSchema.parse(JSON.parse(JSON.stringify(saved)));
    expect(recovered.items).toHaveLength(15);
    expect(recovered.items[0]).toMatchObject({ caption: first.caption, generatedAssetId: first.generatedAssetId, imageUrl: null, approvalStatus: 'approved' });
    expect(recovered.versionHistory[first.id]?.[0]).toMatchObject({ assetId: first.generatedAssetId, imageUrl: null });
    expect(JSON.stringify(saved)).not.toContain('old-signed-token');
    expect(first.imageUrl).toContain('old-signed-token');
  });

  it('reconstrói apenas posições pendentes ao trocar tom ou formato, incluindo artes cuja URL expirou', () => {
    const state = draft();
    const original = { ...state.items[0]!, generatedAssetId: 'asset-1', imageUrl: null, approvalStatus: 'approved' as const };
    const canvas = { ...state.items[1]!, imageUrl: 'https://example.test/canvas.png', caption: 'Texto editado' };
    const current = [original, canvas, ...state.items.slice(2)];
    const proposed = buildEditable15SocialMatrix({ dna, toneOfVoice: 'educativo', preferredFormat: 'story-9-16' });
    const merged = mergePendingSocialMatrix(current, proposed);
    expect(merged).toHaveLength(15);
    expect(merged[0]).toEqual(original);
    expect(merged[1]).toEqual(canvas);
    expect(merged[2]).toMatchObject({ toneOfVoice: 'educativo', format: 'story-9-16' });
  });

  it('rejeita rascunhos com posições duplicadas, mais de 15 artes ou versão inválida', () => {
    const state = draft();
    expect(socialCampaignDraftSchema.safeParse({ ...state, items: [...state.items, state.items[0]] }).success).toBe(false);
    expect(socialCampaignDraftSchema.safeParse({ ...state, items: [state.items[0], state.items[0]] }).success).toBe(false);
    expect(socialCampaignDraftSchema.safeParse({ ...state, schemaVersion: 2 }).success).toBe(false);
  });

  it('não aceita preço ou desconto diferente do valor confirmado mesmo havendo outro valor real', () => {
    const knownBusinessFacts = ['Café por R$ 15,00 e desconto de 10%'];
    const report = (captionText: string) => evaluateBrandConsistency({ dna, captionText, knownBusinessFacts });
    expect(report('Café R$ 15,00 com 10% de desconto').checks.find(c=>c.key==='forbidden_elements')?.passed).toBe(true);
    expect(report('Café R$ 99,00 com 10% de desconto').checks.find(c=>c.key==='forbidden_elements')?.passed).toBe(false);
    expect(report('Café R$ 15,00 com 50% de desconto').checks.find(c=>c.key==='forbidden_elements')?.passed).toBe(false);
  });
});

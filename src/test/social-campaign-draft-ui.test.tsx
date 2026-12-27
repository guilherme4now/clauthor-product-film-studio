import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { buildEditable15SocialMatrix } from '@/lib/branding/social-campaign-15';
import { resolveBrandingSegmentProfile } from '@/lib/branding/segment-intelligence';
import type { SocialCampaignDraft } from '@/lib/branding/social-campaign-draft';
import { SocialCampaign15Studio } from '@/components/brand-launch/social-campaign-15-studio';

const mocks = vi.hoisted(() => ({
  load: vi.fn(), save: vi.fn(), collections: vi.fn(), generate: vi.fn(), copy: vi.fn(),
}));
vi.mock('@tanstack/react-start', async () => ({
  ...await vi.importActual<typeof import('@tanstack/react-start')>('@tanstack/react-start'),
  useServerFn: (fn: unknown) => fn,
}));
vi.mock('@/lib/branding/social-campaign-draft.functions', () => ({
  loadSocialCampaignDraftFn: mocks.load, saveSocialCampaignDraftFn: mocks.save,
}));
vi.mock('@/lib/branding/reference-library.functions', () => ({ listReferenceCollectionsFn: mocks.collections }));
vi.mock('@/lib/branding/branding-studio.functions', () => ({
  generateSocialCampaignArtFn: mocks.generate, enhanceSocialPostCopyFn: mocks.copy,
}));
vi.mock('@/components/brand-launch/branding-entitlement-bar', () => ({
  BrandingEntitlementBar: () => null,
  useBrandingEntitlement: () => ({ entitlement: null, setEntitlement: vi.fn(), requestAuthorizedDownload: vi.fn() }),
}));
vi.mock('@/components/brand-launch/brand-canvas-editor', () => ({ BrandCanvasEditor: () => null }));

const dna = normalizeBrandDNA({}, { name: 'Aurora', brief: 'Cafeteria artesanal', segment: 'cafeteria' })!;
function fixture(): SocialCampaignDraft {
  return {
    schemaVersion: 1, dnaVersion: dna.version, segment: resolveBrandingSegmentProfile('cafeteria').id,
    campaignTheme: 'Campanha recuperada', channelPreset: 'all', artQuantity: 15,
    toneOfVoice: 'premium', includeHashtags: true, selectedCollectionId: '', businessFactsRaw: '',
    items: buildEditable15SocialMatrix({ dna }), versionHistory: {},
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.collections.mockResolvedValue({ collections: [] });
  mocks.save.mockResolvedValue({ saved: true });
});
afterEach(cleanup);

describe('UX de recuperação de campanhas', () => {
  it('recupera a campanha, conserva a imagem ao mudar formato e salva o tema editado', async () => {
    const existing = fixture();
    existing.items[0] = { ...existing.items[0]!, imageUrl: 'https://example.test/arte.png', generatedAssetId: 'image-1' };
    mocks.load.mockResolvedValue(existing);
    render(<SocialCampaign15Studio projectId="project-1" dna={dna} />);
    await screen.findByDisplayValue('Campanha recuperada');
    fireEvent.change(screen.getByLabelText('Formato principal'), { target: { value: 'story' } });
    expect(screen.getByRole('img', { name: existing.items[0]!.title })).toHaveAttribute('src', 'https://example.test/arte.png');
    fireEvent.change(screen.getByPlaceholderText('Ex.: Lançamento de cardápio'), { target: { value: 'Novo tema' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar campanha' }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        projectId: 'project-1', draft: expect.objectContaining({ campaignTheme: 'Novo tema', items: expect.arrayContaining([
          expect.objectContaining({ generatedAssetId: 'image-1', imageUrl: null }),
        ]) }),
      }),
    })));
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it('não abre uma matriz vazia nem salva nada se a recuperação falhar', async () => {
    mocks.load.mockRejectedValue(new Error('storage indisponível'));
    render(<SocialCampaign15Studio projectId="project-1" dna={dna} />);
    await screen.findByText(/Não foi possível recuperar a campanha/);
    expect(screen.queryByRole('button', { name: 'Salvar campanha' })).not.toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

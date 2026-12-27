import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { buildEditable15SocialMatrix } from '@/lib/branding/social-campaign-15';
import { resolveBrandingSegmentProfile } from '@/lib/branding/segment-intelligence';
import type { SocialCampaignDraft } from '@/lib/branding/social-campaign-draft';
import { SocialCampaign15Studio } from '@/components/brand-launch/social-campaign-15-studio';

const mocks = vi.hoisted(() => ({
  load: vi.fn(), save: vi.fn(), collections: vi.fn(), generate: vi.fn(), copy: vi.fn(), plan: vi.fn(),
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
  generateSocialCampaignArtFn: mocks.generate, enhanceSocialPostCopyFn: mocks.copy, planSocialEditorialCampaignFn: mocks.plan,
}));
vi.mock('@/components/brand-launch/branding-entitlement-bar', () => ({
  BrandingEntitlementBar: () => null,
  useBrandingEntitlement: () => ({ entitlement: { availableCredits: 30, variationCounts: {}, isTrialMode: false }, setEntitlement: vi.fn(), requestAuthorizedDownload: vi.fn() }),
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
  it('completa um rascunho parcial com o segmento e o formato que foram salvos', async () => {
    const existing = fixture();
    existing.segment = 'sushi';
    existing.channelPreset = 'story';
    existing.items = existing.items.slice(0, 1);
    mocks.load.mockResolvedValue(existing);
    render(<SocialCampaign15Studio projectId="partial-project" dna={dna} />);
    await screen.findByDisplayValue('Campanha recuperada');
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ draft: expect.objectContaining({
        segment: 'sushi', items: expect.arrayContaining([expect.objectContaining({ index: 2, format: 'story-9-16' })]),
      }) }),
    })));
    const saved = mocks.save.mock.lastCall?.[0].data.draft;
    expect(saved.items).toHaveLength(15);
    expect(saved.items.slice(1).every((item: {format: string}) => item.format === 'story-9-16')).toBe(true);
  });

  it('não abre uma matriz vazia nem salva nada se a recuperação falhar', async () => {
    mocks.load.mockRejectedValue(new Error('storage indisponível'));
    render(<SocialCampaign15Studio projectId="project-1" dna={dna} />);
    await screen.findByText(/Não foi possível recuperar a campanha/);
    expect(screen.queryByRole('button', { name: 'Salvar campanha' })).not.toBeInTheDocument();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});


describe('Proteção contra consumo e perda de postagens', () => {
  const response = (index: number) => ({
    ok: true, imageUrl: 'https://example.test/arte-' + index + '.png', assetId: 'asset-' + index,
    cacheState: 'new_generation', estimatedCostUsd: 0.03, savedCostUsd: 0,
    consistencyReport: fixture().items[0]!.consistencyReport,
  });
  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(r => { resolve = r; });
    return { promise, resolve };
  }

  it('interrompe o lote ao fechar a campanha e salva o resultado em andamento', async () => {
    mocks.load.mockResolvedValue(fixture());
    const first = deferred<ReturnType<typeof response>>();
    mocks.generate.mockImplementationOnce(() => first.promise).mockImplementation(async () => response(2));
    const { unmount } = render(<SocialCampaign15Studio projectId="close-project" dna={dna} />);
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes pendentes/ }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    unmount();
    first.resolve(response(1));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ projectId: 'close-project', draft: expect.objectContaining({
        items: expect.arrayContaining([expect.objectContaining({ generatedAssetId: 'asset-1' })]),
      }) }),
    })));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });

  it('pausa o lote após a arte atual, com a próxima posição ainda pendente', async () => {
    mocks.load.mockResolvedValue(fixture());
    const first = deferred<ReturnType<typeof response>>();
    mocks.generate.mockImplementationOnce(() => first.promise);
    render(<SocialCampaign15Studio projectId="pause-project" dna={dna} />);
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes pendentes/ }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Parar após a arte atual' }));
    first.resolve(response(1));
    await screen.findByRole('button', { name: /Gerar 14 artes pendentes/ });
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.save).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ draft: expect.objectContaining({
        items: expect.arrayContaining([expect.objectContaining({ generatedAssetId: 'asset-1' })]),
      }) }),
    }));
  });

  it('aguarda a arte em andamento ao reabrir o mesmo projeto sem gerar duplicado', async () => {
    let saved = fixture();
    mocks.load.mockImplementation(async () => ({
      ...saved, items: saved.items.map(item => ({ ...item, imageUrl: item.generatedAssetId ? response(item.index).imageUrl : item.imageUrl })),
    }));
    mocks.save.mockImplementation(async ({ data }) => { saved = data.draft; return { saved: true }; });
    const first = deferred<ReturnType<typeof response>>();
    mocks.generate.mockImplementationOnce(() => first.promise);
    const original = render(<SocialCampaign15Studio projectId="reopen-project" dna={dna} />);
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes pendentes/ }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    original.unmount();
    render(<SocialCampaign15Studio projectId="reopen-project" dna={dna} />);
    expect(screen.getByText('Recuperando campanha salva…')).toBeInTheDocument();
    expect(mocks.load).toHaveBeenCalledTimes(1);
    first.resolve(response(1));
    await screen.findByRole('button', { name: /Gerar 14 artes pendentes/ });
    expect(mocks.load).toHaveBeenCalledTimes(2);
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });

  it('gera 15 artes somente após o salvamento confirmado de cada posição', async () => {
    let saved = fixture();
    mocks.load.mockResolvedValue(saved);
    mocks.save.mockImplementation(async ({ data }) => { saved = data.draft; return { saved: true }; });
    mocks.generate.mockImplementation(async ({ data }) => {
      const index = data.post.index;
      expect(saved.items.filter(item => item.generatedAssetId)).toHaveLength(index - 1);
      return response(index);
    });
    render(<SocialCampaign15Studio projectId="full-batch" dna={dna} />);
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes pendentes/ }));
    await screen.findByText(/15 artes geradas e salvas/);
    expect(mocks.generate).toHaveBeenCalledTimes(15);
    expect(saved.items.filter(item => item.generatedAssetId)).toHaveLength(15);
  });

  it('para antes de cobrar a próxima arte se o primeiro resultado não for salvo', async () => {
    mocks.load.mockResolvedValue(fixture());
    mocks.save.mockImplementation(async ({ data }) => {
      if (data.draft.items.some((item: { generatedAssetId?: string }) => item.generatedAssetId)) throw new Error('storage indisponível');
      return { saved: true };
    });
    mocks.generate.mockImplementation(async () => response(1));
    render(<SocialCampaign15Studio projectId="save-failure" dna={dna} />);
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes pendentes/ }));
    await screen.findByText(/Não foi possível salvar a arte/);
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
});

import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeBrandDNA } from '@/lib/brand-launch/brand-dna';
import { buildEditable15SocialMatrix } from '@/lib/branding/social-campaign-15';
import { resolveBrandingSegmentProfile } from '@/lib/branding/segment-intelligence';
import type { SocialCampaignDraft } from '@/lib/branding/social-campaign-draft';
import { SocialCampaign15Studio } from '@/components/brand-launch/social-campaign-15-studio';

const mocks = vi.hoisted(() => ({
  availableCredits: 30, load: vi.fn(), save: vi.fn(), collections: vi.fn(), generate: vi.fn(), copy: vi.fn(), plan: vi.fn(), download: vi.fn(), zip: vi.fn(),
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
  useBrandingEntitlement: () => ({ entitlement: { availableCredits: mocks.availableCredits, variationCounts: {}, isTrialMode: false }, setEntitlement: vi.fn(), requestAuthorizedDownload: mocks.download }),
}));
vi.mock('@/lib/studio/zip-export', () => ({ downloadZipArchive: mocks.zip }));
vi.mock('@/components/brand-launch/brand-canvas-editor', () => ({ BrandCanvasEditor: (props:any) => <div>
  <p>Canvas original: {props.campaignAssetId} · {String(props.preserveFinishedArtwork)}</p>
  <button type="button" onClick={()=>void props.onSaved('https://example.test/edited.png','canvas-asset')}>Simular salvamento manual</button>
</div> }));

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
  mocks.availableCredits = 30;
  mocks.collections.mockResolvedValue({ collections: [] });
  mocks.save.mockResolvedValue({ saved: true });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('UX de recuperação de campanhas', () => {
  it('makes the campaign photo and visual references available before opening advanced settings, without generation', async () => {
    mocks.load.mockResolvedValue(fixture());
    render(<SocialCampaign15Studio projectId="visual-campaign" dna={dna}/>);
    const photo=await screen.findByLabelText('Foto própria para toda a campanha');
    expect(photo.closest('details')).toBeNull();
    const cards=screen.getAllByTestId(/^social-art-card-/);
    expect(cards).toHaveLength(15);
    expect(screen.getByText('Personalizar campanha, referências e fotos').closest('details')).not.toHaveAttribute('open');
    expect(screen.getAllByText(/Referência · aguardando geração|^Aguardando geração$/)).toHaveLength(15);
    expect(screen.getByRole('button',{name:'Gerar arte 1 (1 crédito)'})).toBeVisible();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it('filters ready, pending and unavailable images without starting generation or hiding cost', async () => {
    const existing=fixture();
    existing.items[0]={...existing.items[0]!,imageUrl:'https://example.test/first.png',generatedAssetId:'first-asset'};
    existing.items[1]={...existing.items[1]!,imageUrl:null,generatedAssetId:'saved-asset'};
    mocks.load.mockResolvedValue(existing);
    render(<SocialCampaign15Studio projectId="filters" dna={dna}/>);
    const ready=await screen.findByRole('button',{name:'Prontas (1)'});
    fireEvent.click(ready);
    expect(ready).toHaveAttribute('aria-pressed','true');
    expect(screen.getAllByTestId(/^social-art-card-/)).toHaveLength(1);
    expect(screen.getByRole('button',{name:/Gerar 13 artes restantes/})).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Pendentes (13)'}));
    expect(screen.getAllByTestId(/^social-art-card-/)).toHaveLength(13);
    fireEvent.click(screen.getByRole('button',{name:'Indisponíveis (1)'}));
    expect(screen.getByText('Imagem salva indisponível')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Todas (15)'}));
    expect(screen.getAllByTestId(/^social-art-card-/)).toHaveLength(15);
    expect(screen.queryByRole('button',{name:'Baixar 15 artes (ZIP)'})).not.toBeInTheDocument();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it('authorizes individual artwork downloads by project and asset before accessing the image', async () => {
    const existing=fixture();
    existing.items[0]={...existing.items[0]!,imageUrl:'https://example.test/first.png',generatedAssetId:'first-asset'};
    mocks.load.mockResolvedValue(existing);
    mocks.download.mockResolvedValue({allowed:false});
    const fetchImage=vi.fn();
    vi.stubGlobal('fetch',fetchImage);
    render(<SocialCampaign15Studio projectId="download-one" dna={dna}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Baixar arte 1'}));
    await waitFor(()=>expect(mocks.download).toHaveBeenCalledWith(expect.objectContaining({projectId:'download-one',assetType:'social_art',assetId:'first-asset'})));
    expect(fetchImage).not.toHaveBeenCalled();
    expect(screen.queryByRole('button',{name:'Baixar arte 2'})).not.toBeInTheDocument();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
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
  it('keeps the original and edited asset IDs when only one finished card is edited in Canvas', async () => {
    const existing=fixture();
    existing.items[0]={...existing.items[0]!,imageUrl:'https://example.test/first.png',generatedAssetId:'first-asset'};
    existing.items[1]={...existing.items[1]!,imageUrl:'https://example.test/second.png',generatedAssetId:'second-asset'};
    mocks.load.mockResolvedValue(existing);
    render(<SocialCampaign15Studio projectId="project-canvas" dna={dna}/>);
    await screen.findByDisplayValue('Campanha recuperada');
    fireEvent.click(screen.getAllByRole('button',{name:'Editar imagem no Canvas'})[0]!);
    expect(screen.getByText('Canvas original: first-asset · true')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Simular salvamento manual'}));
    await waitFor(()=>expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({projectId:'project-canvas',draft:expect.objectContaining({
      items:expect.arrayContaining([expect.objectContaining({id:existing.items[0]!.id,generatedAssetId:'canvas-asset',imageUrl:null,approvalStatus:'pending'}),expect.objectContaining({id:existing.items[1]!.id,generatedAssetId:'second-asset'})]),
      versionHistory:expect.objectContaining({[existing.items[0]!.id]:expect.arrayContaining([expect.objectContaining({assetId:'first-asset'}),expect.objectContaining({assetId:'canvas-asset'})])})
    })})})));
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

  it('shows fifteen specific sushi ideas and automatically applies a chat theme without spending credits', async () => {
    const brief = 'eu tenho um restaurante japones e ai faz 15 postagens pra sushi';
    const japaneseDna = normalizeBrandDNA({}, { name: 'Sora', brief, segment: 'Sushi & Culinária Japonesa', specialty: brief })!;
    const matrix = buildEditable15SocialMatrix({ dna: japaneseDna });
    expect(matrix).toHaveLength(15);
    expect(new Set(matrix.map(item => item.title)).size).toBe(15);
    expect(matrix[0].title).toBe('Uma mesa de sabores');
    expect(matrix[0].referencePreviewUrl).toContain('/sushi/');
    expect(matrix.map(item => item.artText + item.imageSuggestion).join(' ')).not.toMatch(/homus|tabule|pão pita/i);
    mocks.load.mockResolvedValue(null);
    render(<SocialCampaign15Studio projectId="sushi-chat-project" dna={japaneseDna} chatRequest={{ id: 1, text: brief }} />);
    expect(await screen.findByRole('heading', { name: '15 postagens para Sora' })).toBeInTheDocument();
    expect(await screen.findByDisplayValue(brief)).toBeInTheDocument();
    expect(screen.getAllByTestId(/^social-art-card-/)).toHaveLength(15);
    expect(screen.getByText('Personalizar campanha, referências e fotos').closest('details')).not.toHaveAttribute('open');
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.plan).not.toHaveBeenCalled();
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
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes ·/ }));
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
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes ·/ }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Parar após a arte atual' }));
    first.resolve(response(1));
    await screen.findByRole('button', { name: /Gerar 14 artes restantes/ });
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
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes ·/ }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    original.unmount();
    render(<SocialCampaign15Studio projectId="reopen-project" dna={dna} />);
    expect(screen.getByText('Recuperando campanha salva…')).toBeInTheDocument();
    expect(mocks.load).toHaveBeenCalledTimes(1);
    first.resolve(response(1));
    await screen.findByRole('button', { name: /Gerar 14 artes restantes/ });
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
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes ·/ }));
    await screen.findByText(/15 artes geradas e salvas/);
    expect(mocks.generate).toHaveBeenCalledTimes(15);
    expect(mocks.plan).not.toHaveBeenCalled();
    expect(saved.items.filter(item => item.generatedAssetId)).toHaveLength(15);
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '15');
    expect(screen.getAllByTestId(/^social-art-card-/).every(card => card.querySelector('img'))).toBe(true);
  });

  it('mostra o custo, bloqueia o lote sem saldo suficiente e não inicia o planejamento', async () => {
    mocks.availableCredits = 14;
    mocks.load.mockResolvedValue(fixture());
    render(<SocialCampaign15Studio projectId="insufficient-posts" dna={dna} />);
    expect(await screen.findByRole('button', { name: /Gerar 15 artes · 15 créditos/ })).toBeDisabled();
    expect(screen.getByText(/São necessários 15 créditos para concluir. Você tem 14/)).toBeInTheDocument();
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.plan).not.toHaveBeenCalled();
  });

  it('mantém as artes prontas, informa a falha e retoma somente as 14 pendentes', async () => {
    let saved = fixture();
    mocks.load.mockResolvedValue(saved);
    mocks.save.mockImplementation(async ({ data }) => { saved = data.draft; return { saved: true }; });
    mocks.generate.mockImplementationOnce(async () => response(1))
      .mockResolvedValueOnce({ ok: false, error: 'Provedor temporariamente indisponível' })
      .mockImplementation(async ({ data }) => response(data.post.index));
    render(<SocialCampaign15Studio projectId="retry-remaining-posts" dna={dna} />);
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes ·/ }));
    await screen.findByText(/Lote pausado/);
    expect(screen.getByRole('alert')).toHaveTextContent('Provedor temporariamente indisponível');
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '1');
    expect(mocks.generate).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: /Gerar 14 artes restantes/ }));
    await screen.findByText(/14 artes geradas e salvas/);
    expect(mocks.generate.mock.calls.map(([request]) => request.data.post.index)).toEqual([1, 2, ...Array.from({length: 14}, (_, i) => i + 2)]);
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '15');
    expect(saved.items.filter(item => item.generatedAssetId)).toHaveLength(15);
    expect(mocks.plan).not.toHaveBeenCalled();
  });

  it('planeja, gera 15 artes com uma foto comum e uma substituição, salva e autoriza os downloads', async () => {
    let saved = fixture();
    mocks.load.mockResolvedValue(saved);
    mocks.save.mockImplementation(async ({ data }) => { saved = data.draft; return { saved: true }; });
    mocks.plan.mockResolvedValue({
      posts: saved.items.map(({ index, title, subtitle, hook, caption, cta, shortVariation, storyVariation, hashtags, imageSuggestion }) => ({
        index, title, subtitle, artText: "Novo conteúdo " + index, hook, caption, cta, shortVariation, storyVariation, hashtags, imageSuggestion,
      })),
      research: { status: 'unavailable', sources: [] },
    });
    mocks.generate.mockImplementation(async ({ data }) => {
      expect(saved.items.find(item => item.index === data.post.index)?.artText).toBe(data.post.artText);
      expect(data.post.artText).toBe('Novo conteúdo ' + data.post.index);
      return response(data.post.index);
    });
    mocks.download.mockResolvedValue(undefined);

    const { rerender } = render(<SocialCampaign15Studio projectId="photo-campaign" dna={dna} />);
    fireEvent.change(await screen.findByLabelText('Foto própria para toda a campanha'), {
      target: { files: [new File(['shared-photo'], 'shared.png', { type: 'image/png' })] },
    });
    fireEvent.click(screen.getByText('Personalizar campanha, referências e fotos'));
    await screen.findByRole('img', { name: 'Foto da campanha selecionada' });
    fireEvent.click(screen.getAllByTestId(/^social-art-card-/)[1]!.querySelector('summary')!);
    fireEvent.change(screen.getByLabelText('Foto própria para arte 2'), {
      target: { files: [new File(['individual-photo'], 'individual.png', { type: 'image/png' })] },
    });
    await screen.findByRole('img', { name: 'Foto própria selecionada' });
    fireEvent.click(screen.getByRole('button', { name: /Revisar ideias com IA/ }));
    await screen.findByText(/Planejamento de 15 conteúdos concluído/);
    fireEvent.click(screen.getByRole('button', { name: /Gerar 15 artes ·/ }));
    await screen.findByText(/15 artes geradas e salvas/, {}, { timeout: 10000 });
    expect(mocks.plan).toHaveBeenCalledTimes(1);
    expect(mocks.generate).toHaveBeenCalledTimes(15);
    const requests = mocks.generate.mock.calls.map(([request]) => request.data);
    expect(requests.map(request => request.post.index)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(requests.every(request => request.projectId === 'photo-campaign' && request.expectedDnaVersion === dna.version)).toBe(true);
    const shared = 'data:image/png;base64,' + btoa('shared-photo');
    const individual = 'data:image/png;base64,' + btoa('individual-photo');
    expect(requests.map(request => request.clientReferenceImageDataUrl)).toEqual(Array.from({ length: 15 }, (_, i) => i === 1 ? individual : shared));
    expect(saved.items.filter(item => item.generatedAssetId)).toHaveLength(15);
    expect(JSON.stringify(saved)).not.toContain(shared);
    expect(JSON.stringify(saved)).not.toContain(individual);

    fireEvent.click(screen.getByText('Exportar planejamento'));
    fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    fireEvent.click(screen.getByRole('button', { name: 'Exportar JSON' }));
    expect(mocks.download).toHaveBeenCalledTimes(2);
    expect(mocks.download).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'photo-campaign', filename: expect.stringMatching(/\.csv$/), onAuthorized: expect.any(Function) }));
    expect(mocks.download).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'photo-campaign', filename: expect.stringMatching(/\.json$/), onAuthorized: expect.any(Function) }));

    const imageBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const fetchImage = vi.fn(async () => ({ ok: true, arrayBuffer: async () => imageBytes.buffer }));
    vi.stubGlobal('fetch', fetchImage);
    fireEvent.click(screen.getByRole('button', { name: 'Baixar 15 artes (ZIP)' }));
    expect(fetchImage).not.toHaveBeenCalled();
    expect(mocks.zip).not.toHaveBeenCalled();
    const authorization = mocks.download.mock.lastCall?.[0];
    expect(authorization).toEqual(expect.objectContaining({ projectId: 'photo-campaign', filename: expect.stringMatching(/\.zip$/) }));
    await authorization.onAuthorized();
    await waitFor(() => expect(mocks.zip).toHaveBeenCalledTimes(1));
    expect(fetchImage).toHaveBeenCalledTimes(15);
    const [entries] = mocks.zip.mock.lastCall!;
    expect(entries.map((entry: { filename: string }) => entry.filename)).toEqual([
      ...Array.from({ length: 15 }, (_, i) => 'artes/post-' + String(i + 1).padStart(2, '0') + '.png'),
      'calendario-e-legendas.csv',
    ]);

    mocks.load.mockResolvedValue(fixture());
    rerender(<SocialCampaign15Studio projectId="another-brand" dna={dna} />);
    await screen.findByLabelText('Foto própria para toda a campanha');
    expect(screen.queryByRole('img', { name: 'Foto da campanha selecionada' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Foto própria selecionada' })).not.toBeInTheDocument();
  }, 15000);

  it('para antes de cobrar a próxima arte se o primeiro resultado não for salvo', async () => {
    mocks.load.mockResolvedValue(fixture());
    mocks.save.mockImplementation(async ({ data }) => {
      if (data.draft.items.some((item: { generatedAssetId?: string }) => item.generatedAssetId)) throw new Error('storage indisponível');
      return { saved: true };
    });
    mocks.generate.mockImplementation(async () => response(1));
    render(<SocialCampaign15Studio projectId="save-failure" dna={dna} />);
    fireEvent.click(await screen.findByRole('button', { name: /Gerar 15 artes ·/ }));
    await screen.findByText(/Não foi possível salvar a arte/);
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
});

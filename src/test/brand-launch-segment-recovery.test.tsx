import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import { clearBrandEntryResume } from '@/lib/brand-launch/entry-intent';
import { BRANDING_SEGMENT_PROFILES } from '@/lib/branding/segment-intelligence';

const calls = vi.hoisted(() => ({ create: vi.fn(), execute: vi.fn(), domains: vi.fn(), approve: vi.fn(), refine: vi.fn(), get: vi.fn(), list: vi.fn(), lookup: vi.fn(), research: vi.fn(), launch: vi.fn(), dna: vi.fn(), identity: vi.fn(), media: vi.fn(), digital: vi.fn(), artworks: vi.fn(), retryArtwork: vi.fn(), refreshArtwork: vi.fn(), logo: vi.fn(), mockups: vi.fn(), website: vi.fn(), unused: vi.fn() }));
vi.mock('@/lib/templates/site-chat-edit.functions',()=>({proposeSiteTextEdits:vi.fn()}));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/branding/admin-branding-catalog.functions', () => ({ listPublishedBrandingCatalogFn: async () => [] }));
vi.mock('@/lib/chat/brand-lookup.functions', () => ({ runStandaloneBrandLookup: calls.lookup }));
vi.mock('@/lib/chat/general-assistant.functions', () => ({ runGeneralChatAssistant: calls.research }));
vi.mock('@/components/space/chat-message-renderer', () => ({ ChatMessageBody: ({ text }: { text: string }) => <p>{text}</p> }));
vi.mock('@/lib/brand-launch/brand-launch.functions', () => ({
  createBrandRunFn: calls.create, executeBrandRunFn: calls.execute, getBrandRunFn: calls.get, listBrandProjectsFn: calls.list,
  analyzeBrandConflictsFn: calls.unused, applyBrandToMockupBoardFn: calls.unused, approveNameFn: calls.approve,
  checkNameDomainsFn: calls.domains, editWebsiteChatFn: calls.unused, generateBrandDigitalArtFn: calls.digital,
  generateBrandDnaFn: calls.dna, generateMockupsFn: calls.mockups, generateLogoProposalsFn: calls.logo,
  generateVisualIdentityFn: calls.identity, generateWebsiteFn: calls.website, launchDirectBrandNameFn: calls.launch,
  publishWebsiteFn: calls.unused, regenerateMockupFn: calls.unused, regenerateNamesFn: calls.refine,
  updateWebsiteFn: calls.unused,
}));
vi.mock('@/components/brand-launch/branding-entitlement-bar', () => ({
  useBrandingEntitlement: () => ({ entitlement: null, setEntitlement: calls.unused, requestAuthorizedDownload: calls.unused }),
}));
vi.mock('@/lib/branding/brand-project-media.functions', () => ({ loadBrandProjectMediaFn: calls.media, uploadBrandProjectMediaFn: calls.unused }));
vi.mock('@/lib/branding/brand-artwork-history.functions', () => ({ listBrandArtworksFn: calls.artworks, retrySaveBrandArtworkFn: calls.retryArtwork, refreshBrandArtworkFn: calls.refreshArtwork }));
vi.mock('@/components/brand-launch/brand-launch-workspace', () => ({ BrandLaunchWorkspace: () => null }));
vi.mock('@/components/brand-launch/brand-canvas-editor', () => ({ BrandCanvasEditor: () => null }));
vi.mock('@/components/brand-launch/logo-studio-panel', () => ({ LogoStudioPanel: () => null }));
vi.mock('@/components/brand-launch/brand-segment-templates', () => ({ BrandSegmentTemplatesSection: () => null }));
vi.mock('@/components/brand-launch/social-campaign-15-studio', () => ({ SocialCampaign15Studio: ({ brandLogoUrl }: { brandLogoUrl?: string }) => <section aria-label="Editor de campanha de 15 postagens" data-brand-logo={brandLogoUrl} /> }));
vi.mock('@/components/brand-launch/brand-influencer-panel', () => ({ BrandInfluencerPanel: () => null }));
vi.mock('@/components/brand-launch/graphic-materials-3d-showcase', () => ({ GraphicMaterials3DShowcase: () => <section aria-label="Galeria de mockups" />, LogoReferencesShowcase: () => <section aria-label="Galeria de logos" /> }));
vi.mock('@/components/brand-launch/publish-site-modal', () => ({ PublishSiteModal: () => null }));
vi.mock('@/components/brand-launch/trademark-tab', () => ({ riskBadgeClass: () => '', riskText: () => 'Não consultado' }));
vi.mock('@/components/brand-launch/inpi-status-modal', () => ({
  InpiStatusModal: () => null, InpiRiskHelpButton: () => null,
  formatInpiBaseVersionForUser: () => 'Não consultado', formatInpiSourceForUser: () => 'INPI',
}));

import { BrandLaunchChatFlow } from '@/components/brand-launch/brand-launch-chat-flow';

function startStarter(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
  fireEvent.click(screen.getByRole('button', { name: 'Gerar nomes para minha marca' }));
}

function snapshot(status = 'awaiting_approval', names = [{ id: 'name-1', name: 'Flor do Vale', rationale: 'Nome de teste' }], error?: string) {
  return {
    run: { id: 'run-1', projectId: 'project-1', status, steps: error ? [{ key: 'names', status: 'failed', error }] : [], brief: brandBriefSchema.parse({ brief: 'Cafeteria artesanal moderna' }), error },
    project: null, names, trademarkReports: [], brandDna: null, visualIdentity: null,
    mockups: [], website: null, inpiStatus: { loaded: false },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  calls.create.mockResolvedValue({ runId: 'run-1', projectId: 'project-1' });
  calls.execute.mockResolvedValue({ ok: true });
  calls.get.mockResolvedValue(snapshot());
  calls.list.mockResolvedValue({ items: [] });
  calls.media.mockResolvedValue({});
  calls.artworks.mockResolvedValue({ items: [], nextOffset: null });
  calls.lookup.mockResolvedValue({ reply: 'Consulta preliminar simulada' });
});
afterEach(cleanup);

describe('Brand Studio segment selection and recovery', () => {
  it('updates the contextual composer when choosing another tool without any creation', async () => {
    const onComposerContextChange = vi.fn();
    render(<BrandLaunchChatFlow embedded requestedTool="logo" onComposerContextChange={onComposerContextChange} />);
    expect(onComposerContextChange).toHaveBeenLastCalledWith(expect.objectContaining({ label: 'Logo', placeholder: expect.stringContaining('logo') }));
    const tool = await screen.findByRole('combobox', { name: 'Ferramenta de criação' });
    fireEvent.change(tool, { target: { value: 'posts' } });
    expect(onComposerContextChange).toHaveBeenLastCalledWith(expect.objectContaining({ label: '15 postagens', placeholder: expect.stringContaining('15 postagens de sushi') }));
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.launch).not.toHaveBeenCalled();
  });

  it('exposes creation tools with an accessible selected state without starting generation', async () => {
    render(<BrandLaunchChatFlow embedded />);
    const tool = await screen.findByRole('combobox', { name: 'Ferramenta de criação' });
    expect(tool).toHaveValue('complete');
    expect(within(tool).queryByRole('option', { name: 'UGC' })).not.toBeInTheDocument();
    fireEvent.change(tool, { target: { value: 'logo' } });
    expect(tool).toHaveValue('logo');
    fireEvent.change(screen.getByLabelText('Nome da marca'), { target: { value: 'Café Nômade' } });
    fireEvent.change(tool, { target: { value: 'website' } });
    expect(tool).toHaveValue('website');
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('Café Nômade');
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.logo).not.toHaveBeenCalled();
    expect(calls.website).not.toHaveBeenCalled();
  });

  it('requests login before creating a visitor project and restores the direct briefing after authentication', async () => {
    const requireAuth = vi.fn();
    const { unmount } = render(<BrandLaunchChatFlow embedded requestedTool="posts" onRequireAuth={requireAuth} />);
    fireEvent.change(screen.getByLabelText('Nome da marca'), { target: { value: 'Cedro' } });
    fireEvent.change(screen.getByLabelText('Segmento ou especialidade'), { target: { value: 'Restaurante árabe artesanal' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar · 15 postagens' }));
    expect(requireAuth).toHaveBeenCalledWith({ name: 'Cedro', segment: 'Restaurante árabe artesanal', purpose: 'posts' });
    expect(calls.launch).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const brief = requireAuth.mock.lastCall?.[0];
    unmount();
    calls.launch.mockResolvedValue({ runId: 'run-1', projectId: 'project-1', brandName: 'Cedro' });
    calls.dna.mockResolvedValue({ ok: true });
    render(<BrandLaunchChatFlow embedded ownerId="qa-user" requestedTool="posts" initialDirectBrief={brief} onRequireAuth={requireAuth} />);
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('Cedro');
    expect(screen.getByLabelText('Segmento ou especialidade')).toHaveValue('Restaurante árabe artesanal');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar · 15 postagens' }));
    await waitFor(() => expect(calls.launch).toHaveBeenCalledWith({ data: { brandName: 'Cedro', segment: 'Restaurante árabe artesanal', logoOnly: false, purpose: 'posts', deferChecks: true } }));
    expect(requireAuth).toHaveBeenCalledTimes(1);
  });

  it('opens a restaurant briefing without creating a project and saves the Arabic niche and real differential', async () => {
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Restaurantes e gastronomia/ }));
    expect(calls.create).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Sushi / japonesa' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Árabe / libanesa' }));
    expect(screen.getByRole('button', { name: 'Árabe / libanesa' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Adicionar detalhes/ }));
    fireEvent.click(screen.getByRole('button', { name: /Informar diferencial e público/ }));
    fireEvent.change(screen.getByLabelText(/O que torna seu negócio diferente/), { target: { value: 'Receitas da família há três gerações' } });
    fireEvent.change(screen.getByLabelText(/Quem é seu cliente/), { target: { value: 'Famílias e casais' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gerar nomes para minha marca' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      segment: 'Restaurantes árabes', specialty: 'Árabe / libanesa', differential: 'Receitas da família há três gerações', audience: 'Famílias e casais',
    }) });
  });

  it('lets every selected category use an arbitrary niche and retains it through a failed request', async () => {
    calls.create.mockRejectedValueOnce(new Error('Falha temporária'));
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Todos os segmentos/ }));
    fireEvent.change(screen.getByLabelText('Escolher segmento do catálogo'), { target: { value: 'saas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Outra especialidade' }));
    fireEvent.change(screen.getByLabelText('Qual é a sua especialidade?'), { target: { value: 'Software para gestão de restaurantes árabes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gerar nomes para minha marca' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha temporária');
    expect(screen.getByLabelText('Qual é a sua especialidade?')).toHaveValue('Software para gestão de restaurantes árabes');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ segment: 'SaaS', specialty: 'Software para gestão de restaurantes árabes' }) });
  });

  it('removes the Pix sales promise and sends the explicit starter category before showing generated names', async () => {
    render(<BrandLaunchChatFlow embedded />);
    expect(screen.getByRole('heading', { name: 'Você já tem o nome da marca?' })).toBeInTheDocument();
    expect(screen.queryByText(/primeira venda no Pix/i)).not.toBeInTheDocument();
    startStarter(/Moda e fitness/);
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledWith({ data: expect.objectContaining({ segment: BRANDING_SEGMENT_PROFILES['moda-fitness'].label, suggestionCount: 10 }) });
    expect(calls.execute).toHaveBeenCalledWith({ data: { id: 'run-1', namingOnly: true } });
    expect(calls.get).toHaveBeenCalledTimes(1);
    expect(calls.execute.mock.invocationCallOrder[0]).toBeLessThan(calls.get.mock.invocationCallOrder[0]);
  });

  it('keeps the selected catalog category and exposes an error if project creation fails', async () => {
    calls.create.mockRejectedValueOnce(new Error('Conexão indisponível'));
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Todos os segmentos/ }));
    fireEvent.change(screen.getByLabelText('Escolher segmento do catálogo'), { target: { value: 'pet' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar detalhes/ }));
    fireEvent.change(screen.getByLabelText('Descreva seu negócio'), { target: { value: 'Loja especializada em acessórios e cuidados' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gerar nomes para minha marca' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Conexão indisponível');
    expect(screen.getByRole('group', {name:'Segmento escolhido'})).toHaveTextContent(BRANDING_SEGMENT_PROFILES.pet.label);
    expect(screen.getByLabelText('Descreva seu negócio')).toHaveValue('Loja especializada em acessórios e cuidados');
    expect(calls.execute).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ segment: BRANDING_SEGMENT_PROFILES.pet.label }) });
  });

  it('retries the same project when execution fails without creating a second project', async () => {
    calls.execute.mockRejectedValueOnce(new Error('Falha temporária na geração'));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Cafeterias e alimentação/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha temporária');
    fireEvent.click(screen.getByRole('button', { name: 'Retomar criação' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.execute).toHaveBeenCalledTimes(2);
    expect(calls.execute).toHaveBeenLastCalledWith({ data: { id: 'run-1', namingOnly: true } });
  });

  it('resumes the same run when the user taps the same starter card again', async () => {
    calls.execute.mockRejectedValueOnce(new Error('Falha temporária'));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Cafeterias e alimentação/);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar aos segmentos' }));
    startStarter(/Cafeterias e alimentação/);
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.execute).toHaveBeenCalledTimes(2);
  });

  it('displays stored pipeline failures instead of silently showing an empty project', async () => {
    calls.get.mockResolvedValueOnce(snapshot('failed', [], 'Falha na etapa de naming'));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Tecnologia e software/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha na etapa de naming');
    fireEvent.click(screen.getByRole('button', { name: 'Retomar criação' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
  });

  it('only reloads the existing result when naming finished but the snapshot failed', async () => {
    calls.get.mockRejectedValueOnce(new Error('Não foi possível carregar'));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Saúde e clínicas/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar');
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar projeto' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.execute).toHaveBeenCalledTimes(1);
    expect(calls.get).toHaveBeenCalledTimes(2);
  });

  it('blocks repeated selection while creation is pending', async () => {
    let finish!: (value: { runId: string; projectId: string }) => void;
    calls.create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Beleza e cosméticos/ }));
    const button = screen.getByRole('button', { name: 'Gerar nomes para minha marca' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(calls.create).toHaveBeenCalledTimes(1));
    finish({ runId: 'run-1', projectId: 'project-1' });
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
  });
});

describe('brand chat command orchestration', () => {
  it('asks for the name, then checks domain and INPI together without starting naming', async () => {
    const props = { embedded: true, influencerEnabled: true };
    const { rerender } = render(<BrandLaunchChatFlow {...props} externalPrompt={{ id: 1, text: 'analisa essa marca se tem domibio, inpi enfim' }} />);
    expect(await screen.findByText('Qual é o nome exato da marca que deseja consultar?')).toBeInTheDocument();
    expect(calls.lookup).not.toHaveBeenCalled();
    rerender(<BrandLaunchChatFlow {...props} externalPrompt={{ id: 2, text: 'Cedral' }} />);
    await waitFor(() => expect(calls.lookup).toHaveBeenCalledWith({ data: { kind: 'both', target: 'Cedral', domainTarget: undefined } }));
    expect(await screen.findByText('Consulta preliminar simulada')).toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.execute).not.toHaveBeenCalled();
  });
  it('preserves requested follow-up actions and only researches after confirmation', async () => {
    calls.research.mockResolvedValue({ ok: true, reply: 'Pesquisa com fontes simuladas', usedWebSearch: true, sources: [{ title: 'Fonte', url: 'https://example.com' }] });
    render(<BrandLaunchChatFlow embedded influencerEnabled externalPrompt={{ id: 1, text: 'Analise a marca Cedral, verifique domínio, INPI e concorrentes e crie uma infleuncer' }} />);
    await waitFor(() => expect(calls.lookup).toHaveBeenCalledWith({ data: { kind: 'both', target: 'Cedral', domainTarget: undefined } }));
    const research = await screen.findByRole('button', { name: 'Pesquisar concorrentes (confirmar)' });
    expect(within(screen.getByLabelText('Assistente da marca')).getByRole('button', { name: 'UGC' })).toBeInTheDocument();
    expect(calls.research).not.toHaveBeenCalled();
    fireEvent.click(research);
    await waitFor(() => expect(calls.research).toHaveBeenCalledWith({ data: expect.objectContaining({ webSearch: true, message: expect.stringContaining('Cedral') }) }));
    expect(await screen.findByText('Pesquisa com fontes simuladas')).toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.execute).not.toHaveBeenCalled();
    expect(calls.unused).not.toHaveBeenCalled();
  });
  it('prepares a typed restaurant briefing without automatically creating a run', async () => {
    render(<BrandLaunchChatFlow embedded externalPrompt={{ id: 1, text: 'Quero criar uma marca de restaurante japonês de sushi' }} />);
    expect(await screen.findByText('Quero criar uma marca de restaurante japonês de sushi', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('group', {name:'Segmento escolhido'})).toHaveTextContent(BRANDING_SEGMENT_PROFILES.sushi.label);
    expect(screen.queryByRole('textbox', { name: 'Descreva seu negócio' })).not.toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.execute).not.toHaveBeenCalled();
  });
  it('uses the approved brand for a context-dependent lookup and keeps it open', async () => {
    const name = { id: 'name-1', name: 'Flor do Vale', rationale: 'Nome de teste', approved: true };
    const project = { id: 'project-1', title: 'Cafeteria de teste' };
    const result = { ...snapshot('awaiting_approval', [name]), project };
    calls.get.mockResolvedValue(result);
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: name.name }] });
    const { rerender } = render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(await screen.findByRole('button', { name: /Marcas \(1\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Flor do Vale/ }));
    await waitFor(() => expect(calls.get).toHaveBeenCalledWith({ data: { id: 'run-1' } }));
    expect(await screen.findByText('Flor do Vale', { exact: true })).toBeInTheDocument();
    rerender(<BrandLaunchChatFlow embedded externalPrompt={{ id: 1, text: 'analisa essa marca se tem domibio, inpi enfim' }} />);
    await waitFor(() => expect(calls.lookup).toHaveBeenCalledWith({ data: { kind: 'both', target: 'Flor do Vale', domainTarget: undefined } }));
    expect(await screen.findByText('Consulta preliminar simulada')).toBeInTheDocument();
    expect(screen.getByText('Flor do Vale', { exact: true })).toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.execute).not.toHaveBeenCalled();
  });
  it('opens a creative task from a typo without executing generation', async () => {
    render(<BrandLaunchChatFlow embedded influencerEnabled externalPrompt={{ id: 1, text: 'crie uma infleuncer' }} />);
    expect(await screen.findByRole('combobox', { name: 'Ferramenta de criação' })).toHaveValue('influencer');
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.execute).not.toHaveBeenCalled();
    expect(calls.unused).not.toHaveBeenCalled();
  });
});


describe('Auditoria de nova marca sem geração paga', () => {
  it.each(['Crie uma nova marca', 'Quero criar uma marca completa', 'Nova marca', 'Me dê 8 nomes'])('asks for a real business rather than generating from a bare command: %s', async (text) => {
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="complete" externalPrompt={{ id: 1, text }} />);
    expect(await screen.findByRole('button', { name: /Restaurantes e gastronomia/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gerar nomes para minha marca' })).not.toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    rerender(<BrandLaunchChatFlow embedded requestedTool="complete" externalPrompt={{ id: 2, text: 'Restaurante japonês especialista em sushi' }} />);
    expect(await screen.findByRole('group', { name: 'Segmento escolhido' })).toHaveTextContent(BRANDING_SEGMENT_PROFILES.sushi.label);
    expect(screen.getByRole('button', { name: 'Gerar nomes para minha marca' })).toBeEnabled();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.execute).not.toHaveBeenCalled();
  });

  it('starts an empty new brand without returning to the old saved project after reload', async () => {
    const old = { id: 'name-1', name: 'Karam', rationale: 'Nome anterior', approved: true };
    const result = { ...snapshot('awaiting_approval', [old]), project: { id: 'project-1', title: 'Restaurante árabe' } };
    localStorage.setItem('clauthor:brand:last:owner-a', JSON.stringify({ id: 'run-1', category: 'marca', purpose: 'complete', routeTool: 'complete' }));
    calls.get.mockResolvedValue(result);
    const { rerender, unmount } = render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    expect(await screen.findByText('Karam', { exact: true })).toBeInTheDocument();
    rerender(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" externalPrompt={{ id: 1, text: 'Crie uma nova marca' }} />);
    expect(await screen.findByRole('button', { name: /Restaurantes e gastronomia/ })).toBeInTheDocument();
    expect(localStorage.getItem('clauthor:brand:last:owner-a')).toBeNull();
    expect(screen.queryByText('Karam', { exact: true })).not.toBeInTheDocument();
    unmount();
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    expect(await screen.findByRole('button', { name: /Restaurantes e gastronomia/ })).toBeInTheDocument();
    expect(calls.get).toHaveBeenCalledTimes(1);
    expect(calls.create).not.toHaveBeenCalled();
  });

  it('the explicit new action clears only the current account resume pointer, not another account', () => {
    localStorage.setItem('clauthor:brand:last:owner-a', 'previous-a');
    localStorage.setItem('clauthor:brand:start:v1:owner-a', 'draft-a');
    localStorage.setItem('clauthor:brand:last:owner-b', 'previous-b');
    clearBrandEntryResume('owner-a');
    expect(localStorage.getItem('clauthor:brand:last:owner-a')).toBeNull();
    expect(localStorage.getItem('clauthor:brand:start:v1:owner-a')).toBeNull();
    expect(localStorage.getItem('clauthor:brand:last:owner-b')).toBe('previous-b');
    expect(calls.create).not.toHaveBeenCalled();
  });

  it('starts a new brand from the existing project button without deleting the saved project', async () => {
    const old = { id: 'name-1', name: 'Karam', rationale: 'Nome anterior', approved: true };
    const result = { ...snapshot('awaiting_approval', [old]), project: { id: 'project-1', title: 'Restaurante árabe' } };
    localStorage.setItem('clauthor:brand:last:owner-a', JSON.stringify({ id: 'run-1', category: 'marca', purpose: 'complete', routeTool: 'complete' }));
    calls.get.mockResolvedValue(result);
    calls.list.mockResolvedValue({ items: [{ project: result.project, run: result.run, approvedName: old.name }] });
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova marca' }));
    expect(await screen.findByRole('button', { name: /Restaurantes e gastronomia/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Marcas \(1\)/ })).toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
  });

  it('lets a customer in the known-name mode answer only their name and business through chat', async () => {
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="complete" />);
    fireEvent.click(screen.getByRole('button', { name: 'Já tenho o nome' }));
    rerender(<BrandLaunchChatFlow embedded requestedTool="complete" externalPrompt={{ id: 1, text: 'Kaori' }} />);
    await waitFor(() => expect(screen.getByLabelText('Nome da marca')).toHaveValue('Kaori'));
    expect(screen.getByRole('button', { name: 'Criar marca completa' })).toBeDisabled();
    rerender(<BrandLaunchChatFlow embedded requestedTool="complete" externalPrompt={{ id: 2, text: 'Restaurante japonês' }} />);
    await waitFor(() => expect(screen.getByLabelText('Segmento ou especialidade')).toHaveValue('Restaurante japonês'));
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('Kaori');
    expect(calls.launch).not.toHaveBeenCalled();
  });

  it('uses the explicit brand name, asks for segment, and keeps the name when answered in the chat', async () => {
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="posts" externalPrompt={{ id: 1, text: 'Crie uma nova marca chamada Kaori' }} />);
    expect(await screen.findByLabelText('Nome da marca')).toHaveValue('Kaori');
    expect(screen.getByRole('button', { name: 'Criar marca completa' })).toBeDisabled();
    // The URL can finish updating after the chat intent; do not reset the known-name mode.
    rerender(<BrandLaunchChatFlow embedded requestedTool="complete" externalPrompt={{ id: 2, text: 'Restaurante japonês de sushi' }} />);
    await waitFor(() => expect(screen.getByLabelText('Segmento ou especialidade')).toHaveValue('Restaurante japonês de sushi'));
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('Kaori');
    expect(screen.getByRole('button', { name: 'Criar marca completa' })).toBeEnabled();
    expect(calls.launch).not.toHaveBeenCalled();
  });

  it('keeps an already-created direct project when snapshot retrieval fails', async () => {
    const name = { id: 'name-1', name: 'Kaori', rationale: 'Nome informado', approved: true };
    const result = { ...snapshot('awaiting_approval', [name]), project: { id: 'project-1', title: 'Restaurante japonês' } };
    calls.launch.mockResolvedValue({ runId: 'run-1', projectId: 'project-1', brandName: 'Kaori' });
    calls.get.mockRejectedValueOnce(new Error('Conexão interrompida')).mockResolvedValue(result);
    render(<BrandLaunchChatFlow embedded requestedTool="complete" initialDirectBrief={{ name: 'Kaori', segment: 'Sushi', purpose: 'complete' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Criar marca completa' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Recuperar projeto' }));
    expect(await screen.findByRole('button', { name: 'Continuar identidade da marca' })).toBeInTheDocument();
    expect(calls.launch).toHaveBeenCalledTimes(1);
    expect(calls.dna).not.toHaveBeenCalled();
  });

  it('resumes missing identity without generating the already saved brand DNA twice', async () => {
    const name = { id: 'name-1', name: 'Kaori', rationale: 'Nome informado', approved: true };
    const result = { ...snapshot('awaiting_approval', [name]), project: { id: 'project-1', title: 'Restaurante japonês' },
      brandDna: { name: 'Kaori', segment: 'Sushi', colorPalette: [] } };
    calls.get.mockResolvedValue(result);
    calls.identity.mockRejectedValueOnce(new Error('Identidade temporariamente indisponível'));
    localStorage.setItem('clauthor:brand:last:owner-a', JSON.stringify({ id: 'run-1', category: 'marca', purpose: 'complete', routeTool: 'complete' }));
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar identidade da marca' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Identidade temporariamente indisponível');
    expect(calls.dna).not.toHaveBeenCalled();
    expect(calls.identity).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Continuar identidade da marca' })).toBeEnabled();
    expect(calls.launch).not.toHaveBeenCalled();
  });
});

describe('15-post shortcut journey', () => {
  const approvedName = { id: 'name-1', name: 'Sushi da Vila', rationale: 'Nome informado', approved: true };
  const project = { id: 'project-1', title: 'Restaurante japonês' };
  function preparedSnapshot() {
    return { ...snapshot('awaiting_approval', [approvedName]), project,
      brandDna: { name: approvedName.name, segment: 'Sushi', colorPalette: [] } };
  }
  it('shows only post references on direct entry and keeps full-brand references on complete entry', async () => {
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="posts" />);
    expect(screen.getByRole('heading', { name: '15 postagens' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Referências de postagens' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver galeria de postagens' })).toHaveAttribute('href', '/posts');
    expect(screen.queryByRole('region', { name: 'Galeria de mockups' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Galeria de logos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Criar nome' })).not.toBeInTheDocument();
    rerender(<BrandLaunchChatFlow embedded requestedTool="complete" />);
    expect(screen.queryByRole('region', { name: 'Galeria de mockups' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver referências de marcas e logos' }));
    expect(await screen.findByRole('region', { name: 'Galeria de mockups' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Galeria de logos' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Referências de postagens' })).not.toBeInTheDocument();
  });

  it('retains the posts tool when the customer describes an Arabic restaurant in the chat', async () => {
    render(<BrandLaunchChatFlow embedded requestedTool="posts" externalPrompt={{ id: 1, text: 'Restaurante árabe especializado em comida libanesa' }} />);
    expect(await screen.findByLabelText('Segmento ou especialidade')).toHaveValue('Restaurante árabe especializado em comida libanesa');
    expect(screen.getByRole('heading', { name: '15 postagens' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Galeria de logos' })).not.toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.launch).not.toHaveBeenCalled();
  });

  it('prepares a Japanese campaign from a natural-language chat request without launching a brand', async () => {
    const text = 'eu tenho um restaurante japones e ai faz 15 postagens pra sushi';
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="posts" externalPrompt={{ id: 1, text }} />);
    expect(await screen.findByLabelText('Segmento ou especialidade')).toHaveValue(text);
    expect(screen.getByText(/Segmento identificado: Sushi/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Continuar · 15 postagens' })).toBeDisabled();
    rerender(<BrandLaunchChatFlow embedded requestedTool="posts" externalPrompt={{ id: 2, text: 'Sora Sushi' }} />);
    await waitFor(() => expect(screen.getByLabelText('Nome da marca')).toHaveValue('Sora Sushi'));
    expect(screen.getByLabelText('Segmento ou especialidade')).toHaveValue(text);
    expect(screen.getByRole('button', { name: 'Continuar · 15 postagens' })).toBeEnabled();
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.dna).not.toHaveBeenCalled();
  });

  it.each([
    'eu tenho um restaurante japones e ai faz 15 postagens pra sushi',
    'Tenho um restaurante japonês',
  ])('does not put a Japanese request into an existing Arabic brand: %s', async (text) => {
    const approved = { id: 'name-1', name: 'Karam', rationale: 'Nome aprovado', approved: true };
    const project = { id: 'project-1', title: 'Restaurante árabe' };
    const result = { ...snapshot('awaiting_approval', [approved]), project,
      brandDna: { name: 'Karam', segment: 'Restaurante árabe', colorPalette: [] } };
    calls.get.mockResolvedValue(result);
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approved.name }] });
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="posts" />);
    fireEvent.click(await screen.findByRole('button', { name: /Marcas \(1\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Karam/ }));
    expect(await screen.findByRole('region', { name: 'Editor de campanha de 15 postagens' })).toBeInTheDocument();
    rerender(<BrandLaunchChatFlow embedded requestedTool="posts" externalPrompt={{ id: 9, text }} />);
    expect(await screen.findByLabelText('Segmento ou especialidade')).toHaveValue(text);
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('');
    expect(screen.queryByRole('region', { name: 'Editor de campanha de 15 postagens' })).not.toBeInTheDocument();
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.dna).not.toHaveBeenCalled();
  });

  it('goes from the shortcut to an actual social campaign after a name and niche, without generating logos, mockups or a site', async () => {
    calls.launch.mockResolvedValue({ runId: 'run-1', projectId: 'project-1', brandName: approvedName.name });
    calls.get.mockResolvedValue(preparedSnapshot());
    calls.dna.mockResolvedValue({ ok: true });
    render(<BrandLaunchChatFlow embedded requestedTool="posts" />);
    fireEvent.change(screen.getByLabelText('Nome da marca'), { target: { value: approvedName.name } });
    expect(screen.getByRole('button', { name: 'Continuar · 15 postagens' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Segmento ou especialidade'), { target: { value: 'Sushi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar · 15 postagens' }));
    expect(await screen.findByRole('region', { name: 'Editor de campanha de 15 postagens' })).toBeInTheDocument();
    expect(calls.launch).toHaveBeenCalledWith({ data: { brandName: approvedName.name, segment: 'Sushi', purpose: 'posts', logoOnly: false, deferChecks: true } });
    expect(calls.dna).toHaveBeenCalledTimes(1);
    expect(calls.identity).not.toHaveBeenCalled();
    expect(calls.logo).not.toHaveBeenCalled();
    expect(calls.mockups).not.toHaveBeenCalled();
    expect(calls.website).not.toHaveBeenCalled();
  });

  it('opens a saved brand directly into the posts editor and never relaunches it', async () => {
    const result = preparedSnapshot();
    calls.get.mockResolvedValue(result);
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approvedName.name }] });
    render(<BrandLaunchChatFlow embedded requestedTool="posts" />);
    fireEvent.click(await screen.findByRole('button', { name: /Marcas \(1\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sushi da Vila/ }));
    expect(await screen.findByRole('region', { name: 'Editor de campanha de 15 postagens' })).toBeInTheDocument();
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.identity).not.toHaveBeenCalled();
    expect(calls.logo).not.toHaveBeenCalled();
  });
});


describe('quick naming progressive disclosure', () => {
  it('creates a Mexican restaurant name with three clicks and no extra briefing', async () => {
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Restaurantes e gastronomia/ }));
    expect(screen.getByRole('heading', { name: 'Criar nomes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Restaurantes e gastronomia/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Galeria de mockups' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Descreva seu negócio')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Quem é seu cliente/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Qual é a sua especialidade?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Indiana' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mexicana' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mexicana' }));
    expect(screen.getByRole('button', { name: 'Mexicana' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Gerar nomes para minha marca' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.create).toHaveBeenCalledWith({ data: expect.objectContaining({ segment: BRANDING_SEGMENT_PROFILES['restaurante-mexicano'].label, specialty: 'Mexicana' }) });
  });
  it('keeps more cuisines and optional data available without opening them by default', () => {
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Restaurantes e gastronomia/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Mais opções' }));
    expect(screen.getByRole('button', { name: 'Indiana' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Indiana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Menos opções' }));
    expect(screen.getByRole('button', { name: 'Indiana' })).toHaveAttribute('aria-pressed','true');
    fireEvent.click(screen.getByRole('button', { name: /Adicionar detalhes/ }));
    fireEvent.change(screen.getByLabelText('Descreva seu negócio'), { target: { value: 'Receita de família para todas as idades' } });
    fireEvent.click(screen.getByRole('button', { name: /Editar detalhes do negócio/ }));
    expect(screen.queryByLabelText('Descreva seu negócio')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Editar detalhes do negócio/ }));
    expect(screen.getByLabelText('Descreva seu negócio')).toHaveValue('Receita de família para todas as idades');
    expect(calls.create).not.toHaveBeenCalled();
  });
});

describe('catalog search and on-demand tools', () => {
  it('filters the complete catalog locally, tolerates accents, and requires explicit generation', () => {
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Todos os segmentos/ }));
    const search = screen.getByLabelText('Buscar segmentos');
    fireEvent.change(search, { target: { value: 'clinicas estetica' } });
    expect(screen.queryByLabelText('Escolher segmento do catálogo')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Qual é a sua especialidade?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name:'Gerar nomes para minha marca'})).not.toBeInTheDocument();
    expect(within(screen.getByRole('group', {name:'Segmentos encontrados'})).getByRole('button', { name: 'Clínicas de estética' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pizzarias' })).not.toBeInTheDocument();
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(calls.create).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('group', { name: 'Segmentos encontrados' })).getByRole('button', { name: 'Clínicas de estética' }));
    expect(screen.getByRole('group', {name:'Segmento escolhido'})).toHaveTextContent(BRANDING_SEGMENT_PROFILES.estetica.label);
    expect(screen.queryByLabelText('Buscar segmentos')).not.toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
  });
});

describe('draft continuity without paid calls', () => {
  it('resumes the exact restaurant details after remount and isolates other accounts', () => {
    const { unmount } = render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    fireEvent.click(screen.getByRole('button', {name:/Restaurantes e gastronomia/}));
    fireEvent.click(screen.getByRole('button', {name:'Mexicana'}));
    fireEvent.click(screen.getByRole('button', {name:/Adicionar detalhes/}));
    fireEvent.change(screen.getByLabelText('Descreva seu negócio'), {target:{value:'Receitas de família em Mairinque'}});
    unmount();
    const resumed = render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    expect(screen.getByRole('button', {name:'Mexicana'})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByLabelText('Descreva seu negócio')).toHaveValue('Receitas de família em Mairinque');
    resumed.unmount();
    render(<BrandLaunchChatFlow embedded ownerId="owner-b" requestedTool="complete" />);
    expect(screen.getByRole('heading', {name:'Você já tem o nome da marca?'})).toBeInTheDocument();
    expect(screen.queryByText('Receitas de família em Mairinque')).not.toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.execute).not.toHaveBeenCalled();
  });
  it('retains a search after reload without showing duplicate fields', () => {
    const { unmount } = render(<BrandLaunchChatFlow embedded ownerId="owner-a" />);
    fireEvent.click(screen.getByRole('button', {name:/Todos os segmentos/}));
    fireEvent.change(screen.getByLabelText('Buscar segmentos'), {target:{value:'sushi'}});
    unmount();
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" />);
    expect(screen.getByLabelText('Buscar segmentos')).toHaveValue('sushi');
    expect(screen.queryByLabelText('Escolher segmento do catálogo')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Qual é a sua especialidade?')).not.toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
  });
  it('uses an unknown specialty from the search exactly once', async () => {
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', {name:/Todos os segmentos/}));
    fireEvent.change(screen.getByLabelText('Buscar segmentos'), {target:{value:'Oficina de cerâmica lunar'}});
    fireEvent.click(screen.getByRole('button', {name:/Usar “Oficina de cerâmica lunar”/}));
    expect(screen.getByLabelText('Qual é a sua especialidade?')).toHaveValue('Oficina de cerâmica lunar');
    expect(screen.queryByLabelText('Buscar segmentos')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name:'Gerar nomes para minha marca'}));
    await screen.findByText('Flor do Vale');
    expect(calls.create).toHaveBeenCalledWith({data:expect.objectContaining({specialty:'Oficina de cerâmica lunar'})});
  });
  it('prepares an Arabic restaurant from chat, resumes after login and only generates after confirmation', async () => {
    const requireAuth=vi.fn();
    const phrase='Crie uma marca para meu restaurante árabe com receitas de família';
    const { unmount }=render(<BrandLaunchChatFlow embedded onRequireAuth={requireAuth} externalPrompt={{id:1,text:phrase}} />);
    expect(await screen.findByText(phrase,{exact:true})).toBeInTheDocument();
    expect(screen.queryByRole('textbox',{name:'Descreva seu negócio'})).not.toBeInTheDocument();
    expect(screen.getByRole('group',{name:'Segmento escolhido'})).toHaveTextContent(BRANDING_SEGMENT_PROFILES['restaurante-arabe'].label);
    expect(calls.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Gerar nomes para minha marca'}));
    expect(requireAuth).toHaveBeenCalledTimes(1);
    unmount();
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" onRequireAuth={requireAuth} />);
    expect(screen.getByText(phrase,{exact:true})).toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Gerar nomes para minha marca'}));
    await screen.findByText('Flor do Vale');
    expect(calls.create).toHaveBeenCalledWith({data:expect.objectContaining({segment:BRANDING_SEGMENT_PROFILES['restaurante-arabe'].label,brief:expect.stringContaining(phrase)})});
    expect(calls.execute).toHaveBeenCalledTimes(1);
  });
  it('resumes a pending run by reading the same project, without reexecuting', async () => {
    calls.execute.mockRejectedValueOnce(new Error('Conexão interrompida'));
    const { unmount }=render(<BrandLaunchChatFlow embedded ownerId="owner-a" />);
    startStarter(/Cafeterias e alimentação/);
    await screen.findByRole('alert');
    unmount();
    calls.get.mockResolvedValueOnce(snapshot('running',[]));
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" />);
    expect(await screen.findByRole('button',{name:'Atualizar projeto'})).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.execute).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button',{name:'Atualizar projeto'}));
    await screen.findByText('Flor do Vale');
    expect(calls.execute).toHaveBeenCalledTimes(1);
  });
});

describe('Mockups direct shortcut', () => {
  it('opens the mockup-specific briefing without starting paid creation and persists the tool', async () => {
    const context = vi.fn();
    const { unmount } = render(<BrandLaunchChatFlow embedded ownerId="qa-user" requestedTool="mockups" onComposerContextChange={context} />);
    expect(await screen.findByRole('combobox', { name: 'Ferramenta de criação' })).toHaveValue('mockups');
    expect(context).toHaveBeenLastCalledWith(expect.objectContaining({ label: 'Mockups' }));
    expect(screen.getByRole('region', { name: 'Referências de mockups' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Galeria de logos' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nome da marca'), { target: { value: 'Cedro' } });
    unmount();
    render(<BrandLaunchChatFlow embedded ownerId="qa-user" requestedTool="mockups" />);
    expect(await screen.findByLabelText('Nome da marca')).toHaveValue('Cedro');
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.dna).not.toHaveBeenCalled();
    expect(calls.mockups).not.toHaveBeenCalled();
  });

  it('offers explicitly selected existing businesses before asking for a new name or segment', async () => {
    const approved = { id: 'name-1', name: 'Cedro', rationale: 'Nome aprovado', approved: true };
    const project = { id: 'project-1', title: 'Restaurante árabe' };
    const result = { ...snapshot('awaiting_approval', [approved]), project,
      brandDna: { name: 'Cedro', segment: 'Restaurante árabe', colorPalette: [] } };
    const other = { id: 'project-2', title: 'Cafeteria' };
    localStorage.setItem('clauthor:brand:last:owner-a', JSON.stringify({ id: 'run-2', category: 'website', purpose: 'website', routeTool: 'website' }));
    calls.get.mockResolvedValue(result);
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approved.name },
      { project: other, run: { ...result.run, id: 'run-2', projectId: 'project-2' }, approvedName: 'Aurora' }] });
    const picked=vi.fn();
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="website" pickExistingBrand onExistingBrandPicked={picked} />);
    const picker = within(await screen.findByRole('region', { name: 'Usar marca existente' }));
    expect(picker.getByRole('button', { name: 'Usar esta marca' })).toBeDisabled();
    expect(calls.get).not.toHaveBeenCalled();
    fireEvent.change(picker.getByRole('combobox', { name: 'Escolha a marca' }), { target: { value: 'run-1' } });
    fireEvent.click(picker.getByRole('button', { name: 'Usar esta marca' }));
    expect(await screen.findByRole('heading', { name: 'Montar site profissional de Cedro' })).toBeInTheDocument();
    expect(calls.get).toHaveBeenCalledExactlyOnceWith({ data: { id: 'run-1' } });
    await waitFor(() => expect(picked).toHaveBeenCalledTimes(1));
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.dna).not.toHaveBeenCalled();
    expect(calls.website).not.toHaveBeenCalled();
  });

  it('recovers the same selected brand after a failed lookup instead of creating a duplicate', async () => {
    const approved = { id: 'name-1', name: 'Cedro', rationale: 'Nome aprovado', approved: true };
    const project = { id: 'project-1', title: 'Restaurante árabe' };
    const result = { ...snapshot('awaiting_approval', [approved]), project,
      brandDna: { name: 'Cedro', segment: 'Restaurante árabe', colorPalette: [] } };
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approved.name }] });
    calls.get.mockRejectedValueOnce(new Error('Rede indisponível')).mockResolvedValue(result);
    render(<BrandLaunchChatFlow embedded requestedTool="posts" />);
    const picker = within(await screen.findByRole('region', { name: 'Usar marca existente' }));
    fireEvent.change(picker.getByRole('combobox'), { target: { value:'run-1' } });
    fireEvent.click(picker.getByRole('button', { name:'Usar esta marca' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Rede indisponível');
    fireEvent.click(await screen.findByRole('button', { name: 'Recuperar projeto' }));
    expect(await screen.findByRole('region', { name:'Editor de campanha de 15 postagens' })).toBeInTheDocument();
    expect(calls.get.mock.calls).toEqual([[{data:{id:'run-1'}}],[{data:{id:'run-1'}}]]);
    expect(calls.launch).not.toHaveBeenCalled();
  });

  it('keeps session artwork and prompts isolated when switching between two saved brands', async () => {
    const aName = { id: 'name-1', name: 'Cedro', rationale: 'Nome aprovado', approved: true };
    const bName = { id: 'name-2', name: 'Aurora', rationale: 'Nome aprovado', approved: true };
    const a = { ...snapshot('awaiting_approval', [aName]), project: { id: 'project-a', title: 'Restaurante árabe' },
      brandDna: { name:'Cedro', segment:'Restaurante árabe', colorPalette:[] } };
    a.run.projectId='project-a';
    const b = { ...snapshot('awaiting_approval', [bName]), project: { id: 'project-b', title: 'Cafeteria' },
      brandDna: { name:'Aurora', segment:'Cafeteria', colorPalette:[] } };
    b.run.id='run-2'; b.run.projectId='project-b';
    calls.list.mockResolvedValue({items:[{project:a.project,run:a.run,approvedName:aName.name},{project:b.project,run:b.run,approvedName:bName.name}]});
    calls.get.mockImplementation(({data})=>Promise.resolve(data.id==='run-2'?b:a));
    calls.digital.mockResolvedValue({id:'11111111-1111-4111-8111-111111111111',saved:true,url:'https://example.test/cedro.png',format:'instagram_post',instruction:'Arte exclusiva Cedro',engine:'Mock',createdAt:'2026-01-01T00:00:00.000Z'});
    render(<BrandLaunchChatFlow embedded requestedTool="posts" />);
    const picker=within(await screen.findByRole('region',{name:'Usar marca existente'}));
    fireEvent.change(picker.getByRole('combobox'),{target:{value:'run-1'}});
    fireEvent.click(picker.getByRole('button',{name:'Usar esta marca'}));
    await screen.findByRole('region',{name:'Editor de campanha de 15 postagens'});
    fireEvent.click(screen.getByText('Criar uma arte avulsa',{exact:true}));
    const input=screen.getByPlaceholderText(/Arte de lançamento sofisticada/);
    fireEvent.change(input,{target:{value:'Arte exclusiva Cedro'}});
    fireEvent.click(screen.getByRole('button',{name:'Gerar arte com Nano Banana'}));
    expect(await screen.findByRole('img',{name:'Arte exclusiva Cedro'})).toBeInTheDocument();
    fireEvent.change(input,{target:{value:'Pedido privado Cedro'}});
    fireEvent.click(screen.getByRole('button',{name:/Marcas \(2\)/}));
    fireEvent.click(screen.getByRole('button',{name:/Aurora/}));
    await screen.findByText('Aurora',{exact:true});
    expect(screen.queryByAltText('Arte exclusiva Cedro')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Arte de lançamento sofisticada/)).toHaveValue('');
    fireEvent.click(screen.getByRole('button',{name:/Marcas \(2\)/}));
    fireEvent.click(screen.getByRole('button',{name:/Cedro/}));
    expect(await screen.findByAltText('Arte exclusiva Cedro')).toBeInTheDocument();
    expect(calls.digital).toHaveBeenCalledTimes(1);
    expect(calls.launch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Site'}));
    fireEvent.click(screen.getByRole('button',{name:/Marcas \(2\)/}));
    fireEvent.click(screen.getByRole('button',{name:/Aurora/}));
    expect(await screen.findByRole('heading',{name:'Montar site profissional de Aurora'})).toBeInTheDocument();
    expect(calls.website).not.toHaveBeenCalled();
  });

  it('restores a saved artwork after unmount and retries an unsaved image without a new generation', async () => {
    const approved = { id:'name-1', name:'Cedro', rationale:'Nome aprovado', approved:true };
    const project = { id:'project-1', title:'Restaurante árabe' };
    const result = { ...snapshot('awaiting_approval',[approved]), project, brandDna:{ name:'Cedro', segment:'Restaurante árabe', colorPalette:[] } };
    calls.list.mockResolvedValue({items:[{project,run:result.run,approvedName:approved.name}]});
    calls.get.mockResolvedValue(result);
    const durable = {id:'11111111-1111-4111-8111-111111111111',saved:true,url:'https://example.test/saved.png',format:'instagram_post',instruction:'Arte recuperada',engine:'Mock',createdAt:'2026-01-01T00:00:00.000Z'};
    calls.artworks.mockResolvedValue({items:[durable],nextOffset:null});
    const open = async () => {
      const picker = within(await screen.findByRole('region',{name:'Usar marca existente'}));
      fireEvent.change(picker.getByRole('combobox'),{target:{value:'run-1'}});
      fireEvent.click(picker.getByRole('button',{name:'Usar esta marca'}));
      await screen.findByRole('region',{name:'Editor de campanha de 15 postagens'});
    };
    const first = render(<BrandLaunchChatFlow embedded requestedTool="posts" />);
    await open();
    expect(await screen.findByAltText('Arte recuperada')).toBeInTheDocument();
    first.unmount();
    render(<BrandLaunchChatFlow embedded requestedTool="posts" />);
    await open();
    expect(await screen.findByAltText('Arte recuperada')).toBeInTheDocument();
    expect(calls.digital).not.toHaveBeenCalled();

    const local = {...durable,id:'22222222-2222-4222-8222-222222222222',saved:false,url:'data:image/png;base64,iVBORw0KGgo=',instruction:'Arte pendente'};
    calls.digital.mockResolvedValue(local);
    calls.retryArtwork.mockResolvedValue({...local,saved:true,url:'https://example.test/recovered.png'});
    fireEvent.click(screen.getByText('Criar uma arte avulsa',{exact:true}));
    fireEvent.change(screen.getByPlaceholderText(/Arte de lançamento sofisticada/),{target:{value:'Arte pendente'}});
    fireEvent.click(screen.getByRole('button',{name:'Gerar arte com Nano Banana'}));
    expect(await screen.findByText(/Imagem pronta, salvamento pendente/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Salvar sem gerar novamente'}));
    await waitFor(()=>expect(screen.queryByText(/Imagem pronta, salvamento pendente/)).not.toBeInTheDocument());
    expect(calls.retryArtwork).toHaveBeenCalledWith({data:expect.objectContaining({projectId:'project-1',dataUrl:local.url,metadata:expect.objectContaining({id:local.id})})});
    expect(calls.digital).toHaveBeenCalledTimes(1);
  });

  it('loads the uploaded brand logo without opening Minha marca and passes it to new posts', async () => {
    const approved = { id: 'name-1', name: 'Cedro', rationale: 'Nome aprovado', approved: true };
    const project = { id: 'project-1', title: 'Restaurante árabe' };
    const result = { ...snapshot('awaiting_approval', [approved]), project,
      brandDna: { name: 'Cedro', segment: 'Restaurante árabe', colorPalette: [] } };
    const previewUrl = 'https://example.test/official-logo.png';
    calls.media.mockResolvedValue({ logo: { id: 'logo-a', title: 'Logo oficial', storagePath: 'private', previewUrl, createdAt: '2026-01-01' } });
    calls.get.mockResolvedValue(result);
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approved.name }] });
    render(<BrandLaunchChatFlow embedded requestedTool="mockups" />);
    fireEvent.click(await screen.findByRole('button', { name: /Marcas \(1\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Cedro/ }));
    const logo = await screen.findByRole('button', { name: 'Logo, Logo enviado' });
    fireEvent.click(logo);
    expect(await screen.findByRole('img', { name: 'Logo oficial enviado pela empresa' })).toHaveAttribute('src', previewUrl);
    expect(screen.getByRole('button', { name: /Minha marca.*1\/3 arquivos/ })).toHaveAttribute('aria-expanded','false');
    fireEvent.click(screen.getByRole('button', { name: '15 postagens' }));
    expect(await screen.findByRole('region', { name: 'Editor de campanha de 15 postagens' })).toHaveAttribute('data-brand-logo',previewUrl);
    expect(calls.media).toHaveBeenCalledTimes(1);
    expect(calls.logo).not.toHaveBeenCalled();
    expect(calls.launch).not.toHaveBeenCalled();
  });

  it('uses a saved brand for mockups and switches to the site or posts without generation', async () => {
    const approved = { id: 'name-1', name: 'Cedro', rationale: 'Nome aprovado', approved: true };
    const project = { id: 'project-1', title: 'Restaurante árabe' };
    const result = { ...snapshot('awaiting_approval', [approved]), project,
      brandDna: { name: 'Cedro', segment: 'Restaurante árabe', colorPalette: [] } };
    calls.get.mockResolvedValue(result);
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approved.name }] });
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="mockups" />);
    fireEvent.click(await screen.findByRole('button', { name: /Marcas \(1\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Cedro/ }));
    expect(await screen.findByRole('heading', { name: /Mockups da Marca Cedro/ })).toBeInTheDocument();
    const tools = within(screen.getByRole('group', { name: 'Ferramentas da marca' }));
    expect(tools.getByRole('button', { name: 'Mockups', pressed: true })).toBeInTheDocument();
    fireEvent.click(tools.getByRole('button', { name: 'Site' }));
    expect(screen.getByRole('heading', { name: 'Montar site profissional de Cedro' })).toBeInTheDocument();
    fireEvent.click(tools.getByRole('button', { name: '15 postagens' }));
    expect(await screen.findByRole('region', { name: 'Editor de campanha de 15 postagens' })).toBeInTheDocument();
    rerender(<BrandLaunchChatFlow embedded requestedTool="mockups" externalPrompt={{ id: 1, text: 'Crie mockups' }} />);
    expect(await screen.findByRole('heading', { name: /Mockups da Marca Cedro/ })).toBeInTheDocument();
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.dna).not.toHaveBeenCalled();
    expect(calls.logo).not.toHaveBeenCalled();
    expect(calls.mockups).not.toHaveBeenCalled();
    expect(calls.website).not.toHaveBeenCalled();
  });
});

describe('Chat: correct company and complete briefing', () => {
  it.each([
    ['logo', 'Faz um logo para meu restaurante japonês'],
    ['mockups', 'Crie mockups para meu restaurante japonês'],
    ['website', 'Crie um site para meu restaurante japonês'],
    ['influencer', 'Crie uma influencer para meu restaurante japonês'],
  ])('does not reuse an Arabic identity for a new Japanese %s request', async (tool, text) => {
    const approved = { id: 'name-1', name: 'Karam', rationale: 'Nome aprovado', approved: true };
    const project = { id: 'project-1', title: 'Restaurante árabe' };
    const result = { ...snapshot('awaiting_approval', [approved]), project,
      brandDna: { name: 'Karam', segment: 'Restaurante árabe', colorPalette: [] } };
    calls.get.mockResolvedValue(result);
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approved.name }] });
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="posts" influencerEnabled />);
    fireEvent.click(await screen.findByRole('button', { name: /Marcas \(1\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Karam/ }));
    expect(await screen.findByRole('region', { name: 'Editor de campanha de 15 postagens' })).toBeInTheDocument();
    rerender(<BrandLaunchChatFlow embedded requestedTool="posts" influencerEnabled externalPrompt={{ id: 9, text }} />);
    expect(await screen.findByLabelText(/Segmento ou especialidade/)).toHaveValue(text);
    expect(screen.getByLabelText('Nome da marca')).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Ferramenta de criação' })).toHaveValue(tool);
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.logo).not.toHaveBeenCalled();
    expect(calls.dna).not.toHaveBeenCalled();
  });

  it.each(['logo', 'mockups', 'website', 'influencer'])('keeps the business description and accepts the name by chat in %s', async tool => {
    const text = 'Restaurante japonês com receitas artesanais';
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool={tool} influencerEnabled externalPrompt={{ id: 1, text }} />);
    expect(await screen.findByLabelText(/Segmento ou especialidade/)).toHaveValue(text);
    rerender(<BrandLaunchChatFlow embedded requestedTool={tool} influencerEnabled externalPrompt={{ id: 2, text: 'Sora Sushi' }} />);
    await waitFor(() => expect(screen.getByLabelText('Nome da marca')).toHaveValue('Sora Sushi'));
    expect(screen.getByLabelText(/Segmento ou especialidade/)).toHaveValue(text);
    expect(calls.launch).not.toHaveBeenCalled();
  });
});

it('opens the existing brand project drawer from Meus projetos without auto-selecting or generating', async () => {
  const approved = { id: 'name-1', name: 'Cedro', rationale: 'Nome aprovado', approved: true };
  const project = { id: 'project-1', title: 'Restaurante árabe' };
  const result = { ...snapshot('awaiting_approval', [approved]), project, brandDna: { name: 'Cedro', segment: 'Restaurante árabe', colorPalette: [] } };
  calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approved.name }] });
  calls.get.mockResolvedValue(result);
  render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" pickExistingBrand />);
  expect(await screen.findByText('Retomar marca recente')).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: /Cedro/ })).toBeInTheDocument();
  expect(calls.get).not.toHaveBeenCalled();
  expect(calls.launch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Cedro/ }));
  await waitFor(() => expect(calls.get).toHaveBeenCalledExactlyOnceWith({ data: { id: 'run-1' } }));
  expect(calls.dna).not.toHaveBeenCalled();
  expect(calls.logo).not.toHaveBeenCalled();
});

describe('Reuse the explicitly selected chat brand', () => {
  function approvedBrand() {
    const approved = { id: 'name-1', name: 'Cedro', rationale: 'Nome aprovado', approved: true };
    const project = { id: 'project-1', title: 'Restaurante árabe' };
    const result = { ...snapshot('awaiting_approval', [approved]), project,
      brandDna: { name: 'Cedro', segment: 'Restaurante árabe', colorPalette: [] } };
    calls.list.mockResolvedValue({ items: [{ project, run: result.run, approvedName: approved.name }] });
    calls.get.mockResolvedValue(result);
  }

  it.each(['posts', 'website', 'mockups', 'influencer', 'commercial', 'logo'])('opens %s for the verified selected brand without requesting generation', async (tool) => {
    approvedBrand();
    const picked = vi.fn(), active = vi.fn();
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool={tool} pickExistingBrand preferredBrandRunId="run-1" influencerEnabled onExistingBrandPicked={picked} onActiveBusinessChange={active}/>);
    await waitFor(() => expect(picked).toHaveBeenCalledTimes(1));
    expect(calls.get).toHaveBeenCalledExactlyOnceWith({ data: { id: 'run-1' } });
    expect(active).toHaveBeenLastCalledWith({ projectId: 'project-1', runId: 'run-1', name: 'Cedro' });
    expect(calls.launch).not.toHaveBeenCalled();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.logo).not.toHaveBeenCalled();
    expect(calls.dna).not.toHaveBeenCalled();
    expect(calls.mockups).not.toHaveBeenCalled();
    expect(calls.website).not.toHaveBeenCalled();
  });

  it('rejects an unknown or foreign run and lets the owner choose a saved brand manually', async () => {
    approvedBrand();
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="posts" pickExistingBrand preferredBrandRunId="foreign-run"/>);
    expect(await screen.findByText('Não foi possível encontrar a marca selecionada. Escolha uma das suas marcas para continuar.')).toBeInTheDocument();
    expect(calls.get).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Escolha a marca' }), { target: { value: 'run-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta marca' }));
    await waitFor(() => expect(calls.get).toHaveBeenCalledExactlyOnceWith({ data: { id: 'run-1' } }));
    expect(calls.launch).not.toHaveBeenCalled();
  });
});

describe('minimal naming review', () => {
  it('shows real progress phases before the request completes and removes the preloader on success', async () => {
    let save!: (value: unknown) => void;
    let generate!: (value: unknown) => void;
    let load!: (value: unknown) => void;
    calls.create.mockImplementationOnce(() => new Promise(resolve => { save = resolve; }));
    calls.execute.mockImplementationOnce(() => new Promise(resolve => { generate = resolve; }));
    calls.get.mockImplementationOnce(() => new Promise(resolve => { load = resolve; }));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Cafeterias e alimentação/);
    const panel = screen.getByRole('region', { name: 'Progresso da criação de nomes' });
    expect(within(panel).getByRole('heading')).toHaveTextContent('Preparando seu projeto');
    expect(within(panel).getByText('Salvar seu projeto').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(calls.execute).not.toHaveBeenCalled();
    await act(async () => { save({ runId: 'run-1', projectId: 'project-1' }); });
    expect(within(panel).getByRole('heading')).toHaveTextContent('Criando seus nomes');
    expect(within(panel).getByText('Criar sugestões').closest('li')).toHaveAttribute('aria-current', 'step');
    await act(async () => { generate({ ok: true }); });
    expect(within(panel).getByRole('heading')).toHaveTextContent('Organizando suas sugestões');
    await act(async () => { load(snapshot()); });
    expect(await screen.findByRole('heading', { name: 'Escolha o nome da sua marca' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Progresso da criação de nomes' })).not.toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.execute).toHaveBeenCalledTimes(1);
  });

  it('does not start an implicit domain check or brand approval when clicking the name; keeps inconclusive choices visible', async () => {
    const names = [
      { id: 'name-1', name: 'Flor do Vale', rationale: 'Nome de teste' },
      { id: 'name-2', name: 'Cedro', rationale: 'Outra proposta' },
    ];
    calls.get.mockResolvedValueOnce(snapshot('awaiting_approval', names));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Cafeterias e alimentação/);
    fireEvent.click(await screen.findByRole('heading', { name: 'Flor do Vale' }));
    expect(calls.domains).not.toHaveBeenCalled();
    expect(calls.approve).not.toHaveBeenCalled();
    calls.get.mockResolvedValueOnce(snapshot('awaiting_approval', [
      { ...names[0], domainChecks: [{ domain: 'flordovale.com.br', status: 'unknown', source: 'simulado' }] },
      names[1],
    ] as typeof names));
    fireEvent.click(screen.getByRole('button', { name: 'Consultar domínio de Flor do Vale' }));
    expect(await screen.findByText('Consulta de domínio inconclusiva.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Flor do Vale' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cedro' })).toBeInTheDocument();
    expect(calls.domains).toHaveBeenCalledWith({ data: { runId: 'run-1', nameId: 'name-1' } });
    expect(calls.approve).not.toHaveBeenCalled();
  });

  it('keeps previous names while refining and discloses local fallback', async () => {
    calls.get.mockResolvedValueOnce(snapshot());
    let refine!: (value: unknown) => void;
    calls.refine.mockImplementationOnce(() => new Promise(resolve => { refine = resolve; }));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Cafeterias e alimentação/);
    await screen.findByRole('heading', { name: 'Flor do Vale' });
    fireEvent.click(screen.getByRole('button', { name: 'Mais curtos' }));
    expect(screen.getByRole('heading', { name: 'Criando novas sugestões' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Flor do Vale' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escolher Flor do Vale' })).toBeDisabled();
    const local = snapshot('awaiting_approval', [
      { id: 'name-1', name: 'Flor do Vale', rationale: 'Nome de teste' },
      { id: 'name-2', name: 'Cedro', rationale: 'Outra proposta' },
    ]);
    calls.get.mockResolvedValueOnce({ ...local, run: { ...local.run, model: 'clauthor-local-engine' } });
    await act(async () => { refine({ added: 1 }); });
    expect(await screen.findByText(/A última geração usou o catálogo local/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cedro' })).toBeInTheDocument();
    expect(calls.refine).toHaveBeenCalledWith({ data: { id: 'run-1', mode: 'shorter', deferChecks: true } });
  });
});

describe('explicit tool routing with saved drafts', () => {
  it('opens Marca completa rather than a video draft from the same old route and preserves that draft', async () => {
    const fixture = render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    fireEvent.change(await screen.findByRole('combobox', { name: 'Ferramenta de criação' }), { target: { value: 'commercial' } });
    fireEvent.change(screen.getByLabelText('Nome da marca'), { target: { value: 'Café Horizonte' } });
    fireEvent.change(screen.getByLabelText(/Segmento ou especialidade/), { target: { value: 'Cafeteria' } });
    fixture.unmount();
    // Simulate the exact older saved draft: its route is complete but its real tool is commercial.
    localStorage.removeItem('clauthor:brand:start:v1:owner-a:commercial');
    const brand = render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    expect(await screen.findByRole('heading', { name: 'Você já tem o nome da marca?' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Ferramenta de criação' })).toHaveValue('complete');
    expect(screen.queryByRole('heading', { name: 'Vídeo publicitário' })).not.toBeInTheDocument();
    expect(calls.launch).not.toHaveBeenCalled();
    brand.unmount();
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="commercial" />);
    expect(await screen.findByLabelText('Nome da marca')).toHaveValue('Café Horizonte');
    expect(screen.getByRole('combobox', { name: 'Ferramenta de criação' })).toHaveValue('commercial');
  });

  it('keeps independently scoped briefs when opening and filling different tools', async () => {
    const video = render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="commercial" />);
    fireEvent.change(await screen.findByLabelText('Nome da marca'), { target: { value: 'Café Horizonte' } });
    video.unmount();
    localStorage.removeItem('clauthor:brand:start:v1:owner-a:commercial');
    const logo = render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="logo" />);
    expect(await screen.findByLabelText('Nome da marca')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Nome da marca'), { target: { value: 'Maré' } });
    logo.unmount();
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="commercial" />);
    expect(await screen.findByLabelText('Nome da marca')).toHaveValue('Café Horizonte');
  });

  it('does not resume a completed video project via a stale complete route pointer', async () => {
    localStorage.setItem('clauthor:brand:last:owner-a', JSON.stringify({ id: 'old-video', category: 'commercial', purpose: 'commercial', routeTool: 'complete' }));
    render(<BrandLaunchChatFlow embedded ownerId="owner-a" requestedTool="complete" />);
    expect(await screen.findByRole('heading', { name: 'Você já tem o nome da marca?' })).toBeInTheDocument();
    expect(calls.get).not.toHaveBeenCalled();
  });

  it('reports explicit tool changes so the workspace can update the route, without firing on initial mount', async () => {
    const navigate = vi.fn();
    const { rerender } = render(<BrandLaunchChatFlow embedded requestedTool="complete" onEntryToolChange={navigate} />);
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.change(await screen.findByRole('combobox', { name: 'Ferramenta de criação' }), { target: { value: 'commercial' } });
    expect(navigate).toHaveBeenCalledExactlyOnceWith('commercial');
    rerender(<BrandLaunchChatFlow embedded requestedTool="commercial" onEntryToolChange={navigate} />);
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});

it('starting a new complete brand clears only its own draft, not an unfinished video', () => {
  const draft = JSON.stringify({ entryTool: 'commercial', routeTool: 'complete' });
  localStorage.setItem('clauthor:brand:start:v1:owner-a', draft);
  localStorage.setItem('clauthor:brand:start:v1:owner-a:commercial', draft);
  localStorage.setItem('clauthor:brand:start:v1:owner-a:complete', JSON.stringify({ entryTool: 'complete' }));
  clearBrandEntryResume('owner-a', 'complete');
  expect(localStorage.getItem('clauthor:brand:start:v1:owner-a:complete')).toBeNull();
  expect(localStorage.getItem('clauthor:brand:start:v1:owner-a:commercial')).toBe(draft);
  expect(localStorage.getItem('clauthor:brand:start:v1:owner-a')).toBe(draft);
});

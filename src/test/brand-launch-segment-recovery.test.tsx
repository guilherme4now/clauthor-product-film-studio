import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import { BRANDING_SEGMENT_PROFILES } from '@/lib/branding/segment-intelligence';

const calls = vi.hoisted(() => ({ create: vi.fn(), execute: vi.fn(), get: vi.fn(), list: vi.fn(), lookup: vi.fn(), research: vi.fn(), launch: vi.fn(), dna: vi.fn(), identity: vi.fn(), logo: vi.fn(), mockups: vi.fn(), website: vi.fn(), unused: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/chat/brand-lookup.functions', () => ({ runStandaloneBrandLookup: calls.lookup }));
vi.mock('@/lib/chat/general-assistant.functions', () => ({ runGeneralChatAssistant: calls.research }));
vi.mock('@/components/space/chat-message-renderer', () => ({ ChatMessageBody: ({ text }: { text: string }) => <p>{text}</p> }));
vi.mock('@/lib/brand-launch/brand-launch.functions', () => ({
  createBrandRunFn: calls.create, executeBrandRunFn: calls.execute, getBrandRunFn: calls.get, listBrandProjectsFn: calls.list,
  analyzeBrandConflictsFn: calls.unused, applyBrandToMockupBoardFn: calls.unused, approveNameFn: calls.unused,
  checkNameDomainsFn: calls.unused, editWebsiteChatFn: calls.unused, generateBrandDigitalArtFn: calls.unused,
  generateBrandDnaFn: calls.dna, generateMockupsFn: calls.mockups, generateLogoProposalsFn: calls.logo,
  generateVisualIdentityFn: calls.identity, generateWebsiteFn: calls.website, launchDirectBrandNameFn: calls.launch,
  publishWebsiteFn: calls.unused, regenerateMockupFn: calls.unused, regenerateNamesFn: calls.unused,
  updateWebsiteFn: calls.unused,
}));
vi.mock('@/components/brand-launch/branding-entitlement-bar', () => ({
  useBrandingEntitlement: () => ({ entitlement: null, setEntitlement: calls.unused, requestAuthorizedDownload: calls.unused }),
}));
vi.mock('@/components/brand-launch/brand-launch-workspace', () => ({ BrandLaunchWorkspace: () => null }));
vi.mock('@/components/brand-launch/brand-canvas-editor', () => ({ BrandCanvasEditor: () => null }));
vi.mock('@/components/brand-launch/logo-studio-panel', () => ({ LogoStudioPanel: () => null }));
vi.mock('@/components/brand-launch/brand-segment-templates', () => ({ BrandSegmentTemplatesSection: () => null }));
vi.mock('@/components/brand-launch/social-campaign-15-studio', () => ({ SocialCampaign15Studio: () => <section aria-label="Editor de campanha de 15 postagens" /> }));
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
  calls.create.mockResolvedValue({ runId: 'run-1', projectId: 'project-1' });
  calls.execute.mockResolvedValue({ ok: true });
  calls.get.mockResolvedValue(snapshot());
  calls.list.mockResolvedValue({ items: [] });
  calls.lookup.mockResolvedValue({ reply: 'Consulta preliminar simulada' });
});
afterEach(cleanup);

describe('Brand Studio segment selection and recovery', () => {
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
    await waitFor(() => expect(calls.launch).toHaveBeenCalledWith({ data: { brandName: 'Cedro', segment: 'Restaurante árabe artesanal', logoOnly: false, purpose: 'posts' } }));
    expect(requireAuth).toHaveBeenCalledTimes(1);
  });

  it('opens a restaurant briefing without creating a project and saves the Arabic niche and real differential', async () => {
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Restaurantes & Gastronomia/ }));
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
    expect(screen.getByRole('heading', { name: 'Crie sua marca' })).toBeInTheDocument();
    expect(screen.queryByText(/primeira venda no Pix/i)).not.toBeInTheDocument();
    startStarter(/Moda & Fitness/);
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledWith({ data: expect.objectContaining({ segment: BRANDING_SEGMENT_PROFILES['moda-fitness'].label }) });
    expect(calls.execute).toHaveBeenCalledWith({ data: { id: 'run-1' } });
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
    expect(screen.getByLabelText('Escolher segmento do catálogo')).toHaveValue('pet');
    expect(screen.getByLabelText('Descreva seu negócio')).toHaveValue('Loja especializada em acessórios e cuidados');
    expect(calls.execute).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ segment: BRANDING_SEGMENT_PROFILES.pet.label }) });
  });

  it('retries the same project when execution fails without creating a second project', async () => {
    calls.execute.mockRejectedValueOnce(new Error('Falha temporária na geração'));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Cafeteria & Food/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha temporária');
    fireEvent.click(screen.getByRole('button', { name: 'Retomar criação' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.execute).toHaveBeenCalledTimes(2);
    expect(calls.execute).toHaveBeenLastCalledWith({ data: { id: 'run-1' } });
  });

  it('resumes the same run when the user taps the same starter card again', async () => {
    calls.execute.mockRejectedValueOnce(new Error('Falha temporária'));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Cafeteria & Food/);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar aos segmentos' }));
    startStarter(/Cafeteria & Food/);
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.execute).toHaveBeenCalledTimes(2);
  });

  it('displays stored pipeline failures instead of silently showing an empty project', async () => {
    calls.get.mockResolvedValueOnce(snapshot('failed', [], 'Falha na etapa de naming'));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Tech & SaaS/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha na etapa de naming');
    fireEvent.click(screen.getByRole('button', { name: 'Retomar criação' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
  });

  it('only reloads the existing result when naming finished but the snapshot failed', async () => {
    calls.get.mockRejectedValueOnce(new Error('Não foi possível carregar'));
    render(<BrandLaunchChatFlow embedded />);
    startStarter(/Saúde & Clínicas/);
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
    fireEvent.click(screen.getByRole('button', { name: /Beleza & Skincare/ }));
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
    expect(within(screen.getByLabelText('Assistente da marca')).getByRole('button', { name: 'Influencer IA' })).toBeInTheDocument();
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
    expect(await screen.findByRole('textbox', { name: 'Descreva seu negócio' })).toHaveValue('Quero criar uma marca de restaurante japonês de sushi');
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
    expect(await within(screen.getByRole('group', { name: 'Escolha o que criar' })).findByRole('button', { name: 'Influencer IA', pressed: true })).toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.execute).not.toHaveBeenCalled();
    expect(calls.unused).not.toHaveBeenCalled();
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
    expect(calls.launch).toHaveBeenCalledWith({ data: { brandName: approvedName.name, segment: 'Sushi', purpose: 'posts', logoOnly: false } });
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
    fireEvent.click(screen.getByRole('button', { name: /Restaurantes & Gastronomia/ }));
    expect(screen.getByRole('heading', { name: 'Criar nomes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Restaurantes & Gastronomia/ })).not.toBeInTheDocument();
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
    fireEvent.click(screen.getByRole('button', { name: /Restaurantes & Gastronomia/ }));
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
    const catalog = screen.getByLabelText('Escolher segmento do catálogo');
    expect(within(catalog).getByRole('option', { name: 'Clínicas de estética' })).toBeInTheDocument();
    expect(within(catalog).queryByRole('option', { name: 'Pizzarias' })).not.toBeInTheDocument();
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(calls.create).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('group', { name: 'Segmentos encontrados' })).getByRole('button', { name: 'Clínicas de estética' }));
    expect(catalog).toHaveValue('estetica');
    expect(screen.queryByLabelText('Buscar segmentos')).not.toBeInTheDocument();
    expect(calls.create).not.toHaveBeenCalled();
  });
});

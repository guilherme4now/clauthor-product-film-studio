import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { brandBriefSchema } from '@/lib/brand-launch/domain';
import { BRANDING_SEGMENT_PROFILES } from '@/lib/branding/segment-intelligence';

const calls = vi.hoisted(() => ({ create: vi.fn(), execute: vi.fn(), get: vi.fn(), list: vi.fn(), unused: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/brand-launch/brand-launch.functions', () => ({
  createBrandRunFn: calls.create, executeBrandRunFn: calls.execute, getBrandRunFn: calls.get, listBrandProjectsFn: calls.list,
  analyzeBrandConflictsFn: calls.unused, applyBrandToMockupBoardFn: calls.unused, approveNameFn: calls.unused,
  checkNameDomainsFn: calls.unused, editWebsiteChatFn: calls.unused, generateBrandDigitalArtFn: calls.unused,
  generateBrandDnaFn: calls.unused, generateMockupsFn: calls.unused, generateLogoProposalsFn: calls.unused,
  generateVisualIdentityFn: calls.unused, generateWebsiteFn: calls.unused, launchDirectBrandNameFn: calls.unused,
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
vi.mock('@/components/brand-launch/social-campaign-15-studio', () => ({ SocialCampaign15Studio: () => null }));
vi.mock('@/components/brand-launch/brand-influencer-panel', () => ({ BrandInfluencerPanel: () => null }));
vi.mock('@/components/brand-launch/graphic-materials-3d-showcase', () => ({ GraphicMaterials3DShowcase: () => null, LogoReferencesShowcase: () => null }));
vi.mock('@/components/brand-launch/publish-site-modal', () => ({ PublishSiteModal: () => null }));
vi.mock('@/components/brand-launch/trademark-tab', () => ({ riskBadgeClass: () => '', riskText: () => 'Não consultado' }));
vi.mock('@/components/brand-launch/inpi-status-modal', () => ({
  InpiStatusModal: () => null, InpiRiskHelpButton: () => null,
  formatInpiBaseVersionForUser: () => 'Não consultado', formatInpiSourceForUser: () => 'INPI',
}));

import { BrandLaunchChatFlow } from '@/components/brand-launch/brand-launch-chat-flow';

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
});
afterEach(cleanup);

describe('Brand Studio segment selection and recovery', () => {
  it('removes the Pix sales promise and sends the explicit starter category before showing generated names', async () => {
    render(<BrandLaunchChatFlow embedded />);
    expect(screen.getByRole('heading', { name: 'Crie uma marca completa com inteligência artificial.' })).toBeInTheDocument();
    expect(screen.queryByText(/primeira venda no Pix/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Moda & Fitness/ }));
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
    fireEvent.change(screen.getByLabelText('Descreva seu negócio'), { target: { value: 'Loja especializada em acessórios e cuidados' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gerar nomes' }));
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
    fireEvent.click(screen.getByRole('button', { name: /Cafeteria & Food/ }));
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
    fireEvent.click(screen.getByRole('button', { name: /Cafeteria & Food/ }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: /Cafeteria & Food/ }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.execute).toHaveBeenCalledTimes(2);
  });

  it('displays stored pipeline failures instead of silently showing an empty project', async () => {
    calls.get.mockResolvedValueOnce(snapshot('failed', [], 'Falha na etapa de naming'));
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Tech & SaaS/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha na etapa de naming');
    fireEvent.click(screen.getByRole('button', { name: 'Retomar criação' }));
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
    expect(calls.create).toHaveBeenCalledTimes(1);
  });

  it('only reloads the existing result when naming finished but the snapshot failed', async () => {
    calls.get.mockRejectedValueOnce(new Error('Não foi possível carregar'));
    render(<BrandLaunchChatFlow embedded />);
    fireEvent.click(screen.getByRole('button', { name: /Saúde & Clínicas/ }));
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
    const button = screen.getByRole('button', { name: /Beleza & Skincare/ });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(calls.create).toHaveBeenCalledTimes(1));
    finish({ runId: 'run-1', projectId: 'project-1' });
    expect(await screen.findByText('Flor do Vale')).toBeInTheDocument();
  });
});

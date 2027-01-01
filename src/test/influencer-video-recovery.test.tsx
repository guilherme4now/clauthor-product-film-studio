import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ start: vi.fn(), status: vi.fn(), history: vi.fn(), credits: vi.fn(), pricing: vi.fn(), review: vi.fn() }));
vi.mock('@/lib/influencer-campaign', () => ({
  CREDIT_COSTS: {8:3}, VIDEO_DURATIONS:[8], VIDEO_STATUS_LABELS:{processing:'Processando',completed:'Concluído',failed:'Falhou',queued:'Aguardando',refunded:'Créditos devolvidos'},
  generateVideo:mocks.start, getVideoStatus:mocks.status, loadVideoGenerations:mocks.history,
  getUserCredits:mocks.credits, getCreditPricing:mocks.pricing, requestInfluencerVideoReview:mocks.review,
}));
vi.mock('@/lib/brand-kit-store', () => ({loadGlobalBrandKit:()=>({handle:''})}));
vi.mock('@/components/landing/influencer-video-progress', () => ({ VideoProgressPanel:()=>null }));
import { InfluencerVideoStep } from '@/components/landing/influencer-video-step';
const props={campaignId:'campaign',accent:'#ef4558',chatMode:true,onBack:vi.fn(),onDone:vi.fn()};
const current = {id:'existing',status:'processing',durationSeconds:8,creditsCost:3,createdAt:'2026-12-28T00:00:00Z',updatedAt:'2026-12-28T00:00:00Z'};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.credits.mockResolvedValue(20);
  mocks.pricing.mockResolvedValue({8:3});
  mocks.history.mockResolvedValue([current]);
  mocks.status.mockResolvedValue({status:'processing',message:'Aguardando confirmação do motor.'});
});
afterEach(()=>{cleanup();vi.useRealTimers();});
describe('Influencer video recovery', () => {
  it('resumes an existing generation instead of creating another even on explicit approval', async () => {
    render(<InfluencerVideoStep {...props} autoStart />);
    expect(await screen.findByText('A IA está criando seu vídeo agora')).toBeInTheDocument();
    expect(mocks.start).not.toHaveBeenCalled();
    expect(mocks.pricing).toHaveBeenCalledWith(true);
  });
  it('reopens a completed video even with missing wallet and never automatically purchases another', async () => {
    mocks.history.mockResolvedValue([{...current,status:'completed'}]);
    mocks.status.mockResolvedValue({status:'completed',videoUrl:'https://example.test/original.mp4'});
    mocks.credits.mockRejectedValue(new Error('wallet unavailable'));
    render(<InfluencerVideoStep {...props} autoStart />);
    const download=await screen.findByRole('link',{name:'Baixar vídeo MP4'});
    expect(download).toHaveAttribute('href','https://example.test/original.mp4');
    expect(mocks.start).not.toHaveBeenCalled();
    mocks.status.mockResolvedValue({status:'completed',videoUrl:'https://example.test/refreshed.mp4'});
    fireEvent.click(screen.getByRole('button',{name:'Atualizar link'}));
    await waitFor(()=>expect(download).toHaveAttribute('href','https://example.test/refreshed.mp4'));
    expect(mocks.start).not.toHaveBeenCalled();
  });
  it('recovers a newly completed job after a lost submission response without submitting again', async () => {
    vi.useFakeTimers();
    const completed = {...current, status:'completed'};
    mocks.history.mockResolvedValueOnce([]).mockResolvedValue([completed]);
    mocks.start.mockRejectedValue(new Error('network disconnected'));
    mocks.status.mockResolvedValue({status:'completed',videoUrl:'https://example.test/recovered.mp4'});
    render(<InfluencerVideoStep {...props} autoStart />);
    await act(async()=>{await vi.advanceTimersByTimeAsync(6000);});
    expect(screen.getByRole('link',{name:'Baixar vídeo MP4'})).toHaveAttribute('href','https://example.test/recovered.mp4');
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });
  it('never treats an unconfirmed request as failed after an initially empty history', async () => {
    vi.useFakeTimers();
    mocks.history.mockResolvedValue([]);
    mocks.start.mockRejectedValue(new Error('network disconnected'));
    render(<InfluencerVideoStep {...props} autoStart />);
    await act(async()=>{await vi.advanceTimersByTimeAsync(10);});
    expect(screen.getByText('Seu pedido está em verificação')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Consultar status'}));
    await act(async()=>{await vi.advanceTimersByTimeAsync(10);});
    expect(screen.getByText(/Ainda não encontramos um pedido confirmado/)).toBeInTheDocument();
    expect(screen.queryByText('Revisar e tentar novamente')).not.toBeInTheDocument();
    expect(mocks.start).toHaveBeenCalledTimes(1);
    mocks.history.mockResolvedValue([{...current,status:'completed'}]);
    mocks.status.mockResolvedValue({status:'completed',videoUrl:'https://example.test/recovered.mp4'});
    fireEvent.click(screen.getByRole('button',{name:'Consultar status'}));
    await act(async()=>{await vi.advanceTimersByTimeAsync(6000);});
    expect(screen.getByRole('link',{name:'Baixar vídeo MP4'})).toHaveAttribute('href','https://example.test/recovered.mp4');
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });
  it('allows a review and explicit retry only on a definite no-charge response', async () => {
    mocks.history.mockResolvedValue([]);
    mocks.start.mockRejectedValue(Object.assign(new Error('Saldo insuficiente'),{definiteNoCharge:true}));
    render(<InfluencerVideoStep {...props} autoStart />);
    expect(await screen.findByText('Saldo insuficiente')).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Revisar e tentar novamente'})).toBeInTheDocument();
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });
  it('offers a support review on an uncertain request without buying again', async () => {
    vi.useFakeTimers();
    mocks.status.mockResolvedValue({status:'processing',reviewRequired:true,message:'Pedido sem confirmação'});
    mocks.review.mockResolvedValue({ticketId:'ticket',message:'Revisão registrada'});
    render(<InfluencerVideoStep {...props} />);
    await act(async()=>{await vi.advanceTimersByTimeAsync(6000);});
    fireEvent.click(screen.getByRole('button',{name:'Solicitar revisão'}));
    await act(async()=>{await Promise.resolve();});
    expect(screen.getByText('Revisão registrada')).toBeInTheDocument();
    expect(mocks.review).toHaveBeenCalledWith('existing');
    expect(mocks.start).not.toHaveBeenCalled();
  });
  it('does not turn a client wait limit into a confirmed failure or retry action', async () => {
    vi.useFakeTimers();
    render(<InfluencerVideoStep {...props} />);
    await act(async()=>{await Promise.resolve();await Promise.resolve();});
    await act(async()=>{await vi.advanceTimersByTimeAsync(16*60*1000+5000);});
    expect(screen.getByText('Seu pedido está em verificação')).toBeInTheDocument();
    expect(screen.queryByText('Tentar novamente')).not.toBeInTheDocument();
    expect(mocks.start).not.toHaveBeenCalled();
    mocks.status.mockResolvedValue({status:'completed',videoUrl:'https://example.test/video.mp4'});
    fireEvent.click(screen.getByRole('button',{name:'Consultar status'}));
    await act(async()=>{await vi.advanceTimersByTimeAsync(6000);});
    expect(screen.getByText('Baixar vídeo MP4')).toBeInTheDocument();
    expect(mocks.start).not.toHaveBeenCalled();
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { darkPixelFraction, reviewVideoMetadata, reviewVideoSamples, inspectVideoDelivery } from '@/lib/ad-studio/video-delivery-review';
import { VideoQualityReview } from '@/components/shared/video-quality-review';

vi.mock('@/lib/ad-studio/video-delivery-review', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/ad-studio/video-delivery-review')>();
  return { ...actual, inspectVideoDelivery: vi.fn() };
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const metadata = { width: 720, height: 1280, duration: 8 };
const samples = [0.8, 2.4, 4, 6, 7.52].map(time => ({ time, darkFraction: 0.2 }));
describe('Video delivery review', () => {
  it('checks measured duration, resolution and ratio, not a claimed production score', () => {
    expect(reviewVideoMetadata(metadata, 8, 9 / 16).map(check => check.status)).toEqual(['pass','pass','pass']);
    expect(reviewVideoMetadata({width: 360,height: 640,duration: 5}, 8, 16 / 9).map(check => check.status)).toEqual(['attention','attention','attention']);
    expect(reviewVideoMetadata({width: 0,height: 0,duration: NaN}, 8, 9 / 16).every(check => check.status === 'unavailable')).toBe(true);
  });
  it('warns about nearly black samples without claiming an intentional dark scene is bad', () => {
    expect(darkPixelFraction(new Uint8ClampedArray([0,0,0,255,255,255,255,255]))).toBe(0.5);
    expect(reviewVideoSamples(samples).status).toBe('pass');
    expect(reviewVideoSamples([{ ...samples[0]!, darkFraction: .95 }, ...samples.slice(1)]).status).toBe('attention');
    expect(reviewVideoSamples(samples.slice(0, 4)).status).toBe('unavailable');
  });
  it('requires an explicit check, never reports creative approval until user confirms all criteria', async () => {
    vi.mocked(inspectVideoDelivery).mockResolvedValue({ metadata, samples });
    render(<VideoQualityReview source="test.mp4" expectedSeconds={8} expectedRatio={9/16} player={{current:null}} />);
    expect(screen.getByText(/qualidade ainda não verificada/)).toBeInTheDocument();
    expect(inspectVideoDelivery).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name:'Verificar vídeo'}));
    await screen.findByText('Duração · OK');
    expect(screen.getByText(/revise imagem e som/)).toBeInTheDocument();
    const checks = screen.getAllByRole('checkbox');
    checks.forEach(check => fireEvent.click(check));
    expect(screen.getByText(/revisão confirmada por você/)).toBeInTheDocument();
    fireEvent.click(checks[0]!);
    expect(screen.queryByText(/revisão confirmada por você/)).not.toBeInTheDocument();
  });
  it('does not certify unavailable frame inspection or carry review across films', async () => {
    vi.mocked(inspectVideoDelivery).mockResolvedValue({ metadata, samples: [] });
    const { rerender } = render(<VideoQualityReview source="a.mp4" expectedSeconds={8} player={{current:null}} />);
    fireEvent.click(screen.getByRole('button', {name:'Verificar vídeo'}));
    await screen.findByText('Visibilidade dos quadros · Não verificado');
    screen.getAllByRole('checkbox').forEach(check => fireEvent.click(check));
    expect(screen.queryByText(/revisão confirmada por você/)).not.toBeInTheDocument();
    rerender(<VideoQualityReview source="b.mp4" expectedSeconds={8} player={{current:null}} />);
    await waitFor(() => expect(screen.getByText(/qualidade ainda não verificada/)).toBeInTheDocument());
    expect(screen.getByText(/0\/4/)).toBeInTheDocument();
  });
  it('reports probe failure honestly and keeps manual review usable', async () => {
    vi.mocked(inspectVideoDelivery).mockRejectedValue(new Error('CORS'));
    render(<VideoQualityReview source="test.mp4" expectedSeconds={8} player={{current:null}} />);
    fireEvent.click(screen.getByRole('button', {name:'Verificar vídeo'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('Verificação indisponível');
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
  });
});

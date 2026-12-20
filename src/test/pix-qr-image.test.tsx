import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PixQrImage, pixProviderImage } from '@/components/billing/pix-qr-image';

const { encode } = vi.hoisted(() => ({ encode: vi.fn() }));
vi.mock('qrcode', () => ({ default: { toDataURL: encode } }));

const PROVIDER = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/q1sAAAAASUVORK5CYII=';
const LOCAL = 'data:image/png;base64,iVBORw0KGgoLOCAL';
describe('Pix QR rendering (no network or real payments)', () => {
  beforeEach(() => { encode.mockReset(); encode.mockResolvedValue(LOCAL); });
  afterEach(cleanup);

  it('shows the provider image immediately when both image and copy/paste code exist', () => {
    render(<PixQrImage paymentId="1" base64={PROVIDER} code="test-pix-code" />);
    expect(screen.getByAltText('QR Code Pix')).toHaveAttribute('src', `data:image/png;base64,${PROVIDER}`);
    expect(encode).not.toHaveBeenCalled();
  });

  it('accepts prefixed and wrapped PNG base64 without double-prefixing', () => {
    expect(pixProviderImage(`data:image/png;base64,\n${PROVIDER}\n`)).toBe(`data:image/png;base64,${PROVIDER}`);
    expect(pixProviderImage('https://unknown.example/qr.png')).toBeNull();
  });

  it('draws a code-only Pix locally with a four-module quiet zone', async () => {
    render(<PixQrImage paymentId="1" code="test-pix-code" />);
    expect(await screen.findByAltText('QR Code Pix')).toHaveAttribute('src', LOCAL);
    expect(encode).toHaveBeenCalledWith('test-pix-code', { width: 480, margin: 4, errorCorrectionLevel: 'M' });
  });

  it('falls back to local encoding when the provider PNG fails to load', async () => {
    render(<PixQrImage paymentId="1" base64={PROVIDER} code="test-pix-code" />);
    fireEvent.error(screen.getByAltText('QR Code Pix'));
    expect(await screen.findByAltText('QR Code Pix')).toHaveAttribute('src', LOCAL);
  });

  it('offers copy-and-paste rather than an infinite spinner if local encoding fails', async () => {
    encode.mockRejectedValue(new Error('encoder unavailable'));
    render(<PixQrImage paymentId="1" code="test-pix-code" />);
    expect(await screen.findByText(/Use o código Pix Copia e Cola abaixo/)).toBeInTheDocument();
    expect(screen.queryByAltText('QR Code Pix')).not.toBeInTheDocument();
  });

  it('does not display a previous charge while a new one is rendered', async () => {
    const { rerender } = render(<PixQrImage paymentId="1" base64={PROVIDER} />);
    expect(screen.getByAltText('QR Code Pix')).toBeInTheDocument();
    rerender(<PixQrImage paymentId="2" code="new-pix-code" />);
    expect(screen.queryByAltText('QR Code Pix')).not.toBeInTheDocument();
    expect(await screen.findByAltText('QR Code Pix')).toHaveAttribute('src', LOCAL);
    expect(encode).toHaveBeenCalledWith('new-pix-code', expect.any(Object));
  });
});

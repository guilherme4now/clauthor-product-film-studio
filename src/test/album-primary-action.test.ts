import { describe, expect, it } from 'vitest';
import { albumPrimaryAction } from '@/lib/studio/album-primary-action';

describe('Continuação do álbum para conta comum', () => {
  it('abre o pagamento depois de consumir a prévia gratuita', () => {
    expect(albumPrimaryAction({ hasPhoto: true, hasPreview: true, photosRemaining: 0, busy: false })).toBe('checkout');
  });
  it('abre o pagamento com saldo zerado mesmo depois de recarregar a página', () => {
    expect(albumPrimaryAction({ hasPhoto: true, hasPreview: false, photosRemaining: 0, busy: false })).toBe('checkout');
  });
  it('permite gerar com saldo disponível após a confirmação do pagamento', () => {
    expect(albumPrimaryAction({ hasPhoto: true, hasPreview: false, photosRemaining: 15, busy: false })).toBe('generate');
  });
  it('pede uma foto antes de iniciar a geração', () => {
    expect(albumPrimaryAction({ hasPhoto: false, hasPreview: false, photosRemaining: 1, busy: false })).toBe('upload');
  });
  it('não inicia outra ação enquanto está gerando', () => {
    expect(albumPrimaryAction({ hasPhoto: true, hasPreview: true, photosRemaining: 0, busy: true })).toBe('busy');
  });
  it('permite gerar a 1ª foto grátis para conta nova antes da prévia mesmo se o saldo inicial reportar 0', () => {
    expect(
      albumPrimaryAction({
        hasPhoto: true,
        hasPreview: false,
        photosRemaining: 0,
        busy: false,
        freePreviewAvailable: true,
      }),
    ).toBe('generate');
    // Depois da prévia já gerada, direciona para o pagamento normalmente
    expect(
      albumPrimaryAction({
        hasPhoto: true,
        hasPreview: true,
        photosRemaining: 0,
        busy: false,
        freePreviewAvailable: true,
      }),
    ).toBe('checkout');
  });
});
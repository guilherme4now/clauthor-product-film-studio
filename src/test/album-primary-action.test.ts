import { describe, expect, it } from 'vitest';
import { albumPrimaryAction, decidePostPaymentStudioAction, resolveAlbumBatchSelection } from '@/lib/studio/album-primary-action';

describe('Continuação do álbum para conta comum', () => {
  it('exige pagamento da sessão mesmo com saldo anterior ou prévia gratuita',()=>{
    expect(albumPrimaryAction({hasPhoto:true,hasPreview:false,photosRemaining:100,busy:false,freePreviewAvailable:true,hasPaidSession:false})).toBe('checkout');
  });
  it('permite retomar a sessão paga sem depender do saldo geral',()=>{
    expect(albumPrimaryAction({hasPhoto:true,hasPreview:false,photosRemaining:0,busy:false,hasPaidSession:true})).toBe('generate');
  });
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

  it('decidePostPaymentStudioAction reinicia para novo segmento em recompra e só auto-gera quando destravando prévia ou foto nova', () => {
    // Destravando prévia grátis atual -> gera automaticamente
    expect(
      decidePostPaymentStudioAction({
        hasFreshUploadedPhoto: true,
        hasWatermarkedPreview: true,
        hasCompletedPaidResults: false,
        isViewingSavedAlbum: false,
      }),
    ).toBe('generate_current');

    // Já terminou um álbum pago anterior e comprou outro álbum -> reinicia limpo para novo segmento sem queimar créditos no álbum velho
    expect(
      decidePostPaymentStudioAction({
        hasFreshUploadedPhoto: true,
        hasWatermarkedPreview: false,
        hasCompletedPaidResults: true,
        isViewingSavedAlbum: false,
      }),
    ).toBe('reset_for_new_album');

    // Visualizando álbum antigo do histórico e comprou novo álbum -> reinicia limpo preservando o antigo
    expect(
      decidePostPaymentStudioAction({
        hasFreshUploadedPhoto: false,
        hasWatermarkedPreview: false,
        hasCompletedPaidResults: false,
        isViewingSavedAlbum: true,
      }),
    ).toBe('reset_for_new_album');
  });
});
describe('Seleção explícita do álbum', () => {
  const scenes = [{ id: 'pet-1' }, { id: 'pet-2' }];
  it('não preenche novamente a seleção quando o cliente escolhe limpar', () => {
    expect(resolveAlbumBatchSelection(scenes, [])).toEqual([]);
  });
  it('não gera cenas de outra categoria nem repete seleções', () => {
    expect(resolveAlbumBatchSelection(scenes, ['natal-1', 'pet-2', 'pet-2'])).toEqual([scenes[1]]);
  });
  it('limita a seleção a quinze cenas', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: String(i) }));
    expect(resolveAlbumBatchSelection(many, many.map(({ id }) => id))).toHaveLength(15);
  });
});

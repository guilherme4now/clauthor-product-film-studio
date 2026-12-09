import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearSharedAlbumSelection,
  loadSharedAlbumSelection,
  removeSharedAlbumScene,
  toggleSharedAlbumScene,
} from '@/lib/studio/album-selection-store';
import { normalizeMercadoPagoStatus } from '@/lib/billing/payments-ledger.server';
import { getNfseIssuerStatus, validateFiscalCustomerData } from '@/lib/billing/nfse.server';
import { SINGLE_ALBUM_OFFER } from '@/lib/billing/pricing-catalog';

describe('Auditoria SaaS — Fluxos Críticos (Seleção Compartilhada, Pagamentos, Fiscal)', () => {
  beforeEach(() => {
    clearSharedAlbumSelection();
  });

  it('mantém seleção compartilhada persistente entre estúdio, login e chat (toggle, remove, clear)', () => {
    const first = toggleSharedAlbumScene({
      id: 'scene-casal-1',
      albumId: 'album-casal',
      title: 'Casal na Neve',
      src: '/images/test-1.jpg',
      subjectType: 'familia',
    });
    expect(first.selectedSceneIds).toEqual(['scene-casal-1']);
    expect(first.albumId).toBe('album-casal');

    const second = toggleSharedAlbumScene({
      id: 'scene-casal-2',
      albumId: 'album-casal',
      title: 'Casal Lareira',
      src: '/images/test-2.jpg',
      subjectType: 'familia',
    });
    expect(second.selectedSceneIds).toEqual(['scene-casal-1', 'scene-casal-2']);

    // Survives reload (fresh read from localStorage)
    const reloaded = loadSharedAlbumSelection();
    expect(reloaded.selectedSceneIds).toEqual(['scene-casal-1', 'scene-casal-2']);
    expect(reloaded.selectedScenes).toHaveLength(2);

    const afterRemove = removeSharedAlbumScene('scene-casal-1');
    expect(afterRemove.selectedSceneIds).toEqual(['scene-casal-2']);

    const cleared = clearSharedAlbumSelection();
    expect(cleared.selectedSceneIds).toEqual([]);
  });

  it('normaliza todos os status do Mercado Pago para o painel Admin', () => {
    expect(normalizeMercadoPagoStatus('approved')).toBe('approved');
    expect(normalizeMercadoPagoStatus('pending')).toBe('pending');
    expect(normalizeMercadoPagoStatus('in_process')).toBe('in_process');
    expect(normalizeMercadoPagoStatus('rejected')).toBe('rejected');
    expect(normalizeMercadoPagoStatus('cancelled')).toBe('cancelled');
    expect(normalizeMercadoPagoStatus('refunded')).toBe('refunded');
    expect(normalizeMercadoPagoStatus('charged_back')).toBe('refunded');
  });

  it('valida dados fiscais PF (CPF) e PJ (CNPJ) e nunca finge emissão de NFS-e sem emissor', () => {
    const pf = validateFiscalCustomerData({
      personType: 'pf',
      fullName: 'Maria Silva',
      cpf: '123.456.789-01',
      email: 'maria@exemplo.com',
    });
    expect(pf.valid).toBe(true);
    expect(pf.sanitized?.cpf).toBe('12345678901');

    const pj = validateFiscalCustomerData({
      personType: 'pj',
      companyName: 'Clauthor Studio LTDA',
      cnpj: '12.345.678/0001-99',
      email: 'financeiro@clauthor.com',
    });
    expect(pj.valid).toBe(true);
    expect(pj.sanitized?.cnpj).toBe('12345678000199');

    const bad = validateFiscalCustomerData({
      personType: 'pf',
      fullName: 'A',
      cpf: '123',
      email: 'invalido',
    });
    expect(bad.valid).toBe(false);

    const nfse = getNfseIssuerStatus();
    expect(nfse.regime).toBe('simples_nacional');
    expect(nfse.configured).toBe(false);
    expect(nfse.missingEnvVars.length).toBeGreaterThan(0);
  });

  it('não anuncia parcelamento sem juros na oferta do álbum', () => {
    expect(SINGLE_ALBUM_OFFER.installmentLabel.toLowerCase()).not.toContain('sem juros');
    expect(SINGLE_ALBUM_OFFER.description.toLowerCase()).not.toContain('sem juros');
    expect(SINGLE_ALBUM_OFFER.installmentsCount).toBe(5);
  });

  it('contabiliza comprador de álbum avulso Mercado Pago como R$ 50 (e não R$ 97) no Admin', async () => {
    const { computeAdminStats, resolveAccountRevenueBrl } = await import('@/lib/admin/admin-metrics');
    expect(
      resolveAccountRevenueBrl({ plan: 'essential', payment_provider: 'mercadopago' }),
    ).toBe(50);
    expect(
      resolveAccountRevenueBrl({ plan: 'essential', payment_provider: 'stripe' }),
    ).toBe(97);

    const stats = computeAdminStats(
      [
        {
          id: 'u-rodrigo',
          role: 'member',
          plan: 'essential',
          payment_provider: 'mercadopago',
          subscription_status: 'active',
          tokens_used: 1200,
          tokens_limit: 20000,
          created_at: new Date().toISOString(),
        },
      ],
      [],
    );
    expect(stats.mrr).toBe(50);
    expect(stats.arpu).toBe(50);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildProposalPublicLink,
  buildWhatsAppConfirmationUrl,
  CONTENT_PROPOSAL_PRESETS,
  decodeProposalShareToken,
  encodeProposalShareToken,
  loadClientSignatureProof,
  normalizeWhatsAppDigits,
  saveClientSignatureProof,
  VISUAL_PROPOSAL_TEMPLATES,
  type ProposalRecord,
} from '@/lib/proposals/proposal-contract-store';

function makeSampleProposal(): ProposalRecord {
  const now = '2026-12-08T12:00:00.000Z';
  return {
    id: 'prop-test-1',
    generatedByAI: true,
    templateId: 'luxury',
    contentPreset: 'corporativa-premium',
    issuerName: 'Studio Alfa',
    issuerDocument: '12.345.678/0001-99',
    issuerWhatsApp: '(11) 98888-7777',
    title: 'Identidade Visual & Campanha de Lançamento',
    clientName: 'Ana Paula',
    clientCompany: 'Clínica Lumina',
    clientEmail: 'ana@lumina.com.br',
    scopeSummary: 'Criação completa de campanha com 15 criativos em 2K e gestão mensal.',
    deliverables: ['15 criativos em 2K', 'Roteiros de Reels', 'Calendário editorial'],
    investmentLabel: 'R$ 4.800,00',
    paymentTerms: '50% no aceite via Pix + 50% na entrega',
    timeline: '15 dias úteis',
    validityDays: 7,
    differentials: ['Aprovação humana antes de publicar', 'Entrega em alta resolução'],
    status: 'Enviada',
    version: 2,
    createdAt: now,
    updatedAt: now,
    auditTrail: [],
    contract: {
      id: 'ctr-test-1',
      title: 'Contrato de Prestação de Serviços — Identidade Visual',
      status: 'Aguardando assinatura',
      version: 2,
      clauses: [
        { id: 'c1', title: 'Cláusula 1 — Objeto Customizado', body: 'Escopo customizado pelo usuário.' },
        { id: 'c2', title: 'Cláusula 2 — Pagamento', body: 'Pix em 2 parcelas.' },
      ],
      signatories: [],
      createdAt: now,
      updatedAt: now,
    },
  };
}

describe('Proposals 7 Templates, White-Label Share Link & Client Signature Proof', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('exposes all 5 visual templates and 2 content presets (7 templates total)', () => {
    expect(VISUAL_PROPOSAL_TEMPLATES.map((t) => t.id)).toEqual([
      'modern',
      'executive',
      'creative',
      'tech',
      'luxury',
    ]);
    expect(CONTENT_PROPOSAL_PRESETS.map((p) => p.id)).toEqual([
      'corporativa-premium',
      'rapida',
    ]);
  });

  it('round-trips share token preserving template, white-label issuer, WhatsApp, and custom edited clauses', () => {
    const original = makeSampleProposal();
    const token = encodeProposalShareToken(original);
    const decoded = decodeProposalShareToken(token);

    expect(decoded).not.toBeNull();
    expect(decoded?.templateId).toBe('luxury');
    expect(decoded?.contentPreset).toBe('corporativa-premium');
    expect(decoded?.issuerName).toBe('Studio Alfa');
    expect(decoded?.issuerDocument).toBe('12.345.678/0001-99');
    expect(decoded?.issuerWhatsApp).toBe('5511988887777');
    expect(decoded?.contract?.clauses).toHaveLength(2);
    expect(decoded?.contract?.clauses[0]?.title).toBe('Cláusula 1 — Objeto Customizado');

    const link = buildProposalPublicLink(original, 'https://clauthor.com/');
    expect(link).toBe(`https://clauthor.com/p/${token}`);
  });

  it('builds a direct WhatsApp confirmation URL targeting the issuer phone number with CPF/CNPJ and SHA-256', () => {
    const proposal = makeSampleProposal();
    expect(normalizeWhatsAppDigits('(11) 98888-7777')).toBe('5511988887777');

    const url = buildWhatsAppConfirmationUrl(proposal, {
      signerName: 'Ana Paula',
      signerDocument: '123.456.789-00',
      signedHash: 'abcdef0123456789abcdef0123456789',
      signedAt: '2026-12-08T15:00:00.000Z',
    });

    expect(url.startsWith('https://wa.me/5511988887777?text=')).toBe(true);
    const decodedText = decodeURIComponent(url.split('text=')[1] ?? '');
    expect(decodedText).toContain('Studio Alfa');
    expect(decodedText).toContain('123.456.789-00');
    expect(decodedText).toContain('abcdef0123456789abcdef01');
  });

  it('persists client signature receipt in localStorage so refreshing /p/:token keeps the certificate', () => {
    saveClientSignatureProof('tok-abc', {
      signerName: 'Ana Paula',
      signerDocument: '123.456.789-00',
      signerEmail: 'ana@lumina.com.br',
      signatureDataUrl: 'data:image/png;base64,AAA',
      signedHash: 'sha256-test-hash',
      signedAt: '2026-12-08T15:00:00.000Z',
      userAgent: 'TestAgent',
    });

    const loaded = loadClientSignatureProof('tok-abc');
    expect(loaded).not.toBeNull();
    expect(loaded?.signedHash).toBe('sha256-test-hash');
    expect(loaded?.signerDocument).toBe('123.456.789-00');
  });

  it('generates a valid Banco Central Pix BR Code with CRC16 and round-trips issuerPixKey in share token', async () => {
    const { buildPixBrCode, crc16Ccitt, parseBrlAmount } = await import('@/lib/proposals/pix-brcode');
    expect(parseBrlAmount('R$ 4.800,00')).toBe(4800);
    expect(parseBrlAmount('R$ 1.250,50')).toBe(1250.5);

    const code = buildPixBrCode({
      pixKey: '12345678000199',
      merchantName: 'Studio Alfa',
      amount: 4800,
      txid: 'PROPTEST1',
    });
    expect(code.startsWith('000201')).toBe(true);
    expect(code).toContain('br.gov.bcb.pix');
    expect(code).toContain('12345678000199');
    expect(code).toContain('54074800.00');
    const bodyWithoutCrc = code.slice(0, -4);
    expect(code.slice(-4)).toBe(crc16Ccitt(bodyWithoutCrc));

    const withPix = { ...makeSampleProposal(), issuerPixKey: 'financeiro@studioalfa.com.br' };
    const decoded = decodeProposalShareToken(encodeProposalShareToken(withPix));
    expect(decoded?.issuerPixKey).toBe('financeiro@studioalfa.com.br');
  });
});

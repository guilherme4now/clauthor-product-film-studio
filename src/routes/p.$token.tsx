import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  MessageCircle,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { ProposalTemplateRenderer } from '@/components/proposals/proposal-template-renderer';
import { SignaturePad } from '@/components/proposals/signature-pad';
import { buildPixBrCode, parseBrlAmount } from '@/lib/proposals/pix-brcode';
import {
  buildDefaultClauses,
  buildWhatsAppConfirmationUrl,
  computeDocumentSha256,
  decodeProposalShareToken,
  listProposals,
  loadClientSignatureProof,
  saveClientSignatureProof,
  type ClientSignatureProof,
  type ProposalRecord,
} from '@/lib/proposals/proposal-contract-store';
import {
  fetchPublicProposalByToken,
  signPublicProposalByToken,
} from '@/lib/proposals/proposal-supabase';

export const Route = createFileRoute('/p/$token')({
  head: () => ({
    meta: [
      { title: 'Proposta Comercial — Visualização e Aceite Digital' },
      { name: 'description', content: 'Visualize, aprove e assine sua proposta comercial com segurança.' },
    ],
  }),
  component: PublicProposalPage,
});

function formatCpfCnpjInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

function PublicProposalPage() {
  const { token } = Route.useParams();
  const [proposal, setProposal] = useState<ProposalRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<'proposal' | 'sign' | 'signed'>('proposal');

  // Signer legal identification fields
  const [signerName, setSignerName] = useState('');
  const [signerDocument, setSignerDocument] = useState('');
  const [signerEmail, setSignerEmail] = useState('');
  const [acceptedLegalTerms, setAcceptedLegalTerms] = useState(false);

  // Persisted signed receipt
  const [proof, setProof] = useState<ClientSignatureProof | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      // 1. Try cloud-synced proposal from Supabase `public.proposals`
      const remote = await fetchPublicProposalByToken(token);
      if (!active) return;

      if (remote) {
        setProposal(remote.proposal);
        setSignerName(remote.proposal.clientName || '');
        setSignerEmail(remote.proposal.clientEmail || '');
        const existingProof = remote.clientSignature ?? loadClientSignatureProof(token);
        if (existingProof) {
          setProof(existingProof);
          setStep('signed');
        }
        setLoading(false);
        return;
      }

      // 2. Fallback to self-contained encoded URL token or local store
      const decoded = decodeProposalShareToken(token);
      const resolved = decoded ?? listProposals().find((p) => p.id === token) ?? null;
      setProposal(resolved);
      if (resolved) {
        setSignerName(resolved.clientName || '');
        setSignerEmail(resolved.clientEmail || '');
        const existingProof = resolved.clientSignature ?? loadClientSignatureProof(token);
        if (existingProof) {
          setProof(existingProof);
          setStep('signed');
        }
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050507] px-5 text-center text-white">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-[#E5484D]" />
          <p className="text-sm text-zinc-400">Carregando proposta e contrato…</p>
        </div>
      </div>
    );
  }

  if (!proposal) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050507] px-5 text-center text-white">
        <div className="max-w-md">
          <h1 className="font-[family-name:var(--font-sora)] text-2xl font-semibold">
            Proposta não encontrada
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Verifique se o link foi copiado completo ou peça um novo envio pelo WhatsApp.
          </p>
        </div>
      </div>
    );
  }

  const clauses = proposal.contract?.clauses ?? buildDefaultClauses(proposal);
  const cleanDocDigits = signerDocument.replace(/\D/g, '');
  const canSign =
    signerName.trim().length >= 3 &&
    (cleanDocDigits.length === 11 || cleanDocDigits.length === 14) &&
    acceptedLegalTerms;

  const handleConfirmSignature = async (dataUrl: string, rubrica?: string) => {
    if (!canSign) return;
    const now = new Date().toISOString();
    const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown';
    const hash = await computeDocumentSha256(
      JSON.stringify({
        proposalId: proposal.id,
        title: proposal.title,
        issuerName: proposal.issuerName ?? '',
        signerName: signerName.trim(),
        signerDocument: signerDocument.trim(),
        signerEmail: signerEmail.trim(),
        rubrica: rubrica ?? '',
        investment: proposal.investmentLabel,
        clauses,
        signedAt: now,
        userAgent,
      }),
    );

    const newProof: ClientSignatureProof = {
      signerName: signerName.trim(),
      signerDocument: signerDocument.trim(),
      signerEmail: signerEmail.trim(),
      signatureDataUrl: dataUrl,
      rubrica,
      signedHash: hash,
      signedAt: now,
      userAgent,
    };

    saveClientSignatureProof(token, newProof);
    // Atomically lock & sync signature to Supabase `public.proposals`
    const updatedRemote = await signPublicProposalByToken(token, newProof);
    if (updatedRemote) {
      setProposal(updatedRemote);
    }
    setProof(newProof);
    setStep('signed');
  };

  const whatsappConfirmUrl = proof ? buildWhatsAppConfirmationUrl(proposal, proof) : '';

  return (
    <div className="min-h-screen bg-[#050507] px-4 py-10 text-[#F5F5F7] sm:px-8 sm:py-14 print:bg-white print:px-0 print:py-0 print:text-black">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#7A7A85]">
            {proposal.issuerName ? (
              <>
                {proposal.issuerName} <span className="text-[#E5484D]">·</span> proposta oficial
              </>
            ) : (
              <>
                clauthor<span className="text-[#E5484D]">.</span> proposta oficial
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-zinc-300 hover:border-white/35 hover:text-white"
          >
            <Printer className="h-3.5 w-3.5" /> Baixar / Imprimir PDF
          </button>
        </div>

        {step === 'proposal' && (
          <ProposalTemplateRenderer
            proposal={proposal}
            actionLabel="Aceitar proposta e assinar contrato"
            onPrimaryAction={() => setStep('sign')}
          />
        )}

        {step === 'sign' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-6 print:border-zinc-300 print:bg-white print:text-black">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4 print:border-zinc-300">
                <div>
                  <span className="font-mono text-[11px] uppercase text-[#8E8E97] print:text-zinc-600">
                    Contrato vinculado à proposta
                  </span>
                  <h1 className="mt-1 font-[family-name:var(--font-sora)] text-xl font-semibold text-white print:text-black">
                    {proposal.title}
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('proposal')}
                  className="text-xs text-zinc-400 underline underline-offset-4 hover:text-white print:hidden"
                >
                  ← Revisar proposta
                </button>
              </div>
              <div className="mt-5 space-y-4">
                {clauses.map((c) => (
                  <div key={c.id} className="text-xs leading-relaxed text-zinc-300 print:text-zinc-800">
                    <strong className="block text-sm text-white print:text-black">{c.title}</strong>
                    <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Signer Legal Identification */}
            <div className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-6 print:hidden">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                Identificação do signatário (MP 2.200-2 / Lei 14.063/2020)
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[11px] text-zinc-400">Nome completo *</span>
                  <input
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="Seu nome completo"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-zinc-400">CPF ou CNPJ *</span>
                  <input
                    value={signerDocument}
                    onChange={(e) => setSignerDocument(formatCpfCnpjInput(e.target.value))}
                    placeholder="000.000.000-00"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-zinc-400">E-mail para comprovante</span>
                  <input
                    type="email"
                    value={signerEmail}
                    onChange={(e) => setSignerEmail(e.target.value)}
                    placeholder="voce@empresa.com.br"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                  />
                </label>
              </div>

              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={acceptedLegalTerms}
                  onChange={(e) => setAcceptedLegalTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span>
                  Declaro que li e concordo integralmente com o escopo, investimento ({proposal.investmentLabel}) e
                  cláusulas acima, reconhecendo a validade jurídica desta assinatura eletrônica.
                </span>
              </label>
            </div>

            {canSign ? (
              <SignaturePad
                signerName={signerName.trim()}
                onCancel={() => setStep('proposal')}
                onConfirm={(dataUrl, rubrica) => void handleConfirmSignature(dataUrl, rubrica)}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-5 text-center text-xs text-zinc-400 print:hidden">
                Preencha seu <strong>Nome completo</strong>, um <strong>CPF ou CNPJ válido</strong> e marque o aceite
                acima para liberar o quadro de assinatura.
              </div>
            )}
          </div>
        )}

        {step === 'signed' && proof && (
          <div className="rounded-[24px] border border-emerald-500/35 bg-[#0B0B0F] p-7 text-center sm:p-10 print:rounded-none print:border-zinc-300 print:bg-white print:text-black">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400 print:text-emerald-700" />
            <h1 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white print:text-black">
              Proposta aceita e contrato assinado!
            </h1>
            <p className="mt-2 text-sm text-zinc-300 print:text-zinc-700">
              Assinatura registrada em <strong>{new Date(proof.signedAt).toLocaleString('pt-BR')}</strong> por{' '}
              <strong className="text-white print:text-black">{proof.signerName}</strong> (CPF/CNPJ:{' '}
              {proof.signerDocument}){proof.rubrica ? ` · Rubrica: ${proof.rubrica}` : ''}.
            </p>
            <p className="mt-1 text-xs text-zinc-400 print:text-zinc-600">
              {proposal.title} · {proposal.investmentLabel}
              {proposal.issuerName ? ` · Emitido por ${proposal.issuerName}` : ''}
            </p>

            {proof.signatureDataUrl && (
              <div className="mt-5 flex justify-center">
                <img
                  src={proof.signatureDataUrl}
                  alt="Assinatura confirmada"
                  className="h-24 w-auto rounded-xl border border-white/15 bg-white p-2 print:border-zinc-300"
                />
              </div>
            )}

            <div className="mx-auto mt-5 max-w-xl rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-xs text-emerald-200 print:border-zinc-300 print:bg-zinc-50 print:text-black">
              <div className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-4 w-4 text-emerald-400 print:text-black" /> Certificado de Integridade SHA-256
              </div>
              <code className="mt-1 block break-all font-mono text-[11px] text-white print:text-black">
                {proof.signedHash}
              </code>
            </div>

            {/* Payment Link (Stripe, Mercado Pago, Asaas, InfinitePay, etc.) */}
            {proposal.issuerPaymentLink && /^https?:\/\//i.test(proposal.issuerPaymentLink.trim()) && (
              <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-white/12 bg-white/[0.03] p-5 text-left print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-emerald-400">
                      Link de pagamento direto
                    </span>
                    <p className="mt-0.5 text-xs text-zinc-300">
                      Conclua o pagamento com segurança diretamente com{' '}
                      <strong className="text-white">{proposal.issuerName || 'a contratada'}</strong>
                      {proposal.investmentLabel ? ` (${proposal.investmentLabel})` : ''}.
                    </p>
                  </div>
                  <a
                    href={proposal.issuerPaymentLink.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#050507] hover:bg-zinc-200"
                  >
                    Pagar agora <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}

            {/* QR Code Payment on page (never sent in WhatsApp text) */}
            {proposal.issuerPixKey && (() => {
              const pixAmount = parseBrlAmount(proposal.investmentLabel);
              const brCode = buildPixBrCode({
                pixKey: proposal.issuerPixKey,
                merchantName: proposal.issuerName || 'RECEBEDOR',
                amount: pixAmount,
                txid: proposal.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 20) || 'PROPOSTA',
              });
              if (!brCode) return null;
              const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=8&data=${encodeURIComponent(brCode)}`;
              return (
                <div className="mx-auto mt-4 max-w-xl rounded-2xl border border-white/12 bg-white/[0.03] p-5 text-left print:hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                    <div>
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-emerald-400">
                        QR Code de pagamento · {proposal.issuerName || 'Contratada'}
                      </span>
                      <p className="mt-0.5 text-xs text-zinc-300">
                        {proposal.investmentLabel ? `Valor: ${proposal.investmentLabel} · ` : ''}
                        Pagamento direto sem intermediação
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
                    {!qrFailed && (
                      <img
                        src={qrUrl}
                        alt="QR Code de pagamento"
                        onError={() => setQrFailed(true)}
                        className="h-36 w-36 shrink-0 rounded-xl border border-white/15 bg-white p-1.5"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
                      <p className="text-xs leading-relaxed text-zinc-300">
                        Escaneie o QR Code no app do seu banco ou copie o código abaixo para pagar diretamente para{' '}
                        <strong className="text-white">{proposal.issuerName || 'a contratada'}</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(brCode).catch(() => {});
                          setCopiedPix(true);
                          window.setTimeout(() => setCopiedPix(false), 2600);
                        }}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#050507] hover:bg-zinc-200"
                      >
                        {copiedPix ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedPix ? 'Código copiado!' : 'Copiar código de pagamento'}
                      </button>
                      <p className="text-[10.5px] text-zinc-500">
                        Confira o nome do recebedor no app do seu banco antes de confirmar.
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Nota Fiscal (NFS-e) — Coming Soon */}
            <div className="mx-auto mt-4 flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] px-5 py-3.5 text-left print:hidden">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300">
                  <FileText className="h-4 w-4" />
                </span>
                <div>
                  <strong className="block text-xs font-semibold text-white">
                    Nota Fiscal de Serviço (NFS-e)
                  </strong>
                  <span className="text-[11px] text-zinc-400">
                    Emissão automática integrada após assinatura e pagamento.
                  </span>
                </div>
              </div>
              <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                Em breve
              </span>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 print:hidden">
              <a
                href={whatsappConfirmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" />
                {proposal.issuerWhatsApp
                  ? `Enviar comprovante para ${proposal.issuerName || 'a empresa'} no WhatsApp`
                  : 'Confirmar aceite no WhatsApp'}
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-xs font-semibold text-white hover:bg-white/10"
              >
                <Printer className="h-4 w-4" /> Salvar comprovante PDF
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

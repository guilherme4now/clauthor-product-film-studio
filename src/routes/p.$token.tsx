import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { CheckCircle2, MessageCircle, Printer, ShieldCheck } from 'lucide-react';
import { ProposalTemplateRenderer } from '@/components/proposals/proposal-template-renderer';
import { SignaturePad } from '@/components/proposals/signature-pad';
import {
  buildDefaultClauses,
  computeDocumentSha256,
  decodeProposalShareToken,
  listProposals,
  type ProposalRecord,
} from '@/lib/proposals/proposal-contract-store';

export const Route = createFileRoute('/p/$token')({
  head: () => ({
    meta: [
      { title: 'Proposta Comercial — CLauthor' },
      { name: 'description', content: 'Visualize, aprove e assine sua proposta comercial com segurança.' },
    ],
  }),
  component: PublicProposalPage,
});

function PublicProposalPage() {
  const { token } = Route.useParams();
  const [proposal, setProposal] = useState<ProposalRecord | null>(null);
  const [step, setStep] = useState<'proposal' | 'sign' | 'signed'>('proposal');
  const [signatureUrl, setSignatureUrl] = useState<string>('');
  const [signedHash, setSignedHash] = useState<string>('');
  const [signedAt, setSignedAt] = useState<string>('');

  useEffect(() => {
    const decoded = decodeProposalShareToken(token);
    if (decoded) {
      setProposal(decoded);
      return;
    }
    const localMatch = listProposals().find((p) => p.id === token) ?? null;
    setProposal(localMatch);
  }, [token]);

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

  const handleConfirmSignature = async (dataUrl: string) => {
    const now = new Date().toISOString();
    const hash = await computeDocumentSha256(
      JSON.stringify({
        proposalId: proposal.id,
        title: proposal.title,
        clientName: proposal.clientName,
        investment: proposal.investmentLabel,
        clauses,
        signedAt: now,
      }),
    );
    setSignatureUrl(dataUrl);
    setSignedHash(hash);
    setSignedAt(now);
    setStep('signed');
  };

  const whatsappConfirmUrl = `https://wa.me/?text=${encodeURIComponent(
    `Olá! Acabei de aceitar e assinar a proposta "${proposal.title}" (${proposal.investmentLabel}). Código SHA-256: ${signedHash.slice(0, 16)}`,
  )}`;

  return (
    <div className="min-h-screen bg-[#050507] px-4 py-10 text-[#F5F5F7] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#7A7A85]">
            clauthor<span className="text-[#E5484D]">.</span> proposta oficial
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
            <div className="rounded-2xl border border-white/10 bg-[#0B0B0F] p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
                <div>
                  <span className="font-mono text-[11px] uppercase text-[#8E8E97]">
                    Contrato vinculado à proposta
                  </span>
                  <h1 className="mt-1 font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
                    {proposal.title}
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('proposal')}
                  className="text-xs text-zinc-400 underline underline-offset-4 hover:text-white"
                >
                  ← Revisar proposta
                </button>
              </div>
              <div className="mt-5 space-y-4">
                {clauses.map((c) => (
                  <div key={c.id} className="text-xs leading-relaxed text-zinc-300">
                    <strong className="block text-sm text-white">{c.title}</strong>
                    <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))}
              </div>
            </div>

            <SignaturePad
              signerName={proposal.clientName || 'Contratante'}
              onCancel={() => setStep('proposal')}
              onConfirm={(dataUrl) => void handleConfirmSignature(dataUrl)}
            />
          </div>
        )}

        {step === 'signed' && (
          <div className="rounded-[24px] border border-emerald-500/35 bg-[#0B0B0F] p-7 text-center sm:p-10">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
            <h1 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white">
              Proposta aceita e contrato assinado!
            </h1>
            <p className="mt-2 text-sm text-zinc-300">
              Assinatura registrada em {new Date(signedAt).toLocaleString('pt-BR')} para{' '}
              <strong className="text-white">{proposal.clientName}</strong>.
            </p>

            {signatureUrl && (
              <div className="mt-5 flex justify-center">
                <img
                  src={signatureUrl}
                  alt="Assinatura confirmada"
                  className="h-20 w-auto rounded-xl border border-white/15 bg-white p-2"
                />
              </div>
            )}

            <div className="mx-auto mt-5 max-w-xl rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-xs text-emerald-200">
              <div className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-4 w-4 text-emerald-400" /> Certificado de Integridade SHA-256
              </div>
              <code className="mt-1 block break-all font-mono text-[11px] text-white">{signedHash}</code>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a
                href={whatsappConfirmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" /> Confirmar aceite no WhatsApp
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

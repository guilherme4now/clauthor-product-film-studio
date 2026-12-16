import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquareText,
  Printer,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { ProposalContractCrossSell } from '@/components/proposals/proposal-contract-cross-sell';
import { ProposalTemplateRenderer } from '@/components/proposals/proposal-template-renderer';
import { SignaturePad } from '@/components/proposals/signature-pad';
import { buildPixBrCode, parseBrlAmount } from '@/lib/proposals/pix-brcode';
import {
  buildDefaultClauses,
  buildEmailRevisionMailtoUrl,
  buildWhatsAppConfirmationUrl,
  buildWhatsAppRevisionUrl,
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
import { notifyProposalClientFeedback } from '@/lib/proposals/proposal-email.functions';

export const Route = createFileRoute('/p/$token')({
  head: () => ({
    meta: [
      { title: 'Proposta & Contrato — Visualização e Assinatura Digital' },
      { name: 'description', content: 'Visualize, negocie e assine sua proposta ou contrato com segurança SHA-256.' },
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

const REVISION_QUICK_CHIPS = [
  'Ajustar parcelamento / forma de pagamento',
  'Ajustar prazo de entrega',
  'Revisar um item do escopo',
  'Tirar uma dúvida antes de assinar',
];

function PublicProposalPage() {
  const { token } = Route.useParams();
  const sendFeedbackEmail = useServerFn(notifyProposalClientFeedback);
  const [proposal, setProposal] = useState<ProposalRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<'proposal' | 'sign' | 'signed'>('proposal');

  // Signer legal identification fields
  const [signerName, setSignerName] = useState('');
  const [signerDocument, setSignerDocument] = useState('');
  const [signerEmail, setSignerEmail] = useState('');
  const [acceptedLegalTerms, setAcceptedLegalTerms] = useState(false);

  // Client adjustment / decline drawer
  const [feedbackDrawer, setFeedbackDrawer] = useState<'closed' | 'revision' | 'decline'>('closed');
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState<{
    kind: 'revision' | 'decline';
    message: string;
    emailDelivered: boolean;
    note?: string;
  } | null>(null);

  // Persisted signed receipt
  const [proof, setProof] = useState<ClientSignatureProof | null>(null);
  const [copiedPix, setCopiedPix] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const wantsContractOnlyFromQuery =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('modo') === 'contrato';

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
        } else if (wantsContractOnlyFromQuery || remote.proposal.documentMode === 'contract_only') {
          setStep('sign');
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
        } else if (wantsContractOnlyFromQuery || resolved.documentMode === 'contract_only') {
          setStep('sign');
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
          <Loader2 className="h-6 w-6 animate-spin text-white" />
          <p className="text-xs tracking-wide text-zinc-400">Carregando documento oficial…</p>
        </div>
      </div>
    );
  }

  if (!proposal) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050507] px-5 text-center text-white">
        <div className="max-w-md rounded-3xl border border-white/15 bg-[#09090C] p-8 shadow-[0_0_48px_-16px_rgba(255,255,255,0.2)]">
          <h1 className="font-[family-name:var(--font-sora)] text-xl font-semibold text-white">
            Documento não encontrado
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Verifique se o link foi copiado completo ou peça um novo envio pelo WhatsApp.
          </p>
        </div>
      </div>
    );
  }

  const isContractOnly =
    proposal.documentMode === 'contract_only' ||
    (typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('modo') === 'contrato');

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
    const updatedRemote = await signPublicProposalByToken(token, newProof);
    if (updatedRemote) {
      setProposal(updatedRemote);
    }
    setProof(newProof);
    setStep('signed');
  };

  const handleSubmitClientFeedback = async (kind: 'revision' | 'decline') => {
    const cleanMsg = feedbackText.trim();
    if (kind === 'revision' && cleanMsg.length < 3) return;
    setFeedbackSending(true);
    try {
      let emailDelivered = false;
      let note = '';
      if (proposal.issuerEmail) {
        const res = await sendFeedbackEmail({
          data: {
            issuerEmail: proposal.issuerEmail,
            issuerName: proposal.issuerName || 'CLauthor',
            clientName: signerName.trim() || proposal.clientName || 'Cliente',
            proposalTitle: proposal.title,
            investmentLabel: proposal.investmentLabel,
            kind,
            message: cleanMsg || (kind === 'decline' ? 'Não vou seguir no momento.' : 'Gostaria de ajustar alguns detalhes.'),
          },
        });
        emailDelivered = res.ok;
        note = res.ok ? res.message : res.error;
      }
      setFeedbackSent({
        kind,
        message: cleanMsg || (kind === 'decline' ? 'Não vou seguir no momento.' : 'Gostaria de ajustar alguns detalhes.'),
        emailDelivered,
        note,
      });
      setFeedbackDrawer('closed');
    } catch {
      setFeedbackSent({
        kind,
        message: cleanMsg || 'Gostaria de ajustar alguns detalhes.',
        emailDelivered: false,
      });
      setFeedbackDrawer('closed');
    } finally {
      setFeedbackSending(false);
    }
  };

  const whatsappConfirmUrl = proof ? buildWhatsAppConfirmationUrl(proposal, proof) : '';

  const renderFeedbackModule = () => (
    <div className="mt-5 space-y-3 print:hidden">
      {feedbackSent ? (
        <div className="rounded-2xl border border-white/20 bg-[#09090C] p-5 shadow-[0_0_32px_-14px_rgba(255,255,255,0.22)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                {feedbackSent.kind === 'revision' ? 'Em revisão' : 'Retorno registrado'}
              </span>
              <h3 className="mt-2 text-sm font-semibold text-white">
                {feedbackSent.kind === 'revision'
                  ? 'Pedido de ajuste pronto — avise direto no WhatsApp ou e-mail'
                  : 'Retorno registrado — obrigado por avisar'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                {feedbackSent.emailDelivered
                  ? 'Notificação enviada automaticamente por e-mail para o responsável.'
                  : 'Envie sua mensagem com 1 clique abaixo para agilizar o atendimento.'}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <a
              href={buildWhatsAppRevisionUrl(
                proposal,
                feedbackSent.kind,
                feedbackSent.message,
                signerName || proposal.clientName,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-[#050507] transition-opacity hover:opacity-90"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Enviar mensagem pronta no WhatsApp
            </a>
            {!feedbackSent.emailDelivered && proposal.issuerEmail && (
              <a
                href={buildEmailRevisionMailtoUrl(
                  proposal,
                  feedbackSent.kind,
                  feedbackSent.message,
                  signerName || proposal.clientName,
                )}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2.5 text-xs font-semibold text-white hover:border-white/45"
              >
                <Mail className="h-3.5 w-3.5" /> Enviar por E-mail
              </a>
            )}
            <button
              type="button"
              onClick={() => setFeedbackSent(null)}
              className="text-xs text-zinc-400 underline underline-offset-4 hover:text-white"
            >
              Voltar ao documento
            </button>
          </div>
        </div>
      ) : feedbackDrawer === 'closed' ? (
        <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#09090C] px-5 py-3.5">
          <span className="text-xs text-zinc-400">Precisa ajustar prazo, valor ou escopo antes de assinar?</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFeedbackText('');
                setFeedbackDrawer('revision');
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.04] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:border-white/45 hover:bg-white/[0.1]"
            >
              <MessageSquareText className="h-3.5 w-3.5" /> Pedir ajuste / negociar
            </button>
            <button
              type="button"
              onClick={() => {
                setFeedbackText('');
                setFeedbackDrawer('decline');
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-1.5 text-xs text-zinc-400 transition-colors hover:border-white/25 hover:text-white"
            >
              <XCircle className="h-3.5 w-3.5" /> Não aceitar agora
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/20 bg-[#09090C] p-5 shadow-[0_0_36px_-16px_rgba(255,255,255,0.22)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400">
                {feedbackDrawer === 'revision' ? 'Solicitar ajuste · Em revisão' : 'Recusar proposta'}
              </span>
              <h3 className="mt-1 text-sm font-semibold text-white">
                {feedbackDrawer === 'revision'
                  ? 'O que você gostaria de ajustar?'
                  : 'Quer deixar um motivo rápido? (opcional)'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackDrawer('closed')}
              className="text-xs text-zinc-400 hover:text-white"
            >
              Cancelar
            </button>
          </div>

          {feedbackDrawer === 'revision' && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {REVISION_QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() =>
                    setFeedbackText((prev) => (prev.trim() ? `${prev.trim()} · ${chip}` : chip))
                  }
                  className="rounded-full border border-white/15 bg-white/[0.03] px-3 py-1 text-[11px] text-zinc-300 transition-colors hover:border-white/40 hover:text-white"
                >
                  + {chip}
                </button>
              ))}
            </div>
          )}

          <textarea
            rows={3}
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder={
              feedbackDrawer === 'revision'
                ? 'Ex.: Gostaria de parcelar em 3x ou começar no dia 15…'
                : 'Ex.: Vamos deixar para o próximo mês…'
            }
            className="mt-3 w-full rounded-xl border border-white/15 bg-[#050507] p-3 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-white/45 focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <a
              href={buildWhatsAppRevisionUrl(
                proposal,
                feedbackDrawer,
                feedbackText,
                signerName || proposal.clientName,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-white/45"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Ir direto ao WhatsApp
            </a>
            <button
              type="button"
              disabled={feedbackSending || (feedbackDrawer === 'revision' && feedbackText.trim().length < 3)}
              onClick={() => void handleSubmitClientFeedback(feedbackDrawer)}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold text-[#050507] transition-opacity hover:opacity-90 disabled:opacity-45"
            >
              {feedbackSending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
              {feedbackDrawer === 'revision' ? 'Enviar pedido de ajuste' : 'Confirmar retorno'}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#050507] px-4 py-10 text-[#F5F5F7] sm:px-8 sm:py-14 print:bg-white print:px-0 print:py-0 print:text-black">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-400">
            {proposal.issuerName || 'CLauthor'} · {isContractOnly ? 'contrato oficial' : 'proposta oficial'}
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3.5 py-1.5 text-xs text-zinc-200 transition-colors hover:border-white/40 hover:text-white"
          >
            <Printer className="h-3.5 w-3.5" /> Baixar / Imprimir PDF
          </button>
        </div>

        {step === 'proposal' && (
          <>
            <ProposalTemplateRenderer
              proposal={proposal}
              actionLabel="Aceitar proposta e assinar contrato"
              onPrimaryAction={() => setStep('sign')}
            />
            {renderFeedbackModule()}
          </>
        )}

        {step === 'sign' && (
          <div className="space-y-6">
            <div className="rounded-[24px] border border-white/18 bg-[#09090C] p-6 shadow-[0_0_48px_-18px_rgba(255,255,255,0.22)] sm:p-8 print:rounded-none print:border-zinc-300 print:bg-white print:text-black print:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-5 print:border-zinc-300">
                <div>
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-zinc-400 print:text-zinc-600">
                    {isContractOnly ? 'Contrato de prestação de serviços' : 'Contrato vinculado à proposta'}
                  </span>
                  <h1 className="mt-1 font-[family-name:var(--font-sora)] text-xl font-semibold text-white sm:text-2xl print:text-black">
                    {proposal.title}
                  </h1>
                  <p className="mt-1 text-xs text-zinc-400 print:text-zinc-600">
                    {proposal.investmentLabel} · {proposal.paymentTerms} · Prazo: {proposal.timeline}
                  </p>
                </div>
                {!isContractOnly && (
                  <button
                    type="button"
                    onClick={() => setStep('proposal')}
                    className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-zinc-300 hover:border-white/40 hover:text-white print:hidden"
                  >
                    ← Revisar proposta
                  </button>
                )}
              </div>
              <div className="mt-6 space-y-5">
                {clauses.map((c) => (
                  <div key={c.id} className="text-xs leading-relaxed text-zinc-300 print:text-zinc-800">
                    <strong className="block text-sm font-semibold text-white print:text-black">{c.title}</strong>
                    <p className="mt-1.5 whitespace-pre-wrap">{c.body}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Signer Legal Identification */}
            <div className="rounded-[24px] border border-white/15 bg-[#09090C] p-6 print:hidden">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white">
                <Lock className="h-3.5 w-3.5 text-white" />
                Identificação do signatário (MP 2.200-2 / Lei 14.063/2020)
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[11px] text-zinc-400">Nome completo *</span>
                  <input
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="Seu nome completo"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#050507] px-3.5 py-2.5 text-xs text-white focus:border-white/45 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-zinc-400">CPF ou CNPJ *</span>
                  <input
                    value={signerDocument}
                    onChange={(e) => setSignerDocument(formatCpfCnpjInput(e.target.value))}
                    placeholder="000.000.000-00"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#050507] px-3.5 py-2.5 text-xs text-white focus:border-white/45 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-zinc-400">E-mail para comprovante</span>
                  <input
                    type="email"
                    value={signerEmail}
                    onChange={(e) => setSignerEmail(e.target.value)}
                    placeholder="voce@empresa.com.br"
                    className="mt-1 w-full rounded-xl border border-white/15 bg-[#050507] px-3.5 py-2.5 text-xs text-white focus:border-white/45 focus:outline-none"
                  />
                </label>
              </div>

              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/12 bg-white/[0.02] p-3.5 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={acceptedLegalTerms}
                  onChange={(e) => setAcceptedLegalTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-white"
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
                onCancel={isContractOnly ? undefined : () => setStep('proposal')}
                onConfirm={(dataUrl, rubrica) => void handleConfirmSignature(dataUrl, rubrica)}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-white/18 bg-white/[0.02] p-5 text-center text-xs text-zinc-400 print:hidden">
                Preencha seu <strong className="text-white">Nome completo</strong>, um{' '}
                <strong className="text-white">CPF ou CNPJ válido</strong> e marque o aceite acima para liberar o quadro
                de assinatura.
              </div>
            )}

            {isContractOnly && renderFeedbackModule()}
          </div>
        )}

        {step === 'signed' && proof && (
          <div className="rounded-[24px] border border-white/22 bg-[#09090C] p-7 text-center shadow-[0_0_52px_-16px_rgba(255,255,255,0.24)] sm:p-10 print:rounded-none print:border-zinc-300 print:bg-white print:text-black print:shadow-none">
            <CheckCircle2 className="mx-auto h-12 w-12 text-white print:text-black" />
            <h1 className="mt-4 font-[family-name:var(--font-sora)] text-2xl font-semibold text-white print:text-black">
              {isContractOnly ? 'Contrato assinado com sucesso!' : 'Proposta aceita e contrato assinado!'}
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
                  className="h-24 w-auto rounded-xl border border-white/20 bg-white p-2 print:border-zinc-300"
                />
              </div>
            )}

            <div className="mx-auto mt-5 max-w-xl rounded-xl border border-white/15 bg-white/[0.03] px-4 py-3 text-xs text-zinc-200 print:border-zinc-300 print:bg-zinc-50 print:text-black">
              <div className="inline-flex items-center gap-1.5 font-semibold text-white print:text-black">
                <ShieldCheck className="h-4 w-4 text-white print:text-black" /> Certificado de Integridade SHA-256
              </div>
              <code className="mt-1 block break-all font-mono text-[11px] text-zinc-300 print:text-black">
                {proof.signedHash}
              </code>
            </div>

            {/* Payment Link (Stripe, Mercado Pago, Asaas, InfinitePay, etc.) */}
            {proposal.issuerPaymentLink && /^https?:\/\//i.test(proposal.issuerPaymentLink.trim()) && (
              <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-white/15 bg-white/[0.03] p-5 text-left print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-zinc-400">
                      Link de pagamento direto
                    </span>
                    <p className="mt-0.5 text-xs text-zinc-300">
                      Conclua o pagamento diretamente com{' '}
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
                <div className="mx-auto mt-4 max-w-xl rounded-2xl border border-white/15 bg-white/[0.03] p-5 text-left print:hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                    <div>
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-zinc-400">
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
                        className="h-36 w-36 shrink-0 rounded-xl border border-white/20 bg-white p-1.5"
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
                        {copiedPix ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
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
              <span className="rounded-full border border-white/20 bg-white/[0.06] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-200">
                Em breve
              </span>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 print:hidden">
              <a
                href={whatsappConfirmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-bold text-[#050507] hover:bg-zinc-200"
              >
                <MessageCircle className="h-4 w-4" />
                {proposal.issuerWhatsApp
                  ? `Enviar comprovante para ${proposal.issuerName || 'a empresa'} no WhatsApp`
                  : 'Confirmar aceite no WhatsApp'}
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-xs font-semibold text-white hover:border-white/45 hover:bg-white/[0.06]"
              >
                <Printer className="h-4 w-4" /> Salvar comprovante PDF
              </button>
            </div>
          </div>
        )}

        <ProposalContractCrossSell
          contextLabel={
            proposal.documentMode === 'contract_only' || Boolean(proposal.contract)
              ? 'Contrato Digital'
              : 'Proposta Comercial'
          }
          clientName={proposal.clientName}
        />
      </div>
    </div>
  );
}

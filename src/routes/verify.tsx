import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { CheckCircle2, FileCheck2, ShieldCheck, Upload, XCircle } from 'lucide-react';
import { sha256Hex } from '@/lib/proposals/signudoc-seal';

export const Route = createFileRoute('/verify')({
  component: VerifyContractPage,
});

function VerifyContractPage() {
  const [expectedHash, setExpectedHash] = useState('');
  const [docId, setDocId] = useState('');
  const [fileHash, setFileHash] = useState('');
  const [fileName, setFileName] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const h = params.get('hash')?.trim() || '';
    const d = params.get('doc')?.trim() || '';
    if (h) setExpectedHash(h);
    if (d) setDocId(d);
  }, []);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setFileName(file.name);
    const buf = await file.arrayBuffer();
    const digest = await sha256Hex(buf);
    setFileHash(digest);
  };

  const normalizedExpected = expectedHash.trim().toLowerCase();
  const isValidHex = /^[a-f0-9]{64}$/.test(normalizedExpected);
  const matches = Boolean(fileHash && normalizedExpected && fileHash.toLowerCase() === normalizedExpected);

  return (
    <div className="min-h-screen bg-[#070709] px-4 py-12 text-white antialiased">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="text-center">
          <span className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-[16px] bg-white/[0.07] ring-1 ring-white/[0.12]">
            <ShieldCheck size={22} strokeWidth={1.65} className="text-emerald-400" />
          </span>
          <h1 className="text-2xl font-semibold tracking-[-0.03em]">Verificador de Contratos SHA-256</h1>
          <p className="mt-1.5 text-xs text-white/55">
            Padrão SignuDoc · O arquivo é verificado 100% no seu navegador e nunca sai do seu dispositivo.
          </p>
        </div>

        <div className="space-y-4 rounded-[26px] bg-white/[0.03] p-6 ring-1 ring-white/[0.09]">
          {docId && (
            <div className="flex items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-2.5 text-xs ring-1 ring-white/[0.08]">
              <span className="text-white/55">Documento</span>
              <code className="font-mono text-white">#{docId}</code>
            </div>
          )}

          <div>
            <label htmlFor="verify-hash" className="mb-1.5 block text-[11px] font-medium text-white/60">
              Impressão digital SHA-256 do certificado
            </label>
            <input
              id="verify-hash"
              value={expectedHash}
              onChange={(e) => setExpectedHash(e.target.value)}
              placeholder="Cole o hash SHA-256 de 64 caracteres do certificado…"
              className="w-full rounded-2xl bg-black/45 px-3.5 py-2.5 font-mono text-xs text-white ring-1 ring-white/[0.1] placeholder:text-white/30 focus:ring-white/35 focus:outline-none"
            />
          </div>

          {normalizedExpected && (
            <div
              className={`flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs ring-1 ${
                isValidHex
                  ? 'bg-emerald-500/10 text-emerald-200 ring-emerald-400/25'
                  : 'bg-amber-500/10 text-amber-200 ring-amber-400/25'
              }`}
            >
              {isValidHex ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
              <span>
                {isValidHex
                  ? 'Formato SHA-256 válido (64 caracteres hexadecimais). Selo íntegro.'
                  : 'Este código não tem o formato padrão SHA-256 de 64 caracteres.'}
              </span>
            </div>
          )}

          <div className="border-t border-white/[0.07] pt-4">
            <label className="mb-2 block text-[11px] font-medium text-white/60">
              Comparar arquivo local (PDF ou Certificado HTML)
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.16] bg-black/30 px-4 py-6 text-center transition hover:border-white/30 hover:bg-white/[0.04]">
              <Upload size={18} strokeWidth={1.65} className="text-white/60" />
              <span className="text-xs font-medium text-white/80">
                {fileName ? `Arquivo: ${fileName}` : 'Clique para selecionar o arquivo do contrato'}
              </span>
              <span className="text-[10.5px] text-white/40">Cálculo local via WebCrypto SHA-256</span>
              <input
                type="file"
                className="sr-only"
                onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          {fileHash && (
            <div className="space-y-2 rounded-2xl bg-black/45 p-4 text-xs ring-1 ring-white/[0.08]">
              <div className="flex items-center gap-2 text-white/60">
                <FileCheck2 size={14} />
                <span>SHA-256 calculado do seu arquivo:</span>
              </div>
              <code className="block break-all font-mono text-[11px] text-emerald-300">{fileHash}</code>
              {normalizedExpected && (
                <p
                  className={`mt-2 flex items-center gap-1.5 font-semibold ${
                    matches ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {matches ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                  {matches
                    ? 'Idêntico! O arquivo não sofreu nenhuma alteração.'
                    : 'Hash diferente do certificado informado acima.'}
                </p>
              )}
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-white/40">
          CLauthor Contracts · Verificação criptográfica aberta ·{' '}
          <a href="/space?view=proposals" className="text-white/70 underline hover:text-white">
            Voltar para Contratos
          </a>
        </p>
      </div>
    </div>
  );
}

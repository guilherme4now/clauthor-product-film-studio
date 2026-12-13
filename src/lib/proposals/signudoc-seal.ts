/**
 * SignuDoc-inspired Cryptographic SHA-256 Seal & Hash-Chained Audit Certificate.
 * Runs 100% in the browser via WebCrypto (`crypto.subtle`) with zero external server dependency:
 * - Hash-chains every lifecycle event (`created` → `signed` → `sealed`) so any tampering breaks the chain.
 * - Exports a clean, printable PDF-ready Audit Certificate HTML with public `/verify?hash=<fingerprint>` link.
 */

export type AuditChainEvent = {
  event: string;
  actor: string;
  timestamp: string;
  detail?: string;
};

export type SealedAuditEntry = AuditChainEvent & {
  prevHash: string;
  entryHash: string;
};

export async function sha256Hex(input: string | ArrayBuffer): Promise<string> {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Builds a tamper-evident hash chain over contract lifecycle events (SignuDoc pattern). */
export async function buildHashChainedAudit(events: AuditChainEvent[]): Promise<SealedAuditEntry[]> {
  const chain: SealedAuditEntry[] = [];
  let prevHash = '0000000000000000000000000000000000000000000000000000000000000000';
  for (const ev of events) {
    const payload = `${prevHash}|${ev.event}|${ev.actor}|${ev.timestamp}|${ev.detail ?? ''}`;
    const entryHash = await sha256Hex(payload);
    chain.push({ ...ev, prevHash, entryHash });
    prevHash = entryHash;
  }
  return chain;
}

function esc(v: string | undefined | null): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type AuditCertificateInput = {
  documentId: string;
  title: string;
  clientName: string;
  signerName: string;
  signerEmail?: string;
  signedAt: string;
  signedHash: string;
  totalValue?: string;
  verifyOrigin?: string;
  events: SealedAuditEntry[];
};

/** Generates a standalone, printable PDF-ready Audit Certificate HTML with hash-chained trail & /verify link. */
export function buildAuditCertificateHtml(input: AuditCertificateInput): string {
  const origin = (input.verifyOrigin || 'https://clauthor.com').replace(/\/$/, '');
  const verifyUrl = `${origin}/verify?hash=${encodeURIComponent(input.signedHash)}&doc=${encodeURIComponent(input.documentId)}`;
  const rows = input.events
    .map(
      (e, idx) => `<tr>
        <td>#${idx + 1}</td>
        <td><strong>${esc(e.event)}</strong>${e.detail ? `<br/><span class="muted">${esc(e.detail)}</span>` : ''}</td>
        <td>${esc(e.actor)}</td>
        <td>${esc(new Date(e.timestamp).toLocaleString('pt-BR'))}</td>
        <td class="mono">${esc(e.entryHash.slice(0, 18))}…</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Certificado de Auditoria · ${esc(input.title)}</title>
  <style>
    body{margin:0;background:#f5f5f7;color:#111114;font-family:-apple-system,BlinkMacSystemFont,'Inter',system-ui,sans-serif;padding:32px 16px}
    .sheet{max-width:820px;margin:0 auto;background:#fff;border-radius:20px;padding:40px;box-shadow:0 12px 40px rgba(0,0,0,.08);border:1px solid #e5e7eb}
    .top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:1px solid #e5e7eb;padding-bottom:20px}
    .badge{display:inline-block;background:#0a0a0c;color:#fff;font-size:11px;font-weight:700;padding:5px 12px;border-radius:999px;letter-spacing:.04em}
    h1{margin:10px 0 4px;font-size:22px;letter-spacing:-.02em}
    .muted{color:#6b7280;font-size:12px}
    .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:22px 0}
    .box{background:#fafafa;border:1px solid #e5e7eb;border-radius:12px;padding:14px}
    .box label{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#6b7280;margin-bottom:4px}
    .box strong{font-size:14px}
    .seal{background:#09090b;color:#fff;border-radius:14px;padding:18px;margin:20px 0}
    .seal code{display:block;margin-top:6px;word-break:break-all;font-family:ui-monospace,SFMono-Regular,monospace;font-size:12px;color:#34d399}
    table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}
    th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #e5e7eb;vertical-align:top}
    th{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#6b7280}
    .mono{font-family:ui-monospace,SFMono-Regular,monospace;font-size:11px;color:#374151}
    .foot{margin-top:26px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:11px;color:#6b7280;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px}
    a{color:#111114;font-weight:600}
    @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;border:0}}
  </style>
</head>
<body>
  <article class="sheet">
    <div class="top">
      <div>
        <span class="badge">CLAUTHOR SIGNUDOC SEAL · SHA-256</span>
        <h1>Certificado de Assinatura e Auditoria</h1>
        <p class="muted">Documento #${esc(input.documentId)} · Selo criptográfico verificável (MP 2.200-2/2001 · Lei 14.063/2020)</p>
      </div>
      <button onclick="window.print()" style="padding:8px 14px;border-radius:999px;border:1px solid #d1d5db;background:#fff;font-weight:600;cursor:pointer;font-size:12px">Imprimir / Salvar PDF</button>
    </div>

    <div class="grid">
      <div class="box"><label>Documento</label><strong>${esc(input.title)}</strong></div>
      <div class="box"><label>Cliente / Contratante</label><strong>${esc(input.clientName)}</strong></div>
      <div class="box"><label>Assinante</label><strong>${esc(input.signerName)}${input.signerEmail ? ` (${esc(input.signerEmail)})` : ''}</strong></div>
      <div class="box"><label>Data e Hora da Assinatura</label><strong>${esc(new Date(input.signedAt).toLocaleString('pt-BR'))}${input.totalValue ? ` · ${esc(input.totalValue)}` : ''}</strong></div>
    </div>

    <div class="seal">
      <span style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;opacity:.7">Impressão Digital SHA-256 do Contrato Assinado</span>
      <code>${esc(input.signedHash)}</code>
      <p style="margin:10px 0 0;font-size:11px;opacity:.8">Verifique a autenticidade publicamente em: <a href="${esc(verifyUrl)}" style="color:#fff">${esc(verifyUrl)}</a></p>
    </div>

    <h2 style="font-size:15px;margin:22px 0 6px">Trilha de Auditoria Encadeada (Hash-Chain)</h2>
    <p class="muted">Cada evento inclui o hash criptográfico do evento anterior. Qualquer alteração invalida a cadeia.</p>
    <table>
      <thead><tr><th>#</th><th>Evento</th><th>Responsável</th><th>Data/Hora</th><th>Hash Encadeado</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="foot">
      <span>Emitido por CLauthor Contracts · Padrão aberto SignuDoc SHA-256</span>
      <span>Verificação pública: ${esc(origin)}/verify</span>
    </div>
  </article>
</body>
</html>`;
}

import { useEffect, useState } from 'react';

/** Only accept inline PNGs from the provider; never send a Pix code to an external QR service. */
export function pixProviderImage(raw?: string): string | null {
  const value = raw?.trim().replace(/^data:image\/png;base64,/i, '').replace(/\s+/g, '');
  if (!value || !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(value)) return null;
  return `data:image/png;base64,${value}`;
}

type Props = { paymentId?: string; code?: string; base64?: string; className?: string };

export function PixQrImage(props: Props) {
  // Remount when the actual payment payload changes so old images cannot leak into new invoices.
  return <PixQrForPayment key={JSON.stringify([props.paymentId, props.code, props.base64])} {...props} />;
}

function PixQrForPayment({ code, base64, className }: Props) {
  const [providerFailed, setProviderFailed] = useState(false);
  const [localSrc, setLocalSrc] = useState<string | null>(null);
  const [localFailed, setLocalFailed] = useState(false);
  const provider = providerFailed ? null : pixProviderImage(base64);
  const pixCode = code?.trim();

  useEffect(() => {
    if (provider || !pixCode) return;
    let active = true;
    void import('qrcode')
      .then((m) => m.default.toDataURL(pixCode, { width: 480, margin: 4, errorCorrectionLevel: 'M' }))
      .then((src) => { if (active) setLocalSrc(src); })
      .catch(() => { if (active) setLocalFailed(true); });
    return () => { active = false; };
  }, [provider, pixCode]);

  const src = provider || (!localFailed ? localSrc : null);
  if (src) {
    return <img key={src} src={src} alt="QR Code Pix" className={className}
      onError={() => { if (provider) setProviderFailed(true); else setLocalFailed(true); }} />;
  }

  const generating = Boolean(pixCode && !localFailed);
  return (
    <div role="status" className="flex min-h-32 w-full max-w-56 flex-col items-center justify-center gap-2 px-3 text-center text-xs">
      {generating ? 'Gerando QR Code Pix…' : pixCode
        ? 'Não foi possível exibir o QR Code. Use o código Pix Copia e Cola abaixo.'
        : 'Não foi possível exibir o QR Code. Não faça outra cobrança; fale com o suporte.'}
    </div>
  );
}

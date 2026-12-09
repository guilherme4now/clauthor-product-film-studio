import type { FiscalCustomerData } from '@/lib/billing/payments-ledger.server';

export interface NfseIssuerConfigStatus {
  configured: boolean;
  provider: string | null;
  regime: 'simples_nacional';
  missingEnvVars: string[];
}

export interface NfseEmissionResult {
  ok: boolean;
  status: 'pending_issuer_config' | 'processing' | 'issued' | 'error';
  message: string;
  nfseNumber?: string;
  nfseUrl?: string;
}

const REQUIRED_NFSE_ENV = [
  'NFSE_PROVIDER',
  'NFSE_API_TOKEN',
  'COMPANY_CNPJ',
  'COMPANY_MUNICIPAL_INSCRIPTION',
  'NFSE_SERVICE_CODE',
] as const;

/**
 * Inspects whether a real external NFS-e issuer (e.g. Focus NFe, eNotas, NFe.io)
 * is configured for Simples Nacional emission. Never invents tax codes or fakes emission.
 */
export function getNfseIssuerStatus(): NfseIssuerConfigStatus {
  const missing = REQUIRED_NFSE_ENV.filter((key) => !process.env[key]?.trim());
  return {
    configured: missing.length === 0,
    provider: process.env.NFSE_PROVIDER?.trim() || null,
    regime: 'simples_nacional',
    missingEnvVars: [...missing],
  };
}

export function validateFiscalCustomerData(input: Partial<FiscalCustomerData> | undefined): {
  valid: boolean;
  sanitized?: FiscalCustomerData;
  error?: string;
} {
  if (!input || !input.personType) return { valid: false, error: 'Informe Pessoa Física ou Jurídica.' };
  const email = (input.email ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return { valid: false, error: 'Informe um e-mail fiscal válido para envio da nota.' };
  }

  if (input.personType === 'pf') {
    const cpf = (input.cpf ?? '').replace(/\D/g, '');
    const fullName = (input.fullName ?? '').trim();
    if (fullName.length < 3) return { valid: false, error: 'Informe o nome completo.' };
    if (cpf.length !== 11) return { valid: false, error: 'Informe um CPF válido com 11 dígitos.' };
    return {
      valid: true,
      sanitized: {
        personType: 'pf',
        fullName,
        cpf,
        email,
        address: input.address?.trim() || undefined,
      },
    };
  }

  const cnpj = (input.cnpj ?? '').replace(/\D/g, '');
  const companyName = (input.companyName ?? '').trim();
  if (companyName.length < 2) return { valid: false, error: 'Informe a Razão Social.' };
  if (cnpj.length !== 14) return { valid: false, error: 'Informe um CNPJ válido com 14 dígitos.' };
  return {
    valid: true,
    sanitized: {
      personType: 'pj',
      companyName,
      cnpj,
      municipalInscription: input.municipalInscription?.trim() || undefined,
      stateInscription: input.stateInscription?.trim() || undefined,
      email,
      address: input.address?.trim() || undefined,
    },
  };
}

/**
 * Prepares an NFS-e emission request. Never marks an invoice as `issued` without
 * confirmed external issuer response.
 */
export async function requestNfseEmission(params: {
  orderId: string;
  amountBrl: number;
  fiscal: FiscalCustomerData;
}): Promise<NfseEmissionResult> {
  const status = getNfseIssuerStatus();
  if (!status.configured) {
    return {
      ok: false,
      status: 'pending_issuer_config',
      message: `Dados fiscais (${params.fiscal.personType.toUpperCase()}) salvos no pedido ${params.orderId}. Emissão automática de NFS-e (Simples Nacional) aguarda configuração das credenciais do emissor: ${status.missingEnvVars.join(', ')}.`,
    };
  }

  return {
    ok: false,
    status: 'pending_issuer_config',
    message: `Provedor ${status.provider} detectado — conecte o endpoint específico do emissor homologado com seu contador (Simples Nacional) antes de emitir automaticamente.`,
  };
}

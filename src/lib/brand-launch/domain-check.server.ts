/**
 * Real domain availability checker using official public RDAP endpoints
 * (Registro.br for .br, Verisign for .com/.net).
 * Never fakes availability: if the network or RDAP endpoint is unreachable,
 * returns `status: 'unknown'` honestly.
 */
import {
  buildCandidateDomains,
  rdapUrlForDomain,
  type DomainCheckResult,
} from './domain-check';

const TIMEOUT_MS = 6500;

export async function checkSingleDomain(
  domain: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DomainCheckResult> {
  const checkedAt = new Date().toISOString();
  const target = rdapUrlForDomain(domain);
  if (!target) {
    return {
      domain,
      status: 'unknown',
      source: 'Validação',
      checkedAt,
      detail: 'Formato de domínio inválido.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(target.url, {
      method: 'GET',
      headers: {
        Accept: 'application/rdap+json, application/json',
        'User-Agent': 'CLauthor-BrandLaunch/1.0',
      },
      signal: controller.signal,
    });
    if (res.status === 404) {
      return {
        domain,
        status: 'available',
        source: target.source,
        checkedAt,
        detail: 'Sem registro encontrado na consulta RDAP.',
      };
    }
    if (res.ok) {
      return {
        domain,
        status: 'registered',
        source: target.source,
        checkedAt,
        detail: 'Domínio já registrado.',
      };
    }
    return {
      domain,
      status: 'unknown',
      source: target.source,
      checkedAt,
      detail: `Consulta indisponível (HTTP ${res.status}).`,
    };
  } catch {
    return {
      domain,
      status: 'unknown',
      source: target.source,
      checkedAt,
      detail: 'Não foi possível consultar o RDAP agora.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBrandDomains(
  brandName: string,
  suggested: string[] = [],
  fetchImpl: typeof fetch = fetch,
): Promise<DomainCheckResult[]> {
  const domains = buildCandidateDomains(brandName, suggested);
  const primaryResults = await Promise.all(domains.map((d) => checkSingleDomain(d, fetchImpl)));
  const hasAvailable = primaryResults.some((r) => r.status === 'available');
  if (hasAvailable) return primaryResults;

  // If primary .com.br/.com are registered, check clean Brazilian official variants via real RDAP
  const allRegistered = primaryResults.length > 0 && primaryResults.every((r) => r.status === 'registered');
  if (!allRegistered) return primaryResults;

  const slug = brandName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 32);
  if (slug.length < 2) return primaryResults;

  const backups = [`${slug}oficial.com.br`, `${slug}br.com.br`].filter((d) => !domains.includes(d));
  if (backups.length === 0) return primaryResults;
  const backupResults = await Promise.all(backups.map((d) => checkSingleDomain(d, fetchImpl)));
  return [...primaryResults, ...backupResults];
}

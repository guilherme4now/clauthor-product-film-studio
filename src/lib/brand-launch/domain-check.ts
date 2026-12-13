/**
 * Pure domain-candidate generator and strict domain validator.
 * Used before calling official public RDAP endpoints (Registro.br / Verisign).
 */

export type DomainStatus = 'available' | 'registered' | 'unknown';

export type DomainCheckResult = {
  domain: string;
  status: DomainStatus;
  source: string;
  checkedAt: string;
  detail?: string;
};

const VALID_DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,15}){1,2}$/;

export function slugifyDomainLabel(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 40);
}

export function isValidDomain(domain: string): boolean {
  const clean = domain.trim().toLowerCase();
  return clean.length <= 120 && VALID_DOMAIN_RE.test(clean);
}

export function buildCandidateDomains(brandName: string, suggested: string[] = []): string[] {
  const slug = slugifyDomainLabel(brandName);
  const candidates: string[] = [];
  if (slug.length >= 2) {
    candidates.push(`${slug}.com.br`, `${slug}.com`);
  }
  for (const s of suggested) {
    const clean = s
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];
    if (clean && isValidDomain(clean) && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  }
  return candidates.slice(0, 4);
}

/** Returns the official public RDAP lookup URL for a given validated domain. */
export function rdapUrlForDomain(domain: string): { url: string; source: string } | null {
  const clean = domain.trim().toLowerCase();
  if (!isValidDomain(clean)) return null;
  if (clean.endsWith('.br')) {
    return { url: `https://rdap.registro.br/domain/${encodeURIComponent(clean)}`, source: 'Registro.br RDAP' };
  }
  if (clean.endsWith('.com')) {
    return { url: `https://rdap.verisign.com/com/v1/domain/${encodeURIComponent(clean)}`, source: 'Verisign RDAP (.com)' };
  }
  if (clean.endsWith('.net')) {
    return { url: `https://rdap.verisign.com/net/v1/domain/${encodeURIComponent(clean)}`, source: 'Verisign RDAP (.net)' };
  }
  return { url: `https://rdap.org/domain/${encodeURIComponent(clean)}`, source: 'RDAP.org' };
}

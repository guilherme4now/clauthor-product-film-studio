const BRAZIL_COUNTRY_CODE = '55';
const BRAZIL_MOBILE_DIGITS = 11;

export function normalizeWhatsappDigits(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  const national = digits.length >= 12 && digits.startsWith(BRAZIL_COUNTRY_CODE)
    ? digits.slice(BRAZIL_COUNTRY_CODE.length)
    : digits;
  if (national.length !== BRAZIL_MOBILE_DIGITS) return null;
  return `${BRAZIL_COUNTRY_CODE}${national}`;
}

export function whatsappPseudoEmail(normalizedDigits: string): string {
  return `${normalizedDigits}@clauthor.app`;
}

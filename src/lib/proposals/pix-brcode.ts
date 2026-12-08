/**
 * Pure Banco Central do Brasil Pix BR Code (EMV QRCPS-MPM) generator.
 * Generates 100% valid static Pix "Copia e Cola" strings with CRC16-CCITT (0x1021)
 * so the end-customer pays directly to the issuer's own Pix key with 0% platform fee.
 */

function stripAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .\-/@+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function parseBrlAmount(raw?: string): number | undefined {
  if (!raw) return undefined;
  const match = raw.match(/(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/);
  if (!match) return undefined;
  const token = match[1];
  const normalized = token.includes(',')
    ? token.replace(/\./g, '').replace(',', '.')
    : token.replace(/\./g, '');
  const val = Number.parseFloat(normalized);
  return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : undefined;
}

export interface PixBrCodeInput {
  pixKey: string;
  merchantName: string;
  merchantCity?: string;
  amount?: number;
  txid?: string;
}

export function buildPixBrCode(input: PixBrCodeInput): string {
  const cleanKey = input.pixKey.trim();
  if (!cleanKey) return '';

  const name = (stripAccents(input.merchantName || 'CLAUTHOR').toUpperCase() || 'RECEBEDOR').slice(0, 25);
  const city = (stripAccents(input.merchantCity || 'SAO PAULO').toUpperCase() || 'SAO PAULO').slice(0, 15);
  const txid =
    (input.txid || '***')
      .replace(/[^A-Za-z0-9*]/g, '')
      .slice(0, 25) || '***';

  const merchantAccount = tlv('00', 'br.gov.bcb.pix') + tlv('01', cleanKey);

  let payload = '';
  payload += tlv('00', '01'); // Payload Format Indicator
  payload += tlv('26', merchantAccount); // Merchant Account Information (Pix)
  payload += tlv('52', '0000'); // Merchant Category Code
  payload += tlv('53', '986'); // Currency: BRL
  if (typeof input.amount === 'number' && Number.isFinite(input.amount) && input.amount > 0) {
    payload += tlv('54', input.amount.toFixed(2));
  }
  payload += tlv('58', 'BR'); // Country Code
  payload += tlv('59', name); // Merchant Name
  payload += tlv('60', city); // Merchant City
  payload += tlv('62', tlv('05', txid)); // Additional Data Field (txid)
  payload += '6304'; // CRC16 tag + length

  return `${payload}${crc16Ccitt(payload)}`;
}

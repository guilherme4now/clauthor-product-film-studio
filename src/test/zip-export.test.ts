import { describe, expect, it } from 'vitest';
import { buildZipBytes } from '@/lib/studio/zip-export';

describe('buildZipBytes', () => {
  it('builds a valid PKZIP archive containing all entries with local headers, central directory, and EOCD', () => {
    const encoder = new TextEncoder();
    const bytes = buildZipBytes([
      { filename: 'foto-01.png', data: encoder.encode('PNG_DATA_1') },
      { filename: 'foto-02.png', data: encoder.encode('PNG_DATA_2_LONGER') },
    ]);

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // Local file header signature PK\x03\x04
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // End of central directory signature PK\x05\x06 at last 22 bytes
    const eocdOffset = bytes.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    // Entry count = 2
    expect(view.getUint16(eocdOffset + 8, true)).toBe(2);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);
    // Filenames appear inside archive
    const asText = new TextDecoder().decode(bytes);
    expect(asText).toContain('foto-01.png');
    expect(asText).toContain('foto-02.png');
  });
});

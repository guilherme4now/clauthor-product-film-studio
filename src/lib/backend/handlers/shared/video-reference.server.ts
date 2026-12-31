import type { VeoInlineMedia } from '@lovable.dev/ai-gateway';
import { createUserClient, type AnyClient } from '../../clients.server';

type ReferenceRead = { ok: true; media: VeoInlineMedia } | { ok: false; reason: 'missing' | 'format' | 'unavailable' };
const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;

export async function readReferenceImage(admin: AnyClient, userId: string, path: string | null, authorization: string): Promise<ReferenceRead> {
  if (!path || !path.startsWith(`${userId}/`) || path.split('/').some(segment => !segment || segment === '.' || segment === '..' || !/^[a-zA-Z0-9._-]+$/.test(segment))) {
    return { ok: false, reason: 'missing' };
  }
  const download = async (client: AnyClient): Promise<Uint8Array | null> => {
    try {
      const { data, error } = await client.storage.from('squad-attachments').download(path);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    } catch { return null; }
  };
  let userClient: AnyClient | undefined;
  let bytes = await download(admin);
  // Same owner and bucket, under the authenticated user's storage policy. Some
  // Cloud storage configurations refuse service-role downloads but permit RLS reads.
  if (!bytes?.length) {
    try { userClient = createUserClient(authorization); bytes = await download(userClient); } catch { /* no bypass */ }
  }
  if (!bytes?.length) {
    // The planner and browser use signed storage URLs. Some storage gateways
    // can sign the object but fail the SDK download endpoint. Retrieve only the
    // URL issued for this already owner-scoped storage path, without redirects.
    for (const client of [admin, userClient]) {
      if (!client || bytes?.length) continue;
      try {
        const { data, error } = await client.storage.from('squad-attachments').createSignedUrl(path, 60);
        if (!error && data?.signedUrl && new URL(data.signedUrl).protocol === 'https:') {
          const response = await fetch(data.signedUrl, { redirect: 'error', signal: AbortSignal.timeout(12000) });
          if (response.ok && Number(response.headers.get('content-length') || 0) <= MAX_REFERENCE_BYTES && response.body) {
            const reader = response.body.getReader();
            const chunks: Uint8Array[] = [];
            let size = 0;
            try {
              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                size += value.byteLength;
                if (size > MAX_REFERENCE_BYTES) { await reader.cancel(); return { ok: false, reason: 'format' }; }
                chunks.push(value);
              }
            } finally { reader.releaseLock(); }
            bytes = new Uint8Array(size);
            let offset = 0;
            for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
          }
        }
      } catch { /* Try the same path using the other authorized client. */ }
    }
  }
  if (!bytes?.length) return { ok: false, reason: 'unavailable' };
  if (bytes.length > MAX_REFERENCE_BYTES) return { ok: false, reason: 'format' };
  // Never trust a file name or content-type to disguise unsupported image bytes.
  const mime = bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    ? 'image/png' : bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg' : null;
  if (!mime) return { ok: false, reason: 'format' };
  return { ok: true, media: { bytesBase64Encoded: Buffer.from(bytes).toString('base64'), mimeType: mime } };
}

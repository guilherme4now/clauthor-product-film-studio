import type { SocialCampaignPostItem } from './social-campaign-15';
import { exportCampaignCalendarCsv } from './social-campaign-15';
import type { ZipEntry } from '@/lib/studio/zip-export';

/** Download only a generated image; caller must authorize the current project and asset first. */
export async function buildSocialArtDownload(item: SocialCampaignPostItem): Promise<ZipEntry> {
  if (!item.imageUrl || !item.generatedAssetId) throw new Error('Esta arte ainda não está disponível para download.');
  const response = await fetch(item.imageUrl, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`Não foi possível baixar a arte ${item.index}. Reabra a campanha e tente novamente.`);
  const data = new Uint8Array(await response.arrayBuffer());
  const extension = data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47 ? 'png'
    : data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff ? 'jpg'
    : data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46 &&
      data[8] === 0x57 && data[9] === 0x45 && data[10] === 0x42 && data[11] === 0x50 ? 'webp' : null;
  if (!extension) throw new Error(`A arte ${item.index} não retornou uma imagem válida.`);
  if (data.byteLength > 100 * 1024 * 1024) throw new Error('A imagem ultrapassa o limite de 100 MB.');
  return { filename: `artes/post-${String(item.index).padStart(2, '0')}.${extension}`, data };
}

/** Read only the current project's already generated image URLs, never the reference photos. */
export async function buildSocialCampaignDownload(items: readonly SocialCampaignPostItem[]): Promise<ZipEntry[]> {
  if (items.length !== 15 || new Set(items.map(item => item.index)).size !== 15 ||
      items.some(item => !item.imageUrl || !item.generatedAssetId)) {
    throw new Error('Gere as 15 artes antes de baixar a campanha completa.');
  }
  const entries: ZipEntry[] = [];
  let totalBytes = 0;
  for (const item of [...items].sort((a, b) => a.index - b.index)) {
    const entry = await buildSocialArtDownload(item);
    totalBytes += entry.data.byteLength;
    if (totalBytes > 100 * 1024 * 1024) throw new Error('As imagens ultrapassam o limite de 100 MB para o download em lote.');
    entries.push(entry);
  }
  entries.push({ filename: 'calendario-e-legendas.csv', data: new TextEncoder().encode(exportCampaignCalendarCsv(items)) });
  return entries;
}

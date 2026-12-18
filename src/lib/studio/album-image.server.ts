import { generateImageWithFailover } from '@/lib/ai/ai-failover.server';
import { buildAlbumScenePrompt, type AlbumImageRequest, type AlbumImageResult } from './album-image';

const FORMAT_TO_ASPECT: Record<'reels' | 'stories' | 'feed-4-5' | 'feed-1-1', '9:16' | '4:5' | '1:1'> = {
  reels: '9:16',
  stories: '9:16',
  'feed-4-5': '4:5',
  'feed-1-1': '1:1',
};

export async function createAlbumImage(req: AlbumImageRequest): Promise<AlbumImageResult> {
  const aspectRatio = FORMAT_TO_ASPECT[req.outputFormat ?? 'feed-4-5'];
  const prompt = buildAlbumScenePrompt(req);
  const res = await generateImageWithFailover({
    prompt,
    referenceImageDataUrls: [req.productImage],
    aspectRatio,
    strictGoogleNanoBanana: true,
  });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, image: res.imageDataUrl, appliedPrompt: prompt };
}

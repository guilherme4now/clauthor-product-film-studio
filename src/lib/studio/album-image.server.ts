import { GatewayError, PaymentRequiredError, RateLimitError, generateImage } from '@lovable.dev/ai-gateway';

import { buildAlbumScenePrompt, type AlbumImageRequest, type AlbumImageResult } from './album-image';

const MODEL = 'google/gemini-3-pro-image';

export async function createAlbumImage(req: AlbumImageRequest): Promise<AlbumImageResult> {
  try {
    const res = await generateImage({
      model: MODEL,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: buildAlbumScenePrompt(req) },
            { type: 'image_url', image_url: { url: req.productImage } },
          ],
        },
      ],
      modalities: ['image', 'text'],
    });
    const d = res.data?.[0];
    const image = d?.b64_json ? `data:image/png;base64,${d.b64_json}` : d?.url;
    if (!image) return { ok: false, error: 'A IA não devolveu a imagem desta cena.' };
    return { ok: true, image };
  } catch (error) {
    if (error instanceof RateLimitError) return { ok: false, error: 'Muitas imagens ao mesmo tempo. Espere um minuto.' };
    if (error instanceof PaymentRequiredError) return { ok: false, error: 'A criação de imagens está pausada no momento.' };
    if (error instanceof GatewayError) console.error('[album-image]', error.code, error.httpStatus, error.ids);
    else console.error('[album-image]', error);
    return { ok: false, error: 'Não foi possível criar esta imagem agora.' };
  }
}

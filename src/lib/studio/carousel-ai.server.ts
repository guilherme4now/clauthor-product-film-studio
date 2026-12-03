import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
  generateImage,
} from '@lovable.dev/ai-gateway';
import {
  buildEditorialVisualPrompt,
  type CarouselCopyRequest,
  type CarouselCopyResult,
  type EditorialVisualRequest,
  type EditorialVisualResult,
  type GeneratedCarouselSlide,
} from './carousel-ai';

const COPY_MODEL = 'google/gemini-2.5-flash';
const IMAGE_MODEL = 'google/gemini-3-pro-image';

function extractJsonArray(raw: string): unknown {
  const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function createCarouselCopy(req: CarouselCopyRequest): Promise<CarouselCopyResult> {
  const slideCount = req.slideCount || 5;
  const systemPrompt = `Você é o Diretor Criativo e Copywriter Editorial da Clauthor.
Crie um carrossel de alto padrão para Instagram (em português do Brasil), com estética minimalista, direta e memorável.

Regras:
- Entregue EXATAMENTE ${slideCount} slides no campo JSON "slides".
- Cada slide precisa de:
  - "kicker": rótulo curto em maiúsculas com numeração (ex: "01 · CAPA", "02 · O ERRO", "05 · PRÓXIMO PASSO"), máx 28 caracteres.
  - "headline": título forte e editorial, máx 78 caracteres.
  - "body": texto complementar claro e conciso, máx 150 caracteres.
  - "imagePrompt": descrição fotográfica em inglês (1 frase curta) de uma foto editorial realista e minimalista que ilustra aquele slide SEM nenhum texto na imagem.
- Nunca use clichês vazios ou exageros de marketing. Escreva como uma marca premium de 2040.
Responda APENAS com JSON válido no formato {"slides":[...]}.`;

  const userPrompt = [
    `Tema do carrossel: ${req.topic}`,
    req.brandName ? `Marca: ${req.brandName}` : '',
    req.tone ? `Tom editorial: ${req.tone}` : '',
    `Quantidade de slides: ${slideCount}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await generateChatCompletion({
      model: COPY_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
    });

    const content = res.choices?.[0]?.message?.content;
    const raw = typeof content === 'string' ? content : '';

    const parsed = extractJsonArray(raw) as { slides?: unknown[] } | null;
    const rawSlides = Array.isArray(parsed?.slides) ? parsed.slides : [];
    const slides: GeneratedCarouselSlide[] = rawSlides
      .slice(0, slideCount)
      .map((item, idx) => {
        const obj = (item ?? {}) as Record<string, unknown>;
        const num = String(idx + 1).padStart(2, '0');
        return {
          kicker: String(obj.kicker ?? `${num} · SLIDE`).trim().slice(0, 36),
          headline: String(obj.headline ?? req.topic).trim().slice(0, 110),
          body: String(obj.body ?? '').trim().slice(0, 210),
          imagePrompt: String(
            obj.imagePrompt ??
              `Minimalist luxury editorial studio photograph illustrating ${req.topic}, architectural shadows, soft directional lighting`,
          )
            .trim()
            .slice(0, 360),
        };
      })
      .filter((s) => s.headline.length > 0);

    if (slides.length === 0) {
      return { ok: false, error: 'A IA não conseguiu estruturar os slides agora. Tente novamente.' };
    }
    return { ok: true, slides };
  } catch (error) {
    if (error instanceof RateLimitError) {
      return { ok: false, error: 'Muitas criações ao mesmo tempo. Aguarde alguns segundos.' };
    }
    if (error instanceof PaymentRequiredError) {
      return { ok: false, error: 'A geração com IA está temporariamente pausada.' };
    }
    if (error instanceof GatewayError) console.error('[carousel-copy]', error.code, error.httpStatus);
    else console.error('[carousel-copy]', error);
    return { ok: false, error: 'Não foi possível gerar o roteiro agora. Tente novamente.' };
  }
}

export async function createEditorialVisual(req: EditorialVisualRequest): Promise<EditorialVisualResult> {
  const prompt = buildEditorialVisualPrompt(req);
  const content: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [
    { type: 'text', text: prompt },
  ];
  if (req.referenceImage) {
    content.push({ type: 'image_url', image_url: { url: req.referenceImage } });
  }

  try {
    const res = await generateImage({
      model: IMAGE_MODEL,
      messages: [{ role: 'user', content }],
      modalities: ['image', 'text'],
    });
    const d = res.data?.[0];
    const image = d?.b64_json ? `data:image/png;base64,${d.b64_json}` : d?.url;
    if (!image) return { ok: false, error: 'A IA não devolveu uma imagem para este slide.' };
    return { ok: true, image };
  } catch (error) {
    if (error instanceof RateLimitError) {
      return { ok: false, error: 'Muitas imagens ao mesmo tempo. Aguarde um instante.' };
    }
    if (error instanceof PaymentRequiredError) {
      return { ok: false, error: 'A geração de imagens está pausada no momento.' };
    }
    if (error instanceof GatewayError) console.error('[editorial-visual]', error.code, error.httpStatus);
    else console.error('[editorial-visual]', error);
    return { ok: false, error: 'Não foi possível gerar a foto editorial agora.' };
  }
}

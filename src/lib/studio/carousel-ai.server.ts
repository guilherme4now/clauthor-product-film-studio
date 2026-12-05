import { generateChatWithFailover, generateImageWithFailover } from '@/lib/ai/ai-failover.server';
import {
  buildEditorialVisualPrompt,
  type CarouselCopyRequest,
  type CarouselCopyResult,
  type EditorialVisualRequest,
  type EditorialVisualResult,
  type GeneratedCarouselSlide,
} from './carousel-ai';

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
  const pacingHint =
    slideCount >= 10
      ? 'Arco de 10 slides (Guia Definitivo): 01 Capa magnética → 02 O erro invisível → 03 a 08 Seis insights práticos e profundos → 09 Prova/Resumo visual → 10 Chamada editorial elegante.'
      : slideCount >= 8
        ? 'Arco de 8 slides (Autoridade & Conversão): 01 Capa magnética → 02 Contexto/Dor → 03 a 06 Quatro pilares claros → 07 Resultado/Prova → 08 Chamada editorial.'
        : 'Arco de 5 slides (Direto ao Ponto): 01 Capa magnética → 02 Problema → 03 Virada de chave → 04 Prova/Aplicação → 05 Próximo passo.';

  const systemPrompt = `Você é o Diretor Criativo e Copywriter Editorial da Clauthor.
Crie um carrossel de alto padrão para Instagram (em português do Brasil), com estética minimalista, direta e memorável.

Regras:
- Entregue EXATAMENTE ${slideCount} slides no campo JSON "slides".
- ${pacingHint}
- Cada slide precisa de:
  - "kicker": rótulo curto em maiúsculas com numeração (ex: "01 · CAPA", "02 · O ERRO", "${String(slideCount).padStart(2, '0')} · PRÓXIMO PASSO"), máx 28 caracteres.
  - "headline": título forte e editorial, máx 78 caracteres.
  - "body": texto complementar claro e conciso, máx 150 caracteres.
  - "imagePrompt": descrição fotográfica em inglês (1 frase curta) de uma foto editorial realista e minimalista que ilustra aquele slide SEM nenhum texto na imagem.
- Nunca use clichês vazios, botões falsos ("Saiba mais", "Clique no botão") ou exageros de marketing. Escreva como uma marca premium de 2040.
Responda APENAS com JSON válido no formato {"slides":[...]}.`;

  const userPrompt = [
    `Tema do carrossel: ${req.topic}`,
    req.segment ? `Segmento / Nicho: ${req.segment}` : '',
    req.brandName ? `Marca: ${req.brandName}` : '',
    req.tone ? `Tom editorial: ${req.tone}` : '',
    `Quantidade de slides: ${slideCount}`,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await generateChatWithFailover({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    jsonMode: true,
  });

  if (!res.ok) {
    return { ok: false, error: res.error };
  }

  const parsed = extractJsonArray(res.text) as { slides?: unknown[] } | null;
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
}

export async function createEditorialVisual(req: EditorialVisualRequest): Promise<EditorialVisualResult> {
  const prompt = buildEditorialVisualPrompt(req);
  const res = await generateImageWithFailover({
    prompt,
    referenceImageDataUrls: req.referenceImage ? [req.referenceImage] : [],
    aspectRatio: '4:5',
  });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, image: res.imageDataUrl };
}

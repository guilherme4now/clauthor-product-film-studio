import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  generateChatCompletion,
} from '@lovable.dev/ai-gateway';
import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import type { BrandDNA } from './brand-dna';
import { parseJson } from './name-generator.server';
import { sanitizeSiteText, type WebsiteProject } from './website';
import { fetchEditorialPhoto } from './stock-photos.server';

const MODEL = 'google/gemini-3.8-flash';

const SYSTEM = `Você é diretor de criação e copywriter sênior de uma agência de branding e web design premium.
Reescreva os textos de uma landing page profissional de alta conversão a partir do Brand DNA fornecido.
Responda APENAS com JSON válido (sem markdown).
Regras: textos naturais, elegantes, sem clichês genéricos e sem inventar prêmios, preços ou promessas falsas.`;

/**
 * Enhances a generated WebsiteProject with agency-grade AI copywriting (via Lovable AI Gateway)
 * and optional editorial hero photography (via Pexels/Unsplash API if configured on server).
 */
export async function enhanceWebsiteWithAi(
  site: WebsiteProject,
  dna: BrandDNA,
): Promise<WebsiteProject> {
  const prompt = [
    `Marca: ${dna.name} (${dna.category})`,
    `Slogan: ${dna.slogan}`,
    `Posicionamento: ${dna.positioning}`,
    `Proposta de valor: ${dna.valueProposition}`,
    `Público: ${dna.audience}`,
    `Tom de voz: ${dna.toneOfVoice}`,
    `Palavras a usar: ${dna.wordsToUse.join(', ')}`,
    `Palavras a evitar: ${dna.wordsToAvoid.join(', ')}`,
    '',
    'Retorne JSON:',
    '{"heroTitle":"...","heroSubtitle":"...","heroCta":"...","aboutTitle":"...","aboutBody":"...","benefits":[{"title":"...","description":"..."}],"products":[{"title":"...","description":"..."}],"differentials":[{"title":"...","description":"..."}],"faqs":[{"question":"...","answer":"..."}],"photoQuery":"short english search query for editorial photography"}',
  ].join('\n');

  let parsed: Record<string, unknown> | null = null;
  try {
    const res = await generateChatCompletion({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: prompt },
      ],
    });
    const text = res.choices?.[0]?.message?.content;
    if (typeof text === 'string') parsed = parseJson(text) as Record<string, unknown> | null;
  } catch (err) {
    const gw = err instanceof RateLimitError || err instanceof PaymentRequiredError || err instanceof GatewayError;
    if (!gw) console.error('[brand-launch:website-ai]', err);
    const backup = await generateChatWithFailover({
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: prompt },
      ],
      jsonMode: true,
    });
    if (backup.ok) parsed = parseJson(backup.text) as Record<string, unknown> | null;
  }

  const photoQuery =
    typeof parsed?.photoQuery === 'string' && parsed.photoQuery.trim()
      ? parsed.photoQuery.trim()
      : `${dna.category} minimalist editorial`;
  const heroPhoto = await fetchEditorialPhoto(photoQuery);

  const mapItems = (raw: unknown) =>
    Array.isArray(raw)
      ? raw
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
          .map((x) => ({
            title: sanitizeSiteText(String(x.title ?? ''), 70),
            description: sanitizeSiteText(String(x.description ?? ''), 200),
          }))
          .filter((x) => x.title && x.description)
          .slice(0, 4)
      : null;

  const mapFaqs = (raw: unknown) =>
    Array.isArray(raw)
      ? raw
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
          .map((x) => ({
            question: sanitizeSiteText(String(x.question ?? ''), 120),
            answer: sanitizeSiteText(String(x.answer ?? ''), 300),
          }))
          .filter((x) => x.question && x.answer)
          .slice(0, 5)
      : null;

  const blocks = site.blocks.map((b) => {
    if (!parsed) return b;
    if (b.kind === 'hero') {
      return {
        ...b,
        title: typeof parsed.heroTitle === 'string' ? sanitizeSiteText(parsed.heroTitle, 140) || b.title : b.title,
        subtitle:
          typeof parsed.heroSubtitle === 'string' ? sanitizeSiteText(parsed.heroSubtitle, 280) || b.subtitle : b.subtitle,
        ctaLabel: typeof parsed.heroCta === 'string' ? sanitizeSiteText(parsed.heroCta, 40) || b.ctaLabel : b.ctaLabel,
      };
    }
    if (b.kind === 'about') {
      return {
        ...b,
        title: typeof parsed.aboutTitle === 'string' ? sanitizeSiteText(parsed.aboutTitle, 120) || b.title : b.title,
        body: typeof parsed.aboutBody === 'string' ? sanitizeSiteText(parsed.aboutBody, 700) || b.body : b.body,
      };
    }
    if (b.kind === 'benefits') {
      const items = mapItems(parsed.benefits);
      return items && items.length >= 2 ? { ...b, items } : b;
    }
    if (b.kind === 'products') {
      const items = mapItems(parsed.products);
      return items && items.length >= 2 ? { ...b, items } : b;
    }
    if (b.kind === 'differentials') {
      const items = mapItems(parsed.differentials);
      return items && items.length >= 2 ? { ...b, items } : b;
    }
    if (b.kind === 'faq') {
      const faqs = mapFaqs(parsed.faqs);
      return faqs && faqs.length >= 2 ? { ...b, faqs } : b;
    }
    return b;
  });

  return {
    ...site,
    heroImageUrl: heroPhoto?.url ?? site.heroImageUrl,
    heroImageCredit: heroPhoto?.credit ?? site.heroImageCredit,
    blocks,
    version: site.version + 1,
    updatedAt: new Date().toISOString(),
  };
}

import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import type { BrandDNA } from './brand-dna';
import { parseJson } from './name-generator.server';
import { sanitizeSiteText, type WebsiteProject } from './website';
import { fetchEditorialPhoto } from './stock-photos.server';
import { generateNanoBananaWebsiteHero } from './nano-banana-assets.server';

const SYSTEM = `Você é diretor de criação e copywriter sênior de uma agência de branding e web design premium.
Reescreva os textos de uma landing page profissional de alta conversão a partir do Brand DNA fornecido.
Responda APENAS com JSON válido (sem markdown).
Regras: textos naturais, elegantes, sem clichês genéricos e sem inventar prêmios, preços ou promessas falsas.`;

/**
 * Enhances a generated WebsiteProject with agency-grade AI copywriting (via global AI failover)
 * and bespoke editorial hero photography via Nano Banana (Google AI Studio) with stock photo fallback.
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

  const [aiRes, nanoBananaHero] = await Promise.all([
    generateChatWithFailover({
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: prompt },
      ],
      jsonMode: true,
    }),
    process.env.VITEST ? Promise.resolve(undefined) : generateNanoBananaWebsiteHero(dna),
  ]);

  let parsed: Record<string, unknown> | null = null;
  if (aiRes.ok && aiRes.text.trim()) {
    parsed = parseJson(aiRes.text) as Record<string, unknown> | null;
  }

  const photoQuery =
    typeof parsed?.photoQuery === 'string' && parsed.photoQuery.trim()
      ? parsed.photoQuery.trim()
      : `${dna.category} minimalist editorial`;
  const stockPhoto = nanoBananaHero ? null : await fetchEditorialPhoto(photoQuery);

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
    heroImageUrl: nanoBananaHero ?? stockPhoto?.url ?? site.heroImageUrl,
    heroImageCredit: nanoBananaHero ? 'Nano Banana · Google AI Studio' : (stockPhoto?.credit ?? site.heroImageCredit),
    blocks,
    version: site.version + 1,
    updatedAt: new Date().toISOString(),
  };
}

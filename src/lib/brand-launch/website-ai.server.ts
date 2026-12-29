import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import type { BrandDNA } from './brand-dna';
import { parseJson } from './name-generator.server';
import { sanitizeSiteText, type WebsiteGenerationExtras, type WebsiteProject } from './website';
import { fetchEditorialPhoto } from './stock-photos.server';
import { generateNanoBananaWebsiteAboutPhoto, generateNanoBananaWebsiteHero } from './nano-banana-assets.server';
import { resolveBrandingSegmentProfile } from '@/lib/branding/segment-intelligence';

export const WEBSITE_AI_SYSTEM_PROMPT = `Você é diretor de criação, arquiteto de UX e copywriter sênior especialista em sites de alta conversão adaptados ao segmento real de cada negócio.
Regras obrigatórias:
1. NUNCA escreva textos genéricos ("Linha Essencial", "Edição Signature", "soluções inovadoras para o seu dia a dia").
2. Adapte 100% dos títulos, subtítulos, serviços, benefícios, diferenciais, FAQs e CTAs ao SEGMENTO exato, serviços, localização, público-alvo, identidade visual, paleta, tom de comunicação e referências informadas.
3. Respeite o tom de voz e use exclusivamente elementos coerentes com o segmento (ex.: cafeteria -> grãos, xícaras, café, cardápio; barbearia -> máquina, navalha, barba, cadeira; restaurante -> pratos, ambiente, cardápio, reserva; academia -> treino, equipamentos, matrícula; clínica -> confiança, profissionais, serviços; imobiliária -> imóveis, localização, visita).
4. NUNCA invente preços, percentuais de desconto, prêmios, endereços falsos ou depoimentos fictícios.
5. Responda APENAS com JSON válido (sem markdown).`;

export function buildWebsiteAiPrompt(
  site: WebsiteProject,
  dna: BrandDNA,
  extras?: WebsiteGenerationExtras,
): string {
  const segmentProfile = resolveBrandingSegmentProfile(
    extras?.segment || site.segment || dna.segment || dna.category || dna.description,
  );
  const servicesList =
    extras?.services && extras.services.length > 0
      ? extras.services
      : dna.specialty ? [dna.specialty + ' (especialidade informada; opções reais a confirmar)'] : segmentProfile.defaultServices.map((s) => s.title);
  const structureList =
    extras?.desiredStructure && extras.desiredStructure.length > 0
      ? extras.desiredStructure
      : segmentProfile.siteStructure;
  const location = extras?.location || site.location || 'Brasil (informar cidade se fornecida)';
  const palette = dna.colorPalette.map((c) => `${c.name} (${c.hex})`).join(', ') ||
    `${site.primaryColor}, ${site.secondaryColor}, ${site.accentColor}`;
  const availableImages = [
    site.heroImageUrl,
    site.aboutImageUrl,
    ...(extras?.availableImages ?? []),
  ].filter(Boolean).map(image => image!.startsWith('data:image/') ? 'Foto real enviada pela marca' : image);

  return [
    `EMPRESA: ${dna.name}`,
    `SEGMENTO PRINCIPAL (REGRA MESTRA): ${segmentProfile.label} (${dna.category})`,
    dna.specialty ? `ESPECIALIDADE CONFIRMADA (PRIORIDADE): ${dna.specialty}. Não trocar por outro nicho ou inventar produtos/cardápios; exemplos do segmento não são ofertas confirmadas.` : '',
    dna.differential ? `DIFERENCIAL REAL INFORMADO: ${dna.differential}` : '',
    `PÚBLICO-ALVO: ${dna.audience || 'Clientes locais e digitais interessados neste segmento'}`,
    `SERVIÇOS / PRODUTOS PRINCIPAIS: ${servicesList.join(' | ')}`,
    `LOCALIZAÇÃO: ${location}`,
    `IDENTIDADE VISUAL E CORES: Paleta ${palette} · Tipografia ${site.headingsFont} / ${site.bodyFont} · Direção: ${dna.visualDirection}`,
    `TOM DE COMUNICAÇÃO: ${dna.toneOfVoice}`,
    `SLOGAN E POSICIONAMENTO: ${dna.slogan} · ${dna.positioning}`,
    `PROPOSTA DE VALOR: ${dna.valueProposition}`,
    extras?.referenceSummary
      ? `RESUMO DAS REFERÊNCIAS VISUAIS ENVIADAS:\n${extras.referenceSummary}`
      : `MOTIVOS VISUAIS DO SEGMENTO: ${segmentProfile.visualMotifs.join(', ')}`,
    `ELEMENTOS PROIBIDOS (NÃO MENCIONAR NEM SUGERIR): ${segmentProfile.forbiddenElements.join(', ')}`,
    `IMAGENS DISPONÍVEIS NO PROJETO: ${availableImages.length > 0 ? availableImages.join(', ') : 'Usar fotografia curada do segmento'}`,
    `ESTRUTURA DESEJADA DO SITE: ${structureList.join(' → ')}`,
    dna.wordsToUse.length ? `PALAVRAS A USAR: ${dna.wordsToUse.join(', ')}` : '',
    dna.wordsToAvoid.length ? `PALAVRAS A EVITAR: ${dna.wordsToAvoid.join(', ')}` : '',
    '',
    'Retorne EXCLUSIVAMENTE JSON válido no formato:',
    '{"heroTitle":"...","heroSubtitle":"...","heroCta":"...","aboutTitle":"...","aboutBody":"...","benefits":[{"title":"...","description":"..."}],"products":[{"title":"...","description":"..."}],"differentials":[{"title":"...","description":"..."}],"faqs":[{"question":"...","answer":"..."}],"photoQuery":"short english query matching exact segment photography"}',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Enhances a generated WebsiteProject with segment-adapted AI copywriting (via global AI failover)
 * and bespoke editorial hero + about photography via Nano Banana with curated segment photo fallback.
 */
export async function enhanceWebsiteWithAi(
  site: WebsiteProject,
  dna: BrandDNA,
  userId?: string,
  extras?: WebsiteGenerationExtras,
): Promise<WebsiteProject> {
  const segmentProfile = resolveBrandingSegmentProfile(
    extras?.segment || site.segment || dna.segment || dna.category || dna.description,
  );
  const prompt = buildWebsiteAiPrompt(site, dna, extras);

  const realHero=site.heroImageUrl?.startsWith("data:image/");
  const realAbout=site.aboutImageUrl?.startsWith("data:image/");
  const [aiRes, nanoBananaHero, nanoBananaAbout] = await Promise.all([
    generateChatWithFailover({
      messages: [
        { role: 'system', content: WEBSITE_AI_SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      jsonMode: true,
    }),
    process.env.VITEST || realHero ? Promise.resolve(undefined) : generateNanoBananaWebsiteHero(dna, userId),
    process.env.VITEST || realAbout ? Promise.resolve(undefined) : generateNanoBananaWebsiteAboutPhoto(dna, userId),
  ]);

  let parsed: Record<string, unknown> | null = null;
  if (aiRes.ok && aiRes.text.trim()) {
    parsed = parseJson(aiRes.text) as Record<string, unknown> | null;
  }

  const photoQuery =
    typeof parsed?.photoQuery === 'string' && parsed.photoQuery.trim()
      ? parsed.photoQuery.trim()
      : `${dna.specialty || segmentProfile.label} ${dna.category} editorial photography`;
  const stockPhoto = realHero || nanoBananaHero || dna.specialty ? null : await fetchEditorialPhoto(photoQuery);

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
      if (dna.specialty && !extras?.services?.length) return b;
      const items = mapItems(parsed.products);
      return items && items.length >= 2 ? { ...b, items } : b;
    }
    if (b.kind === 'differentials') {
      if (dna.specialty) return b;
      const items = mapItems(parsed.differentials);
      return items && items.length >= 2 ? { ...b, items } : b;
    }
    if (b.kind === 'faq') {
      const faqs = mapFaqs(parsed.faqs);
      return faqs && faqs.length >= 2 ? { ...b, faqs } : b;
    }
    return b;
  });

  const resolvedHero =
    nanoBananaHero ?? stockPhoto?.url ?? site.heroImageUrl ?? (!dna.specialty ? segmentProfile.curatedPhotoUrl : undefined);

  return {
    ...site,
    segment: segmentProfile.id,
    segmentLabel: segmentProfile.label,
    location: extras?.location?.trim() || site.location,
    heroImageUrl: resolvedHero,
    heroImageAlt: realHero ? `Foto da marca ${dna.name}` : `${dna.name} — ${segmentProfile.curatedPhotoAlt}`,
    heroImageCredit: realHero ? 'Foto fornecida pela marca' : nanoBananaHero
      ? 'Nano Banana · Google AI Studio'
      : (stockPhoto?.credit ?? site.heroImageCredit ?? `Curadoria ${segmentProfile.label} · CLauthor`),
    aboutImageUrl: nanoBananaAbout ?? site.aboutImageUrl,
    aboutImageAlt: `Bastidores e atendimento da ${dna.name} (${segmentProfile.label})`,
    blocks,
    version: site.version + 1,
    updatedAt: new Date().toISOString(),
  };
}

const EDIT_SYSTEM = `Você é um diretor de web design sênior editando um site já publicado a pedido do cliente no chat.
Aplique APENAS o que o cliente pediu, mantendo o restante intacto.
Responda APENAS com JSON válido (sem markdown).
Temas permitidos em "theme": "burger_grill", "pet_care", "barber_club", "editorial", "dark_luxury", "tech_bento", "clinic_clean", "artisan_warm", "modern_bold".
Retorne somente os campos que mudaram + "summary" (1 frase curta em português explicando o que foi atualizado).`;

const COLOR_KEYWORDS: Record<string, string> = {
  dourado: '#D4AF37',
  ouro: '#D4AF37',
  vermelho: '#E5484D',
  azul: '#2563EB',
  verde: '#10B981',
  esmeralda: '#059669',
  roxo: '#7C3AED',
  rosa: '#EC4899',
  laranja: '#F97316',
  preto: '#18181B',
  vinho: '#881337',
};

function detectThemeFromInstruction(text: string): WebsiteProject['theme'] | null {
  const norm = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/\b(hamburguer|hamburgueria|burger|burguer|smash|grelha|brasa|churrasc)\b/.test(norm)) return 'burger_grill';
  if (/\b(pet|petshop|veterinar|clinica pet|cachorro|gato|patinha)\b/.test(norm)) return 'pet_care';
  if (/\b(barbearia|barber|barbeiro|grooming|navalha)\b/.test(norm)) return 'barber_club';
  if (/\b(luxo|escuro|dark|preto|sofisticad)\b/.test(norm)) return 'dark_luxury';
  if (/\b(tech|bento|saas|futurist|linear|startup)\b/.test(norm)) return 'tech_bento';
  if (/\b(clinica|saude|clean|medico|limpo|branco)\b/.test(norm)) return 'clinic_clean';
  if (/\b(artesanal|quente|cafe|gastronomia|organico)\b/.test(norm)) return 'artisan_warm';
  if (/\b(editorial|moda|revista|vogue|beleza)\b/.test(norm)) return 'editorial';
  if (/\b(conversao|moderno|vibrante|agencia|ousado)\b/.test(norm)) return 'modern_bold';
  return null;
}

/**
 * Applies a natural-language chat instruction ("deixa mais luxuoso", "coloca WhatsApp 11999...",
 * "muda o título para ...") to an existing WebsiteProject. Uses global AI failover with instant
 * deterministic fallback so chat editing never breaks.
 */
export async function editWebsiteViaChat(
  site: WebsiteProject,
  dna: BrandDNA,
  instruction: string,
): Promise<{ website: WebsiteProject; summary: string }> {
  const cleanInstruction = sanitizeSiteText(instruction, 400);
  const hero = site.blocks.find((b) => b.kind === 'hero');
  const about = site.blocks.find((b) => b.kind === 'about');
  const contact = site.blocks.find((b) => b.kind === 'contact');

  const prompt = [
    `Marca: ${dna.name} (${dna.category})`,
    `Tema atual: ${site.theme} | Cor de destaque atual: ${site.accentColor}`,
    `Hero atual: título="${hero?.title ?? ''}" | subtítulo="${hero?.subtitle ?? ''}" | CTA="${hero?.ctaLabel ?? ''}"`,
    `Sobre atual: título="${about?.title ?? ''}" | texto="${about?.body ?? ''}"`,
    `Contato atual: whatsapp="${contact?.whatsappNumber ?? ''}" | email="${contact?.contactEmail ?? ''}"`,
    '',
    `Pedido do cliente: "${cleanInstruction}"`,
    '',
    'Retorne JSON com apenas os campos alterados entre:',
    '{"theme":"...","accentColor":"#RRGGBB","whatsappNumber":"5511999999999","contactEmail":"...","heroTitle":"...","heroSubtitle":"...","heroCta":"...","aboutTitle":"...","aboutBody":"...","benefits":[{"title":"...","description":"..."}],"products":[{"title":"...","description":"..."}],"testimonials":[{"title":"...","description":"..."}],"faqs":[{"question":"...","answer":"..."}],"summary":"Resumo curto do que foi atualizado"}',
  ].join('\n');

  let parsed: Record<string, unknown> | null = null;
  if (!process.env.VITEST) {
    try {
      const aiRes = await generateChatWithFailover({
        messages: [
          { role: 'system', content: EDIT_SYSTEM },
          { role: 'user', content: prompt },
        ],
        jsonMode: true,
      });
      if (aiRes.ok && aiRes.text.trim()) {
        parsed = parseJson(aiRes.text) as Record<string, unknown> | null;
      }
    } catch {
      // Fall through to deterministic parser
    }
  }

  const validThemes = new Set<WebsiteProject['theme']>([
    'burger_grill',
    'pet_care',
    'barber_club',
    'editorial',
    'dark_luxury',
    'tech_bento',
    'clinic_clean',
    'artisan_warm',
    'modern_bold',
  ]);

  let nextTheme = site.theme;
  if (typeof parsed?.theme === 'string' && validThemes.has(parsed.theme as WebsiteProject['theme'])) {
    nextTheme = parsed.theme as WebsiteProject['theme'];
  } else if (!parsed) {
    nextTheme = detectThemeFromInstruction(cleanInstruction) ?? site.theme;
  }

  let nextAccent = site.accentColor;
  const hexMatch = cleanInstruction.match(/#[0-9a-fA-F]{6}\b/);
  if (typeof parsed?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.accentColor.trim())) {
    nextAccent = parsed.accentColor.trim();
  } else if (hexMatch) {
    nextAccent = hexMatch[0];
  } else if (!parsed) {
    const lower = cleanInstruction.toLowerCase();
    for (const [k, hex] of Object.entries(COLOR_KEYWORDS)) {
      if (lower.includes(k)) {
        nextAccent = hex;
        break;
      }
    }
  }

  const phoneMatch = cleanInstruction.match(/(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-.\s]?\d{4}/);
  const emailMatch = cleanInstruction.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const titleMatch = cleanInstruction.match(/(?:t[ií]tulo|headline)\s+(?:(?:para|pra)\s*:?|:)\s*["“]?([^"”\n]+)["”]?/i);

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

  const nextBlocks = site.blocks.map((b) => {
    if (b.kind === 'hero') {
      const nextTitle =
        typeof parsed?.heroTitle === 'string' && parsed.heroTitle.trim()
          ? sanitizeSiteText(parsed.heroTitle, 140)
          : !parsed && titleMatch?.[1]
            ? sanitizeSiteText(titleMatch[1], 140)
            : b.title;
      return {
        ...b,
        title: nextTitle,
        subtitle:
          typeof parsed?.heroSubtitle === 'string' && parsed.heroSubtitle.trim()
            ? sanitizeSiteText(parsed.heroSubtitle, 280)
            : b.subtitle,
        ctaLabel:
          typeof parsed?.heroCta === 'string' && parsed.heroCta.trim()
            ? sanitizeSiteText(parsed.heroCta, 40)
            : b.ctaLabel,
      };
    }
    if (b.kind === 'about') {
      return {
        ...b,
        title:
          typeof parsed?.aboutTitle === 'string' && parsed.aboutTitle.trim()
            ? sanitizeSiteText(parsed.aboutTitle, 120)
            : b.title,
        body:
          typeof parsed?.aboutBody === 'string' && parsed.aboutBody.trim()
            ? sanitizeSiteText(parsed.aboutBody, 700)
            : b.body,
      };
    }
    if (b.kind === 'benefits') {
      const items = mapItems(parsed?.benefits);
      return items && items.length >= 2 ? { ...b, items } : b;
    }
    if (b.kind === 'products') {
      const items = mapItems(parsed?.products);
      return items && items.length >= 2 ? { ...b, items } : b;
    }
    if (b.kind === 'testimonials') {
      const items = mapItems(parsed?.testimonials);
      return items && items.length >= 1 ? { ...b, items } : b;
    }
    if (b.kind === 'faq') {
      const faqs = mapFaqs(parsed?.faqs);
      return faqs && faqs.length >= 1 ? { ...b, faqs } : b;
    }
    if (b.kind === 'contact') {
      const rawWa =
        typeof parsed?.whatsappNumber === 'string' && parsed.whatsappNumber.trim()
          ? parsed.whatsappNumber
          : phoneMatch?.[0] ?? '';
      const digits = rawWa.replace(/\D/g, '');
      const normalizedWa = digits ? (digits.length <= 11 ? `55${digits}` : digits) : b.whatsappNumber;
      const nextEmail =
        typeof parsed?.contactEmail === 'string' && parsed.contactEmail.trim()
          ? sanitizeSiteText(parsed.contactEmail, 120)
          : emailMatch?.[0] ?? b.contactEmail;
      return { ...b, whatsappNumber: normalizedWa, contactEmail: nextEmail };
    }
    return b;
  });

  const website: WebsiteProject = {
    ...site,
    theme: nextTheme,
    accentColor: nextAccent,
    blocks: nextBlocks,
    version: site.version + 1,
    updatedAt: new Date().toISOString(),
  };

  const summary =
    typeof parsed?.summary === 'string' && parsed.summary.trim()
      ? sanitizeSiteText(parsed.summary, 180)
      : 'Site atualizado ao vivo conforme seu pedido no chat!';

  return { website, summary };
}

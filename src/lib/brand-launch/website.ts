/**
 * Block-based Website Builder for Brand Launch (pure, no I/O).
 * Generates structured, editable sections from BrandDNA + VisualIdentity + Mockups
 * with 3 refined design presets and strict text sanitization.
 */
import type { BrandDNA } from './brand-dna';
import type { BrandMockup } from './mockups';
import { contrastInk, escapeXml, type VisualIdentity } from './visual-identity';

export const WEBSITE_THEMES = ['editorial', 'dark_luxury', 'modern_bold'] as const;
export type WebsiteTheme = (typeof WEBSITE_THEMES)[number];

export const WEBSITE_THEME_LABELS: Record<WebsiteTheme, string> = {
  editorial: 'Editorial Claro',
  dark_luxury: 'Luxo Escuro',
  modern_bold: 'Moderno Vibrante',
};

export type WebsiteBlockKind =
  | 'hero'
  | 'about'
  | 'benefits'
  | 'products'
  | 'differentials'
  | 'gallery'
  | 'testimonials'
  | 'faq'
  | 'contact'
  | 'footer';

export type WebsiteItem = { title: string; description: string };
export type WebsiteFaqItem = { question: string; answer: string };

export type WebsiteBlock = {
  id: string;
  kind: WebsiteBlockKind;
  label: string;
  enabled: boolean;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  body?: string;
  items?: WebsiteItem[];
  faqs?: WebsiteFaqItem[];
  whatsappNumber?: string;
  contactEmail?: string;
};

export type WebsiteProject = {
  brandName: string;
  theme: WebsiteTheme;
  subdomain: string;
  customDomain: string;
  published: boolean;
  publishedAt: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headingsFont: string;
  bodyFont: string;
  googleFontsUrl: string;
  heroImageUrl?: string;
  heroImageCredit?: string;
  blocks: WebsiteBlock[];
  updatedAt: string;
  version: number;
};

/** Strips HTML tags and control chars so user/AI text never injects markup into the site. */
export function sanitizeSiteText(value: string, maxLen = 600): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSubdomain(raw: string): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 40);
  return clean.length >= 3 ? clean : `${clean || 'marca'}-site`;
}

export function publishedSiteUrl(subdomain: string, customDomain?: string): string {
  if (customDomain && customDomain.trim()) {
    return `https://${customDomain.trim().replace(/^https?:\/\//, '')}`;
  }
  return `https://${sanitizeSubdomain(subdomain)}.clauthor.site`;
}

export function generateWebsiteFromBrand(
  dna: BrandDNA,
  identity: VisualIdentity,
  mockups: BrandMockup[],
  opts: { theme?: WebsiteTheme; prevVersion?: number; subdomain?: string; customDomain?: string } = {},
): WebsiteProject {
  const primary = identity.primaryPalette[0]?.hex ?? '#18181B';
  const secondary = identity.primaryPalette[1]?.hex ?? '#F5F4F0';
  const accent = identity.primaryPalette[2]?.hex ?? '#E5484D';
  const subdomain = sanitizeSubdomain(opts.subdomain || dna.name);
  const name = sanitizeSiteText(dna.name, 60);
  const slogan = sanitizeSiteText(dna.slogan || dna.positioning || `Conheça a ${name}`, 140);
  const valueProp = sanitizeSiteText(dna.valueProposition || dna.description, 320);

  const blocks: WebsiteBlock[] = [
    {
      id: 'hero',
      kind: 'hero',
      label: 'Hero (Topo)',
      enabled: true,
      eyebrow: sanitizeSiteText(dna.category, 60),
      title: slogan,
      subtitle: valueProp,
      ctaLabel: 'Falar com a marca',
      ctaHref: '#contato',
    },
    {
      id: 'about',
      kind: 'about',
      label: 'Sobre a marca',
      enabled: true,
      eyebrow: 'Nossa essência',
      title: `Por que criamos a ${name}`,
      body: sanitizeSiteText(dna.shortManifesto || dna.description, 700),
    },
    {
      id: 'benefits',
      kind: 'benefits',
      label: 'Benefícios',
      enabled: true,
      eyebrow: 'Benefícios',
      title: `O que você sente com a ${name}`,
      items: [
        {
          title: sanitizeSiteText(dna.personality[0] || 'Qualidade pensada nos detalhes', 60),
          description: sanitizeSiteText(dna.valueProposition || 'Experiência desenhada para o seu dia a dia.', 180),
        },
        {
          title: sanitizeSiteText(dna.personality[1] || 'Identidade autêntica', 60),
          description: sanitizeSiteText(dna.positioning || 'Posicionamento claro e consistente em cada entrega.', 180),
        },
        {
          title: sanitizeSiteText(dna.personality[2] || 'Atendimento próximo', 60),
          description: sanitizeSiteText(`Feito sob medida para ${dna.audience || 'quem valoriza resultado'}.`, 180),
        },
      ],
    },
    {
      id: 'products',
      kind: 'products',
      label: 'Produtos ou serviços',
      enabled: true,
      eyebrow: 'Oferta principal',
      title: 'Destaques da coleção',
      items: [
        { title: 'Linha Essencial', description: sanitizeSiteText(`Soluções principais de ${dna.category} com acabamento superior.`, 180) },
        { title: 'Edição Signature', description: sanitizeSiteText(`Peças e experiências exclusivas alinhadas ao estilo ${dna.archetype}.`, 180) },
        { title: 'Atendimento Personalizado', description: 'Acompanhamento direto para escolher a opção ideal para você.' },
      ],
    },
    {
      id: 'differentials',
      kind: 'differentials',
      label: 'Diferenciais',
      enabled: true,
      eyebrow: 'Por que escolher',
      title: `Diferenciais da ${name}`,
      items: [
        { title: 'Direção clara', description: sanitizeSiteText(dna.positioning || 'Proposta focada no que realmente importa.', 160) },
        { title: 'Padrão visual e técnico', description: sanitizeSiteText(dna.visualDirection || 'Cuidado estético e funcional em cada ponto de contato.', 160) },
        { title: 'Comunicação transparente', description: sanitizeSiteText(dna.toneOfVoice || 'Conversa direta, sem promessas vazias.', 160) },
      ],
    },
    {
      id: 'gallery',
      kind: 'gallery',
      label: 'Galeria',
      enabled: mockups.length > 0,
      eyebrow: 'Identidade em uso',
      title: `O universo visual de ${name}`,
      subtitle: 'Mockups e aplicações reais da marca.',
    },
    {
      id: 'testimonials',
      kind: 'testimonials',
      label: 'Depoimentos',
      enabled: true,
      eyebrow: 'Prova social (edite com depoimentos reais)',
      title: 'O que dizem sobre a experiência',
      items: [
        {
          title: 'Cliente exemplo · Substitua por depoimento real',
          description: `“A experiência com a ${name} entregou exatamente o cuidado e o padrão que eu procurava.”`,
        },
        {
          title: 'Parceiro exemplo · Substitua por depoimento real',
          description: `“Identidade marcante, atendimento rápido e clareza do início ao fim.”`,
        },
      ],
    },
    {
      id: 'faq',
      kind: 'faq',
      label: 'Perguntas frequentes',
      enabled: true,
      eyebrow: 'Dúvidas',
      title: 'Perguntas frequentes',
      faqs: [
        {
          question: `Como funciona o atendimento da ${name}?`,
          answer: 'Você pode enviar uma mensagem pelo formulário abaixo ou falar diretamente pelo botão de WhatsApp.',
        },
        {
          question: 'Vocês atendem minha região?',
          answer: 'Consulte prazos e disponibilidade informando sua cidade no contato.',
        },
        {
          question: 'Posso solicitar uma recomendação personalizada?',
          answer: 'Sim! Nossa equipe ajuda você a escolher a melhor opção para o seu objetivo.',
        },
      ],
    },
    {
      id: 'contact',
      kind: 'contact',
      label: 'Contato e WhatsApp',
      enabled: true,
      eyebrow: 'Vamos conversar',
      title: `Fale com a ${name}`,
      subtitle: 'Deixe sua mensagem ou chame direto no WhatsApp.',
      ctaLabel: 'Enviar mensagem',
      whatsappNumber: '',
      contactEmail: `contato@${subdomain}.com.br`,
    },
    {
      id: 'footer',
      kind: 'footer',
      label: 'Rodapé',
      enabled: true,
      title: name,
      subtitle: slogan,
    },
  ];

  return {
    brandName: name,
    theme: opts.theme ?? 'editorial',
    subdomain,
    customDomain: opts.customDomain?.trim() ?? '',
    published: false,
    publishedAt: null,
    primaryColor: primary,
    secondaryColor: secondary,
    accentColor: accent,
    headingsFont: identity.typography.headings,
    bodyFont: identity.typography.body,
    googleFontsUrl: identity.typography.googleFontsUrl,
    blocks,
    updatedAt: new Date().toISOString(),
    version: (opts.prevVersion ?? 0) + 1,
  };
}

/** Exports a clean, self-contained, XSS-safe HTML5 file ready to host anywhere. */
export function exportWebsiteHtml(site: WebsiteProject, identity: VisualIdentity | null): string {
  const dark = site.theme === 'dark_luxury';
  const bg = dark ? '#0D0D11' : site.theme === 'modern_bold' ? '#FFFFFF' : '#FAF9F6';
  const ink = dark ? '#F4F4F5' : '#141418';
  const cardBg = dark ? '#18181F' : '#FFFFFF';
  const accentInk = contrastInk(site.accentColor);
  const logoSvg = identity?.logos.horizontal.svg ?? '';
  const enabled = site.blocks.filter((b) => b.enabled);

  const sections = enabled
    .map((b) => {
      const t = escapeXml(b.title ?? '');
      const sub = escapeXml(b.subtitle ?? '');
      const eye = escapeXml(b.eyebrow ?? '');
      if (b.kind === 'hero') {
        return `<section style="padding:80px 24px;max-width:1040px;margin:0 auto;text-align:center">
  ${eye ? `<p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${site.accentColor};font-weight:700">${eye}</p>` : ''}
  <h1 style="font-family:'${escapeXml(site.headingsFont)}',sans-serif;font-size:clamp(34px,5vw,56px);line-height:1.1;margin:12px 0">${t}</h1>
  <p style="max-width:640px;margin:16px auto 28px;opacity:.78;font-size:18px;line-height:1.6">${sub}</p>
  <a href="#contato" style="display:inline-block;background:${site.accentColor};color:${accentInk};padding:14px 28px;border-radius:999px;font-weight:700;text-decoration:none">${escapeXml(b.ctaLabel || 'Saiba mais')}</a>
</section>`;
      }
      if (b.kind === 'about') {
        return `<section style="padding:64px 24px;max-width:900px;margin:0 auto">
  <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${site.accentColor};font-weight:700">${eye}</p>
  <h2 style="font-family:'${escapeXml(site.headingsFont)}',sans-serif;font-size:32px;margin:8px 0 16px">${t}</h2>
  <p style="font-size:17px;line-height:1.75;opacity:.85">${escapeXml(b.body ?? '')}</p>
</section>`;
      }
      if (b.items && b.items.length > 0) {
        const cards = b.items
          .map(
            (it) =>
              `<div style="background:${cardBg};border:1px solid rgba(128,128,140,.2);border-radius:16px;padding:24px"><h3 style="margin:0 0 8px;font-size:18px">${escapeXml(it.title)}</h3><p style="margin:0;opacity:.75;font-size:14px;line-height:1.6">${escapeXml(it.description)}</p></div>`,
          )
          .join('');
        return `<section style="padding:56px 24px;max-width:1040px;margin:0 auto">
  <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${site.accentColor};font-weight:700">${eye}</p>
  <h2 style="font-family:'${escapeXml(site.headingsFont)}',sans-serif;font-size:30px;margin:8px 0 24px">${t}</h2>
  <div style="display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">${cards}</div>
</section>`;
      }
      if (b.kind === 'faq' && b.faqs) {
        const qs = b.faqs
          .map(
            (f) =>
              `<details style="background:${cardBg};border:1px solid rgba(128,128,140,.2);border-radius:12px;padding:16px;margin-bottom:10px"><summary style="font-weight:600;cursor:pointer">${escapeXml(f.question)}</summary><p style="margin:10px 0 0;opacity:.78;font-size:14px">${escapeXml(f.answer)}</p></details>`,
          )
          .join('');
        return `<section style="padding:56px 24px;max-width:840px;margin:0 auto">
  <h2 style="font-family:'${escapeXml(site.headingsFont)}',sans-serif;font-size:30px;margin:0 0 20px">${t}</h2>${qs}
</section>`;
      }
      if (b.kind === 'contact') {
        const digits = (b.whatsappNumber ?? '').replace(/\D/g, '');
        const waBtn = digits
          ? `<a href="https://wa.me/${digits}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:14px;background:#25D366;color:#fff;padding:12px 22px;border-radius:999px;font-weight:700;text-decoration:none">Chamar no WhatsApp</a>`
          : '';
        return `<section id="contato" style="padding:64px 24px;max-width:720px;margin:0 auto;text-align:center">
  <h2 style="font-family:'${escapeXml(site.headingsFont)}',sans-serif;font-size:30px;margin:0 0 10px">${t}</h2>
  <p style="opacity:.78">${sub}</p>
  <p style="margin-top:12px;font-weight:600">${escapeXml(b.contactEmail ?? '')}</p>
  ${waBtn}
</section>`;
      }
      if (b.kind === 'footer') {
        return `<footer style="padding:36px 24px;border-top:1px solid rgba(128,128,140,.2);text-align:center;font-size:13px;opacity:.7">
  <strong>${t}</strong> · ${sub}
</footer>`;
      }
      return '';
    })
    .join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeXml(site.brandName)}</title>
  <link rel="stylesheet" href="${escapeXml(site.googleFontsUrl)}" />
</head>
<body style="margin:0;background:${bg};color:${ink};font-family:'${escapeXml(site.bodyFont)}',system-ui,sans-serif">
  <header style="padding:18px 24px;border-bottom:1px solid rgba(128,128,140,.18);display:flex;align-items:center;justify-content:space-between;max-width:1100px;margin:0 auto">
    <div style="height:36px">${logoSvg || `<strong>${escapeXml(site.brandName)}</strong>`}</div>
    <a href="#contato" style="background:${site.accentColor};color:${accentInk};padding:9px 18px;border-radius:999px;font-size:13px;font-weight:700;text-decoration:none">Contato</a>
  </header>
  <main>${sections}</main>
</body>
</html>`;
}

import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

const chatSchema = z.object({
  subdomain: z.string().trim().min(1).max(60).optional(),
  message: z.string().trim().min(1).max(600),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().max(600),
      }),
    )
    .max(8)
    .optional(),
  // Optional inline context so the AI concierge also works inside the live preview before publishing
  context: z
    .object({
      brandName: z.string().trim().max(80),
      theme: z.string().trim().max(40).optional(),
      slogan: z.string().trim().max(200).optional(),
      about: z.string().trim().max(600).optional(),
      products: z.array(z.string().max(180)).max(8).optional(),
      faqs: z.array(z.object({ q: z.string().max(160), a: z.string().max(320) })).max(6).optional(),
      whatsapp: z.string().trim().max(30).optional(),
      email: z.string().trim().max(120).optional(),
    })
    .optional(),
});

// Sliding window rate limit: max 30 chat turns / 5 min per IP
const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + 5 * 60_000 });
    return true;
  }
  if (entry.count >= 30) return false;
  entry.count += 1;
  return true;
}

export const Route = createFileRoute('/api/public/site-chat')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
        if (!checkRateLimit(ip)) {
          return Response.json(
            { ok: false, reply: 'Muitas mensagens em sequência. Aguarde um instante e tente novamente.' },
            { status: 429 },
          );
        }

        const body = await request.json().catch(() => null);
        const parsed = chatSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ ok: false, reply: 'Envie uma mensagem válida.' }, { status: 400 });
        }

        const { getServerBrandRepository } = await import('@/lib/brand-launch/supabase-repository.server');
        const { generateChatWithFailover } = await import('@/lib/ai/ai-failover.server');

        const slug = (parsed.data.subdomain ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '');
        const published = slug ? await getServerBrandRepository().getPublishedWebsiteBySubdomain(slug) : null;
        if (published?.website.importedSite?.basicHosting) return Response.json({ok:false,reply:'O plano de hospedagem básica não inclui atendimento por IA.'},{status:403});

        let brandName = parsed.data.context?.brandName || 'nossa marca';
        let slogan = parsed.data.context?.slogan || '';
        let about = parsed.data.context?.about || '';
        let products = parsed.data.context?.products ?? [];
        let faqs = parsed.data.context?.faqs ?? [];
        let whatsapp = parsed.data.context?.whatsapp || '';
        let email = parsed.data.context?.email || '';

        if (published?.website) {
          const w = published.website;
          brandName = w.brandName;
          const hero = w.blocks.find((b) => b.kind === 'hero');
          const ab = w.blocks.find((b) => b.kind === 'about');
          const prod = w.blocks.find((b) => b.kind === 'products');
          const faqBlk = w.blocks.find((b) => b.kind === 'faq');
          const contact = w.blocks.find((b) => b.kind === 'contact');
          slogan = hero?.title || slogan;
          about = ab?.body || about;
          products = (prod?.items ?? []).map((i) => `${i.title}: ${i.description}`);
          faqs = (faqBlk?.faqs ?? []).map((f) => ({ q: f.question, a: f.answer }));
          whatsapp = contact?.whatsappNumber || whatsapp;
          email = contact?.contactEmail || email;
        }

        const systemPrompt = [
          `Você é o atendente virtual oficial (Concierge IA) da marca "${brandName}".`,
          'Responda em português do Brasil, de forma simpática, objetiva (2 a 4 frases curtas) e orientada a ajudar o visitante a tirar dúvidas, agendar ou fazer pedido.',
          'NUNCA invente preços, endereços ou prazos que não estejam nas informações abaixo. Quando não souber um detalhe específico, convide o visitante a enviar mensagem pelo formulário do site ou WhatsApp.',
          slogan ? `Slogan: ${slogan}` : '',
          about ? `Sobre a marca: ${about}` : '',
          products.length > 0 ? `Destaques/Serviços:\n- ${products.join('\n- ')}` : '',
          faqs.length > 0 ? `Perguntas frequentes:\n${faqs.map((f) => `P: ${f.q} | R: ${f.a}`).join('\n')}` : '',
          whatsapp ? `WhatsApp oficial: ${whatsapp}` : '',
          email ? `E-mail de contato: ${email}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const messages = [
          { role: 'system' as const, content: systemPrompt },
          ...(parsed.data.history ?? []).map((h) => ({ role: h.role, content: h.content })),
          { role: 'user' as const, content: parsed.data.message },
        ];

        const res = await generateChatWithFailover({ messages, maxTokens: 280 });
        if (res.ok && res.text.trim()) {
          return Response.json({ ok: true, reply: res.text.trim(), model: res.model });
        }

        // Honest deterministic fallback grounded in the site's actual content
        const fallback = [
          `Obrigado por falar com a ${brandName}!`,
          products[0] ? `Um dos nossos destaques é ${products[0]}.` : '',
          whatsapp
            ? `Para atendimento imediato, fale com nossa equipe no WhatsApp (${whatsapp}) ou deixe sua mensagem no formulário abaixo.`
            : 'Deixe sua mensagem no formulário de contato aqui na página que nossa equipe retorna rapidamente!',
        ]
          .filter(Boolean)
          .join(' ');

        return Response.json({ ok: true, reply: fallback });
      },
    },
  },
});

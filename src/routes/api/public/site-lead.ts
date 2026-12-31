import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

const leadSchema = z.object({
  subdomain: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(120),
  contact: z.string().trim().min(4).max(160),
  message: z.string().trim().min(2).max(1200),
});

// Simple per-IP in-memory sliding window rate limit (max 20 leads / 5 min per IP)
const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + 5 * 60_000 });
    return true;
  }
  if (entry.count >= 20) return false;
  entry.count += 1;
  return true;
}

export const Route = createFileRoute('/api/public/site-lead')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
        if (!checkRateLimit(ip)) {
          return Response.json({ ok: false, error: 'Muitas solicitações. Aguarde alguns minutos.' }, { status: 429 });
        }

        const body = await request.json().catch(() => null);
        const parsed = leadSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ ok: false, error: 'Preencha nome, contato e mensagem válidos.' }, { status: 400 });
        }

        const { getServerBrandRepository } = await import('@/lib/brand-launch/supabase-repository.server');
        const { createCrmLead } = await import('@/lib/ecosystem/suite.server');
        const { sanitizeSiteText } = await import('@/lib/brand-launch/website');

        const slug = parsed.data.subdomain.toLowerCase().replace(/[^a-z0-9-]/g, '');
        const found = slug ? await getServerBrandRepository().getPublishedWebsiteBySubdomain(slug) : null;
        if (!found || found.website.importedSite?.basicHosting || found.website.nativeHosting?.kind==='basic') {
          return Response.json({ ok: false, error: 'Site não encontrado ou ainda não publicado.' }, { status: 404 });
        }

        const cleanLead = {
          subdomain: found.website.subdomain,
          brandName: found.website.brandName,
          name: sanitizeSiteText(parsed.data.name, 120),
          contact: sanitizeSiteText(parsed.data.contact, 160),
          message: sanitizeSiteText(parsed.data.message, 1200),
          sourceUrl: request.headers.get('referer') || `/site/${found.website.subdomain}`,
          capturedAt: new Date().toISOString(),
        };

        if (!found.ownerUserId) return Response.json({ok:false,error:'Não foi possível identificar o responsável pelo site.'},{status:503});
        if(found.website.nativeHosting?.kind==='crm'){
          const {readSitePublicationAccess}=await import('@/lib/templates/site-publication-access.server');
          if(await readSitePublicationAccess(found.ownerUserId)!=='active')return Response.json({ok:false,error:'Contato temporariamente indisponível.'},{status:503});
        }
        try {
          await createCrmLead(found.ownerUserId, {
            brandName: cleanLead.brandName,
            subdomain: cleanLead.subdomain,
            name: cleanLead.name,
            contact: cleanLead.contact,
            message: cleanLead.message,
            source: 'site',
          },{requireDurable:true});
        } catch {
          return Response.json({ok:false,error:'Não foi possível salvar seu contato. Tente novamente.'},{status:503});
        }

        return Response.json(
          {
            ok: true,
            brand: cleanLead.brandName,
            routedTo: ['clauthor_crm'],
          },
          { status: 200 },
        );
      },
    },
  },
});

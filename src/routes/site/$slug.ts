import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/site/$slug')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { getServerBrandRepository } = await import('@/lib/brand-launch/supabase-repository.server');
        const { exportWebsiteHtml } = await import('@/lib/brand-launch/website');

        const slug = (params.slug ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
        let found = slug ? await getServerBrandRepository().getPublishedWebsiteBySubdomain(slug) : null;

        const basic=found?.website.importedSite?.basicHosting ?? (found?.website.nativeHosting?.kind==='basic'?found.website.nativeHosting.binding:undefined);
        if (basic) {
          const { isBasicSiteOnline } = await import('@/lib/templates/basic-site-hosting.server');
          if (!await isBasicSiteOnline(basic)) found = null;
        }

        if(found?.website.nativeHosting?.kind==='crm'){
          const {readSitePublicationAccess}=await import('@/lib/templates/site-publication-access.server');
          if(!found.ownerUserId||await readSitePublicationAccess(found.ownerUserId)!=='active')found=null;
        }

        if (!found) {
          const notFoundHtml = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Site ainda não publicado · CLauthor Brand Launch</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0c;color:#f5f5f7;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}
    main{max-width:440px;padding:32px;border-radius:20px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03)}
    h1{margin:0 0 8px;font-size:20px}
    p{margin:0 0 20px;font-size:14px;color:rgba(255,255,255,.65);line-height:1.5}
    a{display:inline-block;padding:10px 18px;border-radius:10px;background:#E5484D;color:#fff;text-decoration:none;font-weight:600;font-size:13px}
  </style>
</head>
<body>
  <main>
    <h1>Site ainda não publicado</h1>
    <p>Este endereço ainda não está publicado no CLauthor Brand Launch ou foi removido pelo titular.</p>
    <a href="/space?view=brand-launch">Criar minha marca no CLauthor</a>
  </main>
</body>
</html>`;
          return new Response(notFoundHtml, {
            status: 404,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'X-Content-Type-Options': 'nosniff',
              'Cache-Control': 'no-store',
            },
          });
        }

        if (found.website.importedSite) {
          const { renderPublishedImportedSite } = await import('@/lib/templates/imported-site-published.server');
          const url = new URL(request.url);
          const page = url.searchParams.get('pagina') || 'index.html';
          const rendered = renderPublishedImportedSite(found.website.importedSite, slug, page, url.origin);
          if (!rendered) return new Response('Página não encontrada.', {status:404,headers:{'Content-Type':'text/plain; charset=utf-8'}});
          return new Response(rendered.html,{headers:{
            'Content-Type':'text/html; charset=utf-8',
            'Content-Security-Policy':rendered.csp,
            'Cache-Control':'no-store',
            'X-Content-Type-Options':'nosniff',
            'Referrer-Policy':'no-referrer',
          }});
        }
        const html = exportWebsiteHtml(found.website, found.identity, found.mockups ?? []);
        return new Response(html, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'strict-origin-when-cross-origin',
          },
        });
      },
    },
  },
});

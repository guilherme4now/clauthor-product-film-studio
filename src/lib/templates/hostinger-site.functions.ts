import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export const manageHostingerSiteFn=createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>z.object({runId:z.string().uuid(),action:z.enum(['status','deploy','ssl']),confirmed:z.boolean().default(false)}).strict().parse(input))
  .handler(async({data,context})=>{
    const {readSitePublicationAccess}=await import('./site-publication-access.server');
    if(await readSitePublicationAccess(context.userId)!=='active')throw new Error('A publicação externa com domínio próprio requer acesso confirmado. Nenhum pagamento foi iniciado.');
    const {getServerBrandRepository}=await import('@/lib/brand-launch/supabase-repository.server');
    const {manageHostingerSite}=await import('./hostinger-site.server');
    return manageHostingerSite(getServerBrandRepository(),context.userId,data.runId,data.action,data.confirmed);
  });

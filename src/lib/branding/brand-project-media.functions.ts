import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { getServerBrandRepository } from '@/lib/brand-launch/supabase-repository.server';
import { loadBrandProjectMediaServer, saveBrandProjectMediaServer, loadBrandProjectMediaData } from './brand-project-media.server';
import { BRAND_PROJECT_MEDIA_SLOTS } from './brand-project-media';

const projectId=z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/);
async function requireProject(user:string, project:string) {
  if(!await getServerBrandRepository().getProject(user,project)) throw new Error('Projeto de marca não encontrado.');
}
export const loadBrandProjectMediaFn=createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({projectId}).parse(input))
  .handler(async ({data,context})=>{
    await requireProject(context.userId,data.projectId);
    return loadBrandProjectMediaServer(context.userId,data.projectId);
  });
export const uploadBrandProjectMediaFn=createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({projectId,slot:z.enum(BRAND_PROJECT_MEDIA_SLOTS),authorized:z.literal(true),imageDataUrl:z.string().max(2_700_000)}).parse(input))
  .handler(async ({data,context})=>{
    await requireProject(context.userId,data.projectId);
    return saveBrandProjectMediaServer(context.userId,data.projectId,data.slot,data.imageDataUrl);
  });

// Resolve exactly one private raster for the visual site editor. The owner is
// checked independently of any cached client state; no URLs are accepted.
export const readBrandProjectImageFn=createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({projectId,owner:z.string().min(1).max(80),slot:z.enum(BRAND_PROJECT_MEDIA_SLOTS)}).parse(input))
  .handler(async ({data,context})=>{
    if(data.owner!==context.userId)throw new Error('A conta mudou. Reabra o projeto.');
    await requireProject(context.userId,data.projectId);
    const assets=await loadBrandProjectMediaData(context.userId,data.projectId,[data.slot]);
    const image=assets[data.slot];
    if(!image)throw new Error('Este arquivo ainda não foi cadastrado em Minha marca.');
    return image;
  });

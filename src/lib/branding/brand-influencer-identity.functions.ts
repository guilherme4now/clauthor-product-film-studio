import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { brandInfluencerProfileSchema, brandProjectIdSchema } from './brand-influencer-identity';
import { loadBrandInfluencerIdentity, saveBrandInfluencerIdentity } from './brand-influencer-identity.server';

export const loadBrandInfluencerIdentityFn = createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown)=>z.object({projectId:brandProjectIdSchema}).parse(input))
  .handler(({data,context})=>loadBrandInfluencerIdentity(context.userId,data.projectId));

export const saveBrandInfluencerIdentityFn = createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>z.object({projectId:brandProjectIdSchema,profile:brandInfluencerProfileSchema,referencePath:z.string().min(1).max(300)}).parse(input))
  .handler(({data,context})=>saveBrandInfluencerIdentity(context.userId,data.projectId,data.profile,data.referencePath));

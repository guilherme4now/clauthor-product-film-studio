import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { prepareAlbumDeliverySchema } from './album-delivery';

export const preparePaidAlbum = createServerFn({method:'POST'})
  .middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>prepareAlbumDeliverySchema.parse(input))
  .handler(async({data,context})=>{
    const {prepareAlbumDelivery}=await import('./album-delivery.server');
    return prepareAlbumDelivery(context.userId,data);
  });
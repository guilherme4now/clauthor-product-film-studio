import { createServerFn } from '@tanstack/react-start';

import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { albumImageRequestSchema } from './album-image';
import { createAlbumImage } from './album-image.server';


/** Signed-in customers only: creates one album scene from the uploaded product photo with token quota, idempotency & refund guard. */
export const generateAlbumImage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => albumImageRequestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const {claimAlbumPhoto,finishAlbumPhoto,resumeClaimedPhoto,deliveryRpc}=await import('./album-delivery.server');
    let delivery: Awaited<ReturnType<typeof claimAlbumPhoto>>;
    try {
      delivery=await claimAlbumPhoto(context.userId,data.sessionId,data.sceneId,data.productImage);
      if (!delivery.fresh) {
        const image=await resumeClaimedPhoto(context.userId,data.sessionId!,data.sceneId!,delivery);
        return image ? {ok:true as const,image} : {ok:false as const,error:'Esta foto está em processamento ou reconciliação. Não pague novamente.'};
      }
    } catch {
      return {ok:false as const,error:'É necessário o Pix confirmado da sessão de 15 referências antes de gerar.'};
    }
    const res = await createAlbumImage({...data,sceneHint:delivery.scene.title,editedPrompt:delivery.scene.prompt,feedback:undefined});
    if (res.ok) {
      await finishAlbumPhoto(context.userId,data.sessionId!,data.sceneId!,delivery,res.image,{format:data.outputFormat??'feed-4-5'});
    } else {
      await deliveryRpc('album_delivery_finish',{p_user:context.userId,p_session:data.sessionId!,p_scene:data.sceneId!,p_attempt:delivery.attempt_id,p_path:'',p_metadata:{},p_failed:true});
    }
    // A thrown/unknown provider or upload outcome deliberately retains its persisted claim.
    return res;
  });

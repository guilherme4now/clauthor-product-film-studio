import {z} from 'zod';
const raster=z.string().max(3_500_000).regex(/^(?:|data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+={0,2})$/i);
const color=z.string().regex(/^#[a-f0-9]{3}(?:[a-f0-9]{3})?$/i);
const layer=z.object({
  id:z.string().min(1).max(100),kind:z.enum(['text','image','shape']),name:z.string().max(200),
  x:z.number().min(-100).max(200),y:z.number().min(-100).max(200),
  width:z.number().positive().max(200),height:z.number().positive().max(200),
  rotation:z.number().min(-360).max(360),opacity:z.number().min(0).max(1),
  text:z.string().max(5000).optional(),fontFamily:z.string().max(80).optional(),
  fontSize:z.number().positive().max(240).optional(),fontWeight:z.number().min(100).max(1000).optional(),
  color:color.optional(),letterSpacing:z.number().min(-20).max(50).optional(),
  src:raster.optional(),fill:color.optional(),borderRadius:z.number().min(0).max(400).optional(),
}).refine(l=>l.kind!=='image'||Boolean(l.src),'A camada de imagem não contém a imagem original.');
export const canvasEditableStateSchema=z.object({
  version:z.literal(1),ratio:z.enum(['16:9','1:1','9:16','3:2','4:5']),
  background:raster,backgroundColor:color,layers:z.array(layer).max(50),
}).refine(s=>new Set(s.layers.map(l=>l.id)).size===s.layers.length&&JSON.stringify(s).length<=7_000_000,'Projeto editável muito grande ou inválido.');
export type CanvasEditableState=z.infer<typeof canvasEditableStateSchema>;

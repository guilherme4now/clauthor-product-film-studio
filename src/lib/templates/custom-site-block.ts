import { z } from 'zod';
import type { WebsiteBlock } from '@/lib/brand-launch/website';

export const CUSTOM_BLOCK_PRESETS = [
  ['text', 'Texto livre'],
  ['cards', 'Serviços e destaques'],
  ['faq', 'Perguntas frequentes'],
] as const;
export type CustomBlockPreset = typeof CUSTOM_BLOCK_PRESETS[number][0];
export const customSiteBlockSchema = z.object({
  id: z.string().regex(/^custom-[a-zA-Z0-9_-]{1,80}$/),
  kind: z.literal('custom'),
  label: z.string().max(120),
  enabled: z.boolean(),
  title: z.string().max(800),
  body: z.string().max(1600),
  items: z.array(z.object({title:z.string().max(800),description:z.string().max(800)})).max(12).optional(),
  faqs: z.array(z.object({question:z.string().max(800),answer:z.string().max(800)})).max(12).optional(),
});
export type CustomSiteBlock = z.infer<typeof customSiteBlockSchema>;
export const customSiteBlocksSchema = z.array(customSiteBlockSchema).max(20).refine(blocks=>new Set(blocks.map(b=>b.id)).size===blocks.length,'IDs de blocos repetidos.');
export function createCustomSiteBlock(preset:CustomBlockPreset, id:string=crypto.randomUUID()):CustomSiteBlock {
  const label=CUSTOM_BLOCK_PRESETS.find(p=>p[0]===preset)![1];
  return {id:'custom-'+id,kind:'custom',label,enabled:true,title:label,body:'',
    ...(preset==='cards'?{items:[{title:'',description:''}]}:preset==='faq'?{faqs:[{question:'',answer:''}]}:{})};
}
export function insertCustomSiteBlock<T extends WebsiteBlock>(blocks:T[], block:CustomSiteBlock):Array<T|CustomSiteBlock> {
  if(blocks.length>=20||blocks.some(b=>b.id===block.id))return blocks;
  const index=blocks.findIndex(b=>b.kind==='footer');
  const result=[...blocks] as Array<T|CustomSiteBlock>;
  result.splice(index<0?result.length:index,0,block);
  return result;
}

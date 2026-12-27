import { z } from 'zod';

export const socialEditorialPlanSchema = z.object({
  posts: z.array(z.object({
    index: z.number().int().min(1).max(15),
    title: z.string().trim().min(3).max(120),
    subtitle: z.string().trim().min(3).max(160),
    artText: z.string().trim().min(3).max(100),
    hook: z.string().trim().min(3).max(180),
    caption: z.string().trim().min(15).max(1000),
    cta: z.string().trim().min(3).max(120),
    shortVariation: z.string().trim().min(3).max(180),
    storyVariation: z.string().trim().min(3).max(180),
    hashtags: z.array(z.string().trim().regex(/^#[\p{L}\p{N}_]+$/u).max(40)).max(5),
    imageSuggestion: z.string().trim().min(15).max(1000),
  })).length(15),
}).superRefine(({ posts }, context) => {
  if (new Set(posts.map(p => p.index)).size !== 15) context.addIssue({ code: 'custom', message: 'Os 15 índices devem ser únicos.', path: ['posts'] });
  const normalized = posts.map(p => p.artText.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (new Set(normalized).size !== 15) context.addIssue({ code: 'custom', message: 'Os 15 títulos visuais devem ser diferentes.', path: ['posts'] });
});
export type SocialEditorialPlan = z.infer<typeof socialEditorialPlanSchema>;

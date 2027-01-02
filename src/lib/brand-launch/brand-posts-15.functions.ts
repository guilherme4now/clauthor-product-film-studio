import { readProjectNoteContext } from '@/lib/chat/project-note-context.server';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { generateImageWithFailover } from '@/lib/ai/ai-failover.server';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from '@/lib/ai/usage-guard.server';
import { createServiceClient } from '@/lib/backend/clients.server';
import {
  commitBrandingGenerationServer,
  reserveBrandingGenerationServer,
  rollbackBrandingGenerationServer,
} from '@/lib/branding/branding-entitlements.server';
import { buildBrandPostNanoBananaPrompt } from './brand-posts-15';
import { loadAdminArtReferences } from '@/lib/branding/brand-art-references.server';

const generateBrandPostSchema = z.object({
  projectId: z.string().max(120).optional(),
  brandName: z.string().min(1).max(120),
  category: z.string().min(1).max(120),
  slogan: z.string().max(180).optional(),
  positioning: z.string().max(300).optional(),
  primaryColor: z.string().max(40).optional(),
  accentColor: z.string().max(40).optional(),
  customNote: z.string().max(600).optional(),
  format: z.enum(['feed-4-5', 'feed-1-1', 'stories', 'reels']).default('feed-4-5'),
  isVariation: z.boolean().optional(),
  requestId: z.string().max(80).optional(),
  post: z.object({
    index: z.number().int().min(1).max(15),
    id: z.string().min(1).max(120),
    title: z.string().min(1).max(140),
    pillar: z.enum([
      'Lançamento',
      'Desejo',
      'Autoridade',
      'Benefício',
      'Bastidores',
      'Prova Social',
      'Educativo',
      'Oferta',
    ]),
    headline: z.string().min(1).max(200),
    editorialSubtitle: z.string().max(200).optional(),
    visualDirection: z.string().min(1).max(600),
    caption: z.string().min(1).max(1000),
    hashtags: z.string().max(300),
  }),
  referenceImageDataUrl: z.string().max(8_000_000).optional(),
});

const FORMAT_TO_ASPECT: Record<'feed-4-5' | 'feed-1-1' | 'stories' | 'reels', '4:5' | '1:1' | '9:16'> = {
  'feed-4-5': '4:5',
  'feed-1-1': '1:1',
  stories: '9:16',
  reels: '9:16',
};

/**
 * Generates 1 social media post artwork via Nano Banana with strict credit reservation,
 * 2-variation enforcement per art, automatic settlement on success, and automatic refund on failure.
 */
export const generateBrandPostNanoBanana = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => generateBrandPostSchema.parse(input))
  .handler(async ({ data, context }) => {
    const userId = context.userId;

    const reserve = await reserveBrandingGenerationServer({
      userId,
      projectId: data.projectId || data.brandName,
      assetKey: `post-15-${data.post.id}`,
      cost: 1,
      isVariation: Boolean(data.isVariation),
      requestId: data.requestId,
    });
    if (!reserve.ok) {
      return {
        ok: false as const,
        code: reserve.code,
        message: reserve.message,
        requiresSubscription: reserve.requiresSubscription,
      };
    }

    const quota = await acquireAiQuota(userId, 'album_image');
    if (!quota.ok) {
      await rollbackBrandingGenerationServer(reserve.reservation, quota.message);
      return {
        ok: false as const,
        code: quota.code,
        message: quota.message,
      };
    }

    const hasRef = Boolean(
      data.referenceImageDataUrl &&
        data.referenceImageDataUrl.startsWith('data:image/') &&
        !data.referenceImageDataUrl.startsWith('data:image/svg+xml'),
    );

    const prompt = buildBrandPostNanoBananaPrompt(
      data.post,
      {
        brandName: data.brandName,
        category: data.category,
        slogan: data.slogan,
        positioning: data.positioning,
        primaryColor: data.primaryColor,
        accentColor: data.accentColor,
        customNote: data.customNote,
      },
      data.format,
      hasRef,
    );

    try {
      const [styleRefs, memory] = await Promise.all([
        loadAdminArtReferences(data.category, 1, data.post.index),
        readProjectNoteContext(userId, data.projectId),
      ]);
      const customerRef = hasRef && data.referenceImageDataUrl ? [data.referenceImageDataUrl] : [];
      const refs = [...customerRef, ...styleRefs.map(ref => ref.dataUrl)];
      const artDirection = styleRefs.length ? '\nADMIN STYLE REFERENCE: composition, lighting and framing only. Do not copy its logo, text, products, colors or prices. Customer identity and approved brand colors always win.' : '';
      const result = await generateImageWithFailover({
        prompt: prompt + (memory ? "\n" + memory + "\nPreserve the exact approved post text, customer identity and product; memory only guides compatible visual choices." : "") + artDirection,
        referenceImageDataUrls: refs.length ? refs : undefined,
        referenceImageLabels: [...customerRef.map(()=>'Customer reference: preserve exact identity'), ...styleRefs.map(()=>'Admin composition inspiration only; never copy its colors or logo')],
        aspectRatio: FORMAT_TO_ASPECT[data.format],
        strictGoogleNanoBanana: true,
      });

      if (!result.ok) {
        await releaseAiQuota(quota.reservation);
        await rollbackBrandingGenerationServer(reserve.reservation, result.error);
        return {
          ok: false as const,
          code: result.code === 'rate_limited' ? ('rate_limited' as const) : ('provider_error' as const),
          message: result.error,
        };
      }

      await settleAiQuota(quota.reservation);
      const entitlement = await commitBrandingGenerationServer(
        reserve.reservation,
        `Arte social ${data.post.index}/15 · ${data.post.title}`,
      );

      try {
        const admin = createServiceClient();
        await admin.from('audit_logs').insert({
          user_id: userId,
          event_type: 'studio_photo_generated',
          metadata: {
            source: 'brand_posts_15',
            brandName: data.brandName,
            sceneTitle: `Post ${data.post.index}/15 · ${data.post.title}`,
            tokensUsed: quota.reservation.reservedTokens,
            provider: result.provider,
            adminReferenceIds: styleRefs.map(ref=>ref.id),
          },
        });
      } catch {
        /* non-blocking audit */
      }

      return {
        ok: true as const,
        imageDataUrl: result.imageDataUrl,
        provider: result.provider,
        model: result.model,
        entitlement,
      };
    } catch {
      await releaseAiQuota(quota.reservation);
      await rollbackBrandingGenerationServer(
        reserve.reservation,
        'Falha temporária ao gerar post — crédito e variação preservados.',
      );
      return {
        ok: false as const,
        code: 'provider_error' as const,
        message: 'Falha temporária ao gerar este post. Seu crédito foi devolvido automaticamente.',
      };
    }
  });


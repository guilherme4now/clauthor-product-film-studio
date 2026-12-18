import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import { acquireAiQuota, releaseAiQuota, settleAiQuota } from "@/lib/ai/usage-guard.server";
import { generateImageWithFailover } from "@/lib/ai/ai-failover.server";
import { buildInfluencerPhotorealisticImagePrompt } from "@/lib/influencer-photorealism-prompt";

const influencerPortraitSchema = z.object({
  referenceImageDataUrl: z.string().max(15_000_000).optional(),
  personaDescription: z.string().max(800).optional(),
  scene: z.string().max(800).optional(),
  lighting: z.string().max(120).optional(),
  cameraFraming: z.string().max(120).optional(),
  imageStyle: z.string().max(120).optional(),
  detailLevel: z.string().max(120).optional(),
  aspectRatio: z.enum(["9:16", "4:5", "1:1"]).default("4:5"),
});

/**
 * Signed-in only: generates an ultra-photorealistic Influencer IA portrait
 * using the strict reference preservation or automatic persona prompt via Lovable AI Gateway.
 */
export const generateInfluencerPortrait = createServerFn({ method: "POST" })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => influencerPortraitSchema.parse(input))
  .handler(async ({ data, context }) => {
    const quota = await acquireAiQuota(context.userId, "editorial_visual");
    if (!quota.ok) return { ok: false as const, error: quota.message };

    const hasReferenceImage = Boolean(data.referenceImageDataUrl?.startsWith("data:image/"));
    const prompt = buildInfluencerPhotorealisticImagePrompt({
      hasReferenceImage,
      personaDescription: data.personaDescription,
      scene: data.scene,
      lighting: data.lighting,
      cameraFraming: data.cameraFraming,
      imageStyle: data.imageStyle,
      detailLevel: data.detailLevel,
    });

    try {
      const res = await generateImageWithFailover({
        prompt,
        referenceImageDataUrls:
          hasReferenceImage && data.referenceImageDataUrl
            ? [data.referenceImageDataUrl]
            : undefined,
        aspectRatio: data.aspectRatio,
      });

      if (res.ok) {
        await settleAiQuota(quota.reservation, 2500);
        return { ok: true as const, image: res.imageDataUrl, prompt };
      }

      await releaseAiQuota(quota.reservation);
      return { ok: false as const, error: res.error };
    } catch (err) {
      await releaseAiQuota(quota.reservation);
      throw err;
    }
  });


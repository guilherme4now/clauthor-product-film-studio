import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  downloadVideo,
  generateVideo,
  getVideo,
  type VeoInlineMedia,
} from '@lovable.dev/ai-gateway';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import {
  downloadDirectGoogleVeoVideo,
  loadBackupAICredentials,
  pollDirectGoogleVeoJob,
  startDirectGoogleVeoJob,
} from '@/lib/ai/ai-failover.server';
import {
  INFLUENCER_VIDEO_NEGATIVE_PROMPT,
  UNIVERSAL_PHOTOREALISM_DIRECTIVE,
} from '@/lib/influencer-photorealism-prompt';
import {
  ALBUM_VIDEO_CREDITS_COST,
  INFLUENCER_VIDEO_CREDITS_COST,
} from '@/lib/billing/pricing-catalog';

export type AlbumMotionStyle = 'magic-christmas' | 'cinematic' | 'studio-orbit' | 'reveal';

export const ALBUM_MOTION_PRESETS: Array<{
  id: AlbumMotionStyle;
  label: string;
  hint: string;
  directive: string;
}> = [
  {
    id: 'magic-christmas',
    label: 'Magia de Natal',
    hint: 'Neve suave, luzes cintilando e aproximação elegante',
    directive:
      'Gentle falling snowflakes, warm twinkling Christmas bokeh lights breathing softly in the background, subtle cinematic push-in camera glide, and natural festive reflections shimmering across surfaces.',
  },
  {
    id: 'cinematic',
    label: 'Câmera Cinema 3D',
    hint: 'Parallax cinematográfico e movimento suave de lente',
    directive:
      'Smooth 35mm cinema dolly-in with realistic 3D parallax depth between foreground props and background, subtle natural light sweep and organic micro-motion.',
  },
  {
    id: 'studio-orbit',
    label: 'Órbita de Estúdio',
    hint: 'Giro suave de comercial de luxo destacando o produto',
    directive:
      'Slow, silky commercial luxury camera arc glide highlighting textures, specular highlights and depth of field while keeping the hero subject rock-steady and tack-sharp.',
  },
  {
    id: 'reveal',
    label: 'Revelação Impacto',
    hint: 'Zoom-out dramático ideal para Reels e anúncios',
    directive:
      'Dramatic smooth slow pull-back reveal with golden atmospheric shimmer, floating fine dust/sparkle motes and high-converting commercial ad pacing.',
  },
];

type JobRecord = {
  userId: string;
  creditsCharged: number;
  refunded: boolean;
  createdAt: number;
};

const activeJobs = new Map<string, JobRecord>();
const JOB_TTL_MS = 30 * 60 * 1000;

function pruneOldJobs(): void {
  const cutoff = Date.now() - JOB_TTL_MS;
  for (const [id, rec] of activeJobs.entries()) {
    if (rec.createdAt < cutoff) activeJobs.delete(id);
  }
}

async function isAdminUser(userId: string): Promise<boolean> {
  const admin = createServiceClient();
  const { data } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();
  return Boolean(data);
}

async function deductVideoCredits(
  userId: string,
  amount: number,
): Promise<{ ok: true; remaining: number } | { ok: false; balance: number }> {
  const admin = createServiceClient();
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: profile, error } = await admin
      .from('company_profiles')
      .select('credits')
      .eq('id', userId)
      .single();
    if (error || !profile) return { ok: false, balance: 0 };
    const current = Number(profile.credits ?? 0);
    if (current < amount) return { ok: false, balance: current };

    const next = current - amount;
    const { data: updated, error: updErr } = await admin
      .from('company_profiles')
      .update({ credits: next })
      .eq('id', userId)
      .eq('credits', current)
      .select('credits')
      .maybeSingle();

    if (!updErr && updated) {
      return { ok: true, remaining: Number(updated.credits ?? next) };
    }
  }
  const { data: latest } = await admin.from('company_profiles').select('credits').eq('id', userId).maybeSingle();
  return { ok: false, balance: Number(latest?.credits ?? 0) };
}

async function refundVideoCredits(userId: string, amount: number, reason: string): Promise<void> {
  if (amount <= 0) return;
  try {
    const admin = createServiceClient();
    const { data: profile } = await admin
      .from('company_profiles')
      .select('credits')
      .eq('id', userId)
      .maybeSingle();
    const next = Number(profile?.credits ?? 0) + amount;
    await admin.from('company_profiles').update({ credits: next }).eq('id', userId);
    await admin.from('subscription_events').insert({
      profile_id: userId,
      actor_id: userId,
      event: 'album_video_credit_refund',
      detail: `+${amount} créditos estornados (${reason.slice(0, 120)})`,
    });
  } catch (err) {
    console.error('[album-video] refund failed', err);
  }
}

function parseDataUrl(dataUrl: string): VeoInlineMedia | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png));base64,(.+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  return {
    mimeType: mime,
    bytesBase64Encoded: match[2],
  };
}

export function buildAlbumVideoPrompt(input: {
  sceneTitle: string;
  subjectCategory: 'produto' | 'mulher' | 'homem' | 'familia' | 'bebe' | 'pet';
  motionStyle: AlbumMotionStyle;
  customNote?: string;
}): string {
  const preset = ALBUM_MOTION_PRESETS.find((p) => p.id === input.motionStyle) ?? ALBUM_MOTION_PRESETS[0];
  const subjectLock =
    input.subjectCategory === 'pet'
      ? 'Preserve 100% of the exact pet’s face, species, fur colors and expression with natural gentle breathing, subtle ear/eye blink and cozy lifelike motion.'
      : input.subjectCategory === 'produto'
        ? 'Preserve 100% of the exact physical product’s shape, label typography, logo, cap and colors without morphing, distorting or altering any letters on the packaging.'
        : 'Preserve 100% of facial identities, expressions and natural human proportions with gentle realistic movement.';

  return [
    `Animate this exact reference photograph ("${input.sceneTitle}") into an exceptionally photorealistic, fluid luxury commercial video starting directly from the supplied image.`,
    preset.directive,
    subjectLock,
    'PURE CLEAN FRAME: Never add text overlays, subtitles, watermarks, borders, logos or UI icons. Keep natural optics, smooth 24fps cinema cadence and realistic shadows.',
    UNIVERSAL_PHOTOREALISM_DIRECTIVE,
    input.customNote?.trim() ? `Extra direction: ${input.customNote.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 3400);
}

export const getAlbumVideoBalance = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = createServiceClient();
    const [adminFlag, profileRes] = await Promise.all([
      isAdminUser(context.userId),
      admin.from('company_profiles').select('credits').eq('id', context.userId).maybeSingle(),
    ]);
    return {
      ok: true as const,
      credits: Number(profileRes.data?.credits ?? 0),
      isAdmin: adminFlag,
      albumVideoCost: ALBUM_VIDEO_CREDITS_COST,
      influencerVideoCost: INFLUENCER_VIDEO_CREDITS_COST,
    };
  });

const startSchema = z.object({
  imageDataUrl: z.string().min(40).max(16_000_000),
  sceneTitle: z.string().min(1).max(180),
  subjectCategory: z.enum(['produto', 'mulher', 'homem', 'familia', 'bebe', 'pet']),
  aspectRatio: z.enum(['9:16', '16:9']).default('9:16'),
  motionStyle: z.enum(['magic-christmas', 'cinematic', 'studio-orbit', 'reveal']).default('magic-christmas'),
  customNote: z.string().max(240).optional(),
});

export const startAlbumPhotoVideo = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => startSchema.parse(input))
  .handler(async ({ data, context }) => {
    pruneOldJobs();

    const image = parseDataUrl(data.imageDataUrl);
    if (!image) {
      return {
        ok: false as const,
        code: 'invalid_image' as const,
        message: 'A imagem precisa estar em formato JPG ou PNG para gerar o vídeo animado.',
      };
    }

    const adminFlag = await isAdminUser(context.userId);
    let creditsCharged = 0;
    let creditsRemaining = 0;

    if (!adminFlag) {
      const deducted = await deductVideoCredits(context.userId, ALBUM_VIDEO_CREDITS_COST);
      if (!deducted.ok) {
        return {
          ok: false as const,
          code: 'insufficient_credits' as const,
          creditsBalance: deducted.balance,
          creditsRequired: ALBUM_VIDEO_CREDITS_COST,
          message: `Você precisa de ${ALBUM_VIDEO_CREDITS_COST} créditos de vídeo para animar esta foto (saldo atual: ${deducted.balance}). Recarregue créditos avulsos sem mudar de plano.`,
        };
      }
      creditsCharged = ALBUM_VIDEO_CREDITS_COST;
      creditsRemaining = deducted.remaining;
    }

    const prompt = buildAlbumVideoPrompt({
      sceneTitle: data.sceneTitle,
      subjectCategory: data.subjectCategory,
      motionStyle: data.motionStyle,
      customNote: data.customNote,
    });
    const negativePrompt = INFLUENCER_VIDEO_NEGATIVE_PROMPT;

    let jobId: string | null = null;
    let lastError = 'Não foi possível iniciar a animação de vídeo agora.';
    let sawPaymentOrRateLimit = false;

    const creds = await loadBackupAICredentials();
    const preferGoogleDirect = Boolean(creds.googleGeminiKey && creds.googleGeminiPriority === 'primary');

    // When Google AI Studio is configured as primary, try Direct Google Veo first (falls back cleanly if key is free-tier).
    if (preferGoogleDirect && creds.googleGeminiKey) {
      try {
        jobId = await startDirectGoogleVeoJob({
          prompt,
          durationSeconds: 6,
          aspectRatio: data.aspectRatio,
          negativePrompt,
          productImage: {
            bytesBase64Encoded: image.bytesBase64Encoded,
            mimeType: image.mimeType ?? 'image/jpeg',
          },
        });
      } catch (err) {
        lastError = err instanceof Error ? err.message : lastError;
      }
    }

    if (!jobId) {
      try {
        const { submitOmniFirstVideo } = await import('@/lib/ai/omni-video.server');
        const submitted = await submitOmniFirstVideo({
          prompt,
          aspectRatio: data.aspectRatio,
          durationSeconds: 6,
          imageBase64: image.bytesBase64Encoded,
          imageMimeType: image.mimeType ?? 'image/jpeg',
          negativePrompt,
          preferHighRes: true,
        });
        jobId = submitted.jobId;
      } catch (err) {
        if (err instanceof PaymentRequiredError) {
          sawPaymentOrRateLimit = true;
          lastError = 'Os créditos de vídeo do gateway principal pausaram temporariamente.';
        } else if (err instanceof RateLimitError) {
          sawPaymentOrRateLimit = true;
          lastError = 'Muitos vídeos sendo animados ao mesmo tempo. Tentando provedor reserva…';
        } else if (err instanceof GatewayError) {
          lastError = err.message || lastError;
        } else if (err instanceof Error) {
          lastError = err.message;
        }
      }
    }

    // Failover to Google Direct Veo API when not already attempted first
    if (!jobId && !preferGoogleDirect && creds.googleGeminiKey) {
      try {
        jobId = await startDirectGoogleVeoJob({
          prompt,
          durationSeconds: 6,
          aspectRatio: data.aspectRatio,
          negativePrompt,
          productImage: {
            bytesBase64Encoded: image.bytesBase64Encoded,
            mimeType: image.mimeType ?? 'image/jpeg',
          },
        });
      } catch (err) {
        lastError = err instanceof Error ? err.message : lastError;
      }
    }

    if (!jobId) {
      if (creditsCharged > 0) {
        await refundVideoCredits(context.userId, creditsCharged, lastError);
      }
      return {
        ok: false as const,
        code: sawPaymentOrRateLimit ? ('provider_unavailable' as const) : ('failed' as const),
        message: `${lastError}${creditsCharged > 0 ? ' Seus 2 créditos de vídeo foram estornados automaticamente.' : ''}`,
      };
    }

    let dbRowId: string | null = null;
    try {
      const admin = createServiceClient();
      const { data: inserted } = await admin
        .from('video_generations')
        .insert({
          user_id: context.userId,
          provider_operation: jobId,
          duration_seconds: 6,
          credits_cost: creditsCharged,
          status: 'processing',
        })
        .select('id')
        .maybeSingle();
      dbRowId = inserted?.id ?? null;
    } catch {
      // non-blocking persistence fallback
    }

    activeJobs.set(jobId, {
      userId: context.userId,
      creditsCharged,
      refunded: false,
      createdAt: Date.now(),
    });

    return {
      ok: true as const,
      jobId,
      creditsCharged,
      creditsRemaining,
      videoGenerationId: dbRowId,
    };
  });

const pollSchema = z.object({
  jobId: z.string().min(4).max(400),
});

async function markDbVideoFailedAndCheckRefund(
  userId: string,
  jobId: string,
  errorMessage: string,
): Promise<boolean> {
  try {
    const admin = createServiceClient();
    const { data: updated } = await admin
      .from('video_generations')
      .update({
        status: 'failed',
        error_message: errorMessage.slice(0, 400),
        updated_at: new Date().toISOString(),
      })
      .eq('provider_operation', jobId)
      .eq('user_id', userId)
      .eq('status', 'processing')
      .select('id');
    return Array.isArray(updated) && updated.length > 0;
  } catch {
    return true;
  }
}

export const pollAlbumPhotoVideo = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => pollSchema.parse(input))
  .handler(async ({ data, context }) => {
    let record = activeJobs.get(data.jobId);
    if (!record || record.userId !== context.userId) {
      // Recover durable job metadata from video_generations across serverless instances / restarts
      try {
        const admin = createServiceClient();
        const { data: dbRow } = await admin
          .from('video_generations')
          .select('id, user_id, credits_cost, status, video_url, error_message, created_at')
          .eq('provider_operation', data.jobId)
          .eq('user_id', context.userId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (dbRow) {
          if (dbRow.status === 'completed' && dbRow.video_url) {
            return {
              ok: true as const,
              status: 'completed' as const,
              videoUrl: dbRow.video_url,
            };
          }
          if (dbRow.status === 'failed') {
            return {
              ok: false as const,
              status: 'failed' as const,
              message:
                dbRow.error_message ||
                'A animação de vídeo falhou. Caso créditos tenham sido debitados, o estorno já foi processado.',
            };
          }
          record = {
            userId: dbRow.user_id,
            creditsCharged: Number(dbRow.credits_cost ?? 0),
            refunded: false,
            createdAt: dbRow.created_at ? Date.parse(dbRow.created_at) : Date.now(),
          };
          activeJobs.set(data.jobId, record);
        }
      } catch {
        // fall through to not-found below
      }
    }

    if (!record || record.userId !== context.userId) {
      return {
        ok: false as const,
        status: 'failed' as const,
        message: 'Sessão de vídeo expirada ou não encontrada. Tente animar novamente.',
      };
    }

    try {
      let status: 'processing' | 'completed' | 'failed' = 'processing';
      let errorMessage = '';
      let directUri: string | undefined;

      if (data.jobId.startsWith('gveo:')) {
        const poll = await pollDirectGoogleVeoJob(data.jobId);
        if (poll.status === 'completed') {
          status = 'completed';
          directUri = poll.downloadUri;
        } else if (poll.status === 'failed') {
          status = 'failed';
          errorMessage = poll.error || 'A animação falhou no provedor de vídeo.';
        }
      } else {
        const job = (await getVideo(data.jobId)) as {
          status?: 'queued' | 'in_progress' | 'completed' | 'failed';
          error?: { message?: string };
        };
        if (job.status === 'completed') status = 'completed';
        else if (job.status === 'failed') {
          status = 'failed';
          errorMessage = job.error?.message || 'A geração do vídeo animado falhou.';
        }
      }

      if (status === 'processing') {
        return { ok: true as const, status: 'processing' as const };
      }

      if (status === 'failed') {
        const canRefund = await markDbVideoFailedAndCheckRefund(
          record.userId,
          data.jobId,
          errorMessage,
        );
        if (record.creditsCharged > 0 && !record.refunded && canRefund) {
          record.refunded = true;
          await refundVideoCredits(record.userId, record.creditsCharged, errorMessage);
        }
        activeJobs.delete(data.jobId);
        return {
          ok: false as const,
          status: 'failed' as const,
          message: `${errorMessage}${record.creditsCharged > 0 ? ' Seus 2 créditos foram estornados automaticamente.' : ''}`,
        };
      }

      // Completed! Download MP4 bytes and store in private user storage for instant playback + download
      let bytes: Uint8Array;
      if (data.jobId.startsWith('gveo:') && directUri) {
        const downloaded = await downloadDirectGoogleVeoVideo(directUri);
        bytes = downloaded.bytes;
      } else {
        const downloaded = await downloadVideo(data.jobId);
        const blob = await downloaded.blob();
        bytes = new Uint8Array(await blob.arrayBuffer());
      }

      activeJobs.delete(data.jobId);

      const admin = createServiceClient();
      const storagePath = `${context.userId}/album-videos/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.mp4`;
      const { error: uploadErr } = await admin.storage
        .from('influencer-videos')
        .upload(storagePath, bytes, { contentType: 'video/mp4', upsert: true });

      let finalVideoUrl: string | null = null;
      if (!uploadErr) {
        const { data: signed } = await admin.storage
          .from('influencer-videos')
          .createSignedUrl(storagePath, 3600);
        if (signed?.signedUrl) {
          finalVideoUrl = signed.signedUrl;
        }
      }

      try {
        await admin
          .from('video_generations')
          .update({
            status: 'completed',
            video_url: finalVideoUrl ?? storagePath,
            updated_at: new Date().toISOString(),
          })
          .eq('provider_operation', data.jobId)
          .eq('user_id', context.userId);
      } catch {
        // non-blocking KPI update
      }

      if (finalVideoUrl) {
        return {
          ok: true as const,
          status: 'completed' as const,
          videoUrl: finalVideoUrl,
        };
      }

      // Fallback to inline base64 data URL if storage bucket upload fails
      const b64 = Buffer.from(bytes).toString('base64');
      return {
        ok: true as const,
        status: 'completed' as const,
        videoUrl: `data:video/mp4;base64,${b64}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar animação de vídeo.';
      const canRefund = await markDbVideoFailedAndCheckRefund(
        record.userId,
        data.jobId,
        msg,
      );
      if (record.creditsCharged > 0 && !record.refunded && canRefund) {
        record.refunded = true;
        await refundVideoCredits(record.userId, record.creditsCharged, msg);
      }
      activeJobs.delete(data.jobId);
      return {
        ok: false as const,
        status: 'failed' as const,
        message: `${msg}${record.creditsCharged > 0 ? ' Seus 2 créditos foram estornados.' : ''}`,
      };
    }
  });

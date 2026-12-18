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
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { createServiceClient } from '@/lib/backend/clients.server';
import { applyBillingDelta } from '@/lib/billing/atomic-billing.server';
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

async function deductVideoCredits(userId:string,amount:number,attemptId:string): Promise<{ok:true;remaining:number}|{ok:false;balance:number;unavailable?:boolean}> {
  const apply = () => applyBillingDelta({userId,event:'album_video_credit_debit',detail:attemptId,credits:-amount});
  try {
    let result;
    try { result=await apply(); } catch { result=await apply(); }
    if(result.duplicate && !result.verified) return {ok:false,balance:0,unavailable:true};
    return {ok:true,remaining:result.credits};
  } catch(error) {
    const knownInsufficient=String(error).includes('insufficient_video_credits');
    const {data,error:readError}=await createServiceClient().from('company_profiles').select('credits').eq('id',userId).maybeSingle();
    return {ok:false,balance:Number(data?.credits??0),unavailable:!knownInsufficient||Boolean(readError)||!data};
  }
}

async function refundVideoStart(userId:string,amount:number,attemptId:string):Promise<boolean> {
  if(amount<=0)return true;
  const apply=()=>applyBillingDelta({userId,event:'album_video_start_refund',detail:attemptId,credits:amount});
  try {
    let result;
    try { result=await apply(); } catch { result=await apply(); }
    return Boolean(result.verified);
  } catch(error) {
    console.error('[album-video] start refund pending reconciliation',attemptId,error);
    return false;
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
  .middleware([requireFullWorkspaceAuth])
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
    const debitId = crypto.randomUUID();
    let creditsCharged = 0;
    let creditsRemaining = 0;

    if (!adminFlag) {
      const deducted = await deductVideoCredits(context.userId, ALBUM_VIDEO_CREDITS_COST, debitId);
      if (!deducted.ok) {
        return {
          ok: false as const,
          code: deducted.unavailable ? ('provider_unavailable' as const) : ('insufficient_credits' as const),
          creditsBalance: deducted.balance,
          creditsRequired: ALBUM_VIDEO_CREDITS_COST,
          message: deducted.unavailable ? 'Não foi possível sincronizar seus créditos de vídeo. Aguarde e tente novamente sem pagar.' : `Você precisa de ${ALBUM_VIDEO_CREDITS_COST} créditos de vídeo para animar esta foto (saldo atual: ${deducted.balance}).`,
        };
      }
      creditsCharged = ALBUM_VIDEO_CREDITS_COST;
      creditsRemaining = deducted.remaining;
    }

    const admin = createServiceClient();
    // The generation row shares the exact atomic debit UUID. If persistence
    // fails, the provider is never called and the start debit is reversed.
    const persist = await admin.from('video_generations').insert({
      id:debitId,user_id:context.userId,duration_seconds:6,credits_cost:creditsCharged,status:'processing',
    }).select('id').maybeSingle();
    if (persist.error || !persist.data) {
      // A lost response may follow a successful insert: verify before reversing.
      const existing = await admin.from('video_generations').select('id').eq('id',debitId).eq('user_id',context.userId).maybeSingle();
      if (existing.error || !existing.data) {
        const refunded = await refundVideoStart(context.userId,creditsCharged,debitId);
        return {ok:false as const,code:'provider_unavailable' as const,message:refunded?(creditsCharged>0?'Não foi possível registrar a geração. Créditos estornados.':'Não foi possível registrar a geração.'):'Não foi possível sincronizar a geração. Estorno pendente; não compre novamente.'};
      }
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
    let uncertainSubmission = false;

    let creds: Awaited<ReturnType<typeof loadBackupAICredentials>>;
    try { creds = await loadBackupAICredentials(); } catch {
      await admin.from('video_generations').update({status:'failed',error_message:'Configuração de vídeo indisponível.'}).eq('id',debitId).eq('user_id',context.userId).is('provider_operation',null);
      const refunded=await refundVideoStart(context.userId,creditsCharged,debitId);
      return {ok:false as const,code:'provider_unavailable' as const,message:refunded?(creditsCharged>0?'Configuração de vídeo indisponível. Créditos estornados.':'Configuração de vídeo indisponível.'):'Configuração indisponível. Estorno pendente; não compre novamente.'};
    }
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
        uncertainSubmission = true;
        lastError = err instanceof Error ? err.message : lastError;
      }
    }

    if (!jobId && !uncertainSubmission) {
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
          uncertainSubmission = true;
          lastError = err.message || lastError;
        } else {
          uncertainSubmission = true;
          if (err instanceof Error) lastError = err.message;
        }
      }
    }

    // Failover to Google Direct Veo API when not already attempted first
    if (!jobId && !uncertainSubmission && !preferGoogleDirect && creds.googleGeminiKey) {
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
        uncertainSubmission = true;
        lastError = err instanceof Error ? err.message : lastError;
      }
    }

    if (!jobId && uncertainSubmission) {
      console.error('[album-video] submission needs reconciliation',debitId,lastError);
      try { await admin.from('audit_logs').insert({user_id:context.userId,event_type:'billing_video_reconciliation',metadata:{attemptId:debitId,error:lastError}}); } catch { /* persisted attempt remains available */ }
      return {ok:false as const,code:'provider_unavailable' as const,message:'O envio do vídeo está em verificação. Não gere nem pague novamente até a confirmação dos créditos.'};
    }
    if (!jobId) {
      await admin.from('video_generations').update({status:'failed',error_message:lastError}).eq('id',debitId).eq('user_id',context.userId).is('provider_operation',null);
      const refunded = await refundVideoStart(context.userId, creditsCharged, debitId);
      return {
        ok: false as const,
        code: sawPaymentOrRateLimit ? ('provider_unavailable' as const) : ('failed' as const),
        message: `${lastError}${creditsCharged > 0 ? (refunded ? ' Créditos de vídeo estornados.' : ' Estorno pendente de sincronização; não compre novamente.') : ''}`,
      };
    }

    const saved = await admin.from('video_generations').update({provider_operation:jobId,updated_at:new Date().toISOString()}).eq('id',debitId).eq('user_id',context.userId).eq('status','processing').select('id').maybeSingle();
    if (saved.error || !saved.data) {
      // The provider may already be generating. Never automatically refund or resubmit.
      console.error('[album-video] accepted operation needs reconciliation',debitId,jobId,saved.error);
      try { await admin.from('audit_logs').insert({user_id:context.userId,event_type:'billing_video_reconciliation',metadata:{attemptId:debitId,providerOperation:jobId}}); } catch { /* manual reconciliation */ }
    }
    const dbRowId = debitId;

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

async function markDbVideoFailedAndCheckRefund(userId:string,jobId:string,errorMessage:string):Promise<boolean> {
  const admin=createServiceClient();
  try {
    const request=()=>admin.rpc('billing_fail_album_video',{p_user:userId,p_job:jobId,p_error:errorMessage});
    let result=await request();
    if(result.error)result=await request();
    if(result.error)throw new Error(result.error.message);
    return (result.data as {status?:string}|null)?.status==='refunded';
  } catch(error){console.error('[album-video] refund reconciliation pending',jobId,error);return false;}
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
          .eq('provider_operation', data.jobId).is('campaign_id',null)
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
                'A animação de vídeo falhou. Consulte o extrato para confirmar o estorno.',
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
        message: 'Sessão de vídeo não localizada. Confira seu histórico e saldo antes de gerar novamente.',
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
        record.refunded = canRefund;
        activeJobs.delete(data.jobId);
        return {
          ok: false as const,
          status: 'failed' as const,
          message: `${errorMessage}${record.creditsCharged > 0 ? (canRefund ? ' Créditos estornados.' : ' Estorno pendente; consulte seu saldo antes de tentar novamente.') : ''}`,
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
          .eq('provider_operation', data.jobId).is('campaign_id',null)
          .eq('user_id', context.userId)
          .eq('status','processing');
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
      // Network/download uncertainty does not prove that the provider failed.
      // Keep the job pending so the next poll can recover it rather than refund or rebill.
      console.error('[album-video] transient poll issue',data.jobId,err);
      return {ok:true as const,status:'processing' as const};
    }
  });



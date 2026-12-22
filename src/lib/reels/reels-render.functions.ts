import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';

const cloudRenderSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().min(1).max(160),
  durationSeconds: z.number().min(1).max(180),
  aspectRatio: z.enum(['9:16', '4:5', '1:1', '16:9']).default('9:16'),
  resolution: z.enum(['720p', '1080p']).default('720p'),
  primaryUrl: z.string().url(),
  secondaryUrl: z.string().url().optional().nullable(),
  design: z.record(z.string(), z.unknown()),
});

export type CloudRenderResponse =
  | {
      mode: 'cloud';
      jobId: string;
      status: 'queued' | 'processing' | 'completed';
      downloadUrl?: string;
    }
  | {
      mode: 'browser';
      reason: string;
    };

/**
 * Cloud FFmpeg render dispatch hook.
 * If REELS_CLOUD_RENDER_URL is configured on the server, delegates high-speed MP4 H.264 rendering
 * to the cloud worker; otherwise cleanly signals the client to use browser-native Canvas + MediaRecorder.
 */
export const requestCloudRender = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => cloudRenderSchema.parse(input))
  .handler(async ({ data }): Promise<CloudRenderResponse> => {
    const workerUrl = process.env.REELS_CLOUD_RENDER_URL;
    if (!workerUrl) {
      return {
        mode: 'browser',
        reason: 'Renderização local via navegador ativa (worker FFmpeg em nuvem opcional não configurado).',
      };
    }

    const token = process.env.REELS_CLOUD_RENDER_TOKEN;
    const response = await fetch(workerUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      return {
        mode: 'browser',
        reason: 'Worker em nuvem indisponível no momento; executando renderização local no navegador.',
      };
    }

    const payload = (await response.json()) as {
      jobId?: string;
      status?: 'queued' | 'processing' | 'completed';
      downloadUrl?: string;
    };

    return {
      mode: 'cloud',
      jobId: payload.jobId ?? `job-${Date.now()}`,
      status: payload.status ?? 'queued',
      downloadUrl: payload.downloadUrl,
    };
  });


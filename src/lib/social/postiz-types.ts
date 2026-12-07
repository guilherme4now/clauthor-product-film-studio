import { z } from 'zod';

export const DEFAULT_POSTIZ_API_URL = 'https://api.postiz.com/public/v1';

export interface PostizChannel {
  id: string;
  name: string;
  identifier: string;
  picture?: string;
  profile?: string;
  disabled?: boolean;
}

export interface PostizChannelsResponse {
  configured: boolean;
  apiUrl: string;
  channels: PostizChannel[];
  source?: 'admin' | 'user' | 'none';
  isAdmin?: boolean;
  message?: string;
}

export interface PostizUploadedMedia {
  id: string;
  path: string;
}

export const postizChannelsRequestSchema = z
  .object({
    userApiKey: z.string().trim().max(512).optional(),
    userApiUrl: z.string().trim().max(512).optional(),
  })
  .optional();

export const postizScheduleRequestSchema = z
  .object({
    channels: z
      .array(
        z.object({
          id: z.string().trim().min(1, 'ID do canal obrigatório'),
          identifier: z.string().trim().min(1).default('instagram'),
        }),
      )
      .min(1, 'Selecione pelo menos 1 rede social para publicar ou agendar.')
      .max(15, 'Selecione no máximo 15 canais por envio.'),
    caption: z
      .string()
      .trim()
      .min(1, 'Escreva uma legenda para a publicação.')
      .max(4000, 'A legenda deve ter no máximo 4.000 caracteres.'),
    mode: z.enum(['now', 'schedule']),
    scheduledAt: z.string().trim().optional(),
    mediaUrl: z.string().trim().min(1, 'Imagem da arte obrigatória.'),
    filename: z.string().trim().max(120).optional(),
    userApiKey: z.string().trim().max(512).optional(),
    userApiUrl: z.string().trim().max(512).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.mode === 'schedule') {
      if (!val.scheduledAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['scheduledAt'],
          message: 'Informe a data e hora do agendamento.',
        });
        return;
      }
      const parsed = Date.parse(val.scheduledAt);
      if (Number.isNaN(parsed)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['scheduledAt'],
          message: 'Data/hora de agendamento inválida.',
        });
      }
    }
  });

export type PostizScheduleRequest = z.infer<typeof postizScheduleRequestSchema>;

export interface PostizScheduleResponse {
  ok: boolean;
  mode: 'now' | 'schedule';
  scheduledDate: string;
  postIds: string[];
  message: string;
}

/** Normalizes any Postiz Cloud or self-hosted Docker URL to its `/public/v1` base without trailing slash. */
export function normalizePostizBaseUrl(raw?: string | null): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_POSTIZ_API_URL;
  if (/\/public\/v1$/i.test(trimmed)) return trimmed;
  if (/\/api$/i.test(trimmed)) return `${trimmed}/public/v1`;
  return trimmed;
}

/** Builds provider-specific Postiz settings so Instagram/TikTok/X/LinkedIn accept the payload cleanly. */
export function buildPostizChannelSettings(identifier: string): Record<string, unknown> {
  const normalized = identifier.trim().toLowerCase();
  if (normalized === 'instagram' || normalized === 'instagram-standalone') {
    return { __type: normalized, post_type: 'post' };
  }
  return { __type: normalized || 'instagram' };
}

/** Pure builder for the Postiz Public API `POST /posts` payload. */
export function buildPostizPostPayload(args: {
  mode: 'now' | 'schedule';
  scheduledAt?: string;
  caption: string;
  channels: Array<{ id: string; identifier: string }>;
  media?: PostizUploadedMedia | null;
  now?: Date;
}) {
  const dateIso =
    args.mode === 'schedule' && args.scheduledAt
      ? new Date(args.scheduledAt).toISOString()
      : (args.now ?? new Date()).toISOString();

  const imageList = args.media ? [{ id: args.media.id, path: args.media.path }] : [];

  return {
    type: args.mode,
    date: dateIso,
    shortLink: false,
    tags: [] as string[],
    posts: args.channels.map((ch) => ({
      integration: { id: ch.id },
      value: [
        {
          content: args.caption.trim(),
          image: imageList,
        },
      ],
      settings: buildPostizChannelSettings(ch.identifier),
    })),
  };
}

const PROVIDER_LABELS: Record<string, string> = {
  instagram: 'Instagram',
  'instagram-standalone': 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  'linkedin-page': 'LinkedIn Page',
  x: 'X (Twitter)',
  twitter: 'X (Twitter)',
  threads: 'Threads',
  youtube: 'YouTube',
  pinterest: 'Pinterest',
  bluesky: 'Bluesky',
  mastodon: 'Mastodon',
};

export function formatPostizProviderLabel(identifier: string): string {
  const key = identifier.trim().toLowerCase();
  return PROVIDER_LABELS[key] ?? identifier;
}

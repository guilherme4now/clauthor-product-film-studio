import { createServiceClient, env } from '@/lib/backend/clients.server';
import {
  buildPostizPostPayload,
  normalizePostizBaseUrl,
  type PostizChannel,
  type PostizChannelsResponse,
  type PostizScheduleRequest,
  type PostizScheduleResponse,
  type PostizUploadedMedia,
} from './postiz-types';

export interface PostizConfig {
  apiUrl: string;
  apiKey: string;
  source: 'admin' | 'user';
}

export interface PostizUserOverride {
  userApiKey?: string;
  userApiUrl?: string;
}

/** Verifies admin permission exclusively through the protected user_roles table. */
async function isUserAdmin(userId: string): Promise<boolean> {
  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .limit(1);
    return Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

/** Loads the global Admin Postiz credentials (Secrets first, api_keys_config second). */
async function loadAdminPostizConfig(): Promise<PostizConfig | null> {
  const envKey = env('POSTIZ_API_KEY')?.trim();
  const envUrl = normalizePostizBaseUrl(env('POSTIZ_API_URL'));
  if (envKey) {
    return { apiUrl: envUrl, apiKey: envKey, source: 'admin' };
  }

  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from('api_keys_config')
      .select('config_data, is_configured')
      .eq('id', 'postiz')
      .maybeSingle();

    const cfg = (data?.config_data ?? {}) as Record<string, unknown>;
    const apiKey = typeof cfg['api_key'] === 'string' ? cfg['api_key'].trim() : '';
    const apiUrl = normalizePostizBaseUrl(typeof cfg['api_url'] === 'string' ? cfg['api_url'] : undefined);

    if (!apiKey) return null;
    return { apiUrl, apiKey, source: 'admin' };
  } catch {
    return null;
  }
}

/**
 * Multi-tenant safe credential resolver:
 * - If the caller supplies their own Postiz key, always use it (never touches Admin accounts).
 * - Otherwise, only verified Admins can use the global Admin POSTIZ_API_KEY.
 */
async function resolvePostizConfig(
  userId: string,
  override?: PostizUserOverride,
): Promise<{ cfg: PostizConfig | null; isAdmin: boolean }> {
  const isAdmin = await isUserAdmin(userId);
  const userKey = override?.userApiKey?.trim();
  if (userKey) {
    return {
      cfg: {
        apiKey: userKey,
        apiUrl: normalizePostizBaseUrl(override?.userApiUrl),
        source: 'user',
      },
      isAdmin,
    };
  }

  if (!isAdmin) {
    return { cfg: null, isAdmin: false };
  }

  const adminCfg = await loadAdminPostizConfig();
  return { cfg: adminCfg, isAdmin: true };
}

/** Lists social channels connected inside the caller's isolated Postiz workspace. */
export async function fetchPostizChannels(
  userId: string,
  override?: PostizUserOverride,
): Promise<PostizChannelsResponse> {
  const { cfg, isAdmin } = await resolvePostizConfig(userId, override);
  if (!cfg) {
    return {
      configured: false,
      apiUrl: normalizePostizBaseUrl(override?.userApiUrl),
      channels: [],
      source: 'none',
      isAdmin,
      message: isAdmin
        ? 'Postiz ainda não configurado. Adicione sua POSTIZ_API_KEY em Admin → APIs ou cole sua chave abaixo.'
        : 'Conecte sua própria API Key do Postiz para agendar nas suas redes sociais com privacidade total.',
    };
  }

  const resp = await fetch(`${cfg.apiUrl}/integrations`, {
    method: 'GET',
    headers: {
      Authorization: cfg.apiKey,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`Postiz respondeu HTTP ${resp.status}${body ? `: ${body.slice(0, 140)}` : ''}`);
  }

  const raw = await resp.json().catch(() => []);
  const list = Array.isArray(raw) ? raw : [];

  const channels: PostizChannel[] = list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id ?? ''),
      name: String(item.name ?? item.profile ?? 'Canal Social'),
      identifier: String(item.identifier ?? 'instagram'),
      picture: typeof item.picture === 'string' ? item.picture : undefined,
      profile: typeof item.profile === 'string' ? item.profile : undefined,
      disabled: Boolean(item.disabled),
    }))
    .filter((ch) => Boolean(ch.id) && !ch.disabled);

  return {
    configured: true,
    apiUrl: cfg.apiUrl,
    channels,
    source: cfg.source,
    isAdmin,
  };
}

/** Uploads either a dataURL image or remote HTTPS URL to Postiz storage so it can be attached to a post. */
async function uploadMediaToPostiz(
  cfg: PostizConfig,
  mediaUrl: string,
  filename?: string,
): Promise<PostizUploadedMedia> {
  const trimmed = mediaUrl.trim();
  const safeName = (filename?.trim() || 'clauthor-art.png').replace(/[^a-zA-Z0-9._-]/g, '-');

  if (trimmed.startsWith('data:')) {
    const match = /^data:([^;]+);base64,(.+)$/.exec(trimmed);
    if (!match) {
      throw new Error('Formato de imagem inválido para envio ao Postiz.');
    }
    const mimeType = match[1] || 'image/png';
    const base64Data = match[2];
    const bytes = Buffer.from(base64Data, 'base64');
    const blob = new Blob([bytes], { type: mimeType });

    const form = new FormData();
    form.append('file', blob, safeName);

    const resp = await fetch(`${cfg.apiUrl}/upload`, {
      method: 'POST',
      headers: { Authorization: cfg.apiKey },
      body: form,
      signal: AbortSignal.timeout(25000),
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`Falha ao enviar imagem para o Postiz (HTTP ${resp.status})${text ? `: ${text.slice(0, 140)}` : ''}`);
    }

    const uploaded = (await resp.json()) as Record<string, unknown>;
    const id = String(uploaded.id ?? '');
    const path = String(uploaded.path ?? '');
    if (!id || !path) {
      throw new Error('Resposta inesperada do Postiz ao subir a imagem.');
    }
    return { id, path };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const resp = await fetch(`${cfg.apiUrl}/upload-from-url`, {
      method: 'POST',
      headers: {
        Authorization: cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url: trimmed }),
      signal: AbortSignal.timeout(25000),
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`Falha ao importar imagem por URL no Postiz (HTTP ${resp.status})${text ? `: ${text.slice(0, 140)}` : ''}`);
    }

    const uploaded = (await resp.json()) as Record<string, unknown>;
    const id = String(uploaded.id ?? '');
    const path = String(uploaded.path ?? '');
    if (!id || !path) {
      throw new Error('Resposta inesperada do Postiz ao importar imagem.');
    }
    return { id, path };
  }

  throw new Error('URL de imagem não suportada para publicação no Postiz.');
}

/** Uploads the Studio artwork and publishes immediately or schedules it on Postiz. */
export async function publishOrSchedulePostiz(
  userId: string,
  input: PostizScheduleRequest,
): Promise<PostizScheduleResponse> {
  const { cfg, isAdmin } = await resolvePostizConfig(userId, {
    userApiKey: input.userApiKey,
    userApiUrl: input.userApiUrl,
  });
  if (!cfg) {
    throw new Error(
      isAdmin
        ? 'Postiz não configurado. Adicione POSTIZ_API_KEY em Admin → APIs ou nos Secrets.'
        : 'Conecte sua própria API Key do Postiz no modal para publicar ou agendar nas suas redes.',
    );
  }

  const media = await uploadMediaToPostiz(cfg, input.mediaUrl, input.filename);
  const payload = buildPostizPostPayload({
    mode: input.mode,
    scheduledAt: input.scheduledAt,
    caption: input.caption,
    channels: input.channels,
    media,
  });

  const resp = await fetch(`${cfg.apiUrl}/posts`, {
    method: 'POST',
    headers: {
      Authorization: cfg.apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`Postiz recusou o agendamento (HTTP ${resp.status})${text ? `: ${text.slice(0, 180)}` : ''}`);
  }

  const created = await resp.json().catch(() => []);
  const postIds = Array.isArray(created)
    ? created
        .map((item) => (item && typeof item === 'object' ? String((item as Record<string, unknown>).postId ?? (item as Record<string, unknown>).id ?? '') : ''))
        .filter(Boolean)
    : [];

  return {
    ok: true,
    mode: input.mode,
    scheduledDate: payload.date,
    postIds,
    message:
      input.mode === 'now'
        ? `Publicação enviada agora para ${input.channels.length} canal(is) no Postiz!`
        : `Post agendado com sucesso para ${input.channels.length} canal(is) no Postiz!`,
  };
}

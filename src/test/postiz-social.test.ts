import { describe, expect, it } from 'vitest';

import { getIntegrationById } from '@/lib/integration-registry';
import {
  buildPostizChannelSettings,
  buildPostizPostPayload,
  DEFAULT_POSTIZ_API_URL,
  formatPostizProviderLabel,
  normalizePostizBaseUrl,
  postizScheduleRequestSchema,
} from '@/lib/social/postiz-types';

describe('Postiz social integration', () => {
  it('registers Postiz as an implemented social integration with secret API key', () => {
    const def = getIntegrationById('postiz');
    expect(def).toBeDefined();
    expect(def?.category).toBe('social');
    expect(def?.implemented).toBe(true);
    expect(def?.envVars).toContain('POSTIZ_API_KEY');
    const keyField = def?.fields.find((f) => f.key === 'api_key');
    expect(keyField?.isSecret).toBe(true);
  });

  it('normalizes Postiz Cloud and self-hosted Docker API URLs cleanly', () => {
    expect(normalizePostizBaseUrl(undefined)).toBe(DEFAULT_POSTIZ_API_URL);
    expect(normalizePostizBaseUrl('')).toBe(DEFAULT_POSTIZ_API_URL);
    expect(normalizePostizBaseUrl('https://api.postiz.com/public/v1/')).toBe(
      'https://api.postiz.com/public/v1',
    );
    expect(normalizePostizBaseUrl('https://social.minhaloja.com/api')).toBe(
      'https://social.minhaloja.com/api/public/v1',
    );
    expect(normalizePostizBaseUrl('https://social.minhaloja.com/api/public/v1///')).toBe(
      'https://social.minhaloja.com/api/public/v1',
    );
  });

  it('builds valid Postiz /posts payload for immediate and scheduled multi-channel posts', () => {
    const fixedNow = new Date('2026-12-10T12:00:00.000Z');
    const nowPayload = buildPostizPostPayload({
      mode: 'now',
      caption: 'Lançamento de Natal Clauthor!',
      channels: [
        { id: 'ch_ig', identifier: 'instagram' },
        { id: 'ch_li', identifier: 'linkedin' },
      ],
      media: { id: 'img_1', path: 'https://uploads.postiz.com/art.png' },
      now: fixedNow,
    });

    expect(nowPayload.type).toBe('now');
    expect(nowPayload.date).toBe('2026-12-10T12:00:00.000Z');
    expect(nowPayload.posts).toHaveLength(2);
    expect(nowPayload.posts[0].integration.id).toBe('ch_ig');
    expect(nowPayload.posts[0].settings).toEqual({
      __type: 'instagram',
      post_type: 'post',
    });
    expect(nowPayload.posts[0].value[0].image).toEqual([
      { id: 'img_1', path: 'https://uploads.postiz.com/art.png' },
    ]);
    expect(nowPayload.posts[1].settings).toEqual({ __type: 'linkedin' });

    const scheduledPayload = buildPostizPostPayload({
      mode: 'schedule',
      scheduledAt: '2026-12-20T18:30:00.000Z',
      caption: 'Campanha agendada',
      channels: [{ id: 'ch_tt', identifier: 'tiktok' }],
      media: null,
    });
    expect(scheduledPayload.type).toBe('schedule');
    expect(scheduledPayload.date).toBe('2026-12-20T18:30:00.000Z');
    expect(scheduledPayload.posts[0].value[0].image).toEqual([]);
  });

  it('validates schedule request schema strictly', () => {
    const validNow = postizScheduleRequestSchema.safeParse({
      channels: [{ id: 'ch_1', identifier: 'instagram' }],
      caption: 'Legenda pronta',
      mode: 'now',
      mediaUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(validNow.success).toBe(true);

    const missingDate = postizScheduleRequestSchema.safeParse({
      channels: [{ id: 'ch_1', identifier: 'instagram' }],
      caption: 'Legenda pronta',
      mode: 'schedule',
      mediaUrl: 'https://example.com/art.png',
    });
    expect(missingDate.success).toBe(false);

    const noChannels = postizScheduleRequestSchema.safeParse({
      channels: [],
      caption: 'Legenda pronta',
      mode: 'now',
      mediaUrl: 'https://example.com/art.png',
    });
    expect(noChannels.success).toBe(false);
  });

  it('formats provider labels and settings cleanly', () => {
    expect(formatPostizProviderLabel('instagram-standalone')).toBe('Instagram');
    expect(formatPostizProviderLabel('tiktok')).toBe('TikTok');
    expect(formatPostizProviderLabel('x')).toBe('X (Twitter)');
    expect(buildPostizChannelSettings('instagram-standalone')).toEqual({
      __type: 'instagram-standalone',
      post_type: 'post',
    });
  });
});

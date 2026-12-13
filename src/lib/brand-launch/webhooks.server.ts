/**
 * Webhook subscriptions & HMAC-SHA256 signed event dispatcher for Brand Launch.
 * Maps 1:1 to `public.brand_webhooks` in docs/brand-launch/schema.proposal.sql.
 */
import { createHmac, randomBytes } from 'node:crypto';

export const WEBHOOK_EVENTS = [
  'brand.run.created',
  'brand.run.progress',
  'brand.run.completed',
  'brand.run.failed',
  'brand.name.approved',
  'brand.website.generated',
  'brand.website.published',
] as const;
export type WebhookEventName = (typeof WEBHOOK_EVENTS)[number];

export type BrandWebhookRecord = {
  id: string;
  userId: string;
  url: string;
  events: WebhookEventName[];
  secret: string;
  active: boolean;
  createdAt: string;
};

export type PublicWebhookView = Omit<BrandWebhookRecord, 'secret'> & { secretPreview: string };

export function signWebhookPayload(payload: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(payload).digest('hex')}`;
}

export class WebhookManager {
  private hooks = new Map<string, BrandWebhookRecord>();

  create(
    userId: string,
    input: { url: string; events: WebhookEventName[] },
  ): { webhook: PublicWebhookView; signingSecret: string } {
    const url = input.url.trim();
    if (!/^https:\/\/[a-z0-9.-]+/i.test(url)) {
      throw new Error('A URL do webhook deve usar HTTPS.');
    }
    const events = [...new Set(input.events)].filter((e) => WEBHOOK_EVENTS.includes(e));
    if (events.length === 0) throw new Error('Selecione pelo menos um evento.');

    const signingSecret = `whsec_${randomBytes(20).toString('base64url')}`;
    const rec: BrandWebhookRecord = {
      id: crypto.randomUUID(),
      userId,
      url,
      events,
      secret: signingSecret,
      active: true,
      createdAt: new Date().toISOString(),
    };
    this.hooks.set(rec.id, rec);
    return { webhook: this.toView(rec), signingSecret };
  }

  list(userId: string): PublicWebhookView[] {
    return [...this.hooks.values()]
      .filter((h) => h.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((h) => this.toView(h));
  }

  remove(userId: string, id: string): boolean {
    const rec = this.hooks.get(id);
    if (!rec || rec.userId !== userId) return false;
    this.hooks.delete(id);
    return true;
  }

  async dispatch(
    userId: string,
    event: WebhookEventName,
    data: Record<string, unknown>,
    fetchImpl: typeof fetch = fetch,
  ): Promise<number> {
    const targets = [...this.hooks.values()].filter(
      (h) => h.userId === userId && h.active && h.events.includes(event),
    );
    if (targets.length === 0) return 0;

    const body = JSON.stringify({ event, timestamp: new Date().toISOString(), data });
    let delivered = 0;
    await Promise.all(
      targets.map(async (h) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
          const res = await fetchImpl(h.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-BrandLaunch-Event': event,
              'X-BrandLaunch-Signature': signWebhookPayload(body, h.secret),
            },
            body,
            signal: controller.signal,
          });
          if (res.ok) delivered++;
        } catch {
          // Best-effort delivery; failures do not crash the brand pipeline.
        } finally {
          clearTimeout(timer);
        }
      }),
    );
    return delivered;
  }

  private toView(r: BrandWebhookRecord): PublicWebhookView {
    const { secret, ...rest } = r;
    return { ...rest, secretPreview: `${secret.slice(0, 10)}…` };
  }
}

export const brandWebhookManager = new WebhookManager();

/**
 * CLauthor Connected Ecosystem Event Bus (server-only).
 * Routes real leads & brand events from Brand Launch websites (`/site/:slug`)
 * into the top-starred open-source business suite connectors configured by the admin:
 *   - Twenty CRM (`twentyhq/twenty`)
 *   - ERPNext (`frappe/erpnext`)
 *   - Chatwoot (`chatwoot/chatwoot`)
 *   - n8n (`n8n-io/n8n`)
 *
 * Credentials priority: server env secrets first, Admin `api_keys_config` second (45s cache).
 */
import { createServiceClient } from '@/lib/backend/clients.server';

export type EcosystemLeadPayload = {
  subdomain: string;
  brandName: string;
  name: string;
  contact: string;
  message: string;
  sourceUrl?: string;
  capturedAt: string;
};

type EcosystemCreds = {
  twentyUrl: string | null;
  twentyKey: string | null;
  erpnextUrl: string | null;
  erpnextKey: string | null;
  erpnextSecret: string | null;
  chatwootUrl: string | null;
  chatwootAccountId: string | null;
  chatwootToken: string | null;
  activepiecesWebhookUrl: string | null;
  activepiecesKey: string | null;
};

let cachedCreds: { value: EcosystemCreds; expiresAt: number } | null = null;

export function clearEcosystemCredsCache(): void {
  cachedCreds = null;
}

function cleanUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(s) ? s : null;
}

function cleanStr(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s || null;
}

export async function loadEcosystemCredentials(): Promise<EcosystemCreds> {
  if (cachedCreds && Date.now() < cachedCreds.expiresAt) {
    return cachedCreds.value;
  }

  const creds: EcosystemCreds = {
    twentyUrl: cleanUrl(process.env.TWENTY_CRM_URL),
    twentyKey: cleanStr(process.env.TWENTY_CRM_API_KEY),
    erpnextUrl: cleanUrl(process.env.ERPNEXT_URL),
    erpnextKey: cleanStr(process.env.ERPNEXT_API_KEY),
    erpnextSecret: cleanStr(process.env.ERPNEXT_API_SECRET),
    chatwootUrl: cleanUrl(process.env.CHATWOOT_URL),
    chatwootAccountId: cleanStr(process.env.CHATWOOT_ACCOUNT_ID),
    chatwootToken: cleanStr(process.env.CHATWOOT_API_TOKEN),
    activepiecesWebhookUrl: cleanUrl(process.env.ACTIVEPIECES_WEBHOOK_URL),
    activepiecesKey: cleanStr(process.env.ACTIVEPIECES_API_KEY),
  };

  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from('api_keys_config')
      .select('id, config_data')
      .in('id', ['twenty_crm', 'erpnext', 'chatwoot', 'activepieces_hub']);

    for (const row of data ?? []) {
      const cfg = (row.config_data ?? {}) as Record<string, unknown>;
      if (row.id === 'twenty_crm') {
        creds.twentyUrl = creds.twentyUrl ?? cleanUrl(cfg.base_url);
        creds.twentyKey = creds.twentyKey ?? cleanStr(cfg.api_key);
      } else if (row.id === 'erpnext') {
        creds.erpnextUrl = creds.erpnextUrl ?? cleanUrl(cfg.base_url);
        creds.erpnextKey = creds.erpnextKey ?? cleanStr(cfg.api_key);
        creds.erpnextSecret = creds.erpnextSecret ?? cleanStr(cfg.api_secret);
      } else if (row.id === 'chatwoot') {
        creds.chatwootUrl = creds.chatwootUrl ?? cleanUrl(cfg.base_url);
        creds.chatwootAccountId = creds.chatwootAccountId ?? cleanStr(cfg.account_id);
        creds.chatwootToken = creds.chatwootToken ?? cleanStr(cfg.api_key);
      } else if (row.id === 'activepieces_hub') {
        creds.activepiecesWebhookUrl = creds.activepiecesWebhookUrl ?? cleanUrl(cfg.webhook_url);
        creds.activepiecesKey = creds.activepiecesKey ?? cleanStr(cfg.api_key);
      }
    }
  } catch {
    // Non-blocking in tests or offline environments
  }

  cachedCreds = { value: creds, expiresAt: Date.now() + 45_000 };
  return creds;
}

export async function dispatchEcosystemLead(
  lead: EcosystemLeadPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<{ routedTo: string[]; failed: string[] }> {
  const creds = await loadEcosystemCredentials();
  const routedTo: string[] = [];
  const failed: string[] = [];
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.contact.trim());
  const parts = lead.name.trim().split(/\s+/);
  const firstName = parts[0] || lead.name;
  const lastName = parts.slice(1).join(' ') || `(${lead.brandName})`;

  const tasks: Array<Promise<void>> = [];

  if (creds.twentyUrl && creds.twentyKey) {
    tasks.push(
      fetchImpl(`${creds.twentyUrl}/rest/people`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${creds.twentyKey}`,
        },
        body: JSON.stringify({
          name: { firstName, lastName },
          emails: isEmail ? { primaryEmail: lead.contact.trim() } : undefined,
          phones: !isEmail ? { primaryPhoneNumber: lead.contact.trim() } : undefined,
          jobTitle: `Lead · ${lead.brandName}`,
        }),
        signal: AbortSignal.timeout(6000),
      })
        .then((r) => {
          if (r.ok) routedTo.push('twenty_crm');
          else failed.push(`twenty_crm:${r.status}`);
        })
        .catch(() => {
          failed.push('twenty_crm:network');
        }),
    );
  }

  if (creds.erpnextUrl && creds.erpnextKey && creds.erpnextSecret) {
    tasks.push(
      fetchImpl(`${creds.erpnextUrl}/api/resource/Lead`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `token ${creds.erpnextKey}:${creds.erpnextSecret}`,
        },
        body: JSON.stringify({
          lead_name: lead.name,
          email_id: isEmail ? lead.contact.trim() : undefined,
          mobile_no: !isEmail ? lead.contact.trim() : undefined,
          source: 'Website',
          notes: [{ note: `[${lead.brandName}] ${lead.message}` }],
        }),
        signal: AbortSignal.timeout(6000),
      })
        .then((r) => {
          if (r.ok) routedTo.push('erpnext');
          else failed.push(`erpnext:${r.status}`);
        })
        .catch(() => {
          failed.push('erpnext:network');
        }),
    );
  }

  if (creds.chatwootUrl && creds.chatwootAccountId && creds.chatwootToken) {
    tasks.push(
      fetchImpl(`${creds.chatwootUrl}/api/v1/accounts/${encodeURIComponent(creds.chatwootAccountId)}/contacts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          api_access_token: creds.chatwootToken,
        },
        body: JSON.stringify({
          name: lead.name,
          email: isEmail ? lead.contact.trim() : undefined,
          phone_number: !isEmail ? lead.contact.trim() : undefined,
          custom_attributes: { brand: lead.brandName, subdomain: lead.subdomain, message: lead.message },
        }),
        signal: AbortSignal.timeout(6000),
      })
        .then((r) => {
          if (r.ok) routedTo.push('chatwoot');
          else failed.push(`chatwoot:${r.status}`);
        })
        .catch(() => {
          failed.push('chatwoot:network');
        }),
    );
  }

  if (creds.activepiecesWebhookUrl) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (creds.activepiecesKey) headers['X-CLauthor-Secret'] = creds.activepiecesKey;
    tasks.push(
      fetchImpl(creds.activepiecesWebhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ event: 'brand.website.lead_captured', ...lead }),
        signal: AbortSignal.timeout(6000),
      })
        .then((r) => {
          if (r.ok) routedTo.push('activepieces_hub');
          else failed.push(`activepieces_hub:${r.status}`);
        })
        .catch(() => {
          failed.push('activepieces_hub:network');
        }),
    );
  }

  await Promise.all(tasks);
  return { routedTo, failed };
}

import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Check,
  Code2,
  Copy,
  History,
  KeyRound,
  Loader2,
  Plus,
  Trash2,
  Webhook,
} from 'lucide-react';
import { STEP_LABELS, type BrandProject, type BrandRun } from '@/lib/brand-launch/domain';
import { BRAND_LAUNCH_OPENAPI_SPEC } from '@/lib/brand-launch/openapi';
import {
  createBrandApiKeyFn,
  createBrandWebhookFn,
  deleteBrandProjectFn,
  deleteBrandWebhookFn,
  getBrandSettingsDataFn,
  revokeBrandApiKeyFn,
} from '@/lib/brand-launch/brand-launch.functions';

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';
const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5484D] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#d13b40] disabled:opacity-50';
const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50';
const field =
  'w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E5484D]';

const ALL_EVENTS = [
  'brand.run.created',
  'brand.run.progress',
  'brand.run.completed',
  'brand.run.failed',
  'brand.name.approved',
  'brand.website.generated',
  'brand.website.published',
] as const;

type SettingsData = {
  apiKeys: Array<{
    id: string;
    name: string;
    keyPrefix: string;
    rateLimitPerMin: number;
    lastUsedAt: string | null;
    revokedAt: string | null;
    createdAt: string;
  }>;
  webhooks: Array<{
    id: string;
    url: string;
    events: string[];
    secretPreview: string;
    active: boolean;
    createdAt: string;
  }>;
  auditLogs: Array<{ event: string; entityId: string; meta?: Record<string, unknown>; at: string }>;
  photoApi: { configured: boolean; provider: 'pexels' | 'unsplash' | null };
};

export function HistoryTab({ run }: { run: BrandRun }) {
  const getSettings = useServerFn(getBrandSettingsDataFn);
  const [logs, setLogs] = useState<SettingsData['auditLogs']>([]);

  useEffect(() => {
    void getSettings()
      .then((d) => setLogs((d as SettingsData).auditLogs))
      .catch(() => {});
  }, [getSettings]);

  return (
    <div className="space-y-4">
      <div className={`${card} p-4`}>
        <div className="mb-3 flex items-center gap-2">
          <History size={15} className="text-[#E5484D]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Etapas desta execução</h2>
        </div>
        <p className="mb-3 text-xs text-white/55">
          Modelo utilizado: <strong>{run.model ?? '—'}</strong> · Criado em:{' '}
          {new Date(run.createdAt).toLocaleString('pt-BR')}
        </p>
        <ul className="divide-y divide-white/5 text-xs">
          {run.steps.map((s) => (
            <li key={s.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="font-medium text-white/90">{STEP_LABELS[s.key]}</p>
                {s.message && <p className="text-white/55">{s.message}</p>}
                {s.error && <p className="text-amber-300">{s.error}</p>}
              </div>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/75">{s.status}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className={`${card} p-4`}>
        <h3 className="mb-2 text-sm font-semibold">Audit log recente</h3>
        {logs.length === 0 ? (
          <p className="text-xs text-white/55">Nenhum evento registrado ainda.</p>
        ) : (
          <ul className="divide-y divide-white/5 text-xs">
            {logs.map((l, i) => (
              <li key={`${l.event}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span className="font-mono text-white/85">{l.event}</span>
                <span className="text-white/50">{new Date(l.at).toLocaleString('pt-BR')}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function SettingsTab({
  project,
  onDeleted,
  onError,
}: {
  project: BrandProject | null;
  onDeleted: () => void;
  onError: (m: string) => void;
}) {
  const getSettings = useServerFn(getBrandSettingsDataFn);
  const createKey = useServerFn(createBrandApiKeyFn);
  const revokeKey = useServerFn(revokeBrandApiKeyFn);
  const createHook = useServerFn(createBrandWebhookFn);
  const deleteHook = useServerFn(deleteBrandWebhookFn);
  const delProject = useServerFn(deleteBrandProjectFn);

  const [data, setData] = useState<SettingsData | null>(null);
  const [keyName, setKeyName] = useState('Integração Agência');
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [hookUrl, setHookUrl] = useState('');
  const [hookEvents, setHookEvents] = useState<string[]>(['brand.run.completed', 'brand.website.published']);
  const [newHookSecret, setNewHookSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData((await getSettings()) as SettingsData);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao carregar configurações.');
    }
  }, [getSettings, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateKey = async () => {
    setBusy('key');
    onError('');
    try {
      const res = await createKey({ data: { name: keyName.trim() || 'API Key' } });
      setNewRawKey(res.rawKey);
      await load();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao criar chave.');
    } finally {
      setBusy(null);
    }
  };

  const handleCreateHook = async () => {
    setBusy('hook');
    onError('');
    try {
      const res = await createHook({
        data: { url: hookUrl.trim(), events: hookEvents as (typeof ALL_EVENTS)[number][] },
      });
      setNewHookSecret(res.signingSecret);
      setHookUrl('');
      await load();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Erro ao criar webhook.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* API Keys */}
      <div className={`${card} space-y-3 p-4`}>
        <div className="flex items-center gap-2">
          <KeyRound size={15} className="text-[#E5484D]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Chaves da API pública (/api/v1)</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            className={`${field} max-w-xs`}
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Nome da chave (ex.: Agência)"
          />
          <button type="button" className={btnPrimary} disabled={busy !== null} onClick={() => void handleCreateKey()}>
            {busy === 'key' ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
            Gerar API key
          </button>
        </div>

        {newRawKey && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
            <p className="font-semibold">Copie agora — esta chave não será exibida novamente:</p>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="break-all rounded bg-black/40 px-2 py-1 font-mono">{newRawKey}</code>
              <button
                type="button"
                className={btnGhost}
                onClick={async () => {
                  await navigator.clipboard?.writeText(newRawKey);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>
        )}

        {data?.apiKeys.length ? (
          <ul className="divide-y divide-white/5 text-xs">
            {data.apiKeys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-semibold">{k.name}</span>{' '}
                  <code className="text-white/60">{k.keyPrefix}…</code> · {k.rateLimitPerMin} req/min
                  {k.revokedAt && <span className="ml-2 text-red-300">(revogada)</span>}
                </div>
                {!k.revokedAt && (
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={async () => {
                      await revokeKey({ data: { id: k.id } });
                      await load();
                    }}
                  >
                    Revogar
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-white/50">Nenhuma chave criada ainda.</p>
        )}
      </div>

      {/* Webhooks */}
      <div className={`${card} space-y-3 p-4`}>
        <div className="flex items-center gap-2">
          <Webhook size={15} className="text-[#E5484D]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Webhooks (assinatura HMAC-SHA256)</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            className={`${field} max-w-md`}
            value={hookUrl}
            onChange={(e) => setHookUrl(e.target.value)}
            placeholder="https://seu-servidor.com/webhooks/brand-launch"
          />
          <button type="button" className={btnPrimary} disabled={busy !== null || !hookUrl.trim()} onClick={() => void handleCreateHook()}>
            {busy === 'hook' ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
            Adicionar webhook
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ALL_EVENTS.map((ev) => {
            const on = hookEvents.includes(ev);
            return (
              <button
                key={ev}
                type="button"
                aria-pressed={on}
                onClick={() => setHookEvents(on ? hookEvents.filter((x) => x !== ev) : [...hookEvents, ev])}
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                  on ? 'border-[#E5484D] bg-[#E5484D]/20 text-white' : 'border-white/15 text-white/60'
                }`}
              >
                {ev}
              </button>
            );
          })}
        </div>
        {newHookSecret && (
          <p className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5 text-xs text-emerald-100">
            Segredo de assinatura (header <code>X-BrandLaunch-Signature</code>): <code>{newHookSecret}</code>
          </p>
        )}
        {data?.webhooks.length ? (
          <ul className="divide-y divide-white/5 text-xs">
            {data.webhooks.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-mono text-white/90">{h.url}</p>
                  <p className="text-[11px] text-white/55">{h.events.join(', ')}</p>
                </div>
                <button
                  type="button"
                  className={btnGhost}
                  onClick={async () => {
                    await deleteHook({ data: { id: h.id } });
                    await load();
                  }}
                >
                  <Trash2 size={12} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-white/50">Nenhum webhook cadastrado.</p>
        )}
      </div>

      {/* API de fotos editoriais (Pexels / Unsplash) */}
      <div className={`${card} p-4 text-xs`}>
        <p className="font-semibold text-white/90">API pública de fotografia editorial para sites</p>
        <p className="mt-1 text-white/65">
          Status:{' '}
          {data?.photoApi.configured ? (
            <span className="text-emerald-300">Conectada ({data.photoApi.provider})</span>
          ) : (
            <span className="text-white/55">
              Não configurada — salve <code>PEXELS_API_KEY</code> ou <code>UNSPLASH_ACCESS_KEY</code> nos segredos do
              servidor (Lovable Secrets) para preencher os sites com fotos editoriais reais.
            </span>
          )}
        </p>
      </div>

      {/* Documentação OpenAPI 3.1 */}
      <div className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 size={15} className="text-[#E5484D]" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Documentação da API (OpenAPI 3.1)</h2>
          </div>
          <a href="/api/v1/openapi.json" target="_blank" rel="noopener noreferrer" className={btnGhost}>
            Abrir /api/v1/openapi.json
          </a>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-white/55">
              <tr>
                <th className="py-1.5 pr-3">Endpoint</th>
                <th className="py-1.5">Descrição</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-white/80">
              {Object.entries(BRAND_LAUNCH_OPENAPI_SPEC.paths).map(([p, methods]) =>
                Object.entries(methods).map(([m, def]) => (
                  <tr key={`${m}-${p}`}>
                    <td className="py-1.5 pr-3 font-mono text-[11px]">
                      <span className="mr-1.5 rounded bg-white/10 px-1.5 py-0.5 uppercase">{m}</span>
                      /api/v1{p}
                    </td>
                    <td className="py-1.5 text-white/65">{(def as { summary: string }).summary}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Excluir projeto */}
      {project && (
        <div className="rounded-2xl border border-red-400/25 bg-red-500/5 p-4">
          <p className="text-xs font-semibold text-red-200">Zona de exclusão</p>
          <p className="mt-1 text-xs text-white/60">Remove permanentemente este projeto, nomes, DNA, identidade, mockups e site.</p>
          <button
            type="button"
            className={`${btnGhost} mt-3 border-red-400/30 text-red-200 hover:bg-red-500/20`}
            onClick={async () => {
              if (!window.confirm('Excluir este projeto permanentemente?')) return;
              await delProject({ data: { id: project.id } });
              onDeleted();
            }}
          >
            <Trash2 size={13} aria-hidden="true" /> Excluir projeto
          </button>
        </div>
      )}
    </div>
  );
}

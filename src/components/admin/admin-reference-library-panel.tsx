import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import {
  Coins,
  Filter,
  FolderKanban,
  Grid,
  Layers,
  Loader2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  REFERENCE_ASSET_TYPES,
  REFERENCE_ASSET_TYPE_LABELS,
  REFERENCE_ROLES,
  REFERENCE_ROLE_LABELS,
  type BrandReferenceAsset,
  type BrandReferenceCollection,
  type ReferenceAssetType,
  type ReferenceRole,
} from '@/lib/branding/reference-library';
import type { HealthCheckResult } from '@/lib/ai/image-providers/types';
import type { CostTelemetrySummary } from '@/lib/branding/generation-cache';
import {
  deletePlatformReferenceFn,
  listReferenceCollectionsFn,
  searchBrandReferencesFn,
  upsertPlatformReferenceFn,
} from '@/lib/branding/reference-library.functions';
import { getAdminCostAndProvidersSummaryFn } from '@/lib/branding/cost-and-history.functions';
import { ReferenceGridCropper } from './reference-grid-cropper';

export function AdminReferenceLibraryPanel() {
  const runSearch = useServerFn(searchBrandReferencesFn);
  const runListCollections = useServerFn(listReferenceCollectionsFn);
  const runUpsert = useServerFn(upsertPlatformReferenceFn);
  const runDelete = useServerFn(deletePlatformReferenceFn);
  const runCostSummary = useServerFn(getAdminCostAndProvidersSummaryFn);

  const [subTab, setSubTab] = useState<'grid' | 'catalog' | 'collections' | 'costs'>('grid');
  const [assets, setAssets] = useState<BrandReferenceAsset[]>([]);
  const [collections, setCollections] = useState<BrandReferenceCollection[]>([]);
  const [adminTelemetry, setAdminTelemetry] = useState<CostTelemetrySummary | null>(null);
  const [providersHealth, setProvidersHealth] = useState<HealthCheckResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Filters
  const [query, setQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<ReferenceAssetType | ''>('');
  const [roleFilter, setRoleFilter] = useState<ReferenceRole | ''>('');
  const [styleFilter, setStyleFilter] = useState('');
  const [colorFilter, setColorFilter] = useState('');

  // Single reference form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSegment, setNewSegment] = useState('Beleza & Estética');
  const [newStyle, setNewStyle] = useState('editorial premium');
  const [newType, setNewType] = useState<ReferenceAssetType>('social_post');
  const [newTagsRaw, setNewTagsRaw] = useState('');
  const [newRoles, setNewRoles] = useState<ReferenceRole[]>(['composition', 'palette']);
  const [newImageDataUrl, setNewImageDataUrl] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [searchRes, colRes, costRes] = await Promise.all([
        runSearch({
          data: {
            query: query.trim() || undefined,
            segment: segmentFilter.trim() || undefined,
            type: typeFilter || undefined,
            referenceRole: roleFilter || undefined,
            style: styleFilter.trim() || undefined,
            color: colorFilter.trim() || undefined,
            visibility: 'platform_reference',
            limit: 80,
          },
        }),
        runListCollections({ data: {} }),
        runCostSummary().catch(() => null),
      ]);
      setAssets(searchRes.items.map((i) => i.asset));
      setCollections(colRes.collections);
      if (costRes) {
        setAdminTelemetry(costRes.telemetry);
        setProvidersHealth(costRes.providers);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar biblioteca de referências.');
    } finally {
      setLoading(false);
    }
  }, [runSearch, runListCollections, runCostSummary, query, segmentFilter, typeFilter, roleFilter, styleFilter, colorFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 2) return;
    setSaving(true);
    setError('');
    try {
      await runUpsert({
        data: {
          title: newTitle.trim(),
          type: newType,
          category: REFERENCE_ASSET_TYPE_LABELS[newType],
          segment: newSegment.trim() || 'Geral',
          style: newStyle.trim() || 'moderno',
          tags: newTagsRaw
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          referenceRoles: newRoles,
          imageDataUrl: newImageDataUrl,
        },
      });
      setNewTitle('');
      setNewTagsRaw('');
      setNewImageDataUrl(undefined);
      setShowAddForm(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar referência.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Biblioteca Curada de Referências (Admin Clauthor)</h2>
          <p className="text-xs text-white/60">
            Cadastre referências de logos, papelaria, embalagens e grades multi-post por segmento. Clientes usam essas
            direções visuais automaticamente sem precisar enviar referências gerais.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['grid', 'Recortar Grade Multi-Post', Grid],
              ['catalog', `Catálogo (${assets.length})`, Layers],
              ['collections', `Coleções (${collections.length})`, FolderKanban],
              ['costs', 'Custos & Provedores', Coins],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                subTab === key
                  ? 'bg-[#E5484D] text-white'
                  : 'border border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/10'
              }`}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
          {error}
        </p>
      )}

      {subTab === 'grid' && <ReferenceGridCropper onPublished={() => void loadAll()} />}

      {subTab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-white/45" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Busca semântica / tags..."
                  className="rounded-xl border border-white/10 bg-black/30 py-1.5 pl-8 pr-3 text-xs text-white"
                />
              </div>
              <input
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value)}
                placeholder="Segmento"
                className="w-32 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-white"
              />
              <input
                value={styleFilter}
                onChange={(e) => setStyleFilter(e.target.value)}
                placeholder="Estilo"
                className="w-28 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-white"
              />
              <input
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                placeholder="Cor (#HEX)"
                className="w-24 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-white"
              />
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as ReferenceAssetType | '')}
                className="rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">Todos os tipos</option>
                {REFERENCE_ASSET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {REFERENCE_ASSET_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as ReferenceRole | '')}
                className="rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">Todos os papéis</option>
                {REFERENCE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {REFERENCE_ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/15"
              >
                <Filter size={12} /> Filtrar
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E5484D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d13b40]"
            >
              <Plus size={13} /> Nova referência avulsa
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleSaveSingle}
              className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:grid-cols-3"
            >
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Título da referência"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
              />
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as ReferenceAssetType)}
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
              >
                {REFERENCE_ASSET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {REFERENCE_ASSET_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              <input
                value={newSegment}
                onChange={(e) => setNewSegment(e.target.value)}
                placeholder="Segmento"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
              />
              <input
                value={newStyle}
                onChange={(e) => setNewStyle(e.target.value)}
                placeholder="Estilo visual"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
              />
              <input
                value={newTagsRaw}
                onChange={(e) => setNewTagsRaw(e.target.value)}
                placeholder="Tags separadas por vírgula"
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const reader = new FileReader();
                  reader.onload = () => setNewImageDataUrl(String(reader.result ?? ''));
                  reader.readAsDataURL(f);
                }}
                className="rounded-xl border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-white/75"
              />
              <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
                {REFERENCE_ROLES.map((role) => {
                  const active = newRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() =>
                        setNewRoles((prev) =>
                          active ? prev.filter((r) => r !== role) : [...prev, role],
                        )
                      }
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                        active
                          ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/10 text-white/55'
                      }`}
                    >
                      {REFERENCE_ROLE_LABELS[role]}
                    </button>
                  );
                })}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                Salvar referência
              </button>
            </form>
          )}

          {loading ? (
            <p className="flex items-center gap-2 text-xs text-white/60">
              <Loader2 size={14} className="animate-spin" /> Carregando referências…
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
                >
                  {asset.previewUrl && (
                    <img
                      src={asset.previewUrl}
                      alt={asset.title}
                      className="h-36 w-full rounded-xl border border-white/10 object-cover"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-white">{asset.title}</p>
                      <p className="text-[11px] text-white/55">
                        {REFERENCE_ASSET_TYPE_LABELS[asset.type]} · {asset.segment} · {asset.format}
                      </p>
                    </div>
                    {!asset.id.startsWith('seed-') && (
                      <button
                        type="button"
                        onClick={async () => {
                          await runDelete({ data: { assetId: asset.id } });
                          await loadAll();
                        }}
                        className="rounded-lg border border-white/10 p-1 text-white/55 hover:bg-red-500/20 hover:text-red-200"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                  {asset.predominantColors.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      {asset.predominantColors.map((hex) => (
                        <span
                          key={hex}
                          title={hex}
                          className="h-4 w-4 rounded border border-white/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      <span className="ml-1 text-[10px] text-white/45">{asset.licenseStatus}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {asset.referenceRoles.map((r) => (
                      <span
                        key={r}
                        className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/80"
                      >
                        {REFERENCE_ROLE_LABELS[r].replace('Referência de ', '')}
                      </span>
                    ))}
                  </div>
                  {asset.analysis?.summary && (
                    <p className="text-xs text-white/65 line-clamp-2">{asset.analysis.summary}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'collections' && (
        <div className="space-y-3">
          {collections.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center text-xs text-white/60">
              Nenhuma coleção multi-post publicada ainda. Use a aba “Recortar Grade Multi-Post” para criar sua primeira
              coleção por segmento.
            </div>
          ) : (
            collections.map((col) => (
              <div key={col.id} className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-white">{col.title}</h4>
                    <p className="text-xs text-white/55">
                      {col.segment} · grade {col.rows}×{col.cols} · {col.assetIds.length} recortes aprovados
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] text-emerald-200">
                    {col.status}
                  </span>
                </div>
                <p className="rounded-xl bg-black/25 p-3 text-xs leading-relaxed text-white/80">
                  {col.visualDirectionDoc}
                </p>
                {col.visualAttributes.dominantPalette.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    {col.visualAttributes.dominantPalette.map((hex) => (
                      <span
                        key={hex}
                        title={hex}
                        className="h-4 w-4 rounded border border-white/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
      {subTab === 'costs' && (
        <div className="space-y-4">
          {adminTelemetry && (
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[11px] text-white/55">Total de requisições</p>
                <p className="mt-1 text-xl font-semibold text-white">{adminTelemetry.totalRequests}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[11px] text-white/55">Cache + Reuso</p>
                <p className="mt-1 text-xl font-semibold text-emerald-300">
                  {adminTelemetry.cachedCount + adminTelemetry.reusedCount} ({adminTelemetry.cacheSavingsRatePercent}%)
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[11px] text-white/55">Custo estimado total</p>
                <p className="mt-1 text-xl font-semibold text-white">
                  US$ {adminTelemetry.totalEstimatedCostUsd.toFixed(3)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[11px] text-white/55">Economia gerada pelo cache</p>
                <p className="mt-1 text-xl font-semibold text-emerald-300">
                  US$ {adminTelemetry.totalSavedCostUsd.toFixed(3)}
                </p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <h3 className="mb-3 text-sm font-semibold text-white">
              Provedores de Imagem (Adapters configurados no servidor)
            </h3>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {providersHealth.map((p) => (
                <div key={p.providerId} className="space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-white">{p.providerName}</strong>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        p.status === 'ready'
                          ? 'bg-emerald-500/20 text-emerald-200'
                          : 'bg-white/10 text-white/60'
                      }`}
                    >
                      {p.status === 'ready' ? 'Configurado' : 'Não configurado'}
                    </span>
                  </div>
                  <p className="text-[11px] text-white/55">
                    Modelo padrão: <span className="font-mono">{p.defaultModel}</span> · ~US${' '}
                    {p.estimatedUnitCostUsd.toFixed(3)}/img
                  </p>
                  <p className="text-[11px] text-white/70">{p.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Layers, Loader2, Lock, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import {
  REFERENCE_ASSET_TYPE_LABELS,
  type BrandReferenceAsset,
  type BrandReferenceCollection,
  type ReferenceAssetType,
} from '@/lib/branding/reference-library';
import {
  listReferenceCollectionsFn,
  searchBrandReferencesFn,
  updateAssetConsentFn,
  uploadClientPrivateAssetFn,
} from '@/lib/branding/reference-library.functions';

const CLIENT_UPLOAD_TYPES: ReferenceAssetType[] = [
  'logo',
  'product_photo',
  'team_photo',
  'brand_manual',
  'packaging',
  'social_post',
];

const card = 'rounded-2xl border border-white/10 bg-white/[0.04]';

export function ClientPrivateAssetsPanel({
  projectId,
  segment,
}: {
  projectId: string;
  segment?: string;
}) {
  const runSearch = useServerFn(searchBrandReferencesFn);
  const runCollections = useServerFn(listReferenceCollectionsFn);
  const runUpload = useServerFn(uploadClientPrivateAssetFn);
  const runConsent = useServerFn(updateAssetConsentFn);

  const [platformRefs, setPlatformRefs] = useState<BrandReferenceAsset[]>([]);
  const [clientAssets, setClientAssets] = useState<BrandReferenceAsset[]>([]);
  const [generatedAssets, setGeneratedAssets] = useState<BrandReferenceAsset[]>([]);
  const [collections, setCollections] = useState<BrandReferenceCollection[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [type, setType] = useState<ReferenceAssetType>('logo');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [platRes, privRes, genRes, colRes] = await Promise.all([
        runSearch({
          data: {
            visibility: 'platform_reference',
            segment: segment || undefined,
            limit: 12,
          },
        }),
        runSearch({
          data: {
            visibility: 'client_private',
            projectId,
            limit: 24,
          },
        }),
        runSearch({
          data: {
            visibility: 'generated_result',
            projectId,
            limit: 24,
          },
        }),
        runCollections({ data: { segment: segment || undefined } }),
      ]);
      setPlatformRefs(platRes.items.map((i) => i.asset));
      setClientAssets(privRes.items.map((i) => i.asset));
      setGeneratedAssets(genRes.items.map((i) => i.asset));
      setCollections(colRes.collections);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar referências.');
    } finally {
      setLoading(false);
    }
  }, [runSearch, runCollections, projectId, segment]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) return;
    setUploading(true);
    setError('');
    setNotice('');
    try {
      await runUpload({
        data: {
          projectId,
          title: title.trim(),
          type,
          segment: segment || 'Marca Própria',
          imageDataUrl,
        },
      });
      setTitle('');
      setImageDataUrl(undefined);
      setNotice('Arquivo privado da sua marca salvo com isolamento exclusivo para este projeto.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar arquivo da marca.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Referências curadas pela plataforma */}
      <div className={`${card} space-y-3 p-4`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
              <Sparkles size={15} className="text-[#E5484D]" /> Direções visuais curadas pelo Clauthor
            </p>
            <p className="mt-0.5 text-xs text-white/60">
              Você não precisa enviar referências gerais: o Clauthor usa automaticamente sua biblioteca curada por
              segmento para orientar logos, papelaria e posts sem cópia literal.
            </p>
          </div>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-white/80">
            {platformRefs.length} referência(s)
          </span>
        </div>

        {collections.length > 0 && (
          <div className="space-y-2">
            {collections.slice(0, 2).map((col) => (
              <div key={col.id} className="rounded-xl border border-amber-400/20 bg-amber-500/10 p-3 text-xs text-amber-100">
                <p className="font-semibold">
                  Direção visual ativa · {col.title} ({col.segment})
                </p>
                <p className="mt-1 text-amber-100/85">{col.visualDirectionDoc}</p>
              </div>
            ))}
          </div>
        )}

        {loading ? (
          <p className="flex items-center gap-2 text-xs text-white/60">
            <Loader2 size={13} className="animate-spin" /> Buscando referências compatíveis…
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {platformRefs.slice(0, 6).map((ref) => (
              <div key={ref.id} className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                <p className="font-semibold text-white">{ref.title}</p>
                <p className="mt-0.5 text-[11px] text-white/55">
                  {REFERENCE_ASSET_TYPE_LABELS[ref.type]} · {ref.segment}
                </p>
                {ref.predominantColors.length > 0 && (
                  <div className="mt-2 flex items-center gap-1">
                    {ref.predominantColors.map((hex) => (
                      <span
                        key={hex}
                        className="h-3.5 w-3.5 rounded border border-white/20"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Biblioteca privada opcional do cliente */}
      <div className={`${card} space-y-4 p-4`}>
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
            <Lock size={14} className="text-emerald-300" /> Biblioteca privada da sua marca (opcional)
          </p>
          <p className="mt-0.5 text-xs text-white/60">
            Envie somente materiais próprios se desejar (logo existente, fotos de produtos, fotos da equipe ou manual).
            Seus arquivos são privados e nunca são compartilhados com outros clientes.
          </p>
        </div>

        <form onSubmit={handleUpload} className="grid gap-2.5 sm:grid-cols-4">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Foto do produto principal"
            className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white sm:col-span-2"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as ReferenceAssetType)}
            className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white"
          >
            {CLIENT_UPLOAD_TYPES.map((t) => (
              <option key={t} value={t}>
                {REFERENCE_ASSET_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () => setImageDataUrl(String(reader.result ?? ''));
              reader.readAsDataURL(f);
            }}
            className="rounded-xl border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-white/70"
          />
          <button
            type="submit"
            disabled={uploading || title.trim().length < 2}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50 sm:col-span-4"
          >
            {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            Adicionar asset privado da marca
          </button>
        </form>

        {error && <p className="text-xs text-red-300">{error}</p>}
        {notice && <p className="text-xs text-emerald-300">{notice}</p>}

        {clientAssets.length > 0 && (
          <div className="grid gap-2.5 sm:grid-cols-3">
            {clientAssets.map((a) => (
              <div key={a.id} className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                {a.previewUrl && (
                  <img src={a.previewUrl} alt={a.title} className="mb-2 h-24 w-full rounded-lg object-cover" />
                )}
                <p className="font-semibold text-white">{a.title}</p>
                <p className="text-[11px] text-white/55">
                  {REFERENCE_ASSET_TYPE_LABELS[a.type]} · Privado
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Biblioteca de resultados gerados com controle explícito de consentimento */}
      {generatedAssets.length > 0 && (
        <div className={`${card} space-y-3 p-4`}>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
            <Layers size={14} /> Resultados gerados deste projeto ({generatedAssets.length})
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {generatedAssets.map((res) => (
              <div key={res.id} className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-white">{res.title}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                    <ShieldCheck size={11} /> {res.visibility === 'shared_with_consent' ? 'Autorizado p/ biblioteca' : 'Privado'}
                  </span>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-white/75">
                  <input
                    type="checkbox"
                    checked={res.consentForPlatformLibrary}
                    onChange={async (e) => {
                      await runConsent({
                        data: { assetId: res.id, consentForPlatformLibrary: e.target.checked },
                      });
                      await load();
                    }}
                    className="h-3.5 w-3.5 accent-[#E5484D]"
                  />
                  Permitir que este resultado seja usado como referência geral do Clauthor
                </label>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ImagePlus, Loader2 } from 'lucide-react';
import { loadBrandProjectMediaFn, uploadBrandProjectMediaFn } from '@/lib/branding/brand-project-media.functions';
import { BRAND_PROJECT_MEDIA_LABELS, BRAND_PROJECT_MEDIA_MAX_BYTES, BRAND_PROJECT_MEDIA_SLOTS, type BrandProjectMedia, type BrandProjectMediaSlot } from '@/lib/branding/brand-project-media';
import { formatBrandCompletePrice } from '@/lib/billing/brand-complete-offer';

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.readAsDataURL(file);
  });
}

export function BrandProjectMediaPanel({ projectId, onMediaChange }: { projectId: string; onMediaChange: (media: BrandProjectMedia) => void }) {
  const load = useServerFn(loadBrandProjectMediaFn);
  const upload = useServerFn(uploadBrandProjectMediaFn);
  const api = useRef({ load, upload, onMediaChange });
  api.current = { load, upload, onMediaChange };
  const [media, setMedia] = useState<BrandProjectMedia>({});
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<BrandProjectMediaSlot | null>(null);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const mounted = useRef(false);
  const lastLoadedAt = useRef(0);
  useEffect(() => {
    mounted.current = true;
    let active = true;
    setLoading(true);
    setError('');
    void api.current.load({ data: { projectId } }).then(next => {
      if (!active) return;
      lastLoadedAt.current = Date.now();
      setMedia(next);
      api.current.onMediaChange(next);
    }).catch(() => { if (active) setError('Não foi possível carregar os arquivos.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; mounted.current = false; };
  }, [projectId, retry]);
  // Signed URLs last one hour. Refresh before expiry in a long-lived chat,
  // and after returning to a suspended tab, without interrupting a file upload.
  useEffect(() => {
    const refreshIfStale = () => {
      if (!lock.current && lastLoadedAt.current && Date.now() - lastLoadedAt.current >= 45 * 60_000 && document.visibilityState !== 'hidden') {
        setRetry(n => n + 1);
      }
    };
    const timer = window.setInterval(refreshIfStale, 5 * 60_000);
    document.addEventListener('visibilitychange', refreshIfStale);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refreshIfStale); };
  }, [projectId]);
  async function save(slot: BrandProjectMediaSlot, file?: File) {
    if (!file || !consent || loading || lock.current) return;
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > BRAND_PROJECT_MEDIA_MAX_BYTES) {
      setError('Escolha uma imagem JPG ou PNG de até 2 MB.'); return;
    }
    lock.current = true;
    setBusy(slot);
    setError('');
    try {
      const next = await api.current.upload({ data: { projectId, slot, authorized: true, imageDataUrl: await readImage(file) } });
      if (mounted.current) { lastLoadedAt.current = Date.now(); setMedia(next); api.current.onMediaChange(next); }
    } catch (err) { if (mounted.current) setError(err instanceof Error ? err.message : 'Não foi possível salvar a imagem.'); }
    finally { lock.current = false; if (mounted.current) setBusy(null); }
  }
  return <section aria-label="Arquivos da marca" className="space-y-4 rounded-2xl border border-white/15 bg-white/[0.04] p-4">
    <div><h3 className="text-base font-semibold text-white">Arquivos da minha marca</h3><p className="mt-1 text-xs text-white/65">Cadastre o logo e as fotos uma vez. As próximas criações poderão reutilizá-los; artes já prontas não serão alteradas.</p></div>
    {loading && <p role="status" className="text-sm text-white/70">Carregando arquivos…</p>}
    {error && <div role="alert" className="text-sm text-red-200">{error} <button type="button" onClick={() => setRetry(n => n + 1)} disabled={!!busy} className="underline">Tentar novamente</button></div>}
    <label className="flex min-h-11 items-center gap-3 rounded-lg border border-white/15 p-3 text-xs text-white/85">
      <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="h-5 w-5 shrink-0 accent-red-500" />Confirmo que posso usar estes arquivos nas criações da minha marca.
    </label>
    <div className="grid gap-2 sm:grid-cols-3">
      {BRAND_PROJECT_MEDIA_SLOTS.map(slot => <div key={slot} className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 p-3">
        <div className="flex h-24 items-center justify-center overflow-hidden rounded-lg bg-black/30">{media[slot]?.previewUrl ? <img src={media[slot]!.previewUrl!} alt={BRAND_PROJECT_MEDIA_LABELS[slot]} className="h-full w-full object-contain" /> : <ImagePlus size={24} className="text-white/40" aria-hidden="true" />}</div>
        <strong className="text-sm">{BRAND_PROJECT_MEDIA_LABELS[slot]}</strong>
        <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-white/20 px-2 text-xs font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-white has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
          {busy === slot ? <Loader2 size={16} className="animate-spin" /> : media[slot] ? 'Trocar imagem' : 'Adicionar imagem'}
          <input type="file" aria-label={BRAND_PROJECT_MEDIA_LABELS[slot]} accept="image/jpeg,image/png" className="sr-only" disabled={!consent || loading || !!busy} onChange={e => { const file=e.target.files?.[0]; e.target.value=''; void save(slot,file); }} />
        </label>
      </div>)}
    </div>

    <p className="text-xs text-white/55">Arquivos privados · JPG ou PNG · até 2 MB cada.</p>
    <BrandCompleteOfferPreview />
  </section>;
}

export function BrandCompleteOfferPreview() {
  return <div className="rounded-xl border border-white/15 p-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><strong className="text-sm">Pacote completo</strong><span className="text-lg font-semibold">{formatBrandCompletePrice()}</span></div>
    <p className="mt-1 text-xs text-white/70">Logo, 15 artes, mockups, site em rascunho, 1 vídeo de Influencer IA e 1 vídeo publicitário (8s cada). Pagamento único; hospedagem e domínio não inclusos.</p>
    <p className="mt-2 text-xs text-white/60">Oferta em homologação — compra ainda indisponível. As ferramentas avulsas continuam disponíveis.</p>
  </div>;
}

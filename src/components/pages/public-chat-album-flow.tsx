import { lazy, Suspense, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Images, Loader2, Upload } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { useI18n } from '@/lib/i18n/provider';
import type { AlbumSubjectType, StudioAlbum } from '@/lib/studio/albums-catalog';
import { createCompactPreviewDataUrl, loadOnboardingSession, patchOnboardingSession } from '@/lib/onboarding/unified-session';
import { loadSharedAlbumSelection, MAX_SELECTED_ALBUM_SCENES, saveSharedAlbumSelection } from '@/lib/studio/album-selection-store';
import { selectQuickAlbumSceneIds } from '@/lib/studio/public-album-chat';
import { validateStudioPhoto } from '@/lib/studio/photo-validation.functions';
import type { PhotoValidationResult } from '@/lib/studio/photo-validation';

const QuickAccountModal = lazy(() => import('@/components/auth/quick-account-modal').then(m => ({ default: m.QuickAccountModal })));
const primary = 'flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--pw-text)] px-4 py-3 font-semibold text-[var(--pw-bg)] disabled:opacity-40';
const secondary = 'min-h-12 rounded-xl border border-[var(--pw-border)] px-4 py-3 font-medium hover:border-[#eb404b] disabled:opacity-40';
const pageSize = 12;

export function PublicChatAlbumFlow({ album, onBack, subjectHint }: { album: StudioAlbum; onBack: () => void; subjectHint?: string }) {
  const { locale } = useI18n();
  const en = locale === 'en', es = locale === 'es';
  const t = (pt: string, english: string, spanish: string) => en ? english : es ? spanish : pt;
  const categories = [...new Set(album.scenes.map(scene => scene.subjectType))];
  const [subject, setSubject] = useState<AlbumSubjectType>(() => categories.find(category => category === subjectHint) ?? (categories.includes(album.subjectType) ? album.subjectType : categories[0] ?? album.subjectType));
  const scenes = album.scenes.filter(scene => scene.subjectType === subject);
  const quickScenes = selectQuickAlbumSceneIds(scenes, MAX_SELECTED_ALBUM_SCENES);
  const [picked, setPicked] = useState<string[]>([]);
  const [limit, setLimit] = useState(pageSize);
  const [step, setStep] = useState<'scenes' | 'photo'>('scenes');
  const [photo, setPhoto] = useState<{ dataUrl: string; name: string } | null>(null);
  const [validation, setValidation] = useState<PhotoValidationResult | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAuth, setShowAuth] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const validate = useServerFn(validateStudioPhoto);
  const copy = {
    back: t('Outros álbuns', 'Other albums', 'Otros álbumes'),
    choose: t('Escolha as imagens', 'Choose your scenes', 'Elige las imágenes'),
    upload: t('Envie sua foto', 'Upload your photo', 'Sube tu foto'),
    generate: t('Gerar prévia grátis', 'Generate free preview', 'Generar vista previa gratis'),
    selected: t('selecionadas', 'selected', 'seleccionadas'),
    more: t('Mostrar mais imagens', 'Show more images', 'Mostrar más imágenes'),
    selectAll: t('Selecionar até 15 automaticamente', 'Auto-select up to 15', 'Seleccionar hasta 15 automáticamente'),
    change: t('Trocar foto', 'Change photo', 'Cambiar foto'),
    load: t('Preparando sua foto…', 'Preparing your photo…', 'Preparando tu foto…'),
    failure: t('Não foi possível ler a foto. Envie outra imagem JPG, PNG ou WebP com pelo menos 200 × 200 px e até 15 MB.', 'Could not read the photo. Use a JPG, PNG or WebP of at least 200 × 200 px and up to 15 MB.', 'No se pudo leer la foto. Usa JPG, PNG o WebP de al menos 200 × 200 px y hasta 15 MB.'),
    storage: t('Não foi possível salvar o rascunho neste navegador. Libere espaço ou tente novamente.', 'Could not save the draft in this browser. Free some space or try again.', 'No se pudo guardar el borrador. Libera espacio o inténtalo otra vez.'),
  };
  const labels: Record<AlbumSubjectType, string> = {
    pet: 'Pet', produto: t('Produtos', 'Products', 'Productos'), bebe: t('Bebê', 'Baby', 'Bebé'),
    familia: t('Casal / Família', 'Couple / Family', 'Pareja / Familia'),
    mulher: t('Mulher', 'Woman', 'Mujer'), homem: t('Homem', 'Man', 'Hombre'),
  };
  function go(next: 'scenes' | 'photo') {
    setStep(next);
    requestAnimationFrame(() => { panel.current?.scrollIntoView({ block: 'start' }); heading.current?.focus({ preventScroll: true }); });
  }
  function toggle(id: string) {
    setPicked(previous => previous.includes(id) ? previous.filter(value => value !== id) : previous.length < MAX_SELECTED_ALBUM_SCENES ? [...previous, id] : previous);
  }
  async function readPhoto(file: File | undefined) {
    if (!file) return;
    setError(''); setPhoto(null); setValidation(null); setConfirmed(false);
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || file.size > 15 * 1024 * 1024) { setError(copy.failure); return; }
    setBusy(true);
    try {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        if (img.naturalWidth < 200 || img.naturalHeight < 200) throw new Error('small');
      } finally { URL.revokeObjectURL(url); }
      const dataUrl = await createCompactPreviewDataUrl(file, 960);
      if (!dataUrl) throw new Error('unreadable');
      setPhoto({ dataUrl, name: file.name });
      // Use the same public photo validation as the existing studio. A service outage
      // does not imply a successful validation: ask the customer to confirm instead.
      try { setValidation(await validate({ data: { imageDataUrl: dataUrl, targetCategory: subject } })); }
      catch { setValidation({ status: 'needs_confirmation', detected: 'uncertain', targetCategory: subject, confidence: 0, title: '', message: t('Não foi possível validar automaticamente. Confirme se a foto combina com o álbum.', 'Automatic validation is unavailable. Confirm the photo matches this album.', 'No se pudo validar automáticamente. Confirma que la foto corresponde al álbum.'), canConfirmOverride: true }); }
    } catch { setError(copy.failure); }
    finally { setBusy(false); }
  }
  const permitted = photo && !busy && picked.length > 0 && validation && validation.status !== 'blocked' && (validation.status === 'approved' || (validation.canConfirmOverride && confirmed));
  const target = '/space?view=studio&album=' + encodeURIComponent(album.id) + '&subject=' + encodeURIComponent(subject) + '&autogen=1';
  function persist() {
    if (!photo || !permitted) return false;
    const selectedScenes = scenes.filter(scene => picked.includes(scene.id)).map(scene => ({ id: scene.id, albumId: album.id, title: scene.title, src: scene.src, storagePath: scene.storagePath, subjectType: scene.subjectType }));
    // Reuse the existing signed-in handoff, never copy billing / generation logic.
    // Replace only the draft: do not inherit another album's generated photos or owner.
    patchOnboardingSession(() => ({ entrySource: 'album', albumDraft: {
      albumId: album.id, stage: 'config', typeId: subject, typeTitle: album.title, imageCount: selectedScenes.length,
      uploadedImageDataUrl: photo.dataUrl, uploadedImageName: photo.name, updatedAt: new Date().toISOString(),
    } }));
    saveSharedAlbumSelection({ albumId: album.id, selectedSceneIds: selectedScenes.map(scene => scene.id), selectedScenes });
    const draft = loadOnboardingSession().albumDraft;
    const saved = loadSharedAlbumSelection();
    if (draft?.albumId !== album.id || draft.uploadedImageDataUrl !== photo.dataUrl || saved.albumId !== album.id || saved.selectedSceneIds.length !== selectedScenes.length || !selectedScenes.every(scene => saved.selectedSceneIds.includes(scene.id))) { setError(copy.storage); return false; }
    try {
      sessionStorage.removeItem('clauthor_express_upload_v1');
      sessionStorage.setItem('clauthor_express_upload_v1', JSON.stringify({ dataUrl: photo.dataUrl, mime: /^data:([^;]+);base64,/.exec(photo.dataUrl)?.[1] || 'image/jpeg', fileName: photo.name, subject, albumId: album.id, autoGenerate: true, createdAt: Date.now() }));
    } catch { /* verified persistent draft is the existing fallback */ }
    return true;
  }
  async function generate() {
    setError('');
    if (!persist()) return;
    setBusy(true);
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) { window.location.assign(target); return; }
      setShowAuth(true);
    } catch { setShowAuth(true); }
    finally { setBusy(false); }
  }
  return <section ref={panel} className="space-y-5 scroll-mt-4">
    <button type="button" onClick={onBack} disabled={busy} className="inline-flex min-h-12 items-center gap-2 text-sm text-[var(--pw-muted)]"><ArrowLeft size={18} />{copy.back}</button>
    <div>
      <h1 className="text-2xl font-semibold sm:text-4xl">{album.title}</h1>
      {subject === 'pet' && <p className="mt-2 text-[var(--pw-muted)]">{t('Todos os cenários servem para gato ou cachorro. O resultado usa a foto do seu pet.', 'Scenes work for cats and dogs. The result uses your pet photo.', 'Los escenarios sirven para gatos y perros. El resultado usa la foto de tu mascota.')}</p>}
    </div>
    <div className="grid grid-cols-2 gap-2 text-sm" aria-label={t('Etapas do álbum','Album steps','Pasos del álbum')}>
      <button type="button" disabled={busy} onClick={() => go('scenes')} aria-current={step === 'scenes' ? 'step' : undefined} className={secondary + (step === 'scenes' ? ' border-[#eb404b]' : '')}>1 · {copy.choose}</button>
      <button type="button" disabled={busy || !picked.length} onClick={() => go('photo')} aria-current={step === 'photo' ? 'step' : undefined} className={secondary + (step === 'photo' ? ' border-[#eb404b]' : '')}>2 · {copy.upload}</button>
    </div>
    {step === 'scenes' ? <>
      <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">{copy.choose}</h2>
      {categories.length > 1 && <div className="flex flex-wrap gap-2">{categories.map(category => <button key={category} type="button" onClick={() => { setSubject(category); setPicked([]); setPhoto(null); setValidation(null); setConfirmed(false); setLimit(pageSize); setError(''); }} aria-pressed={category === subject} className={secondary + (category === subject ? ' border-[#eb404b]' : '')}>{labels[category]}</button>)}</div>}
      {!picked.length && quickScenes.length > 0 && <div className="rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-4">
        <p className="text-sm text-[var(--pw-muted)]">{t(`Quer ir direto ao ponto? Selecione os primeiros ${quickScenes.length} cenários e envie sua foto. Você pode voltar e trocar os cenários.`, `In a hurry? Select the first ${quickScenes.length} scenes and upload your photo. You can go back and change the selection.`, `¿Tienes prisa? Selecciona las primeras ${quickScenes.length} escenas y sube tu foto. Puedes volver y cambiarlas.`)}</p>
        <button type="button" onClick={() => { setPicked(quickScenes); go('photo'); }} className={primary + ' mt-3 w-full'}>{t('Bora! Enviar minha foto','Let’s go! Upload my photo','¡Vamos! Subir mi foto')}<ArrowRight size={18} /></button>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-2"><span role="status" className="font-medium">{picked.length}/{MAX_SELECTED_ALBUM_SCENES} {copy.selected}</span><button type="button" onClick={() => setPicked(quickScenes)} className={secondary}>{copy.selectAll}</button></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {scenes.slice(0, limit).map(scene => <button type="button" key={scene.id} onClick={() => toggle(scene.id)} aria-pressed={picked.includes(scene.id)} disabled={!picked.includes(scene.id) && picked.length >= MAX_SELECTED_ALBUM_SCENES} className={'relative overflow-hidden rounded-xl border-2 text-left bg-[var(--pw-surface)] ' + (picked.includes(scene.id) ? 'border-[#eb404b]' : 'border-transparent')}>
          <img src={scene.src} alt={scene.alt || scene.title} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover" />
          <span className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white">{picked.includes(scene.id) ? <Check size={18} /> : <Images size={16} />}</span>
          <span className="block p-2 text-sm font-medium">{scene.title}</span>
        </button>)}
      </div>
      {limit < scenes.length && <button type="button" onClick={() => setLimit(value => value + pageSize)} className={secondary + ' w-full'}>{copy.more} ({scenes.length - limit})</button>}
      <button type="button" disabled={!picked.length} onClick={() => go('photo')} className={primary + ' sticky bottom-2 z-10 w-full shadow-lg'}>{copy.upload} ({picked.length}) <ArrowRight size={18}/></button>
    </> : <>
      <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">{copy.upload}</h2>
      <p className="text-sm text-[var(--pw-muted)]">{t('Use uma foto nítida. Sua primeira prévia é grátis se ainda estiver disponível; você entra apenas para gerar.', 'Use a clear photo. Your first preview is free if still available; sign in only to generate.', 'Usa una foto nítida. Tu primera vista previa es gratis si aún está disponible; inicia sesión solo para generar.')}</p>
      <input type="file" ref={fileInput} accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void readPhoto(file); }} />
      {photo && <img src={photo.dataUrl} alt={photo.name} className="mx-auto max-h-64 max-w-full rounded-xl object-contain" />}
      <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className={secondary + ' flex w-full items-center justify-center gap-2'}><Upload size={18} />{photo ? copy.change : copy.upload}</button>
      {busy && <div role="status" className="flex items-center gap-2"><Loader2 size={18} className="animate-spin"/>{copy.load}</div>}
      {validation && <div role="status" className="rounded-xl border border-[var(--pw-border)] p-3 text-sm">{validation.message}</div>}
      {validation?.status === 'needs_confirmation' && validation.canConfirmOverride && <label className="flex min-h-12 items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} className="h-5 w-5 accent-[#eb404b]" />{t('Confirmo que a foto corresponde a este álbum.', 'I confirm the photo matches this album.', 'Confirmo que la foto corresponde a este álbum.')}</label>}
      {error && <p role="alert" className="text-sm text-[#ff686f]">{error}</p>}
      <button type="button" disabled={!permitted || showAuth} onClick={() => void generate()} className={primary + ' w-full'}>{copy.generate}<ArrowRight size={18} /></button>
    </>}
    {showAuth && <Suspense fallback={<div role="status"><Loader2 className="animate-spin" /></div>}><QuickAccountModal open source="album" albumLabel={album.title} onClose={() => setShowAuth(false)} onSuccess={() => window.location.assign(target)} /></Suspense>}
  </section>;
}
